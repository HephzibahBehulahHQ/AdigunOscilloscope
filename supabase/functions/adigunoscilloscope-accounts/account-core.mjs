const cookieName = "__Host-adigunoscilloscope-account";
const guestCookieName = "__Host-adigunoscilloscope-trial";
const sessionCookieName = "__Host-adigunoscilloscope-session";
const sessionAge = 8 * 60 * 60;
const guestDuration = 240_000;
const guestCookieAge = 365 * 24 * 60 * 60;
const challengeTime = 10 * 60_000;
const textEncoder = new TextEncoder();

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/account")
      return reply(404, { error: "not-found" });
    const origin = request.headers.get("Origin");
    if (origin !== url.origin) return reply(403, { error: "origin-required" });
    if (request.method !== "POST")
      return reply(405, { error: "method-not-allowed" });
    return handleRequest(request, env, origin);
  },
};

async function handleRequest(request, env, origin) {
  if (
    !env.SUPABASE_URL ||
    !env.SUPABASE_PUBLISHABLE_KEY ||
    !env.ACCOUNT_SECRET ||
    !env.ACCOUNT_RPC_PROOF ||
    !env.ACCOUNT_LIMITER
  ) {
    return reply(503, { error: "account-unavailable" });
  }
  try {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!request.headers.get("Content-Type")?.startsWith("application/json"))
      return reply(415, { error: "json-required" });
    const body = await request.json().catch(() => null);
    const bucket = body?.step === "guest" ? "guest:" : "ip:";
    if (!(await env.ACCOUNT_LIMITER.limit({ key: bucket + ip })).success)
      return reply(429, { error: "wait-and-retry" });
    if (body?.step === "guest") return await guestTrial(body, request, env);
    if (body?.step === "sign-out") return await signOutVerified(request,env);
    if (body?.step === "session") return await privateOperation(body,request,env);
    if (["save-project","list-projects","get-project","delete-project","get-profile","save-profile"].includes(body?.step)) return await privateOperation(body,request,env);
    if (body?.step === "begin") {
      return await begin(body, env, origin);
    }
    if (body?.step === "verify")
      return await verify(body, request, env, origin);
    return reply(400, { error: "invalid-request" });
  } catch(error) {
    if(error?.code==="PROVIDER_RATE_LIMIT")return reply(429,{error:"wait-and-retry"},undefined,error.retryAfter?{"Retry-After":error.retryAfter}:{});
    return reply(503, { error: "account-unavailable" });
  }
}

function readCookie(request, name) {
  return request.headers
    .get("Cookie")
    ?.split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(name + "="))
    ?.slice(name.length + 1);
}

async function guestTrial(body, request, env) {
  const session = await open(env, readCookie(request, sessionCookieName));
  const now = Date.now();
  if (session?.kind === "session") {
    const authority=await verifiedWorkspaceSession(request,env);
    if(!authority)return reply(401,{error:"product-session-required"},cookie("",0,sessionCookieName));
    return reply(200,sessionMetadata(authority));
  }
  const saved = readCookie(request, guestCookieName);
  const trial = saved ? await open(env, saved) : null;
  if (!env.GUEST_TRIALS) return reply(503, { error: "account-unavailable" });
  if (trial?.kind === "guest" && /^[a-f0-9]{64}$/.test(trial.installationKey ?? "")) {
    const lease = await env.GUEST_TRIALS.read(trial.installationKey);
    if (!validLease(lease) || lease.expiresAt !== trial.expiresAt)
      return reply(503, { error: "account-unavailable" });
    return reply(200, { step: "guest", startedAt: lease.startedAt, expiresAt: lease.expiresAt,
      leaseId: trial.installationKey, serverNow: lease.serverNow, remainingMs: Math.max(0, lease.expiresAt - lease.serverNow), trialAvailable: false });
  }
  if (saved || body.allowStart !== true)
    return reply(200, { step: "guest", serverNow: now, remainingMs: 0, trialAvailable: !saved });
  if (typeof body.installationId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.installationId))
    return reply(400, { error: "installation-id-required" });
  const installationKey = await mac(env, "guest-installation", body.installationId.toLowerCase());
  const lease = await env.GUEST_TRIALS.claim(installationKey);
  if (!validLease(lease)) return reply(503, { error: "account-unavailable" });
  const value = await seal(env, {kind: "guest", installationKey, expiresAt: lease.expiresAt});
  return reply(200, {step: "guest", leaseId: installationKey, startedAt: lease.startedAt, expiresAt: lease.expiresAt, serverNow: lease.serverNow,
    remainingMs: Math.max(0, lease.expiresAt - lease.serverNow), trialAvailable: false}, cookie(value, guestCookieAge, guestCookieName));
}
function validLease(value) {
  return value && [value.startedAt, value.expiresAt, value.serverNow].every(Number.isSafeInteger)
    && value.startedAt > 0 && value.expiresAt - value.startedAt === guestDuration && value.serverNow >= value.startedAt;
}

