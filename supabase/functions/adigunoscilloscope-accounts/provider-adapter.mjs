// Server-only adapter; no credential is returned in a browser response.
const PROVIDER = 'https://vnckoocsookbaqalybje.supabase.co';
const ALLOWED = new Set(['adigunoscilloscope_guest_trial_status','adigunoscilloscope_account_rate_limit']);
export function productServerEnvironment({providerURL, publicKey, accountSecret, workerProof, fetcher=fetch}) {
  if (providerURL !== PROVIDER || typeof publicKey !== 'string' || !publicKey ||
    !/^[a-f0-9]{72}$/.test(accountSecret || '') || !/^[a-f0-9]{72}$/.test(workerProof || ''))
    throw Error('PRODUCT_ACCOUNT_SERVER_CONFIGURATION_REQUIRED');
  async function rpc(name, data) {
    if (!ALLOWED.has(name)) throw Error('PRODUCT_ACCOUNT_RPC_NOT_ALLOWED');
    const response=await fetcher(PROVIDER+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:publicKey,'Content-Type':'application/json','Content-Profile':'public'},
      body:JSON.stringify({...data,worker_proof:workerProof}),redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('PRODUCT_ACCOUNT_PROVIDER_UNAVAILABLE');
    return response.json();
  }
  return {SUPABASE_URL:PROVIDER,SUPABASE_PUBLISHABLE_KEY:publicKey,ACCOUNT_SECRET:accountSecret,ACCOUNT_RPC_PROOF:workerProof,
    ACCOUNT_LIMITER:{async limit({key}){return {success:(await rpc('adigunoscilloscope_account_rate_limit',{bucket_name:key}))===true};}},
    GUEST_TRIALS:{read:key=>rpc('adigunoscilloscope_guest_trial_status',{installation_key:key,allow_start:false}),
      claim:key=>rpc('adigunoscilloscope_guest_trial_status',{installation_key:key,allow_start:true})}};
}
