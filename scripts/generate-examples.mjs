import {writeFile,mkdir} from 'node:fs/promises';
import {capture,csv} from '../src/signal.mjs';
const definitions=[
 {id:'dc-plus-ac',file:'dc-plus-ac.csv',title:'DC plus AC',options:{shape:'sine',frequency:1000,amplitude:2,offset:3,sampleRate:100000,secondsPerDivision:.001,trigger:false,triggerLevel:0}},
 {id:'aliasing-500hz-800sps',file:'aliasing-500hz-800sps.csv',title:'A 500 Hz source sampled at 800 S/s',options:{shape:'sine',frequency:500,amplitude:2,offset:0,sampleRate:800,secondsPerDivision:.01,trigger:false,triggerLevel:0}},
];
await mkdir('resources',{recursive:true});
const examples=[];
for(const definition of definitions){const record=capture(definition.options);await writeFile('resources/'+definition.file,csv(record));examples.push({...definition,sampleCount:record.samples.length,units:{time:'seconds relative to capture start',voltage:'volts'},origin:'Original synthetic capture generated with phase zero; no hardware or user data.',measurements:record.measurements,foldedFundamentalHz:record.alias});}
await writeFile('resources/examples.json',JSON.stringify({version:1,examples},null,2)+'\n');
