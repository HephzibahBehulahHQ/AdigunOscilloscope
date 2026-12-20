import {productServerEnvironment} from '../supabase/functions/adigunoscilloscope-accounts/provider-adapter.mjs';
// Loopback-only Deno acceptance candidate. No real provider, users, emails or credentials.
// deno test --allow-net=127.0.0.1 tests/product-account-deno-transport.test.ts
import core from '../supabase/functions/adigunoscilloscope-accounts/account-core.mjs';
import {createEdgeAccountHandler, PRODUCT_ORIGIN} from '../supabase/functions/adigunoscilloscope-accounts/edge-transport.mjs';
function check(value: unknown, message: string): asserts value {if(!value)throw Error(message);}
Deno.test('actual Deno HTTP preserves exact CORS, opaque lease updates and no browser cookies',async()=>{
 const leases=new Map<string,{startedAt:number;expiresAt:number}>();const now=Date.now();
 const env={...productServerEnvironment({providerURL:'https://fqcbfnktdvqojyezxeis.supabase.co',publicKey:'explicit-fixture-public',accountSecret:'a'.repeat(72),workerProof:'b'.repeat(72),fetcher:()=>{throw Error('No external provider in guest transport fixture')}}),ACCOUNT_LIMITER:{limit:async()=>({success:true})},GUEST_TRIALS:{
  async claim(key:string){if(!leases.has(key))leases.set(key,{startedAt:now,expiresAt:now+240000});return {...leases.get(key),serverNow:now};},
  async read(key:string){return leases.has(key)?{...leases.get(key),serverNow:now}:null;}}};
 const controller=new AbortController();const server=Deno.serve({hostname:'127.0.0.1',port:0,onListen:()=>{},signal:controller.signal},createEdgeAccountHandler({core,env}));
 const endpoint='http://127.0.0.1:'+(server.addr as Deno.NetAddr).port+'/functions/v1/adigunoscilloscope-accounts';
 try{
  const preflight=await fetch(endpoint,{method:'OPTIONS',headers:{Origin:PRODUCT_ORIGIN,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}});
  check(preflight.status===204,'Exact product preflight must pass');check(preflight.headers.get('Access-Control-Allow-Origin')===PRODUCT_ORIGIN,'Exact CORS origin');check(!preflight.headers.has('Access-Control-Allow-Credentials'),'No third-party cookie credential mode');await preflight.body?.cancel();
  const post=async(body:unknown,origin=PRODUCT_ORIGIN)=>{const response=await fetch(endpoint,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});return {response,data:await response.json()};};
  const first=await post({step:'guest',allowStart:true,installationId:'ffb7a09c-afbe-4c09-9bad-40dc2159e8ee'});
  check(first.response.status===200,'Deno getSetCookie/core adaptation must succeed, not503');check(!first.response.headers.has('Set-Cookie'),'No browser Set-Cookie');check(first.data.expiresAt-first.data.startedAt===240000,'Exact immutable deadline');check(typeof first.data.ticketUpdates?.trial==='string','Actual encrypted trial ticket returned');
  const replay=await post({step:'guest',tickets:{trial:first.data.ticketUpdates.trial}});check(replay.data.expiresAt===first.data.expiresAt,'Ticket replay must preserve deadline');check(leases.size===1,'One first-entry ledger record');
  const denied=await post({step:'guest'},'https://adigundrawsheet.hephzibahbehulah.com');check(denied.response.status===403,'Other product Origin denied');check(!denied.response.headers.has('Access-Control-Allow-Origin'),'No CORS grant to other product');
 }finally{controller.abort();await server.finished.catch(()=>{});}
});

import {providerHttpFixture,integratedProductHandler,exerciseEntrypoint} from './fixtures/product-entrypoint-http.mjs';
Deno.test('actual production entrypoint and adapter cover private Auth/RPC routes over loopback HTTP',async()=>{
 const fixture=providerHttpFixture(),providerController=new AbortController(),edgeController=new AbortController();
 const provider=Deno.serve({hostname:'127.0.0.1',port:0,onListen:()=>{},signal:providerController.signal},fixture.handle);
 const providerBase='http://127.0.0.1:'+(provider.addr as Deno.NetAddr).port;
 const edge=Deno.serve({hostname:'127.0.0.1',port:0,onListen:()=>{},signal:edgeController.signal},integratedProductHandler(providerBase));
 try{const report=await exerciseEntrypoint('http://127.0.0.1:'+(edge.addr as Deno.NetAddr).port,fixture);check(report.passed,'All native private routes must pass');console.log(JSON.stringify(report));}
 finally{edgeController.abort();providerController.abort();await Promise.all([edge.finished,provider.finished]);}
});
