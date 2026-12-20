// Product-local account source authorization. Inactive drafts never authorize release.
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,relative,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {inspectReleaseGate} from './product-release-gate.mjs';
export const product="AdigunOscilloscope",scope="oscilloscope-native-account-source-v1",receiptPath='development/account-source-authorization.json',gatePath="development/release-gate.json";
export function sourceInventory(root=process.cwd()) {return execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(path=>path&&path!==receiptPath).sort();}
export function inventoryDigest(files,root=process.cwd()) {const hash=createHash('sha256');for(const path of files){if(typeof path!=='string'||isAbsolute(path)||path.split(/[\\/]/).includes('..'))throw Error('Nonlocal source path');const target=realpathSync(resolve(root,path)),rel=relative(realpathSync(root),target);if(isAbsolute(rel)||rel.startsWith('..')||!statSync(target).isFile())throw Error('Nonlocal source file');hash.update(path+'\0');hash.update(readFileSync(target));}return hash.digest('hex');}
export function inspectAccountSourceAuthorization(record,gate,{root=process.cwd()}={}) {
 const canonical=inspectReleaseGate(gate,{root}),errors=[...canonical.errors],pending=[...canonical.pending].sort();
 try {
  if(record?.schemaVersion!==1||record.product!==product||gate.product!==product||record.scope!==scope)throw Error('Wrong product, scope or schema');
  if(record.status!=='approved'||record.privateFeaturesEnabled!==false)throw Error('Inactive account source authorization or private features not disabled');
  if(!/privateWorkspaceEnabled\s*=\s*false\s*;/.test(readFileSync(resolve(root,'src/account-config.mjs'),'utf8')))throw Error('Production private feature flag is not disabled');
  const files=sourceInventory(root);
  if(!Array.isArray(record.files)||JSON.stringify(record.files)!==JSON.stringify(files))throw Error('Full tracked source inventory differs');
  if(record.sourceDigest!==inventoryDigest(files,root))throw Error('Exact source digest differs');
  if(!/^[a-f0-9]{40}$/.test(record.reviewedCommit||''))throw Error('Reviewed source commit missing');
  execFileSync('git',['merge-base','--is-ancestor',record.reviewedCommit,'HEAD'],{cwd:root,stdio:'pipe'});
  const changed=execFileSync('git',['diff','--name-only',record.reviewedCommit,'HEAD','--','.',':(exclude)'+receiptPath],{cwd:root,encoding:'utf8'}).trim();
  if(changed)throw Error('Source changed after reviewed commit');
  const reviewed=execFileSync('git',['ls-tree','-r','--name-only',record.reviewedCommit],{cwd:root,encoding:'utf8'}).split('\n').filter(path=>path&&path!==receiptPath).sort();
  if(JSON.stringify(reviewed)!==JSON.stringify(files))throw Error('Reviewed commit inventory differs');
  const reviewedHash=createHash('sha256');for(const path of files){reviewedHash.update(path+'\0');reviewedHash.update(execFileSync('git',['show',record.reviewedCommit+':'+path],{cwd:root,maxBuffer:64*1024*1024}));}if(reviewedHash.digest('hex')!==record.sourceDigest)throw Error('Reviewed commit bytes do not match source digest');
  if(!Array.isArray(record.acceptedPendingGates)||JSON.stringify(record.acceptedPendingGates)!==JSON.stringify(pending))throw Error('Pending canonical gates differ');
  const decision=record.rootDecision;
  if(decision?.authority!=='/root'||decision.decision!=='approved'||decision.product!==product||decision.scope!==scope||decision.reviewedCommit!==record.reviewedCommit||decision.sourceDigest!==record.sourceDigest||typeof decision.reference!=='string'||!decision.reference.trim()||!/^\d{4}-\d{2}-\d{2}T/.test(decision.decidedAt||''))throw Error('Actual matching root decision missing');
 } catch(error) { errors.push(error.message); }
 return {product,scope,accountSourceReleaseAllowed:errors.length===0,canonicalReleaseGatePassed:canonical.releaseAllowed,privateFeaturesEnabled:false,pendingEvidenceStillUnverified:pending,errors,limit:'Source authorization only; no real-mailbox, hosted privacy or OS-folder certification. Root must record its actual exact-source decision.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{const result=inspectAccountSourceAuthorization(JSON.parse(readFileSync(receiptPath)),JSON.parse(readFileSync(gatePath)));console.log(JSON.stringify(result,null,2));if(!process.argv.includes('--report')&&!result.accountSourceReleaseAllowed)process.exitCode=1;}catch(error){console.error(error.message);process.exitCode=1;}}
