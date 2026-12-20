import {validate,measure,aliasFrequency,MAX_SAMPLES} from './signal.mjs?v=74673e01e5daec6f';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BYTES=1048576;
function title(value){if(typeof value!=='string'||value!==value.trim()||!value||value.length>120||/[\u0000-\u001f]/.test(value))throw Error('Use a project name of 1–120 characters.');return value;}
export function nativeFileName(name){let value=title(name).replace(/[\\/:*?"<>|]/g,'-').replace(/[. ]+$/g,'')||'AdigunOscilloscope';if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value))value='Adigun-'+value;return value+'.adigunoscilloscope.json';}
export function createNativeProject({settings,record,cursors={a:null,b:null},activeCursor='a'},name='Untitled capture',id=crypto.randomUUID()){
 return parseNativeProject(JSON.stringify({product:'AdigunOscilloscope',schemaVersion:1,id,name,settings,record:record?{samples:Array.from(record.samples),sampleRate:record.sampleRate,requestedDuration:record.requestedDuration,startTime:record.startTime,triggered:record.triggered}:null,cursors,activeCursor}));
}
export function parseNativeProject(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>MAX_BYTES)throw Error('Native project exceeds 1 MiB.');
 let value;try{value=JSON.parse(text)}catch{throw Error('Choose a valid native JSON project.')}
 if(!value||value.product!=='AdigunOscilloscope'||value.schemaVersion!==1||!UUID.test(value.id))throw Error('Unsupported native project or identity.');
 const name=title(value.name),settings=value.settings,source=value.record;
 if(!settings||typeof settings!=='object')throw Error('Capture settings are required.');validate(settings);
 if(typeof settings.trigger!=='boolean'||typeof settings.showSampleDots!=='boolean'||![.1,.5,1,2,5].includes(settings.voltsPerDivision))throw Error('Invalid display or trigger settings.');
 const normalized={shape:settings.shape,frequency:settings.frequency,amplitude:settings.amplitude,offset:settings.offset,sampleRate:settings.sampleRate,secondsPerDivision:settings.secondsPerDivision,trigger:settings.trigger,triggerLevel:settings.triggerLevel,voltsPerDivision:settings.voltsPerDivision,showSampleDots:settings.showSampleDots};
 const duration=normalized.secondsPerDivision*10,count=Math.ceil(duration*normalized.sampleRate);
 if(!source||!Array.isArray(source.samples)||source.samples.length!==count||count<8||count>MAX_SAMPLES||source.samples.some(v=>!Number.isFinite(v)||Math.abs(v)>20+1e-10)||source.sampleRate!==normalized.sampleRate||source.requestedDuration!==duration||!Number.isFinite(source.startTime)||source.startTime<0||source.startTime>2||typeof source.triggered!=='boolean')throw Error('Invalid or incompatible sampled record.');
 const cursors={a:null,b:null};for(const key of['a','b']){const index=value.cursors?.[key];if(index!==null&&(!Number.isInteger(index)||index<0||index>=count))throw Error('Invalid sample cursor.');cursors[key]=index;}
 if(!['a','b'].includes(value.activeCursor))throw Error('Invalid active cursor.');
 return{product:'AdigunOscilloscope',schemaVersion:1,id:value.id,name,settings:normalized,record:{samples:[...source.samples],sampleRate:source.sampleRate,requestedDuration:duration,startTime:source.startTime,triggered:source.triggered},cursors,activeCursor:value.activeCursor};
}
export function restoreNativeRecord(project){const checked=parseNativeProject(JSON.stringify(project)),r=checked.record,samples=Float64Array.from(r.samples);return{...r,samples,actualLastTime:(samples.length-1)/r.sampleRate,alias:aliasFrequency(checked.settings.frequency,r.sampleRate),undersampled:checked.settings.frequency>=r.sampleRate/2,measurements:measure(samples,r.sampleRate)};}
export function encodeNativeProject(project){return JSON.stringify(parseNativeProject(JSON.stringify(project)),null,2);}
export async function writeNativeFile(project,isCurrent,browser=window){
 const text=encodeNativeProject(project),name=nativeFileName(project.name);if(!isCurrent())throw Error('Account changed.');
 if(browser.isSecureContext&&typeof browser.showSaveFilePicker==='function'){
  if(browser.navigator.userActivation?.isActive===false)throw Error('A direct user action is required.');
  const handle=await browser.showSaveFilePicker({suggestedName:name,types:[{description:'AdigunOscilloscope native capture',accept:{'application/json':['.json']}}]});
  if(!isCurrent())throw Error('Account changed.');const stream=await handle.createWritable();try{if(!isCurrent())throw Error('Account changed.');await stream.write(text);if(!isCurrent())throw Error('Account changed.');await stream.close();return{durable:true};}catch(error){try{await stream.abort?.()}catch{}throw error;}
 }
 if(!isCurrent())throw Error('Account changed.');const url=browser.URL.createObjectURL(new Blob([text],{type:'application/json'})),link=browser.document.createElement('a');link.href=url;link.download=name;link.click();browser.setTimeout(()=>browser.URL.revokeObjectURL(url),1000);return{durable:false};
}
