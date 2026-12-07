// Deployment candidate only; the product's public page is not wired to this function.
import core from './account-core.mjs';
import {createEdgeAccountHandler} from './edge-transport.mjs';
import {productServerEnvironment} from './provider-adapter.mjs';
const env=productServerEnvironment({providerURL:Deno.env.get('SUPABASE_URL'),publicKey:Deno.env.get('SUPABASE_ANON_KEY'),
  accountSecret:Deno.env.get('ADIGUNOSCILLOSCOPE_ACCOUNT_SECRET'),workerProof:Deno.env.get('ADIGUNOSCILLOSCOPE_ACCOUNT_RPC_PROOF')});
Deno.serve(createEdgeAccountHandler({core,env}));
