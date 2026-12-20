// Product-local opaque-ticket client. Provider credentials never enter this module.
export const accountEndpoint='https://fqcbfnktdvqojyezxeis.supabase.co/functions/v1/adigunoscilloscope-accounts';
export const authRecordKey='adigunoscilloscope.account.v1',authDenialPrefix='adigunoscilloscope.account-denial.v1.',trialTicketKey='adigunoscilloscope.trial.v1';
export const challengeRecordKey='adigunoscilloscope.challenge.v1';
const opaque=value=>typeof value==='string'&&/^[0-9a-f]{24}\.(?:[0-9a-f]{2}){17,8192}$/.test(value);
const identity=value=>value&&typeof value.user?.id==='string'&&value.user.id.length>0&&typeof value.user.email==='string'&&typeof value.sessionEpoch==='string'&&value.sessionEpoch.length>0&&Number.isSafeInteger(value.expiresAt)&&Number.isSafeInteger(value.serverNow)&&value.expiresAt>value.serverNow&&value.remainingMs===value.expiresAt-value.serverNow;
export class ProductAccountClient{
 constructor({storage=localStorage,challengeStorage=null,fetcher=(input,init)=>globalThis.fetch(input,init),installationId,endpoint=accountEndpoint,withLock=browserAccountLock,isVisible=()=>typeof document==='undefined'||document.visibilityState==='visible',now=()=>performance.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),onChange=()=>{},onInvalidate=()=>{}}={}){
  this.storage=storage;this.challengeStorage=challengeStorage;this.fetcher=fetcher;this.installationId=installationId;this.endpoint=endpoint;this.withLock=withLock;this.isVisible=isVisible;this.now=now;this.schedule=schedule;this.cancelTimer=cancel;this.onChange=onChange;this.onInvalidate=onInvalidate;this.state={status:'checking',user:null};this.generation=0;this.challenge=null;this.timer=null;this.closed=false;this.deadline=0;this.requests=new Set();this.deniedNonces=new Set();this.guestNonce=crypto.randomUUID();this.interactiveVersion=0;
  try{const saved=JSON.parse(challengeStorage?.getItem(challengeRecordKey)??'null');if(saved&&opaque(saved.ticket)&&['sign-in','register','reset-password'].includes(saved.mode)&&saved.authority===this.read(authRecordKey)){this.challenge=saved.ticket;this.challengeMode=saved.mode;}}catch{}
 }
 read(key){try{return this.storage.getItem(key)}catch{return null}}
 write(key,value){try{this.storage.setItem(key,value);return this.read(key)===value}catch{return false}}
 authRecord(raw=this.read(authRecordKey)){try{const record=JSON.parse(raw);return record&&typeof record.ownerId==='string'&&typeof record.sessionEpoch==='string'&&typeof record.nonce==='string'&&opaque(record.ticket)?{...record,raw}:null}catch{return null}}
 markerKey(record){return authDenialPrefix+record.nonce}
 markerAllowed(record){return this.read(this.markerKey(record))==='1'}
 // A probe must never emit the permanent logout marker to another tab.
 probeMarker(record){return this.write(this.markerKey(record),'2')&&this.write(this.markerKey(record),'1')}
 capture({allowExpired=false}={}){const generation=this.generation,raw=this.read(authRecordKey),record=this.authRecord(raw);return()=>!this.closed&&generation===this.generation&&(allowExpired||this.now()<this.deadline)&&this.read(authRecordKey)===raw&&(this.state.status!=='member'||record&&this.markerAllowed(record));}
 invalidate(status='locked',reason='authority-changed'){
  const previous=this.state;this.generation++;this.cancelTimer(this.timer);this.timer=null;for(const controller of this.requests)controller.abort();this.requests.clear();this.deadline=0;this.state={status,user:null,reason};this.onInvalidate(previous,reason);this.onChange(this.state);
 }
 activate(data,started,status,raw=null){
  const duration=data.expiresAt-data.serverNow,remaining=duration-(this.now()-started);if(!Number.isFinite(remaining)||remaining<=0)throw Error('expired-authority');
  this.invalidate('checking','verified-transition');this.deadline=started+duration;this.state={status,user:status==='member'?data.user:null,sessionEpoch:data.sessionEpoch??null,expiresAt:data.expiresAt,raw};
  const generation=this.generation;this.timer=this.schedule(()=>{if(generation===this.generation)this.invalidate('locked','expired')},remaining);this.onChange(this.state);
 }
 async transport(body,tickets={},signal){
  const response=await this.fetcher(this.endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,tickets}),signal});
  const data=await response.json().catch(()=>null);if(!data||typeof data!=='object')throw Error('account-unavailable');
  if(!response.ok){const error=new Error(typeof data.error==='string'?data.error:'account-unavailable');error.status=response.status;const retry=response.headers.get('Retry-After');if(retry)error.retryAfter=retry;error.ticketUpdates=data.ticketUpdates;throw error;}
  return data;
 }
 async request(body,tickets){const controller=new AbortController();this.requests.add(controller);const timeout=this.schedule(()=>controller.abort(),15000);try{return await this.transport(body,tickets,controller.signal)}finally{this.cancelTimer(timeout);this.requests.delete(controller)}}
 async restore(){
  const raw=this.read(authRecordKey),record=this.authRecord(raw),version=++this.interactiveVersion;this.invalidate('checking','restore');
  if(!record){if(raw!==null){this.invalidate('locked','signed-out');return this.state}return this.startGuest(version)}
  if(this.deniedNonces.has(record.nonce)||!this.markerAllowed(record)){this.invalidate('locked','signed-out');return this.state}
  if(!this.probeMarker(record)){this.invalidate('locked','storage-unavailable');return this.state}
  const started=this.now();try{const data=await this.request({step:'session'},{session:record.ticket});if(this.closed||version!==this.interactiveVersion||this.read(authRecordKey)!==raw||!this.markerAllowed(record)||!this.isVisible())return this.state;
   if(!identity(data)||data.user.id!==record.ownerId||data.sessionEpoch!==record.sessionEpoch)throw Error('product-session-required');
   this.activate(data,started,'member',raw);return this.state;
  }catch(error){if(version!==this.interactiveVersion||this.closed)return this.state;if(error.status===401)this.write(this.markerKey(record),'0');this.invalidate('locked',error.message);throw error;}
 }
 async startGuest(version=this.interactiveVersion){
  if(typeof this.installationId!=='function'){this.invalidate('locked','guest-storage-unavailable');return this.state}
  let id;try{id=await this.installationId()}catch(error){if(version===this.interactiveVersion&&!this.closed)this.invalidate('locked','guest-storage-unavailable');throw error}if(version!==this.interactiveVersion||this.closed)return this.state;
  if(typeof id!=='string')throw Error('guest-storage-unavailable');const stored=this.read(trialTicketKey),tickets=opaque(stored)?{trial:stored}:{};const started=this.now();
  try{const data=await this.request({step:'guest',allowStart:true,installationId:id},tickets);if(version!==this.interactiveVersion||this.closed)return this.state;
   if(data.step!=='guest'||!Number.isSafeInteger(data.remainingMs)||data.remainingMs<0||data.remainingMs>240000||!Number.isSafeInteger(data.startedAt)||!Number.isSafeInteger(data.expiresAt)||!Number.isSafeInteger(data.serverNow)||data.expiresAt-data.startedAt!==240000||data.serverNow<data.startedAt||data.remainingMs!==Math.max(0,data.expiresAt-data.serverNow))throw Error('invalid-guest-authority');
   if(opaque(data.ticketUpdates?.trial))this.write(trialTicketKey,data.ticketUpdates.trial);
   if(data.remainingMs===0){this.invalidate('locked','guest-expired');return this.state}
   this.activate({...data,expiresAt:data.expiresAt,serverNow:data.serverNow},started,'guest');return this.state;
  }catch(error){if(version===this.interactiveVersion&&!this.closed)this.invalidate('locked',error.message);throw error;}
 }
 clearChallenge(){this.challenge=null;this.challengeMode=null;try{this.challengeStorage?.removeItem(challengeRecordKey)}catch{}}
 cancelChallenge({keep=false}={}){this.interactiveVersion++;if(!keep)this.clearChallenge();for(const controller of this.requests)controller.abort();this.requests.clear();}
 async begin(mode,email,password){this.cancelChallenge();const version=this.interactiveVersion;const data=await this.request({step:'begin',mode,email,password},{});if(version!==this.interactiveVersion||this.closed)throw Error('stale-request');if(data.step!=='verify'||!opaque(data.ticketUpdates?.challenge))throw Error('invalid-challenge');this.challenge=data.ticketUpdates.challenge;this.challengeMode=mode;try{this.challengeStorage?.setItem(challengeRecordKey,JSON.stringify({ticket:this.challenge,mode,authority:this.read(authRecordKey)}))}catch{}return data;}
 async verify(code){if(!this.challenge)throw Error('email-code-request-required');const version=this.interactiveVersion,expectedRaw=this.read(authRecordKey),challenge=this.challenge,started=this.now(),data=await this.request({step:'verify',code},{challenge});if(version!==this.interactiveVersion||this.closed)throw Error('stale-request');
  this.clearChallenge();if(['registered','password-reset'].includes(data.step))return data;
  if(data.step!=='signed-in'||!identity(data)||!opaque(data.ticketUpdates?.session))throw Error('invalid-session-authority');
  const metadata={ownerId:data.user.id,sessionEpoch:data.sessionEpoch,nonce:crypto.randomUUID(),ticket:data.ticketUpdates.session},record=JSON.stringify(metadata);
  try{await this.withLock(()=>{if(version!==this.interactiveVersion||this.read(authRecordKey)!==expectedRaw)throw Error('stale-request');if(!this.write(this.markerKey(metadata),'1')||!this.probeMarker(metadata)||!this.write(authRecordKey,record))throw Error('storage-unavailable')});if(version!==this.interactiveVersion||this.read(authRecordKey)!==record)throw Error('stale-request');if(!this.isVisible()){this.invalidate('checking','background');return data}this.activate(data,started,'member',record)}catch(error){this.write(this.markerKey(metadata),'0');await this.transport({step:'sign-out'},{session:data.ticketUpdates.session}).catch(()=>{});throw error}return data;
 }
 privateContext(){if(this.state.status!=='member')throw Error('product-session-required');return Object.freeze({ownerId:this.state.user.id,sessionEpoch:this.state.sessionEpoch,isCurrent:this.capture()})}
 async privateRequest(step,fields={},context){const record=this.authRecord(),valid=()=>context?.isCurrent?.()===true&&context.ownerId===this.state.user?.id&&context.sessionEpoch===this.state.sessionEpoch;if(this.state.status!=='member'||!record||record.ownerId!==this.state.user?.id||record.sessionEpoch!==this.state.sessionEpoch||!valid())throw Error('product-session-required');
  try{const data=await this.request({...fields,step,expectedOwnerId:context.ownerId,expectedSessionEpoch:context.sessionEpoch},{session:record.ticket});if(!valid())throw Error('stale-request');if(data.step!==step||!Object.hasOwn(data,'result'))throw Error('invalid-workspace-response');return data.result;
  }catch(error){if(valid()&&error.status===401){this.write(this.markerKey(record),'0');this.invalidate('locked','product-session-required')}throw error;}
 }
 async signOut(){const record=this.authRecord(this.state.raw??this.read(authRecordKey));this.interactiveVersion++;this.clearChallenge();if(record)this.deniedNonces.add(record.nonce);const durable=record?this.write(this.markerKey(record),'0'):true;this.invalidate('locked',durable?'signed-out':'local-denial-unconfirmed');if(!record)return{step:'signed-out',remoteConfirmed:false,durable};const data=await this.transport({step:'sign-out'},{session:record.ticket});return{...data,durable};}
 denyNonce(nonce){const record=this.authRecord(this.state.raw??this.read(authRecordKey));if(record?.nonce!==nonce)return false;this.deniedNonces.add(nonce);this.cancelChallenge();this.invalidate('locked','signed-out');return true}
 suspend(){if(this.state.status==='member'||this.state.status==='checking'&&this.authRecord()){this.interactiveVersion++;this.invalidate('checking','background');return true}return false}
 peerChanged(){this.cancelChallenge();return this.restore()}
 dispose(){this.closed=true;this.cancelChallenge();this.cancelTimer(this.timer);this.requests.forEach(c=>c.abort());this.requests.clear();}
}