async function begin(body, env, origin) {
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const { mode, password } = body;
  if (
    !["register", "sign-in", "reset-password"].includes(mode) ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 256
  ) {
    return reply(400, { error: "invalid-email-or-password" });
  }

  if (
    !(
      await env.ACCOUNT_LIMITER.limit({
        key: "email:" + (await mac(env, "limit", email)),
      })
    ).success
  ) {
    return reply(429, { error: "wait-and-retry" });
  }

  const passwordProof = await mac(
    env,
    "product-password",
    JSON.stringify([email, password]),
  );
  if (mode === "sign-in") {
    const accepted = await rpc(env, "adigunoscilloscope_check_product_password", {
      email_address: email,
      password_proof: passwordProof,
    });
    if (!accepted) return reply(401, { error: "invalid-product-credentials" });
  }
  const otpPath = new URL("/auth/v1/otp", env.SUPABASE_URL);
  otpPath.searchParams.set("redirect_to", origin);
  const sent = await provider(env, otpPath.pathname + otpPath.search, {
    email,
    create_user: mode === "register",
  });
  if (sent.status === 429) return reply(429, { error: "wait-and-retry" });
  if (!sent.ok) {
    const detail = await sent.json().catch(() => null);
    const code = detail?.error_code ?? detail?.code;
    if (
      mode !== "reset-password" ||
      !["otp_disabled", "user_not_found"].includes(code)
    ) {
      return reply(503, { error: "email-code-unavailable" });
    }
  }

  const challenge = await seal(env, {
    mode,
    email,
    passwordProof,
    origin,
    expiresAt: Date.now() + challengeTime,
  });
  return reply(
    200,
    { step: "verify" },
    cookie(challenge, challengeTime / 1000),
  );
}

async function verify(body, request, env, origin) {
  const saved = readCookie(request, cookieName);
  const challenge = await open(env, saved);
  if (
    !challenge ||
    challenge.origin !== origin ||
    challenge.expiresAt <= Date.now()
  )
    return reply(400, { error: "email-code-request-required" });
  if (typeof body.code !== "string" || !/^\d{6,10}$/.test(body.code))
    return reply(400, { error: "invalid-email-code" });
  const checked = await provider(env, "/auth/v1/verify", {
    email: challenge.email,
    token: body.code,
    type: "email",
  });
  if (checked.status === 429) return reply(429, { error: "wait-and-retry" });
  if (checked.status >= 500)
    return reply(503, { error: "account-unavailable" });
  if (!checked.ok)
    return reply(401, { error: "invalid-or-expired-email-code" });
  const session = await checked.json();
  if (
    !session?.access_token ||
    !session.refresh_token ||
    !session.user?.email_confirmed_at ||
    session.user.is_anonymous ||
    session.user.email?.toLowerCase() !== challenge.email
  ) {
    return reply(503, { error: "account-unavailable" });
  }

  const registration = challenge.mode === "register";
  const recovery = challenge.mode === "reset-password";
  const operation = registration
    ? "adigunoscilloscope_activate_product_account"
    : recovery
      ? "adigunoscilloscope_reset_product_password"
      : "adigunoscilloscope_verify_product_session";
  const accepted = await rpc(
    env,
    operation,
    {
      email_address: challenge.email,
      password_proof: challenge.passwordProof,
    },
    session.access_token,
  );
  const cleared = cookie("", 0);
  if (!accepted)
    return reply(
      registration ? 409 : 401,
      { error: "product-account-not-authorized" },
      cleared,
    );
  if (registration) return reply(200, { step: "registered" }, cleared);
  if (recovery) return reply(200, { step: "password-reset" }, cleared);
  const info=await workspaceRpc(env,"session_info",{},session.access_token,false);
  if(!validSessionInfo(info)||info.userId!==session.user.id)return reply(503,{error:"account-unavailable"},cleared);
  const expiresAt=Math.min(info.expiresAt,info.serverNow+sessionAge*1000);
  const sessionValue=await seal(env,{kind:"session",userId:info.userId,sessionEpoch:info.sessionEpoch,expiresAt,accessToken:session.access_token});
  return reply(200,sessionMetadata({info:{...info,expiresAt},user:session.user}),[cleared,cookie(sessionValue,Math.max(1,Math.floor((expiresAt-info.serverNow)/1000)),sessionCookieName)]);
}

