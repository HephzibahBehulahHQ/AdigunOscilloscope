import {createProductHandler} from './entrypoint.mjs';
Deno.serve(createProductHandler({
 providerURL:Deno.env.get('SUPABASE_URL'),publicKey:Deno.env.get('SUPABASE_ANON_KEY'),
 accountSecret:Deno.env.get('ADIGUNOSCILLOSCOPE_ACCOUNT_SECRET'),workerProof:Deno.env.get('ADIGUNOSCILLOSCOPE_ACCOUNT_RPC_PROOF'),
}));
