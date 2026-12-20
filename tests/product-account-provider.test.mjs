import {test} from 'node:test';
import assert from 'node:assert/strict';
import {productServerEnvironment} from '../supabase/functions/adigunoscilloscope-accounts/provider-adapter.mjs';
const secret='a'.repeat(72),proof='b'.repeat(72),base='https://fqcbfnktdvqojyezxeis.supabase.co';
const configured=extra=>({providerURL:base,publicKey:'test-public',accountSecret:secret,workerProof:proof,...extra});
test('provider adapters use only fixed product RPC names and never expose server credentials as output',async()=>{
 const calls=[];const env=productServerEnvironment(configured({fetcher:async(url,init)=>{
  calls.push({url,init});assert.equal(init.redirect,'error');assert.equal(init.headers.apikey,'test-public');assert.equal(init.headers.Authorization,undefined);const body=JSON.parse(init.body);assert.equal(body.worker_proof,proof);
  return Response.json(url.endsWith('account_rate_limit')?true:{startedAt:1000,expiresAt:241000,serverNow:1001});
 }}));
 assert.deepEqual(await env.ACCOUNT_LIMITER.limit({key:'guest:edge-global'}),{success:true});
 assert.equal((await env.GUEST_TRIALS.claim('c'.repeat(64))).expiresAt,241000);await env.GUEST_TRIALS.read('c'.repeat(64));
 assert.deepEqual(calls.map(c=>c.url),[base+'/rest/v1/rpc/adigunoscilloscope_account_rate_limit',base+'/rest/v1/rpc/adigunoscilloscope_guest_trial_status',base+'/rest/v1/rpc/adigunoscilloscope_guest_trial_status']);
 assert.equal(JSON.parse(calls[1].init.body).allow_start,true);assert.equal(JSON.parse(calls[2].init.body).allow_start,false);
});
test('another provider or missing server secret is rejected before any request',()=>{
 for(const extra of [{providerURL:'https://vnckoocsookbaqalybje.supabase.co'},{providerURL:'https://another.supabase.co'},{accountSecret:''},{workerProof:'short'},{publicKey:''}])assert.throws(()=>productServerEnvironment(configured(extra)),/CONFIGURATION_REQUIRED/);
});
test('throttle never interprets non-boolean output as success; provider errors cannot become a local lease',async()=>{
 const env=productServerEnvironment(configured({fetcher:async()=>Response.json('true')}));assert.deepEqual(await env.ACCOUNT_LIMITER.limit({key:'guest:edge-global'}),{success:false});
 const down=productServerEnvironment(configured({fetcher:async()=>Response.json({error:'private-provider-detail'},{status:403})}));await assert.rejects(down.GUEST_TRIALS.claim('c'.repeat(64)),/PRODUCT_ACCOUNT_PROVIDER_UNAVAILABLE/);
});
test('one adapter allowlist covers Auth and private RPCs while rejecting foreign routes, missing bearer and injected proof/owner',async()=>{
 let requests=0;const env=productServerEnvironment(configured({fetcher:async()=>{requests++;return Response.json({})}}));
 for(const fn of[()=>env.PRODUCT_PROVIDER.rpc('adigunbible_get_profile',{},'fixture-token'),()=>env.PRODUCT_PROVIDER.rpc('adigunoscilloscope_get_profile',{}),()=>env.PRODUCT_PROVIDER.rpc('adigunoscilloscope_get_project',{project_id:'x',user_id:'foreign'},'fixture-token'),()=>env.PRODUCT_PROVIDER.rpc('adigunoscilloscope_session_info',{worker_proof:proof},'fixture-token'),()=>env.PRODUCT_PROVIDER.auth('/auth/v1/admin/users',{},'fixture-token'),()=>env.PRODUCT_PROVIDER.auth('/auth/v1/otp?redirect_to=https://elsewhere.example',{email:'fixture@example.test',create_user:false}),()=>env.PRODUCT_PROVIDER.auth('/auth/v1/user',undefined,undefined,'GET')])assert.throws(fn,/NOT_ALLOWED/);
 assert.equal(requests,0);
});