// One atomic, persistent browser installation identifier. Never fall back to a fresh
// random trial identity when IndexedDB is disabled or fails.
export function browserInstallationId(factory=indexedDB){return new Promise((resolve,reject)=>{const open=factory.open('adigunoscilloscope.installation.v1',1);open.onupgradeneeded=()=>open.result.createObjectStore('installation');open.onerror=()=>reject(Error('guest-storage-unavailable'));open.onsuccess=()=>{const db=open.result,transaction=db.transaction('installation','readwrite'),store=transaction.objectStore('installation');let id;const read=store.get('id');read.onsuccess=()=>{id=read.result;if(typeof id!=='string'){id=crypto.randomUUID();store.put(id,'id')}};transaction.oncomplete=()=>{db.close();typeof id==='string'?resolve(id):reject(Error('guest-storage-unavailable'))};transaction.onerror=transaction.onabort=()=>{db.close();reject(Error('guest-storage-unavailable'))}}})}

// Native Web Locks, or a readwrite IndexedDB transaction, serialize the CAS check
// and pointer publication across normal tabs. No provider credential enters the lock.
export async function browserAccountLock(task){
 if(typeof navigator!=='undefined'&&typeof navigator.locks?.request==='function')return navigator.locks.request('adigunoscilloscope.account-transition',task);
 return new Promise((resolve,reject)=>{let open;try{open=indexedDB.open('adigunoscilloscope.installation.v1',1)}catch{reject(Error('storage-unavailable'));return}open.onupgradeneeded=()=>open.result.createObjectStore('installation');open.onerror=()=>reject(Error('storage-unavailable'));open.onsuccess=()=>{const db=open.result;let tx,value;try{tx=db.transaction('installation','readwrite');const read=tx.objectStore('installation').get('account-transition-lock');read.onsuccess=()=>{try{value=task()}catch(error){tx.abort();reject(error)}};tx.oncomplete=()=>{db.close();resolve(value)};tx.onerror=tx.onabort=()=>{db.close();reject(Error('storage-unavailable'))}}catch(error){db.close();reject(error)}}});
}
