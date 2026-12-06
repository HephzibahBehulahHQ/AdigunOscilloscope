// One native instrument instance, routed into a fixed viewport. No model or storage coupling.
let studioController;
export function enterStudio(){if(location.hash!=='#studio')location.hash='studio';else studioController?.sync();}
export function initStudio({redraw,onLeave,applyPreset}){
 const byId=id=>document.getElementById(id),view=byId('studio'),landing=byId('signal-lab'),header=document.querySelector('body>header'),footer=document.querySelector('body>footer');
 const social=byId('official-social-menu'),entry=byId('open-studio'),skip=document.querySelector('.skip');
 const panels={controls:byId('controls-panel'),measurements:byId('measurements-panel'),tools:byId('tools-panel')};
 const wide=matchMedia('(min-width:1000px) and (min-height:600px)'),wideFooter=matchMedia('(min-width:1350px)');
 let active=false,landingScroll=0;
 function metrics(){const h=window.visualViewport?.scale===1?window.visualViewport.height:innerHeight;document.documentElement.style.setProperty('--studio-height',Math.round(h)+'px');document.documentElement.style.setProperty('--studio-header-height',Math.ceil(header.getBoundingClientRect().height)+'px');document.documentElement.style.setProperty('--studio-footer-height',Math.ceil(footer.getBoundingClientRect().height)+'px');}
 function expanded(){for(const button of document.querySelectorAll('[data-studio-panel]'))button.setAttribute('aria-expanded',String(panels[button.dataset.studioPanel].open));}
 function closeModals(){for(const panel of Object.values(panels))if(panel.open&&panel.matches(':modal'))panel.close();expanded();}
 function layout(){
  if(!active)return;closeModals();
  for(const name of ['controls','measurements']){const panel=panels[name];if(wide.matches){if(!panel.open)panel.show();}else if(panel.open)panel.close();}
  social.open=wideFooter.matches;expanded();metrics();requestAnimationFrame(redraw);
 }
 function openPanel(name){
  if(!active)return;if(!wideFooter.matches)social.open=false;const panel=panels[name];
  if(wide.matches&&name!=='tools'){panel.querySelector('input,select,button')?.focus();return;}
  closeModals();if(panel.open)panel.close();panel.showModal();expanded();metrics();
 }
 function sync(){
  const next=location.hash==='#studio';
  if(next&&!active)landingScroll=scrollY;
  if(!next&&active){onLeave();for(const panel of Object.values(panels))if(panel.open)panel.close();}
  const changed=next!==active;active=next;document.documentElement.classList.toggle('studio-document',active);document.body.classList.toggle('in-studio',active);view.hidden=!active;landing.hidden=active;for(const panel of Object.values(panels))panel.hidden=!active;
  entry.href=active?'#':'#studio';entry.querySelector('.studio-entry-label').textContent=active?'Landing':'Open Studio';entry.setAttribute('aria-label',active?'Return to landing page':'Open Oscilloscope Studio');skip.href=active?'#studio':'#signal-lab';
  if(active){window.scrollTo(0,0);layout();}else{social.open=true;expanded();if(changed)requestAnimationFrame(()=>window.scrollTo(0,landingScroll));}
  metrics();
 }
 for(const button of document.querySelectorAll('[data-studio-panel]'))button.addEventListener('click',()=>openPanel(button.dataset.studioPanel));
 for(const panel of Object.values(panels)){panel.querySelector('[data-close-panel]').addEventListener('click',()=>panel.close());panel.addEventListener('close',expanded);panel.addEventListener('click',event=>{if(event.target===panel){const r=panel.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)panel.close();}});}
 byId('studio-scope-tab').addEventListener('click',()=>{closeModals();byId('scope').focus({preventScroll:true});});
 for(const id of ['cursor-a','cursor-b'])byId(id).addEventListener('click',()=>{if(panels.tools.open)panels.tools.close();byId('scope').focus({preventScroll:true});});
 byId('studio-preset').addEventListener('change',event=>{if(event.target.value!=='custom')applyPreset(event.target.value);});
 byId('controls').addEventListener('input',()=>{byId('studio-preset').value='custom';});byId('controls').addEventListener('change',()=>{byId('studio-preset').value='custom';});
 skip.addEventListener('click',event=>{if(active){event.preventDefault();closeModals();byId('scope').focus({preventScroll:true});}});
 document.addEventListener('pointerdown',event=>{if(active&&!wideFooter.matches&&social.open&&!social.contains(event.target))social.open=false;});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&active){closeModals();if(!wideFooter.matches)social.open=false;}});
 window.addEventListener('hashchange',sync);window.addEventListener('pageshow',sync);wide.addEventListener('change',layout);wideFooter.addEventListener('change',()=>{social.open=!active||wideFooter.matches;metrics();});window.addEventListener('resize',()=>{metrics();requestAnimationFrame(redraw);});window.visualViewport?.addEventListener('resize',metrics);
 const observer=new ResizeObserver(metrics);observer.observe(header);observer.observe(footer);studioController={sync};sync();
 return {sync,openPanel};
}
