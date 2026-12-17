import {initInterface} from './interface.mjs?v=adf7f197d2cd0e8f';
import {capture, csv} from './signal.mjs?v=74673e01e5daec6f';
import {enterStudio,initStudio} from './studio.mjs?v=10457ba9b41748a5';
const $ = id => document.getElementById(id);
const canvas = $('scope'), context = canvas.getContext('2d');
let record = null, activeCursor = 'a', cursors = {a:null,b:null}, running = false, timer = null;
const controls = $('controls');
const units = (value, unit, decimals=3) => Number.isFinite(value) ? `${Number(value.toFixed(decimals)).toLocaleString('en-US', {maximumFractionDigits:decimals})} ${unit}` : 'Unavailable';
const seconds = v => Math.abs(v) < .001 ? units(v*1e6,'µs',2) : units(v*1000,'ms',3);
function options(){return {shape:$('shape').value,frequency:Number($('frequency').value),amplitude:Number($('amplitude').value),offset:Number($('offset').value),sampleRate:Number($('sample-rate').value),secondsPerDivision:Number($('timebase').value),trigger:$('trigger').checked,triggerLevel:Number($('trigger-level').value)};}
function cursorReadout(){
 if (!record || cursors.a===null || cursors.b===null) { $('cursor-values').textContent='Place both cursors to compare samples.';$('studio-cursor-summary').textContent='Choose two samples in Tools to compare.';return; }
 const a=Math.min(cursors.a,record.samples.length-1),b=Math.min(cursors.b,record.samples.length-1),dt=(b-a)/record.sampleRate,dv=record.samples[b]-record.samples[a];
 $('cursor-values').textContent=`A ${seconds(a/record.sampleRate)} · ${units(record.samples[a],'V')} | B ${seconds(b/record.sampleRate)} · ${units(record.samples[b],'V')} | Δt ${seconds(dt)} · ΔV ${units(dv,'V')}`;$('studio-cursor-summary').textContent=`Δt ${seconds(dt)} · ΔV ${units(dv,'V')}`;
}
function draw(){
 const rect=canvas.getBoundingClientRect(), dpr=Math.min(window.devicePixelRatio||1,2);
 const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);context.setTransform(dpr,0,0,dpr,0,0);
 context.fillStyle='#040d14';context.fillRect(0,0,width,height);
 context.lineWidth=1;
 for(let x=0;x<=10;x++){context.strokeStyle=x===5?'#365463':'#17303d';context.beginPath();context.moveTo(x*width/10,0);context.lineTo(x*width/10,height);context.stroke();}
 for(let y=0;y<=8;y++){context.strokeStyle=y===4?'#365463':'#17303d';context.beginPath();context.moveTo(0,y*height/8);context.lineTo(width,y*height/8);context.stroke();}
 if(!record){context.fillStyle='#a9bfce';context.font='13px system-ui';context.fillText('Choose valid acquisition settings to capture a signal.',18,height/2);return;}
 const scale=Number($('volts-div').value),px=i=>(i/record.sampleRate)/record.requestedDuration*width,py=v=>height/2-v/(scale*8)*height;
 context.save();context.beginPath();context.rect(0,0,width,height);context.clip();context.strokeStyle='#36edf0';context.lineWidth=1.6;context.shadowBlur=6;context.shadowColor='#36edf075';context.beginPath();
 record.samples.forEach((v,i)=>{if(i===0)context.moveTo(px(i),py(v));else context.lineTo(px(i),py(v));});context.stroke();context.shadowBlur=0;
 if($('sample-dots').checked&&record.samples.length<=800){context.fillStyle='#a9ffff';record.samples.forEach((v,i)=>{context.beginPath();context.arc(px(i),py(v),2,0,Math.PI*2);context.fill();});}
 for(const name of ['a','b']) if(cursors[name]!==null){const i=Math.min(cursors[name],record.samples.length-1),x=px(i);context.strokeStyle=name==='a'?'#f4cf67':'#c6a9ff';context.setLineDash([5,4]);context.beginPath();context.moveTo(x,0);context.lineTo(x,height);context.stroke();context.setLineDash([]);context.fillStyle=context.strokeStyle;context.font='bold 12px monospace';context.fillText(name.toUpperCase(),Math.min(width-14,x+5),20);context.beginPath();context.arc(x,py(record.samples[i]),4,0,Math.PI*2);context.fill();}
 context.restore();
 context.fillStyle='#6d9bb2';context.font='10px monospace';context.fillText(`SYNTHETIC · ${record.samples.length} SAMPLES · ${record.sampleRate} S/s`,12,height-12);context.fillText(`${Number($('volts-div').value)} V/div · ${seconds(record.requestedDuration/10)}/div`,12,14);
}
function clearCapture(message){$('capture-state').textContent='NO CAPTURE';record=null;cursors={a:null,b:null};$('error').hidden=false;$('error').textContent=message;for(const id of ['vpp','rms','mean','measured-frequency'])$(id).textContent='—';$('warning').textContent='No valid capture. Adjust the settings shown in the acquisition panel.';$('warning').className='notice';$('sample-count').textContent='No capture';$('trigger-status').textContent='No capture';$('export-csv').disabled=true;$('export-image').disabled=true;cursorReadout();draw();}
function acquire(){
 try{
  const settings=options();record=capture(settings,running?(performance.now()/1000*settings.frequency)%1:0);
  $('error').hidden=true;$('export-csv').disabled=false;$('export-image').disabled=false;
  const m=record.measurements;$('vpp').textContent=units(m.peakToPeak,'V');$('rms').textContent=units(m.rms,'V');$('mean').textContent=units(m.mean,'V');$('measured-frequency').textContent=m.estimatedFrequency===null?'Unavailable':units(m.estimatedFrequency,'Hz',2);
  $('axis-volts').textContent=units(Number($('volts-div').value),'V / div',1);$('axis-time').textContent=`${seconds(settings.secondsPerDivision)} / div`;$('sample-count').textContent=`${record.samples.length.toLocaleString('en-US')} samples · ${units(settings.sampleRate,'S/s',0)}`;
  $('trigger-status').textContent=settings.trigger?(record.triggered?'Rising edge captured':'Waiting: no rising edge found in bounded search'):'Trigger off · free-running record';
  const clipped=Math.max(Math.abs(m.min),Math.abs(m.max))>Number($('volts-div').value)*4;
  const message=record.undersampled?`Under-sampled: source ${units(settings.frequency,'Hz',0)} is at or above Nyquist (${units(settings.sampleRate/2,'Hz',0)}). The fundamental folds to ${units(record.alias,'Hz',2)}; the displayed samples cannot identify the original source frequency.`:settings.shape==='sine'?`Source ${units(settings.frequency,'Hz',0)} · Nyquist ${units(settings.sampleRate/2,'Hz',0)}. Measurements use this finite sampled window.`:'Ideal waveform with higher harmonics. Sampling above twice the fundamental alone does not preserve sharp edges.';
  $('warning').textContent=message+(clipped?' Trace is clipped by the vertical display scale; exported samples remain unchanged.':'');$('warning').className=record.undersampled||clipped?'notice alias':'notice';
  cursorReadout();draw();
 }catch(error){if(running)stop();clearCapture(error.message);}
}
function stop(){running=false;clearInterval(timer);timer=null;$('run').textContent='▶ Run';$('capture-state').textContent='CAPTURED';}
$('run').addEventListener('click',()=>{if(running){stop();return;}running=true;$('run').textContent='Ⅱ Pause';$('capture-state').textContent='RUNNING';acquire();if(running)timer=setInterval(acquire,200);});
$('capture').addEventListener('click',()=>{stop();acquire();});
controls.addEventListener('submit',e=>e.preventDefault());controls.addEventListener('input',()=>{stop();acquire();});controls.addEventListener('change',()=>{stop();acquire();});
for(const name of ['a','b'])$('cursor-'+name).addEventListener('click',()=>{activeCursor=name;for(const n of ['a','b'])$('cursor-'+n).setAttribute('aria-pressed',String(n===name));});
canvas.addEventListener('keydown',event=>{if(!record||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const step=event.shiftKey?10:1,current=cursors[activeCursor]??0;cursors[activeCursor]=event.key==='Home'?0:event.key==='End'?record.samples.length-1:Math.max(0,Math.min(record.samples.length-1,current+(event.key==='ArrowRight'?step:-step)));cursorReadout();draw();});
canvas.addEventListener('click',event=>{if(!record)return;const rect=canvas.getBoundingClientRect(),fraction=Math.min(1,Math.max(0,(event.clientX-rect.left)/rect.width));cursors[activeCursor]=Math.min(record.samples.length-1,Math.round(fraction*record.requestedDuration*record.sampleRate));cursorReadout();draw();});
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('export-csv').addEventListener('click',()=>{if(record)download(new Blob([csv(record)],{type:'text/csv;charset=utf-8'}),'adigun-oscilloscope-samples.csv');});
$('export-image').addEventListener('click',()=>{if(record)canvas.toBlob(blob=>{if(blob)download(blob,'adigun-oscilloscope-trace.png');},'image/png');});
const presets={alias:{frequency:500,amplitude:2,offset:0,'sample-rate':800,timebase:.01,shape:'sine'},dc:{frequency:1000,amplitude:2,offset:3,'sample-rate':100000,timebase:.001,shape:'sine','volts-div':2},time:{frequency:1000,amplitude:2,offset:0,'sample-rate':100000,timebase:.001,shape:'sine','volts-div':1}};
function applyPreset(preset){if(!Object.hasOwn(presets,preset))return;stop();for(const [id,value]of Object.entries(presets[preset]))$(id).value=String(value);$('trigger').checked=preset!=='alias';cursors={a:null,b:null};acquire();$('studio-preset').value=preset;enterStudio();}
for(const button of document.querySelectorAll('[data-preset], [data-example-preset]'))button.addEventListener('click',()=>applyPreset(button.dataset.preset||button.dataset.examplePreset));
function applyTheme(theme){document.documentElement.dataset.theme=theme;$('theme').setAttribute('aria-label',`Switch to ${theme==='dark'?'light':'dark'} theme`);}
try{const stored=localStorage.getItem('hb-scope-theme');if(['dark','light'].includes(stored))applyTheme(stored);}catch{}
$('theme').addEventListener('click',()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(theme);try{localStorage.setItem('hb-scope-theme',theme);}catch{}});
new ResizeObserver(draw).observe(canvas);document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)stop();});
acquire();
const nativeStudio=initStudio({redraw:draw,onLeave:stop,applyPreset});
initInterface({openPanel:nativeStudio.openPanel});

