// Product-local opaque-ticket client. Provider credentials never enter this module.
export const accountEndpoint='https://fqcbfnktdvqojyezxeis.supabase.co/functions/v1/adigunoscilloscope-accounts';
export const authRecordKey='adigunoscilloscope.account.v1',trialTicketKey='adigunoscilloscope.trial.v1';
const opaque=value=>typeof value==='string'&&/^[0-9a-f]{24}\.(?:[0-9a-f]{2}){17,8192}$/.test(value);
const identity=value=>value&&typeof value.user?.id==='string'&&value.user.id.length>0&&typeof value.user.email==='string'&&typeof value.sessionEpoch==='string'&&value.sessionEpoch.length>0&&Number.isSafeInteger(value.expiresAt)&&Number.isSafeInteger(value.serverNow)&&value.expiresAt>value.serverNow&&value.remainingMs===value.expiresAt-value.serverNow;
export class ProductAccountClient{
 constructor({storage=localStorage,fetcher=fetch,installationId,endpoint=accountEndpoint,isVisible=()=>typeof document==='undefined'||document.visibilityState==='visible',now=()=>performance.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),onChange=()=>{},onInvalidate=()=>{}}={}){
  this.storage=storage;this.fetcher=fetcher;this.installationId=installationId;this.endpoint=endpoint;this.isVisible=isVisible;this.now=now;this.schedule=schedule;this.cancelTimer=cancel;this.onChange=onChange;this.onInvalidate=onInvalidate;this.state={status:'checking',user:null};this.generation=0;this.challenge=null;this.timer=null;this.closed=false;this.deadline=0;this.requests=new Set();this.guestNonce=crypto.randomUUID();this.interactiveVersion=0;
 }
 read(key){try{return this.storage.getItem(key)}catch{return null}}
 write(key,value){try{this.storage.setItem(key,value);return this.read(key)===value}catch{return false}}
 authRecord(raw=this.read(authRecordKey)){try{const record=JSON.parse(raw);return record&&typeof record.ownerId==='string'&&typeof record.sessionEpoch==='string'&&typeof record.nonce==='string'&&opaque(record.ticket)?{...record,raw}:null}catch{return null}}
 capture({allowExpired=false}={}){const generation=this.generation,record=this.read(authRecordKey);return()=>!this.closed&&generation===this.generation&&(allowExpired||this.now()<this.deadline)&&this.read(authRecordKey)===record;}
 invalidate(status='locked',reason='authority-changed'){
  const previous=this.state;this.generation++;this.cancelTimer(this.timer);this.timer=null;for(const controller of this.requests)controller.abort();this.requests.clear();this.deadline=0;this.state={status,user:null,reason};this.onInvalidate(previous,reason);this.onChange(this.state);
 }
 activate(data,started,status,raw=null){
  const duration=data.expiresAt-data.serverNow,remaining=duration-(this.now()-started);if(!Number.isFinite(remaining)||remaining<=0)throw Error('expired-authority');
  this.invalidate(status,'verified-transition');this.deadline=started+duration;this.state={status,user:status==='member'?data.user:null,sessionEpoch:data.sessionEpoch??null,expiresAt:data.expiresAt,raw};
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
  if(!this.write(authRecordKey,raw)){this.invalidate('locked','storage-unavailable');return this.state}
  const started=this.now();try{const data=await this.request({step:'session'},{session:record.ticket});if(this.closed||version!==this.interactiveVersion||this.read(authRecordKey)!==raw||!this.isVisible())return this.state;
   if(!identity(data)||data.user.id!==record.ownerId||data.sessionEpoch!==record.sessionEpoch)throw Error('product-session-required');
   this.activate(data,started,'member',raw);return this.state;
  }catch(error){if(version!==this.interactiveVersion||this.closed)return this.state;if(error.status===401)this.write(authRecordKey,'0');this.invalidate('locked',error.message);throw error;}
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
 cancelChallenge({keep=false}={}){this.interactiveVersion++;if(!keep)this.challenge=null;for(const controller of this.requests)controller.abort();this.requests.clear();}
 async begin(mode,email,password){this.cancelChallenge();const version=this.interactiveVersion;const data=await this.request({step:'begin',mode,email,password},{});if(version!==this.interactiveVersion||this.closed)throw Error('stale-request');if(data.step!=='verify'||!opaque(data.ticketUpdates?.challenge))throw Error('invalid-challenge');this.challenge=data.ticketUpdates.challenge;return data;}
 async verify(code){if(!this.challenge)throw Error('email-code-request-required');const version=this.interactiveVersion,challenge=this.challenge,started=this.now(),data=await this.request({step:'verify',code},{challenge});if(version!==this.interactiveVersion||this.closed)throw Error('stale-request');
  this.challenge=null;if(['registered','password-reset'].includes(data.step))return data;
  if(data.step!=='signed-in'||!identity(data)||!opaque(data.ticketUpdates?.session))throw Error('invalid-session-authority');
  const record=JSON.stringify({ownerId:data.user.id,sessionEpoch:data.sessionEpoch,nonce:crypto.randomUUID(),ticket:data.ticketUpdates.session});
  if(!this.write(authRecordKey,record)){await this.transport({step:'sign-out'},{session:data.ticketUpdates.session}).catch(()=>{});throw Error('storage-unavailable');}
  try{this.activate(data,started,'member',record)}catch(error){if(this.read(authRecordKey)===record)this.write(authRecordKey,'0');throw error}return data;
 }
 privateContext(){if(this.state.status!=='member')throw Error('product-session-required');return Object.freeze({ownerId:this.state.user.id,sessionEpoch:this.state.sessionEpoch,isCurrent:this.capture()})}
 async privateRequest(step,fields={},context){const record=this.authRecord(),valid=()=>context?.isCurrent?.()===true&&context.ownerId===this.state.user?.id&&context.sessionEpoch===this.state.sessionEpoch;if(this.state.status!=='member'||!record||record.ownerId!==this.state.user?.id||record.sessionEpoch!==this.state.sessionEpoch||!valid())throw Error('product-session-required');
  try{const data=await this.request({...fields,step,expectedOwnerId:context.ownerId,expectedSessionEpoch:context.sessionEpoch},{session:record.ticket});if(!valid())throw Error('stale-request');if(data.step!==step||!Object.hasOwn(data,'result'))throw Error('invalid-workspace-response');return data.result;
  }catch(error){if(valid()&&error.status===401){this.write(authRecordKey,'0');this.invalidate('locked','product-session-required')}throw error;}
 }
 async signOut(){const record=this.authRecord();if(this.state.status==='member'&&(!record||record.raw!==this.state.raw||record.ownerId!==this.state.user.id||record.sessionEpoch!==this.state.sessionEpoch)){this.invalidate('checking','authority-changed');throw Error('stale-request')}this.interactiveVersion++;this.challenge=null;const durable=this.write(authRecordKey,'0');this.invalidate('locked',durable?'signed-out':'local-denial-unconfirmed');if(!record)return{step:'signed-out',remoteConfirmed:false,durable};const data=await this.transport({step:'sign-out'},{session:record.ticket});return{...data,durable};}
 suspend(){if(this.state.status==='member'||this.state.status==='checking'&&this.authRecord()){this.interactiveVersion++;this.invalidate('checking','background');return true}return false}
 peerChanged(){this.cancelChallenge();return this.restore()}
 dispose(){this.closed=true;this.cancelChallenge();this.cancelTimer(this.timer);this.requests.forEach(c=>c.abort());this.requests.clear();}
}

// One atomic, persistent browser installation identifier. Never fall back to a fresh
// random trial identity when IndexedDB is disabled or fails.
export function browserInstallationId(factory=indexedDB){return new Promise((resolve,reject)=>{const open=factory.open('adigunoscilloscope.installation.v1',1);open.onupgradeneeded=()=>open.result.createObjectStore('installation');open.onerror=()=>reject(Error('guest-storage-unavailable'));open.onsuccess=()=>{const db=open.result,transaction=db.transaction('installation','readwrite'),store=transaction.objectStore('installation');let id;const read=store.get('id');read.onsuccess=()=>{id=read.result;if(typeof id!=='string'){id=crypto.randomUUID();store.put(id,'id')}};transaction.oncomplete=()=>{db.close();typeof id==='string'?resolve(id):reject(Error('guest-storage-unavailable'))};transaction.onerror=transaction.onabort=()=>{db.close();reject(Error('guest-storage-unavailable'))}}})}
