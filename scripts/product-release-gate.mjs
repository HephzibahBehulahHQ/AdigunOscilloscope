import {readFileSync,realpathSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
export const requiredGates=['cinematic-clean','educational-product-truth','native-learning','functional-controls','native-studio-data','four-languages-themes','standalone-files-build','backend-ownership','privacy-auth','licensed-media','responsive-accessibility-motion','free-services','interactive-owner-review'];
export function inspectReleaseGate(data,{root=process.cwd(),release=false}={}){
 const errors=[],pending=[];if(data?.schemaVersion!==1||typeof data?.product!=='string'||!data.product.trim())errors.push('Product identity/schema missing.');
 const gates=Array.isArray(data?.gates)?data.gates:[];const ids=new Set();
 for(const gate of gates){
  if(ids.has(gate.id))errors.push(`Duplicate gate: ${gate.id}`);ids.add(gate.id);
  if(!requiredGates.includes(gate.id))errors.push(`Unknown gate: ${gate.id}`);
  if(!['passed','pending','blocked'].includes(gate.status))errors.push(`Invalid status: ${gate.id}`);
  if(!['automated','manual','mixed'].includes(gate.verification))errors.push(`Verification kind missing: ${gate.id}`);
  if(typeof gate.note!=='string'||!gate.note.trim())errors.push(`Scope/limit note missing: ${gate.id}`);
  if(gate.status!=='passed'){pending.push(gate.id);continue;}
  if(!/^\d{4}-\d{2}-\d{2}/.test(gate.verifiedAt||''))errors.push(`Verification date missing: ${gate.id}`);
  if(gate.verification!=='automated'&&!(typeof gate.reviewer==='string'&&gate.reviewer.trim()))errors.push(`Manual reviewer missing: ${gate.id}`);
  if(gate.verification!=='manual'&&!(typeof gate.command==='string'&&gate.command.trim()))errors.push(`Automated check command missing: ${gate.id}`);
  if(!Array.isArray(gate.evidence)||!gate.evidence.length)errors.push(`Evidence missing: ${gate.id}`);
  for(const path of gate.evidence||[]){
   if(typeof path!=='string'||isAbsolute(path)||path.split(/[\\/]/).includes('..')){errors.push(`Evidence must be a product-local path: ${gate.id}`);continue;}
   try{const target=realpathSync(resolve(root,path));const rel=relative(realpathSync(root),target);if(rel.startsWith('..')||isAbsolute(rel)||!statSync(target).isFile())throw Error();}catch{errors.push(`Evidence unavailable inside this product: ${gate.id} (${path})`);}
  }
 }
 for(const id of requiredGates)if(!ids.has(id))errors.push(`Required gate missing: ${id}`);
 if(release&&pending.length)errors.push(`Release blocked; evidence pending/blocked: ${pending.join(', ')}`);
 return{product:data?.product,releaseAllowed:errors.length===0&&pending.length===0,errors,pending,limit:'This validates local evidence records and mandatory statuses; it does not automate subjective design review, prove live backend isolation, or replace human verification.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{const manifest=process.argv.find(x=>x.startsWith('--manifest='))?.slice(11)||'development/release-gate.json';const result=inspectReleaseGate(JSON.parse(readFileSync(manifest,'utf8')),{release:process.argv.includes('--release')});console.log(JSON.stringify(result,null,2));if(result.errors.length)process.exitCode=1;}catch(error){console.error(`Release gate unavailable: ${error.message}`);process.exitCode=1;}
}
