// Exact authorization for the already-published public search/install assets.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { inspectReleaseGate, requiredGates } from "./product-release-gate.mjs";

export const publicMetadataRecordPath = "development/public-metadata-release.json";
export const publicMetadataSourceFiles = [
  "app-icon-192.png",
  "app-icon-512.png",
  "index.html",
  "manifest.webmanifest",
  "robots.txt",
  "scripts/build.mjs",
  "sitemap.xml"
];
export const publicMetadataEvidencePaths = [
  "development/public-metadata-release.json",
  "scripts/owner-authorized-release.mjs",
  "scripts/public-metadata-release.mjs",
  "tests/public-metadata-release.test.mjs",
].sort();
export const trustedPublicMetadataLineage = Object.freeze({
  product: "AdigunOscilloscope",
  repository: "HephzibahBehulahHQ/AdigunOscilloscope",
  authorization: "owner-requested-public-search-chrome-install-2026-12-30",
  scope: "public-homepage-search-and-chrome-pwa",
  ownerInstruction: "finish all",
  baseCommit: "cd0bff941af8ab48ab4cba9cbabc7c04fdb81ee8",
  sourceHead: "cd0bff941af8ab48ab4cba9cbabc7c04fdb81ee8",
  sourceFiles: publicMetadataSourceFiles,
});
const same=(left,right)=>JSON.stringify([...left].sort())===JSON.stringify([...right].sort());
const git=(root,args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:8*1024*1024}).trim();

export function inspectPublicMetadataRelease(record,gate,{root=process.cwd(),lineage=trustedPublicMetadataLineage}={}){
 const errors=[];const pending=[...inspectReleaseGate(gate,{root}).pending].sort();
 try{
  if(record?.schemaVersion!==1||record.kind!=="oscilloscope-public-metadata-release-2026-12-30")errors.push("Wrong public metadata record kind");
  for(const key of ["product","repository","authorization","scope","ownerInstruction","baseCommit","sourceHead"])if(record?.[key]!==lineage[key])errors.push("Public metadata lineage mismatch: "+key);
  if(gate?.product!==lineage.product)errors.push("Public metadata product does not match canonical gate");
  if(!Array.isArray(record?.sourceFiles)||!same(record.sourceFiles,lineage.sourceFiles))errors.push("Public metadata source file list changed");
  if(!Array.isArray(record?.changedPaths)||!same(record.changedPaths,publicMetadataEvidencePaths))errors.push("Public metadata evidence path list changed");
  const actual=git(root,["diff","--name-only","--no-renames",lineage.baseCommit,"HEAD"]).split("\n").filter(Boolean).sort();
  if(!same(actual,record?.changedPaths??[]))errors.push("Actual changes differ from exact public metadata evidence scope");
  const blobs=record?.sourceBlobs??{};
  if(!same(Object.keys(blobs),lineage.sourceFiles))errors.push("Public metadata blob inventory changed");
  for(const path of lineage.sourceFiles)if(!/^[a-f0-9]{40}$/.test(blobs[path]??"")||git(root,["rev-parse","HEAD:"+path])!==blobs[path])errors.push("Reviewed public metadata changed: "+path);
  if(errors.length===0&&(!same(pending,[...requiredGates].sort())||record?.canonicalReleaseGatePassed!==false||record?.allOriginalRequiredCIStillRequired!==true))errors.push("Product gates must remain pending and unchanged");
 }catch(error){errors.push(error.message);}
 return {product:lineage.product,scopedPublicMetadataAllowed:errors.length===0,canonicalReleaseGatePassed:false,pendingCanonicalGates:pending,errors,limit:"Only the pinned public search and Chrome install assets are authorized; all product, account, privacy and backend gates remain unverified and original CI stays required."};
}