// Provider credentials remain server-only inside the authenticated encrypted ticket.
// A legacy UI-only ticket is never accepted as private-data authority.
function validSessionInfo(info){return info&&typeof info.userId==="string"&&typeof info.sessionEpoch==="string"&&Number.isSafeInteger(info.expiresAt)&&Number.isSafeInteger(info.serverNow)&&info.expiresAt>info.serverNow;}
function sessionMetadata({info,user}){return{step:"signed-in",user:{id:info.userId,email:user.email},sessionEpoch:info.sessionEpoch,expiresAt:info.expiresAt,serverNow:info.serverNow,remainingMs:info.expiresAt-info.serverNow};}
async function workspaceRpc(env,name,args,accessToken,withProof=true){
  if(env.PRODUCT_ACCOUNT_PREFIX&&env.PRODUCT_ACCOUNT_PREFIX!=="adigunoscilloscope")throw Error("Workspace namespace unavailable");
  const allowed=new Set(["session_info","revoke_product_session","save_project","list_projects","get_project","delete_project","get_profile","save_profile"]);
  if(!allowed.has(name))throw Error("Workspace operation unavailable");
  const response=await provider(env,"/rest/v1/rpc/adigunoscilloscope_"+name,withProof?{...args,worker_proof:env.ACCOUNT_RPC_PROOF}:args,accessToken,"public");
  if(!response.ok){const failure=await response.json().catch(()=>null),error=new Error("Workspace operation unavailable");error.code=response.status===429?"PROVIDER_RATE_LIMIT":failure?.code;const retry=response.headers.get("Retry-After");if(retry&&retry.length<=128)error.retryAfter=retry;throw error;}
  return response.json();
}
async function verifiedWorkspaceSession(request,env){
  const ticket=await open(env,readCookie(request,sessionCookieName));
  if(ticket?.kind!=="session"||typeof ticket.accessToken!=="string"||!ticket.accessToken||ticket.accessToken.length>4096||!Number.isSafeInteger(ticket.expiresAt)||ticket.expiresAt<=Date.now())return null;
  const response=await fetch(new URL("/auth/v1/user",env.SUPABASE_URL),{method:"GET",headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+ticket.accessToken},redirect:"error",signal:AbortSignal.timeout(10000)});
  if(response.status===429){const error=new Error("Provider rate limit");error.code="PROVIDER_RATE_LIMIT";const retry=response.headers.get("Retry-After");if(retry&&retry.length<=128)error.retryAfter=retry;throw error;}
  if(response.status>=500)throw Error("Provider unavailable");if(!response.ok)return null;const user=await response.json();
  if(!user?.email_confirmed_at||user.is_anonymous||user.id!==ticket.userId)return null;
  const info=await workspaceRpc(env,"session_info",{},ticket.accessToken,false);
  if(!validSessionInfo(info)||info.userId!==ticket.userId||info.sessionEpoch!==ticket.sessionEpoch)return null;
  info.expiresAt=Math.min(info.expiresAt,ticket.expiresAt);if(info.expiresAt<=info.serverNow)return null;
  return{info,user,accessToken:ticket.accessToken};
}
async function signOutVerified(request,env){
  const cleared=cookie("",0,sessionCookieName);
  try{const raw=readCookie(request,sessionCookieName),ticket=await open(env,raw);
    if(raw&&ticket?.kind!=="session")throw Error("Unknown session cannot confirm remote revocation");
    if(ticket?.kind==="session"&&(typeof ticket.accessToken!=="string"||!ticket.accessToken))throw Error("Legacy session cannot confirm remote revocation");
    if(ticket?.kind==="session"&&typeof ticket.accessToken==="string"&&ticket.accessToken){const revoked=await workspaceRpc(env,"revoke_product_session",{},ticket.accessToken,false);if(typeof revoked!=="boolean")throw Error("Revocation unavailable");}
    return reply(200,{step:"signed-out",remoteConfirmed:true},cleared);
  }catch{return reply(503,{error:"remote-sign-out-unconfirmed",localTicketCleared:true},cleared);}
}
async function privateOperation(body,request,env){
  const authority=await verifiedWorkspaceSession(request,env);
  if(!authority)return reply(401,{error:"product-session-required"},cookie("",0,sessionCookieName));
  if(body.step==="session")return reply(200,sessionMetadata(authority));
  // Refusal checks only. Provider-derived authority, never the caller's fields,
  // still selects the authenticated RPC owner and verified session.
  if(body.expectedOwnerId!==authority.info.userId||body.expectedSessionEpoch!==authority.info.sessionEpoch)return reply(409,{error:"workspace-authority-changed"});
  const operations={"save-project":["save_project",{project_id:body.project?.id,project_name:body.project?.name,project_document:body.project,expected_revision:body.expectedRevision??null}],"list-projects":["list_projects",{page_offset:body.pageOffset??0,page_size:body.pageSize??50}],"get-project":["get_project",{project_id:body.projectId}],"delete-project":["delete_project",{project_id:body.projectId,expected_revision:body.expectedRevision??null}],"get-profile":["get_profile",{}],"save-profile":["save_profile",{display_name:body.profile?.displayName,biography:body.profile?.bio,avatar_png:body.profile?.avatarPng??null}]};
  const operation=operations[body.step];if(!operation)return reply(400,{error:"invalid-request"});
  try{const value=await workspaceRpc(env,operation[0],operation[1],authority.accessToken);return reply(200,{step:body.step,result:value});}
  catch(error){if(error?.code==="PROVIDER_RATE_LIMIT")return reply(429,{error:"wait-and-retry"},undefined,error.retryAfter?{"Retry-After":error.retryAfter}:{});return error.code==="40001"?reply(409,{error:"workspace-conflict"}):error.code==="22023"?reply(400,{error:"invalid-native-data"}):error.code==="42501"?reply(401,{error:"product-session-required"}):reply(503,{error:"workspace-unavailable"});}
}

