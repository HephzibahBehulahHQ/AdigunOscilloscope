// Product-owned opaque-ticket transport. Updated private workspace contract requires independent deployment.
export const PRODUCT_ORIGIN = 'https://adigunoscilloscope.hephzibahbehulah.com';
const SLUG = 'adigunoscilloscope-accounts';
const COOKIE_PREFIX = '__Host-adigunoscilloscope-';
const TICKETS = Object.freeze({challenge:'account', trial:'trial', session:'session'});
const FIELDS = new Set(['step','mode','email','password','code','allowStart','installationId','tickets','project','projectId','expectedRevision','pageOffset','pageSize','profile','expectedOwnerId','expectedSessionEpoch']);
const SEALED = /^[0-9a-f]{24}\.(?:[0-9a-f]{2}){17,8192}$/;
const MAX = 1114112;
async function readJSON(request) {
  const reader = request.body?.getReader(); if (!reader) throw Error('body');
  const chunks = []; let length = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read(); if (done) break;
      length += value.byteLength; if (length > MAX) throw Error('body'); chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
  const value = JSON.parse(new TextDecoder().decode(bytes));
  if (!value || Array.isArray(value) || typeof value !== 'object' || Object.keys(value).some(k => !FIELDS.has(k))) throw Error('body');
  if(!['save-project','save-profile'].includes(value.step)&&length>16384)throw Error('body');
  return value;
}
function reply(status, payload, cors = false, retryAfter = null) {
  const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
  if(retryAfter&&retryAfter.length<=128)headers['Retry-After']=retryAfter;
  if (cors) {
    headers['Access-Control-Expose-Headers']='Retry-After';
    headers['Access-Control-Allow-Origin'] = PRODUCT_ORIGIN;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'content-type';
  }
  return status === 204 ? new Response(null,{status,headers}) : Response.json(payload,{status,headers});
}
export function createEdgeAccountHandler({core, env}) {
  if (typeof core?.fetch !== 'function' || !env) throw Error('PRODUCT_ACCOUNT_SERVER_CONFIGURATION_REQUIRED');
  return async request => {
    if (request.headers.get('Origin') !== PRODUCT_ORIGIN) return reply(403,{error:'origin-required'});
    const url = new URL(request.url);
    if (![('/'+SLUG),('/functions/v1/'+SLUG)].includes(url.pathname.replace(/\/$/,'')) || url.search)
      return reply(404,{error:'not-found'},true);
    if (request.method === 'OPTIONS') {
      if (request.headers.get('Access-Control-Request-Method') !== 'POST') return reply(405,{error:'method-not-allowed'},true);
      const asked = (request.headers.get('Access-Control-Request-Headers') || '').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
      if (asked.some(x=>x!=='content-type')) return reply(403,{error:'request-headers-not-allowed'},true);
      return reply(204,null,true);
    }
    if (request.method !== 'POST') return reply(405,{error:'method-not-allowed'},true);
    if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return reply(415,{error:'json-required'},true);
    let body;
    try { body = await readJSON(request); } catch { return reply(400,{error:'invalid-request'},true); }
    const tickets = body.tickets ?? {};
    if (!tickets || Array.isArray(tickets) || typeof tickets !== 'object' || Object.keys(tickets).some(k => !Object.hasOwn(TICKETS,k)))
      return reply(400,{error:'invalid-ticket-envelope'},true);
    const cookieParts = [];
    for (const [kind,value] of Object.entries(tickets)) {
      if (typeof value !== 'string' || !SEALED.test(value)) return reply(400,{error:'invalid-ticket-envelope'},true);
      cookieParts.push(COOKIE_PREFIX + TICKETS[kind] + '=' + value);
    }
    delete body.tickets;
    try {
      // Explicit bearer tickets are converted only inside this server process.
      // No cross-site cookies, corporate account proxy or caller-selected provider.
      const internal = new Request(PRODUCT_ORIGIN + '/api/account', {method:'POST',
        headers:{'Origin':PRODUCT_ORIGIN,'Content-Type':'application/json','Cookie':cookieParts.join('; '),
          // Conservative global product throttle; never trust a caller-provided IP.
          'CF-Connecting-IP':'edge-global'}, body:JSON.stringify(body)});
      const result = await core.fetch(internal,env);
      if (![200,400,401,403,409,415,429,503].includes(result.status)) throw Error('response');
      const payload = await result.json(); const updates = {};
      if (typeof result.headers.getSetCookie !== 'function') throw Error('response');
      for (const cookie of result.headers.getSetCookie()) {
        const [pair,...attributes] = cookie.split(';').map(x=>x.trim());
        const split = pair.indexOf('='); const name=pair.slice(0,split),value=pair.slice(split+1);
        const kind = Object.keys(TICKETS).find(key=>name===COOKIE_PREFIX+TICKETS[key]);
        if (!kind || !attributes.includes('Secure') || !attributes.includes('HttpOnly')) throw Error('response');
        if (attributes.includes('Max-Age=0')) updates[kind]=null;
        else if (SEALED.test(value)) updates[kind]=value;
        else throw Error('response');
      }
      return reply(result.status,{...payload,ticketUpdates:updates},true,result.status===429?result.headers.get("Retry-After"):null);
    } catch { return reply(503,{error:'account-unavailable'},true); }
  };
}
