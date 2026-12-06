import {test} from 'node:test';
import assert from 'node:assert/strict';
import {capture, valueAt, measure, aliasFrequency, csv, MAX_SAMPLES} from '../src/signal.mjs';
const base = {shape:'sine', frequency:1000, amplitude:2, offset:0, sampleRate:100000, secondsPerDivision:.001, trigger:true, triggerLevel:0};
const near = (a,b,tol=1e-8) => assert.ok(Math.abs(a-b)<tol, `${a} differs from ${b}`);
test('integer-cycle sine record has physically correct RMS, extrema and frequency', () => {
 const r=capture(base); near(r.measurements.rms,Math.SQRT2); near(r.measurements.peakToPeak,4); near(r.measurements.estimatedFrequency,1000); assert.equal(r.samples.length,1000);
});
test('DC offset is included in total RMS, not silently removed',()=>{const r=capture({...base,offset:3});near(r.measurements.mean,3);near(r.measurements.rms,Math.sqrt(11));});
test('timebase changes actual window, frequency changes cycles without normalized stretching',()=>{
 const a=capture(base), b=capture({...base,frequency:2000}), c=capture({...base,secondsPerDivision:.002});
 near(b.measurements.estimatedFrequency,2000); assert.equal(c.samples.length,2*a.samples.length); near(c.actualLastTime, .01999); assert.notEqual(a.samples[4],b.samples[4]);
});
test('under-sampling is explicit and sampled-frequency estimate follows the alias',()=>{
 near(aliasFrequency(500,800),300);const r=capture({...base,frequency:500,sampleRate:800,secondsPerDivision:.01,trigger:false});assert.equal(r.undersampled,true);near(r.measurements.estimatedFrequency,300,4);
});
test('exact-rate alias can appear flat and must not invent measured source frequency',()=>{
 const r=capture({...base,frequency:1000,sampleRate:1000,secondsPerDivision:.01,trigger:false});assert.equal(r.alias,0);assert.equal(r.measurements.estimatedFrequency,null);assert.equal(r.undersampled,true);
});
test('insufficient crossings return unavailable rather than a fabricated measurement',()=>{assert.equal(measure([1,2,3,4],1000).estimatedFrequency,null);});
test('square, triangle and sawtooth retain configured peak/offset semantics',()=>{
 near(valueAt(0,{...base,shape:'square'}),2);near(valueAt(.0005,{...base,shape:'triangle'}),2);near(valueAt(0,{...base,shape:'triangle'}),-2);near(valueAt(0,{...base,shape:'sawtooth'}),-2);
});
test('trigger reports an observed crossing and honestly reports out-of-range levels',()=>{
 assert.equal(capture(base,.2).triggered,true);assert.equal(capture({...base,triggerLevel:3}).triggered,false);
});
test('invalid settings fail without silently changing sample rate or timebase',()=>{
 for(const field of ['frequency','amplitude','offset','sampleRate','secondsPerDivision','triggerLevel'])assert.throws(()=>capture({...base,[field]:NaN}));
 assert.throws(()=>capture({...base,sampleRate:1e6,secondsPerDivision:.01}),/16,000/); assert.throws(()=>capture({...base,sampleRate:100,secondsPerDivision:.00001}),/8 samples/);
 assert.equal(MAX_SAMPLES,16000);
});
test('CSV exports the exact sampled record with seconds and volts',()=>{const r=capture(base);const rows=csv(r).trim().split('\n');assert.equal(rows.length,r.samples.length+1);assert.equal(rows[0],'time_s,voltage_V');near(Number(rows[2].split(',')[0]),1/base.sampleRate);});