// Landing views reuse the original lessons, actual recording and existing native instrument.
function initLandingViews(){
 const links=[...document.querySelectorAll('[data-landing-view]')],panels=[...document.querySelectorAll('[data-landing-panel]')];
 function syncLanding(){
  if(location.hash==='#studio')return;
  const key=location.hash.slice(1),selected=panels.some(panel=>panel.dataset.landingPanel===key)?key:'explore';
  for(const panel of panels){panel.hidden=panel.dataset.landingPanel!==selected;if(panel.id==='model')panel.open=!panel.hidden;}
  for(const link of links){if(link.dataset.landingView===selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
  if(selected!=='demo')$('product-demo').pause();
  $('signal-lab').scrollTop=0;
 }
 const tabs=[...document.querySelectorAll('[data-experiment-tab]')];
 function selectExperiment(key,focus=false){
  for(const tab of tabs){const active=tab.dataset.experimentTab===key;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;if(active&&focus)tab.focus();}
  for(const panel of document.querySelectorAll('[data-experiment-panel]'))panel.hidden=panel.dataset.experimentPanel!==key;
 }
 for(const tab of tabs){tab.addEventListener('click',()=>selectExperiment(tab.dataset.experimentTab));tab.addEventListener('keydown',event=>{const index=tabs.indexOf(tab);let next;if(event.key==='ArrowRight')next=(index+1)%tabs.length;else if(event.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;event.preventDefault();selectExperiment(tabs[next].dataset.experimentTab,true);});}
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.body.classList.contains('in-studio'))$('official-social-menu').open=false;});
 window.addEventListener('hashchange',syncLanding);syncLanding();
}
initLandingViews();

