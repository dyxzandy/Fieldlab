import {WORLD_LIMIT} from './catalog.js';

// Translate the orbit target and camera together. Forward follows the camera's
// heading on the floor even in a top view. Vertical travel is independent.
export function moveCamera(view,keys,seconds,fast=false){
  const {target,distance,azimuth,elevation}=view;
  const side=keys.has('D')-keys.has('A'),forward=keys.has('W')-keys.has('S'),up=keys.has('E')-keys.has('Q');
  const amount=Math.hypot(side,forward,up);
  if(!amount||!(seconds>0)||!(distance>0)||
     ![seconds,distance,azimuth,elevation,target.x,target.y,target.z].every(Number.isFinite))return false;
  // Travel roughly one viewport height each second. Avoid giant steps on
  // distant views or a long frame after a tab has been in the background.
  const step=Math.min(distance*.35,500)*Math.min(seconds,.08)*(fast?4:1)/amount;
  const c=Math.cos(azimuth),s=Math.sin(azimuth);
  // A previous pan may already be beyond the design boundary. Allow a smooth
  // return from there without snapping a different axis into range.
  const move=(n,d,min=-WORLD_LIMIT)=>d>0?n+Math.min(d,Math.max(0,WORLD_LIMIT-n)):
    n+Math.max(d,Math.min(0,min-n));
  const x=move(target.x,step*(side*c-forward*s));
  const z=move(target.z,step*(-side*s-forward*c));
  const minY=Math.max(.01,.025*distance)-distance*Math.sin(elevation);
  const y=move(target.y,step*up,minY);
  if(x===target.x&&y===target.y&&z===target.z)return false;
  view.autoFit=false;
  target.set(x,y,z);
  view.positionCamera();
  return true
}

export function createExplore({$,icon,view,change}){
  const scene=$('#scene'),launch=$('#explore');
  const title=launch.title;
  const pad=document.createElement('div');
  pad.id='flightControls';
  pad.hidden=true;
  pad.className='float';
  pad.setAttribute('role','group');
  pad.setAttribute('aria-label','Explore the canvas. Hold a direction to move the camera.');
  const button=(key,label,art,word='')=>
    '<button type="button" data-fly="'+key+'" title="'+label+' ('+key+')" aria-label="'+label+
    '" aria-keyshortcuts="'+key+'">'+icon(art)+'<span>'+word+'</span><kbd>'+key+'</kbd></button>';
  pad.innerHTML='<div class="flightPad">'+
    button('W','Forward','ChevronUp')+button('A','Left','ChevronLeft')+
    button('S','Back','ChevronDown')+button('D','Right','ChevronRight')+'</div>'+
    '<div class="flightLift">'+button('E','Rise','ChevronUp','Up')+button('Q','Descend','ChevronDown','Down')+'</div>'+
    '<div><button type="button" id="flightFast" title="Travel faster (hold Shift)" aria-pressed="false">Fast</button>'+
    '<button type="button" id="flightDone" class="primary" title="Exit Explore (Esc)" aria-keyshortcuts="Escape">Done</button></div>';
  scene.append(pad);
  const buttons=[...pad.querySelectorAll('[data-fly]')];
  const boost=$('#flightFast'),done=$('#flightDone');
  const held=new Set(),touches=new Map(),keys=new Set();
  let frame=0,last=0,enabled=false,fast=false,shift=false;
  const editing=t=>t?.isContentEditable||t?.closest?.('input,select,textarea,[role="dialog"],[role="menu"]');
  function tick(now){
    if(!enabled||document.hidden||$('dialog[open]')||editing(document.activeElement))return stop();
    moveCamera(view,keys,(now-last)*.001,fast||shift);
    last=now;
    frame=requestAnimationFrame(tick)
  }
  function sync(){
    keys.clear();
    for(const k of held)keys.add(k);
    for(const k of touches.values())keys.add(k);
    for(const b of buttons)b.classList.toggle('held',keys.has(b.dataset.fly));
    boost.setAttribute('aria-pressed',fast||shift);
    if(keys.size&&!frame){
      last=performance.now();
      moveCamera(view,keys,1/60,fast||shift);
      frame=requestAnimationFrame(tick)
    }else if(!keys.size&&frame){
      cancelAnimationFrame(frame);frame=0
    }
  }
  function stop(){
    held.clear();touches.clear();shift=false;sync()
  }
  function set(on){
    if(enabled===on||!view)return;
    enabled=on;fast=false;stop();
    scene.classList.toggle('exploring',on);pad.hidden=!on;
    launch.setAttribute('aria-pressed',on);
    launch.title=on?'Exit Explore (Esc)':title;
    change()
  }
  function cancel(){set(false)}
  launch.setAttribute('aria-controls',pad.id);
  launch.setAttribute('aria-pressed','false');
  boost.onclick=()=>{fast=!fast;sync()};
  done.onclick=()=>{cancel();launch.focus({preventScroll:true})};
  for(const b of buttons){
    b.onpointerdown=e=>{
      if(!enabled||e.button!==0)return;
      e.preventDefault();
      if(editing(document.activeElement))b.focus({preventScroll:true});
      b.setPointerCapture(e.pointerId);
      touches.set(e.pointerId,b.dataset.fly);sync()
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
      if(touches.delete(e.pointerId))sync()
    };
    // Button activation from a keyboard or assistive technology.
    b.onclick=e=>{if(enabled&&!e.detail)moveCamera(view,new Set([b.dataset.fly]),.08,fast||shift)}
  }
  window.addEventListener('keydown',e=>{
    if(!enabled||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.isComposing||
       editing(e.target)||$('dialog[open]')||$('#extra:not([hidden]),#canvasOptions:not([hidden])'))return;
    if(e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();cancel();return
    }
    if(e.key==='Shift'){shift=true;sync();return}
    if(!/^Key[WASDQE]$/.test(e.code))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat){held.add(e.code.slice(3));shift=e.shiftKey;sync()}
  },true);
  window.addEventListener('keyup',e=>{
    if(!enabled)return;
    if(e.key==='Shift'){shift=false;sync()}
    if(e.code?.startsWith('Key')&&held.delete(e.code.slice(3)))sync()
  },true);
  window.addEventListener('blur',()=>{if(enabled)stop()});
  document.addEventListener('visibilitychange',()=>{if(enabled&&document.hidden)stop()});
  document.addEventListener('focusin',e=>{if(enabled&&editing(e.target))stop()});
  return {active:()=>enabled,toggle:()=>set(!enabled),cancel}
}