function provider(env, path, data, token, schema) {
  const headers = {
    apikey: env.SUPABASE_PUBLISHABLE_KEY,
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = "Bearer " + token;
  if (schema) headers["Content-Profile"] = schema;
  return fetch(new URL(path, env.SUPABASE_URL), {
    method: "POST",
    redirect: "error",
    headers,
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(10_000),
  });
}

async function rpc(env, name, data, token) {
  const prefix = env.PRODUCT_ACCOUNT_PREFIX ?? "adigunoscilloscope";
  if (!["adigunoscilloscope", "adigunoscilloscope_preview"].includes(prefix))
    throw new Error("Invalid account namespace");
  const response = await provider(
    env,
    "/rest/v1/rpc/" + name.replace(/^adigunoscilloscope/, prefix),
    { ...data, worker_proof: env.ACCOUNT_RPC_PROOF },
    token,
    "public",
  );
  if (!response.ok) throw new Error("Account authorization unavailable");
  const allowed = await response.json();
  if (typeof allowed !== "boolean")
    throw new Error("Invalid account authorization result");
  return allowed;
}

function reply(status, payload, setCookie, extraHeaders={}) {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  for(const[name,value]of Object.entries(extraHeaders))headers.set(name,value);
  for (const value of [setCookie].flat().filter(Boolean))
    headers.append("Set-Cookie", value);
  return Response.json(payload, { status, headers });
}

function cookie(value, expires, name = cookieName) {
  return `${name}=${value}; Path=/; Max-Age=${expires}; Secure; HttpOnly; SameSite=Lax`;
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function unhex(string) {
  return Uint8Array.from(string.match(/../g), (byte) => parseInt(byte, 16));
}

async function mac(env, purpose, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode("adigunoscilloscope:" + purpose + ":" + env.ACCOUNT_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, textEncoder.encode(value)));
}

async function sealKey(env) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    textEncoder.encode("adigunoscilloscope:challenge:" + env.ACCOUNT_SECRET),
  );
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

async function seal(env, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await sealKey(env),
    textEncoder.encode(JSON.stringify(data)),
  );
  return hex(iv) + "." + hex(ciphertext);
}

async function open(env, value) {
  if (!value || !/^[0-9a-f]{24}\.(?:[0-9a-f]{2}){17,1024}$/.test(value))
    return null;
  try {
    const [iv, ciphertext] = value.split(".");
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: unhex(iv) },
      await sealKey(env),
      unhex(ciphertext),
    );
    return JSON.parse(new TextDecoder().decode(plaintext));
  } catch {
    return null;
  }
}
