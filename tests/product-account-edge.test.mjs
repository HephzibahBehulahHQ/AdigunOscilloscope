import {productServerEnvironment} from '../supabase/functions/adigunoscilloscope-accounts/provider-adapter.mjs';
import {test, mock} from 'node:test';
import assert from 'node:assert/strict';
import core from '../supabase/functions/adigunoscilloscope-accounts/account-core.mjs';
import {createEdgeAccountHandler, PRODUCT_ORIGIN} from '../supabase/functions/adigunoscilloscope-accounts/edge-transport.mjs';
const endpoint='https://example.supabase.co/functions/v1/adigunoscilloscope-accounts';
const installationId='ffb7a09c-afbe-4c09-9bad-40dc2159e8ee';
function fixture() {
  const leases=new Map();let now=Date.now(),claims=0,reads=0;
  const env={...productServerEnvironment({providerURL:'https://fqcbfnktdvqojyezxeis.supabase.co',publicKey:'test-public',accountSecret:'a'.repeat(72),workerProof:'b'.repeat(72),fetcher:(...args)=>globalThis.fetch(...args)}),ACCOUNT_LIMITER:{limit:async()=>({success:true})},GUEST_TRIALS:{
    async claim(key){claims++;if(!leases.has(key))leases.set(key,{startedAt:now,expiresAt:now+240000});return {...leases.get(key),serverNow:now};},
    async read(key){reads++;return leases.has(key)?{...leases.get(key),serverNow:now}:null;}}};
  const handler=createEdgeAccountHandler({core,env});
  const post=async(body,origin=PRODUCT_ORIGIN)=>{
    const response=await handler(new Request(endpoint,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));
    return {response,data:await response.json()};
  };
  return {env,handler,post,leases,advance:ms=>{now+=ms;},stats:()=>({claims,reads})};
}
test('public landing/status/preflight never starts a guest trial',async()=>{
  const f=fixture();let r=await f.post({step:'guest'});assert.equal(r.data.trialAvailable,true);assert.equal(r.data.remainingMs,0);assert.deepEqual(f.stats(),{claims:0,reads:0});
  const preflight=await f.handler(new Request(endpoint,{method:'OPTIONS',headers:{Origin:PRODUCT_ORIGIN,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}}));assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),PRODUCT_ORIGIN);assert.equal(preflight.headers.has('Access-Control-Allow-Credentials'),false);
  assert.equal((await f.handler(new Request(endpoint,{headers:{Origin:PRODUCT_ORIGIN}}))).status,405);assert.deepEqual(f.stats(),{claims:0,reads:0});
});
test('real encrypted trial is exactly240000ms and tabs, reload and expiry never remint the lease',async()=>{
  const f=fixture();const first=await f.post({step:'guest',allowStart:true,installationId});
  assert.equal(first.response.status,200);assert.equal(first.data.expiresAt-first.data.startedAt,240000);assert.equal(first.data.remainingMs,240000);assert.match(first.data.leaseId,/^[a-f0-9]{64}$/);
  assert.match(first.data.ticketUpdates.trial,/^[0-9a-f]{24}\./);assert.equal(first.response.headers.has('Set-Cookie'),false);
  assert.equal(first.response.headers.get('Cache-Control'),'no-store');
  const tickets={trial:first.data.ticketUpdates.trial};f.advance(1);
  const replay=await f.post({step:'guest',allowStart:true,installationId,tickets});assert.equal(replay.data.remainingMs,239999);assert.equal(replay.data.expiresAt,first.data.expiresAt);assert.equal(replay.data.leaseId,first.data.leaseId);
  const otherTab=await f.post({step:'guest',allowStart:true,installationId});assert.equal(otherTab.data.expiresAt,first.data.expiresAt);assert.equal(f.leases.size,1);
  f.advance(239999);
  for(const payload of [{step:'guest',tickets},{step:'guest',tickets,allowStart:true,installationId:'f02f2343-50ab-4492-a83b-88cc832a5244'},{step:'guest',allowStart:true,installationId}]){
    const expired=await f.post(payload);assert.equal(expired.data.remainingMs,0);assert.equal(expired.data.trialAvailable,false);assert.equal(expired.data.expiresAt,first.data.expiresAt);
  }
  assert.equal(f.leases.size,1);
});
test('strict origin, route, envelope and request-size checks do not invoke the account core',async()=>{
  const f=fixture();const calls=[];const handler=createEdgeAccountHandler({core:{fetch:async()=>{calls.push(1);throw Error('must not run');}},env:f.env});
  for(const origin of ['https://another-product.example', 'null','']) assert.equal((await handler(new Request(endpoint,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'}))).status,403);
  const request=(body,path=endpoint)=>new Request(path,{method:'POST',headers:{Origin:PRODUCT_ORIGIN,'Content-Type':'application/json'},body});
  for(const body of ['[]','null','{"step":"guest","provider":"evil"}',JSON.stringify({step:'guest',leaseId:'not-an-access-credential'}),JSON.stringify({step:'guest',tickets:{session:'fake'}}),JSON.stringify({step:'guest',tickets:{another:'fake'}}),JSON.stringify({step:'guest',password:'x'.repeat(17000)})])assert.equal((await handler(request(body))).status,400);
  assert.equal((await handler(request('{}',endpoint+'?token=forbidden'))).status,404);assert.equal(calls.length,0);
});
test('missing store, invalid DB deadlines and unavailable throttle fail closed without local trial fallback',async()=>{
  const f=fixture();delete f.env.GUEST_TRIALS;assert.equal((await f.post({step:'guest',allowStart:true,installationId})).response.status,503);
  const g=fixture();g.env.GUEST_TRIALS.claim=async()=>({startedAt:1000,expiresAt:240999,serverNow:1000});assert.equal((await g.post({step:'guest',allowStart:true,installationId})).response.status,503);
  const h=fixture();h.env.ACCOUNT_LIMITER.limit=async()=>({success:false});assert.equal((await h.post({step:'guest',allowStart:true,installationId})).response.status,429);assert.equal(h.leases.size,0);
});
test('syntactically valid forged encrypted ticket cannot create a fresh trial',async()=>{
  const f=fixture();const bad='00'.repeat(12)+'.'+'00'.repeat(32);const r=await f.post({step:'guest',allowStart:true,installationId,tickets:{trial:bad}});assert.equal(r.data.remainingMs,0);assert.equal(r.data.trialAvailable,false);assert.equal(f.leases.size,0);
});
test('native product password plus email verification issues a real session; it overrides expired guest and signout clears only its ticket',async()=>{
  const f=fixture();const first=await f.post({step:'guest',allowStart:true,installationId});f.advance(240000);let sends=0,checks=0;
  const stub=mock.method(globalThis,'fetch',async(url,init)=>{
    const payload=init.body?JSON.parse(init.body):null;
    if(new URL(url).pathname==='/auth/v1/otp'){sends++;return Response.json({});}
    if(new URL(url).pathname==='/auth/v1/verify')return Response.json({access_token:'synthetic-provider-access',refresh_token:'synthetic-refresh',user:{id:'synthetic-user',email:'synthetic@example.test',email_confirmed_at:'2026-01-01'}});
    if(new URL(url).pathname==='/auth/v1/user')return Response.json({id:'synthetic-user',email:'synthetic@example.test',email_confirmed_at:'2026-01-01'});
    if(new URL(url).pathname.endsWith('_session_info')){assert.equal(init.headers.Authorization,'Bearer synthetic-provider-access');assert.deepEqual(payload,{});const serverNow=Date.now();return Response.json({userId:'synthetic-user',sessionEpoch:'synthetic-provider-session',serverNow,expiresAt:serverNow+3600000})}
    if(new URL(url).pathname.endsWith('_revoke_product_session')){assert.equal(init.headers.Authorization,'Bearer synthetic-provider-access');assert.deepEqual(payload,{});return Response.json(true)}
    assert.equal(new URL(url).hostname,'fqcbfnktdvqojyezxeis.supabase.co');assert.ok(new URL(url).pathname.startsWith('/rest/v1/rpc/adigunoscilloscope_'));assert.equal(payload.worker_proof,'b'.repeat(72));checks++;return Response.json(true);
  });
  try{
    const begin=await f.post({step:'begin',mode:'sign-in',email:'synthetic@example.test',password:'Only synthetic product password'});assert.equal(begin.data.step,'verify');
    const verified=await f.post({step:'verify',code:'123456',tickets:{challenge:begin.data.ticketUpdates.challenge}});assert.equal(verified.data.step,'signed-in');assert.equal(verified.data.ticketUpdates.challenge,null);assert.ok(verified.data.ticketUpdates.session);assert.equal(verified.data.expiresAt-verified.data.serverNow,60*60*1000);assert.equal(verified.data.remainingMs,60*60*1000);
    const tickets={session:verified.data.ticketUpdates.session,trial:first.data.ticketUpdates.trial};const active=await f.post({step:'guest',tickets});assert.equal(active.data.step,'signed-in');assert.ok(active.data.remainingMs>240000);
    const out=await f.post({step:'sign-out',tickets});assert.deepEqual(out.data.ticketUpdates,{session:null});assert.equal(sends,1);assert.equal(checks,2);for(const privateValue of ['synthetic-provider-access','synthetic-refresh','test-only-proof','test-only-encryption-key'])assert.ok(!JSON.stringify(verified.data).includes(privateValue));
    // No requests left this process; all provider responses above are explicit fixtures.
  }finally{stub.mock.restore();}
});

test('valid trial tampering and another product signing secret cannot unlock or remint',async()=>{
  const owner=fixture();const first=await owner.post({step:'guest',allowStart:true,installationId});
  const original=first.data.ticketUpdates.trial,last=original.at(-1),tampered=original.slice(0,-1)+(last==='0'?'1':'0');
  const changed=await owner.post({step:'guest',allowStart:true,installationId,tickets:{trial:tampered}});
  assert.equal(changed.data.remainingMs,0);assert.equal(changed.data.trialAvailable,false);assert.equal(owner.leases.size,1);
  const other=fixture();other.env.ACCOUNT_SECRET='independently-scoped-other-product-secret';
  const rejected=await other.post({step:'guest',allowStart:true,installationId,tickets:{trial:original}});
  assert.equal(rejected.data.remainingMs,0);assert.equal(rejected.data.trialAvailable,false);assert.equal(other.leases.size,0);
});
test('concurrent transport claims share the same first-entry deadline; provider DB atomicity is a separate acceptance gate',async()=>{
  const f=fixture();const replies=await Promise.all(Array.from({length:8},()=>f.post({step:'guest',allowStart:true,installationId})));
  assert.equal(new Set(replies.map(r=>r.data.expiresAt)).size,1);assert.equal(new Set(replies.map(r=>r.data.leaseId)).size,1);assert.equal(f.leases.size,1);
});
test('all other named product origins are denied and browser cookies are not a bearer transport',async()=>{
  const f=fixture();for(const product of ['drawsheet','multieditor','iot','machinelearning','cyberspace'])assert.equal((await f.post({step:'guest'},'https://adigun'+product+'.hephzibahbehulah.com')).response.status,403);
  const first=await f.post({step:'guest',allowStart:true,installationId});const before=f.stats();
  const response=await f.handler(new Request(endpoint,{method:'POST',headers:{Origin:PRODUCT_ORIGIN,'Content-Type':'application/json',Cookie:'__Host-adigunoscilloscope-trial='+first.data.ticketUpdates.trial},body:JSON.stringify({step:'guest'})}));
  const data=await response.json();assert.equal(data.remainingMs,0);assert.equal(data.trialAvailable,true);assert.deepEqual(f.stats(),before);assert.equal(response.headers.has('Set-Cookie'),false);
});
test('unavailable Deno-compatible getSetCookie response contract fails closed without leaking a session',async()=>{
  const response=Response.json({step:'signed-in',remainingMs:1000});Object.defineProperty(response.headers,'getSetCookie',{value:undefined});
  const f=fixture(),handler=createEdgeAccountHandler({core:{fetch:async()=>response},env:f.env});
  const result=await handler(new Request(endpoint,{method:'POST',headers:{Origin:PRODUCT_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify({step:'guest'})}));
  assert.equal(result.status,503);assert.deepEqual(await result.json(),{error:'account-unavailable'});
});