// Product-owned cinematic review mode. Uses the single native instrument above.
if(new URLSearchParams(location.search).get('cinema')==='1'||(document.documentElement.dataset.cinematicPreview==='true'&&new URLSearchParams(location.search).get('cinema')!=='0')){
 document.documentElement.classList.add('cinema-review');
 const text={
 en:{enter:'Open signal lab',learn:'Experiments',film:'Native film',search:'Find an experiment',close:'Close',motion:'Play / pause background',about:'Local brand information',title:'ADIGUN OSCILLOSCOPE',scope:'Synthetic samples. Real calculations.',alias:'Sampling: 500 Hz at 800 S/s',dc:'Energy: 3 V DC + 2 V peak AC',time:'Timebase: 1 kHz, 1 ms/div',task:'Choose an experiment. The existing native Studio opens with real settings. Capture, read RMS / mean / frequency, change one input, then export CSV or PNG. This is a synthetic sampler, not calibrated hardware.',expected:'DC + AC: mean 3 V, RMS about 3.317 V. Sampling: the 500 Hz fundamental folds to 300 Hz. Timebase: one cycle per 1 ms. Finite sampled windows affect estimates.',resources:'Original guide and examples',return:'Return to entrance'},
 de:{enter:'Signallabor öffnen',learn:'Experimente',film:'Originalfilm',search:'Experiment suchen',close:'Schließen',motion:'Hintergrund starten / pausieren',about:'Lokale Markeninformation',title:'ADIGUN OSCILLOSCOPE',scope:'Synthetische Messwerte. Echte Berechnungen.',alias:'Abtastung: 500 Hz bei 800 S/s',dc:'Energie: 3 V DC + 2 V AC-Spitze',time:'Zeitbasis: 1 kHz, 1 ms/div',task:'Experiment wählen. Das native Studio öffnet mit echten Einstellungen. Erfassen, RMS / Mittelwert / Frequenz lesen, einen Eingang ändern und CSV oder PNG exportieren. Dies ist ein synthetischer Abtaster, kein kalibriertes Messgerät.',expected:'DC + AC: Mittelwert 3 V, RMS etwa 3,317 V. Abtastung: 500 Hz werden auf 300 Hz gefaltet. Zeitbasis: ein Zyklus pro 1 ms. Endliche Messfenster begrenzen Schätzungen.',resources:'Originalanleitung und Beispiele',return:'Zum Eingang'},
 yo:{enter:'Ṣí yàrá ìgbì',learn:'Àwọn ìdánwò',film:'Fíìmù ọja gidi',search:'Wá ìdánwò',close:'Pa',motion:'Ṣeré / dá abẹ́lẹ̀ dúró',about:'Ìmọ̀ nípa àmì níbí',title:'ADIGUN OSCILLOSCOPE',scope:'Àwọn àpẹẹrẹ àfarawé. Ìṣírò gidi.',alias:'Àpẹẹrẹ: 500 Hz ní 800 S/s',dc:'Agbára: 3 V DC + 2 V AC',time:'Àkókò: 1 kHz, 1 ms/div',task:'Yan ìdánwò. Studio gidi yóò ṣí pẹ̀lú àwọn ètò rẹ. Gba àpẹẹrẹ, ka RMS / àròpọ̀ / ìgbóhùnsáfẹ́fẹ́, yí ohun kan padà, kí o sì gba CSV tàbí PNG. Àfarawé ni, kì í ṣe ohun èlò tí a ṣàtúnṣe fún ìwọ̀n gidi.',expected:'DC + AC: àròpọ̀ 3 V, RMS tó 3.317 V. Àpẹẹrẹ: 500 Hz yí padà sí 300 Hz. Àkókò: ìyípo kan ní 1 ms. Àkókò àpẹẹrẹ tó ní òpin lè yí ìṣírò padà.',resources:'Ìtọ́sọ́nà àti àpẹẹrẹ atilẹba',return:'Padà sí ẹnu-ọ̀nà'},
 pcm:{enter:'Open signal lab',learn:'Experiments',film:'Real product film',search:'Find experiment',close:'Close am',motion:'Play / pause background',about:'Brand information for here',title:'ADIGUN OSCILLOSCOPE',scope:'Synthetic samples. Real calculation.',alias:'Sampling: 500 Hz for 800 S/s',dc:'Energy: 3 V DC + 2 V peak AC',time:'Timebase: 1 kHz, 1 ms/div',task:'Choose experiment. The real Studio go open with correct settings. Capture am, read RMS / average / frequency, change one input, then download CSV or PNG. Na synthetic sampler, no be calibrated hardware.',expected:'DC + AC: average na 3 V, RMS about 3.317 V. Sampling: 500 Hz go fold to 300 Hz. Timebase: one cycle for 1 ms. Sample window fit affect the estimate.',resources:'Original guide and examples',return:'Go back to entrance'}
 };
 const lang=()=>{try{const k=localStorage.getItem('adigunoscilloscope-interface-language-v1');return Object.hasOwn(text,k)?k:'en';}catch{return 'en';}};
 const copy=()=>text[lang()];
 const background=document.createElement('video');background.id='cinema-background';background.src='./assets/demo/native-scope-background.mp4';background.poster='./assets/demo/native-scope-background.jpg';background.loop=true;background.muted=true;background.playsInline=true;background.setAttribute('aria-hidden','true');background.tabIndex=-1;document.body.prepend(background);
 const stage=document.createElement('section');stage.id='cinema-stage';stage.setAttribute('aria-label','AdigunOscilloscope entrance');
 const name=document.createElement('h1'),caption=document.createElement('p'),enter=document.createElement('button'),dock=document.createElement('nav');dock.setAttribute('aria-label','Entrance controls');
 enter.type='button';enter.innerHTML='<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';enter.onclick=()=>enterStudio();stage.append(name,enter);document.body.append(stage);
 const dialog=document.createElement('dialog');dialog.id='cinema-dialog';document.body.append(dialog);let opener;
 function open(title){background.pause();opener=document.activeElement;dialog.replaceChildren();const h=document.createElement('h2'),close=document.createElement('button');h.id='cinema-dialog-title';h.textContent=title;close.type='button';close.textContent=copy().close;close.onclick=()=>dialog.close();dialog.append(close,h);dialog.setAttribute('aria-labelledby',h.id);dialog.showModal();}
 dialog.addEventListener('close',()=>{dialog.querySelectorAll('video').forEach(v=>v.pause());document.querySelector('#cinema-actions-open')?.focus();});
 const button=(icon,key,action)=>{const b=document.createElement('button');b.type='button';b.textContent=icon;b.dataset.cinemaLabel=key;b.onclick=action;dock.append(b);return b;};
 function lesson(query=''){open(copy().learn);const p=document.createElement('p');p.textContent=copy().task;dialog.append(p);for(const key of ['alias','dc','time']){if(!copy()[key].toLowerCase().includes(query.toLowerCase()))continue;const b=document.createElement('button');b.textContent=copy()[key];b.onclick=()=>{dialog.close();applyPreset(key);};dialog.append(b);}const expected=document.createElement('p');expected.textContent=copy().expected;dialog.append(expected);}
 button('◈','learn',()=>lesson());
 button('▷','film',()=>{open(copy().film);const video=document.createElement('video');video.controls=true;video.playsInline=true;video.src='./assets/demo/signal-lab-walkthrough.mp4';video.poster='./assets/demo/signal-lab-walkthrough.jpg';video.setAttribute('aria-label',copy().film);const track=document.createElement('track');track.kind='captions';track.srclang='en';track.label='English';track.src='./assets/demo/signal-lab-walkthrough.en.vtt';video.append(track);dialog.append(video);});
 button('⌕','search',()=>{open(copy().search);const input=document.createElement('input'),results=document.createElement('div');input.type='search';input.setAttribute('aria-label',copy().search);function find(){results.replaceChildren();for(const key of ['alias','dc','time'])if(copy()[key].toLowerCase().includes(input.value.toLowerCase())){const b=document.createElement('button');b.textContent=copy()[key];b.onclick=()=>{dialog.close();applyPreset(key);};results.append(b);}}input.oninput=find;dialog.append(input,results);find();input.focus();});
 const motion=button('Ⅱ','motion',()=>background.paused?background.play().catch(()=>{}):background.pause());
 button('☷','resources',()=>{stage.hidden=true;document.documentElement.classList.add('cinema-reading');location.hash='resources';});
 // Secondary actions, brand navigation and native preferences stay on demand.
 const actions=document.createElement('dialog');actions.id='cinema-actions';actions.setAttribute('aria-label','Product actions');const actionsClose=document.createElement('button');actionsClose.type='button';actionsClose.textContent='×';actionsClose.setAttribute('aria-label','Close actions');actionsClose.onclick=()=>actions.close();actions.append(actionsClose,dock);document.body.append(actions);
 const actionTrigger=document.createElement('button');actionTrigger.type='button';actionTrigger.id='cinema-actions-open';actionTrigger.textContent='☰';actionTrigger.title='Product actions';actionTrigger.setAttribute('aria-label','Product actions');document.body.append(actionTrigger);
 const nativeOptions=document.querySelector('#interface-options'),preferences=document.querySelector('.interface-options-row');
 const nativeTheme=document.querySelector('#theme'),themeAction=document.createElement('button');themeAction.type='button';themeAction.textContent='◐';themeAction.title='Change colour theme';themeAction.setAttribute('aria-label','Change colour theme');themeAction.onclick=()=>nativeTheme.click();actions.append(themeAction);
 const brands=document.createElement('nav');brands.className='cinema-brand-links';brands.setAttribute('aria-label','Five brands');for(const a of document.querySelectorAll('body>header .brands a'))brands.append(a.cloneNode(true));actions.append(brands);
 const company=document.createElement('nav');company.className='cinema-company-links';company.setAttribute('aria-label','Company information');for(const a of document.querySelectorAll('body>footer .official-social-menu nav a')){const link=document.createElement('a');link.href=a.href;link.textContent=a.getAttribute('aria-label')||a.title||a.textContent.trim();link.target='_blank';link.rel='noopener noreferrer';company.append(link);}actions.append(company);
 actionTrigger.onclick=()=>{actions.append(preferences);actions.showModal();actionsClose.focus();};
 actions.addEventListener('close',()=>{nativeOptions.append(preferences);if(!dialog.open)actionTrigger.focus();});dock.addEventListener('click',()=>actions.close(),true);
 const back=document.createElement('button');back.id='cinema-return';back.type='button';back.textContent='⌂';back.onclick=()=>{location.hash='';stage.hidden=false;document.documentElement.classList.remove('cinema-reading');};document.body.append(back);
 // Optional corporate navigation is distinct from product runtime ownership.
 for(const a of document.querySelectorAll('a[href^="https://hephzibahbehulah.com"]')){a.target='_blank';a.rel='noopener noreferrer';}
 const update=()=>{name.textContent=copy().title;caption.textContent=copy().scope;enter.title=copy().enter;enter.setAttribute('aria-label',copy().enter);const actionName=({en:'Product actions',de:'Produktaktionen',yo:'Àwọn iṣẹ́ ọja',pcm:'Product actions'})[lang()];actionTrigger.title=actionName;actionTrigger.setAttribute('aria-label',actionName);actions.setAttribute('aria-label',actionName);actionsClose.setAttribute('aria-label',copy().close);back.title=copy().return;back.setAttribute('aria-label',copy().return);for(const b of dock.children){b.title=copy()[b.dataset.cinemaLabel];b.setAttribute('aria-label',b.title);}};
 document.addEventListener('change',update);document.addEventListener('click',()=>queueMicrotask(update));
 const sync=()=>{const studio=location.hash==='#studio';stage.hidden=studio||document.documentElement.classList.contains('cinema-reading');back.hidden=studio||!document.documentElement.classList.contains('cinema-reading');actionTrigger.hidden=studio||document.documentElement.classList.contains('cinema-reading');if(studio){background.pause();if(actions.open)actions.close();}};window.addEventListener('hashchange',sync);document.addEventListener('visibilitychange',()=>{if(document.hidden)background.pause();});
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)background.play().catch(()=>{});motion.setAttribute('aria-pressed','false');background.addEventListener('play',()=>motion.setAttribute('aria-pressed','true'));background.addEventListener('pause',()=>motion.setAttribute('aria-pressed','false'));update();sync();
}
