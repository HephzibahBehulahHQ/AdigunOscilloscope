import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {valueAt,measure,aliasFrequency} from '../src/signal.mjs';
const manifest=JSON.parse(await readFile(new URL('../resources/examples.json',import.meta.url),'utf8'));
test('educational CSV examples match the stated source, units, timing and measurements',async()=>{
 assert.equal(manifest.examples.length,2);
 for(const example of manifest.examples){
  const lines=(await readFile(new URL('../resources/'+example.file,import.meta.url),'utf8')).trim().split('\n');
  assert.equal(lines.shift(),'time_s,voltage_V');assert.equal(lines.length,example.sampleCount);assert.equal(example.options.trigger,false);
  const samples=[];
  for(const [i,line]of lines.entries()){const [time,voltage]=line.split(',').map(Number);assert.ok(Number.isFinite(time)&&Number.isFinite(voltage));assert.ok(Math.abs(time-i/example.options.sampleRate)<1e-10);assert.ok(Math.abs(voltage-valueAt(time,example.options))<1e-8);samples.push(voltage);}
  const actual=measure(samples,example.options.sampleRate);assert.ok(Math.abs(actual.rms-example.measurements.rms)<1e-8);assert.ok(Math.abs(actual.mean-example.measurements.mean)<1e-8);assert.equal(aliasFrequency(example.options.frequency,example.options.sampleRate),example.foldedFundamentalHz);
 }
});
test('the DC example verifies total RMS and the alias example remains explicitly synthetic',()=>{
 const dc=manifest.examples.find(x=>x.id==='dc-plus-ac'),alias=manifest.examples.find(x=>x.id==='aliasing-500hz-800sps');assert.ok(Math.abs(dc.measurements.rms-Math.sqrt(11))<1e-8);assert.equal(alias.foldedFundamentalHz,300);assert.match(alias.origin,/synthetic/);assert.match(alias.units.time,/relative/);
});
