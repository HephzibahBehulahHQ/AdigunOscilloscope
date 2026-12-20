import {parseNativeProject,encodeNativeProject} from './native-project.mjs?v=0569ae11bb264684';
// A verified UUID selects exactly one browser database for an entire operation.
export function deviceProjects(ownerId,isCurrent,factory=indexedDB){
 if(typeof ownerId!=='string'||!ownerId)throw Error('product-session-required');
 const databaseName='adigunoscilloscope.projects.user:'+encodeURIComponent(ownerId)+'.v1';
 async function transaction(mode,operation){
  if(!isCurrent())throw Error('stale-request');
  const database=await new Promise((resolve,reject)=>{const open=factory.open(databaseName,1);open.onupgradeneeded=()=>open.result.createObjectStore('projects',{keyPath:'id'});open.onerror=()=>reject(Error('device-storage-unavailable'));open.onsuccess=()=>{if(!isCurrent()){open.result.close();reject(Error('stale-request'))}else resolve(open.result)}});
  try{return await new Promise((resolve,reject)=>{if(!isCurrent()){reject(Error('stale-request'));return}const tx=database.transaction('projects',mode);let value;tx.oncomplete=()=>isCurrent()?resolve(value):reject(Error('stale-request'));tx.onerror=tx.onabort=()=>reject(Error('device-storage-unavailable'));try{operation(tx.objectStore('projects'),result=>{value=result})}catch(error){tx.abort();reject(error)}})}finally{database.close()}
 }
 return{
  async save(project){const checked=parseNativeProject(encodeNativeProject(project));await transaction('readwrite',(store,done)=>{store.put({id:checked.id,name:checked.name,savedAt:Date.now(),document:checked});done(undefined)});return{durable:true}},
  async list(){return transaction('readonly',(store,done)=>{const request=store.getAll();request.onsuccess=()=>done(request.result.map(({id,name,savedAt})=>({id,name,savedAt})).sort((a,b)=>b.savedAt-a.savedAt))})},
  async get(id){const record=await transaction('readonly',(store,done)=>{const request=store.get(id);request.onsuccess=()=>done(request.result??null)});return record?parseNativeProject(JSON.stringify(record.document)):null},
  async delete(id){await transaction('readwrite',(store,done)=>{store.delete(id);done(undefined)})},
 };
}
export async function encodeAvatar(file,browser=window){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2097152)throw Error('avatar-invalid');
 const image=await browser.createImageBitmap(file);try{const scale=Math.min(1,256/Math.max(image.width,image.height)),canvas=browser.document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const context=canvas.getContext('2d');if(!context)throw Error('avatar-invalid');context.drawImage(image,0,0,canvas.width,canvas.height);const encoded=canvas.toDataURL('image/png');if(encoded.length>350000)throw Error('avatar-invalid');return encoded;}finally{image.close()}
}
