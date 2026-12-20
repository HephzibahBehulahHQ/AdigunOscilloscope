// Server-only, product-pinned Auth/RPC boundary. No provider credential is returned.
import {PRODUCT_ORIGIN} from './edge-transport.mjs';
const PROVIDER='https://fqcbfnktdvqojyezxeis.supabase.co';
const RPC=Object.freeze({
 adigunoscilloscope_guest_trial_status:{args:['installation_key','allow_start'],proof:true},
 adigunoscilloscope_account_rate_limit:{args:['bucket_name'],proof:true},
 adigunoscilloscope_check_product_password:{args:['email_address','password_proof'],proof:true},
 adigunoscilloscope_activate_product_account:{args:['email_address','password_proof'],proof:true,bearer:true},
 adigunoscilloscope_verify_product_session:{args:['email_address','password_proof'],proof:true,bearer:true},
 adigunoscilloscope_reset_product_password:{args:['email_address','password_proof'],proof:true,bearer:true},
 adigunoscilloscope_session_info:{args:[],bearer:true},
 adigunoscilloscope_revoke_product_session:{args:[],bearer:true},
 adigunoscilloscope_save_project:{args:['project_id','project_name','project_document','expected_revision'],proof:true,bearer:true},
 adigunoscilloscope_list_projects:{args:['page_offset','page_size'],proof:true,bearer:true},
 adigunoscilloscope_get_project:{args:['project_id'],proof:true,bearer:true},
 adigunoscilloscope_delete_project:{args:['project_id','expected_revision'],proof:true,bearer:true},
 adigunoscilloscope_get_profile:{args:[],proof:true,bearer:true},
 adigunoscilloscope_save_profile:{args:['display_name','biography','avatar_png'],proof:true,bearer:true},
});
function object(value){return value&&typeof value==='object'&&!Array.isArray(value)}
export function productServerEnvironment({providerURL,publicKey,accountSecret,workerProof,fetcher=fetch}){
 if(providerURL!==PROVIDER||typeof publicKey!=='string'||!publicKey||! /^[a-f0-9]{72}$/.test(accountSecret||'')||! /^[a-f0-9]{72}$/.test(workerProof||''))throw Error('PRODUCT_ACCOUNT_SERVER_CONFIGURATION_REQUIRED');
 const send=(path,{method='POST',data,token,profile=false}={})=>fetcher(PROVIDER+path,{method,headers:{apikey:publicKey,...(method==='POST'?{'Content-Type':'application/json'}:{}),...(profile?{'Content-Profile':'public'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(method==='POST'?{body:JSON.stringify(data)}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});
 const api={
  auth(path,data,token,method='POST'){
   const url=new URL(path,PROVIDER),keys=object(data)?Object.keys(data):[];
   if(url.origin!==PROVIDER||url.hash)throw Error('PRODUCT_AUTH_OPERATION_NOT_ALLOWED');
   if(url.pathname==='/auth/v1/otp'){
    if(method!=='POST'||!object(data)||keys.some(k=>!['email','create_user'].includes(k))||url.searchParams.get('redirect_to')!==PRODUCT_ORIGIN||[...url.searchParams.keys()].some(k=>k!=='redirect_to'))throw Error('PRODUCT_AUTH_OPERATION_NOT_ALLOWED');
   }else if(url.pathname==='/auth/v1/verify'){
    if(method!=='POST'||url.search||!object(data)||keys.some(k=>!['email','token','type'].includes(k))||data.type!=='email')throw Error('PRODUCT_AUTH_OPERATION_NOT_ALLOWED');
   }else if(url.pathname==='/auth/v1/user'){
    if(method!=='GET'||url.search||data!==undefined||typeof token!=='string'||!token)throw Error('PRODUCT_AUTH_OPERATION_NOT_ALLOWED');
   }else throw Error('PRODUCT_AUTH_OPERATION_NOT_ALLOWED');
   return send(url.pathname+url.search,{method,data,token});
  },
  rpc(name,data={},token){
   const operation=RPC[name];if(!operation||!object(data)||Object.keys(data).some(key=>!operation.args.includes(key))||operation.bearer&&(typeof token!=='string'||!token))throw Error('PRODUCT_ACCOUNT_RPC_NOT_ALLOWED');
   return send('/rest/v1/rpc/'+name,{data:{...data,...(operation.proof?{worker_proof:workerProof}:{})},token,profile:true});
  },
 };
 async function value(name,data){const response=await api.rpc(name,data);if(!response.ok)throw Error('PRODUCT_ACCOUNT_PROVIDER_UNAVAILABLE');return response.json()}
 return{SUPABASE_URL:PROVIDER,SUPABASE_PUBLISHABLE_KEY:publicKey,ACCOUNT_SECRET:accountSecret,ACCOUNT_RPC_PROOF:workerProof,PRODUCT_PROVIDER:api,
  ACCOUNT_LIMITER:{async limit({key}){return{success:(await value('adigunoscilloscope_account_rate_limit',{bucket_name:key}))===true}}},
  GUEST_TRIALS:{read:key=>value('adigunoscilloscope_guest_trial_status',{installation_key:key,allow_start:false}),claim:key=>value('adigunoscilloscope_guest_trial_status',{installation_key:key,allow_start:true})}};
}
