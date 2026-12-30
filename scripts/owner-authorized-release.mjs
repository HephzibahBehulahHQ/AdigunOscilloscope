// Exact-source owner-authorized or separately scoped public-metadata release only.
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,relative,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {inspectReleaseGate} from './product-release-gate.mjs';
import {inspectPublicMetadataRelease,publicMetadataRecordPath} from './public-metadata-release.mjs';
export function inspectOwnerAuthorizedRelease(record,gate,{root=process.cwd()}={}){
 const result=inspectReleaseGate(gate,{root});const pending=[...result.pending].sort();let ownerValid=false;
 try{
  if(!Array.isArray(record.files)||!record.files.length||new Set(record.files).size!==record.files.length)throw Error('Missing/duplicate exact-source paths');
  const hash=createHash('sha256');for(const path of record.files){if(typeof path!=='string'||isAbsolute(path)||path.split(/[\\/]/).includes('..'))throw Error('Nonlocal path');const target=realpathSync(resolve(root,path)),rel=relative(realpathSync(root),target);if(isAbsolute(rel)||rel.startsWith('..')||!statSync(target).isFile())throw Error('Nonlocal file');hash.update(path+'\\0');hash.update(readFileSync(target));}
  ownerValid=result.errors.length===0&&record.product==='AdigunOscilloscope'&&gate.product==='AdigunOscilloscope'&&record.authorization==='explicit-owner-approved-preview-release-2026-12-17'&&record.sourceDigest===hash.digest('hex')&&JSON.stringify(pending)===JSON.stringify([...record.acceptedPendingGates].sort());
 }catch{ownerValid=false;}
 let publicMetadataValid=false;
 try{const metadata=JSON.parse(readFileSync(resolve(root,publicMetadataRecordPath),'utf8'));publicMetadataValid=inspectPublicMetadataRelease(metadata,gate,{root}).scopedPublicMetadataAllowed;}catch{publicMetadataValid=false;}
 return {scopedOwnerReleaseAllowed:ownerValid||publicMetadataValid,ownerApprovedSourceAllowed:ownerValid,publicMetadataSourceAuthorized:publicMetadataValid,normalReleaseGatePassed:result.releaseAllowed,pendingEvidenceStillUnverified:pending,scope:publicMetadataValid?'Exact public search and Chrome install metadata only; not account/privacy/hardware/native-speaker certification':'Owner-approved exact reviewed source only; not account/privacy/hardware/native-speaker certification'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{const result=inspectOwnerAuthorizedRelease(JSON.parse(readFileSync('development/owner-authorized-release.json')),JSON.parse(readFileSync('development/release-gate.json')));console.log(JSON.stringify(result,null,2));if(!result.scopedOwnerReleaseAllowed)process.exitCode=1;}catch(error){console.error('Owner release record unavailable: '+error.message);process.exitCode=1;}}
