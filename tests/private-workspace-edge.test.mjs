import {productServerEnvironment} from '../supabase/functions/adigunoscilloscope-accounts/provider-adapter.mjs';
import{test,mock}from'node:test';import assert from'node:assert/strict';import core from'../supabase/functions/adigunoscilloscope-accounts/account-core.mjs';import{createEdgeAccountHandler,PRODUCT_ORIGIN}from'../supabase/functions/adigunoscilloscope-accounts/edge-transport.mjs';
const endpoint='https://fqcbfnktdvqojyezxeis.supabase.co/functions/v1/adigunoscilloscope-accounts',uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){const users={A:{id:uuid(1),email:'a@example.test',email_confirmed_at:'2026-01-01'},B:{id:uuid(2),email:'b@example.test',email_confirmed_at:'2026-01-01'}};const state={sends:0,rpcs:[],authFailure:0,revocationFailure:false,epochs:{A:uuid(3),B:uuid(4)},revoked:new Set(),projects:new Map(),profiles:new Map()};
 const env={...productServerEnvironment({providerURL:'https://fqcbfnktdvqojyezxeis.supabase.co',publicKey:'fixture-public',accountSecret:'a'.repeat(72),workerProof:'b'.repeat(72),fetcher:(...args)=>globalThis.fetch(...args)}),ACCOUNT_LIMITER:{limit:async()=>({success:true})}};
 const handler=createEdgeAccountHandler({core,env});const post=async body=>{const response=await handler(new Request(endpoint,{method:'POST',headers:{Origin:PRODUCT_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(body)}));return{response,data:await response.json()}};
 const provider=mock.method(globalThis,'fetch',async(url,init)=>{url=new URL(url);assert.equal(url.origin,'https://fqcbfnktdvqojyezxeis.supabase.co');const body=init.body?JSON.parse(init.body):null,token=init.headers.Authorization?.replace('Bearer provider-token-',''),user=users[token];
  if(url.pathname==='/auth/v1/otp'){state.sends++;return Response.json({})}
  if(url.pathname==='/auth/v1/verify'){const who=Object.keys(users).find(k=>users[k].email===body.email);return Response.json({access_token:'provider-token-'+who,refresh_token:'provider-refresh-'+who,user:users[who]})}
  if(url.pathname==='/auth/v1/user'){if(state.authFailure)return Response.json({error:'Controlled provider failure'},{status:state.authFailure,headers:{'Retry-After':'17'}});return user?Response.json(user):Response.json({error:'invalid'},{status:401})}
  const name=url.pathname.split('/').at(-1);state.rpcs.push(name);
  if(['adigunoscilloscope_check_product_password','adigunoscilloscope_verify_product_session','adigunoscilloscope_activate_product_account'].includes(name)){assert.equal(body.worker_proof,env.ACCOUNT_RPC_PROOF);return Response.json(true)}
  assert.ok(user,'Captured provider bearer required');assert.equal(init.redirect,'error');
  if(name==='adigunoscilloscope_session_info'){const serverNow=Date.now();return Response.json(state.revoked.has(token)?null:{userId:user.id,sessionEpoch:state.epochs[token],serverNow,expiresAt:serverNow+3600000});}
  if(name==='adigunoscilloscope_revoke_product_session'){if(state.revocationFailure)return Response.json({code:'provider-unavailable'},{status:503});const already=state.revoked.has(token);state.revoked.add(token);return Response.json(!already)}
  assert.equal(body.worker_proof,env.ACCOUNT_RPC_PROOF);const key=user.id+':'+body.project_id;
  if(name==='adigunoscilloscope_save_project'){const project={id:body.project_id,name:body.project_name,revision:1,document:body.project_document};state.projects.set(key,project);return Response.json(project)}
  if(name==='adigunoscilloscope_list_projects')return Response.json([...state.projects].filter(([key])=>key.startsWith(user.id+':')).map(([,value])=>value));
  if(name==='adigunoscilloscope_get_project')return Response.json(state.projects.get(key)??null);
  if(name==='adigunoscilloscope_delete_project')return Response.json(state.projects.delete(key));
  if(name==='adigunoscilloscope_save_profile'){const profile={displayName:body.display_name,bio:body.biography,avatarPng:body.avatar_png};state.profiles.set(user.id,profile);return Response.json(profile)}
  if(name==='adigunoscilloscope_get_profile')return Response.json(state.profiles.get(user.id)??{displayName:'',bio:'',avatarPng:null});
  assert.fail('Unexpected provider operation');
 });
 async function login(who,mode='sign-in'){const begin=await post({step:'begin',mode,email:users[who].email,password:'Fixture-only-password'});assert.equal(begin.data.step,'verify');return post({step:'verify',code:'123456',tickets:{challenge:begin.data.ticketUpdates.challenge}})}
 const postAs=(who,body)=>post({...body,expectedOwnerId:users[who].id,expectedSessionEpoch:state.epochs[who]});
 return{state,post,postAs,login,close:()=>provider.mock.restore()};}
test('registration does not unlock; separate fresh sign-in yields only opaque verified provider-bound authority',async()=>{const f=fixture();try{const registration=await f.login('A','register');assert.equal(registration.data.step,'registered');assert.equal(registration.data.ticketUpdates.session,undefined);const signed=await f.login('A');assert.equal(f.state.sends,2);assert.equal(signed.data.user.id,uuid(1));assert.equal(signed.data.sessionEpoch,uuid(3));assert.ok(signed.data.remainingMs<=3600000);for(const secret of['provider-token-A','provider-refresh-A','b'.repeat(72)])assert.equal(JSON.stringify(signed.data).includes(secret),false);}finally{f.close()}});
test('private proxy captures owner authority, isolates two users and revokes only the captured product session',async()=>{
 const f=fixture();try{
  const a=await f.login('A'),b=await f.login('B'),at={session:a.data.ticketUpdates.session},bt={session:b.data.ticketUpdates.session};
  const project={product:'AdigunOscilloscope',schemaVersion:1,id:uuid(8),name:'A private capture',settings:{},record:{samples:Array(8).fill(0)}};
  assert.equal((await f.postAs('A',{step:'save-project',project,tickets:at})).data.result.name,'A private capture');
  assert.deepEqual((await f.postAs('B',{step:'list-projects',tickets:bt})).data.result,[]);
  assert.equal((await f.postAs('B',{step:'get-project',projectId:project.id,tickets:bt})).data.result,null);
  assert.equal((await f.postAs('B',{step:'delete-project',projectId:project.id,expectedRevision:1,tickets:bt})).data.result,false);
  await f.postAs('B',{step:'save-project',project:{...project,name:'B own same ID'},tickets:bt});
  assert.equal((await f.postAs('A',{step:'get-project',projectId:project.id,tickets:at})).data.result.name,'A private capture');
  await f.postAs('A',{step:'save-profile',profile:{displayName:'A profile',bio:'Private',avatarPng:null},tickets:at});
  assert.equal((await f.postAs('B',{step:'get-profile',tickets:bt})).data.result.displayName,'');
  const out=await f.post({step:'sign-out',tickets:at});assert.equal(out.data.remoteConfirmed,true);assert.equal(out.data.ticketUpdates.session,null);
  assert.equal((await f.post({step:'session',tickets:at})).response.status,401);
  assert.equal((await f.postAs('B',{step:'list-projects',tickets:bt})).data.result.length,1);
  assert.equal((await f.postAs('B',{step:'list-projects',userId:uuid(1),tickets:bt})).response.status,400);
 }finally{f.close()}
});
test('changed provider epoch fails closed; transient outages preserve the opaque ticket and actual rate metadata',async()=>{const f=fixture();try{const a=await f.login('A'),tickets={session:a.data.ticketUpdates.session};f.state.authFailure=503;const down=await f.post({step:'session',tickets});assert.equal(down.response.status,503);assert.equal(down.data.ticketUpdates.session,undefined);f.state.authFailure=429;const rate=await f.post({step:'session',tickets});assert.equal(rate.response.status,429);assert.equal(rate.response.headers.get('Retry-After'),'17');assert.equal(rate.data.ticketUpdates.session,undefined);f.state.authFailure=0;assert.equal((await f.post({step:'session',tickets})).data.user.id,uuid(1));f.state.epochs.A=uuid(9);const changed=await f.post({step:'list-projects',tickets});assert.equal(changed.response.status,401);assert.equal(changed.data.ticketUpdates.session,null);}finally{f.close()}});
test('failed remote revocation still clears the local opaque ticket and truthfully reports unconfirmed remote sign-out',async()=>{const f=fixture();try{const a=await f.login('A');f.state.revocationFailure=true;const out=await f.post({step:'sign-out',tickets:{session:a.data.ticketUpdates.session}});assert.equal(out.response.status,503);assert.equal(out.data.error,'remote-sign-out-unconfirmed');assert.equal(out.data.ticketUpdates.session,null);}finally{f.close()}});

test('every private operation refuses absent/wrong expected owner and same owner from an older native login epoch',async()=>{const f=fixture();try{const a=await f.login('A'),tickets={session:a.data.ticketUpdates.session};for(const step of['save-project','list-projects','get-project','delete-project','get-profile','save-profile']){const before=f.state.rpcs.length;const missing=await f.post({step,tickets});assert.equal(missing.response.status,409);assert.equal(missing.data.error,'workspace-authority-changed');assert.equal(f.state.rpcs.slice(before).some(name=>name.endsWith('_'+step.replaceAll('-','_'))),false);const wrong=await f.post({step,tickets,expectedOwnerId:uuid(2),expectedSessionEpoch:uuid(3)});assert.equal(wrong.response.status,409);}const previous=f.state.epochs.A;f.state.epochs.A=uuid(20);const newer=await f.login('A');const oldCaller=await f.post({step:'list-projects',tickets:{session:newer.data.ticketUpdates.session},expectedOwnerId:uuid(1),expectedSessionEpoch:previous});assert.equal(oldCaller.response.status,409);const current=await f.postAs('A',{step:'list-projects',tickets:{session:newer.data.ticketUpdates.session}});assert.equal(current.response.status,200);}finally{f.close()}});
