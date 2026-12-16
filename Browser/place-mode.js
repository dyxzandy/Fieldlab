import {Vector3} from 'three';

// Project from the same snapped anchor used for insertion. The end marker
// distinguishes the two directions of a ramp, even on a square footprint.
export function projectFootprint(source,anchor,yaw,camera,w,h){
  if(!anchor || !(w>0 && h>0 && source.length>0 && source.width>0))return null;
  const angle=yaw*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
  const point=new Vector3();
  function project(x,z){
    point.set(anchor.x+cos*x+sin*z,anchor.y??0,anchor.z-sin*x+cos*z).project(camera);
    if(!Number.isFinite(point.x+point.y+point.z)||Math.abs(point.z)>1)return null;
    return [(point.x+1)*w/2,(1-point.y)*h/2]
  }
  const center=project(0,0);
  if(!center)return null;
  const x=source.offsetX||0,z=source.offsetZ||0,l=source.length/2,d=source.width/2;
  const corners=[project(x-l,z-d),project(x+l,z-d),project(x+l,z+d),project(x-l,z+d)];
  // The near plane can intersect a large kit at high magnification.
  return {center,corners:corners.every(Boolean)?corners:[],end:project(x+l,z)}
}

export function createPlaceMode({$,icon,pic,view,point,place,change,preview}){
  const scene=$('#scene'),canvas=$('#world');
  const ghost=document.createElement('div');
  ghost.id='placeGhost';
  ghost.hidden=true;
  ghost.setAttribute('aria-hidden','true');
  ghost.innerHTML='<svg><polygon/><circle r="4"/><circle r="3"/></svg>';
  const outline=ghost.querySelector('polygon'),[dot,end]=ghost.querySelectorAll('circle');
  const bar=document.createElement('div');
  bar.id='placeBar';bar.className='float';bar.hidden=true;
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','Repeat placement');
  bar.innerHTML=
    '<button id="placePick" type="button" class="alt" title="Choose equipment" aria-label="Choose equipment">'+icon('LayoutGrid')+'</button>'+
    '<div class="placeInfo" role="status"><strong></strong><span></span></div>'+
    '<button id="placeRotate" type="button" title="Rotate 90° (R) · Use [ and ] for smaller turns">'+icon('RotateCcw')+'<span></span></button>'+
    '<button id="placeDone" type="button" class="primary" title="Finish placing (Esc)">Done</button>';
  const title=bar.querySelector('strong'),hint=bar.querySelector('.placeInfo span');
  const pick=bar.querySelector('#placePick'),turn=bar.querySelector('#placeRotate');
  scene.append(ghost,bar);
  let enabled=false,source=null,yaw=0,pointer=null;
  const active=()=>enabled,ready=()=>!!source;
  function hide(){
    pointer=null;
    ghost.hidden=true
  }
  const gesture=window.matchMedia?.('(pointer: coarse)').matches?'Tap':'Click';
  function setHint(valid=true,info){
    const text=!source?'Pick a tool or setup':!valid?'Tilt the view to place':
      info?.blocked?'Check clearance':info?.waterDrop?'Drop above water':
      info?.probe?'Insert probe':info?.balance?'Place on balance':info?.moved?'Moved clear · Hold X to bypass':gesture+' to place · Drag to pan';
    if(hint.textContent!==text)hint.textContent=text
  }
  function refresh(){
    if(!source||!pointer||!view?.camera)return;
    const at=point(pointer,source.kind);
    const anchor=at&&preview?preview(source,at,yaw):at;
    setHint(!!anchor,anchor);
    ghost.classList.toggle('adjusted',!!anchor?.moved);
    ghost.classList.toggle('blocked',!!anchor?.blocked);
    const shape=projectFootprint(source,anchor,yaw,view.camera,canvas.clientWidth,canvas.clientHeight);
    ghost.hidden=!shape;
    if(!shape)return;
    ghost.style.top=canvas.offsetTop+'px';
    outline.setAttribute('points',shape.corners.join(' '));
    for(const [circle,at] of [[dot,shape.center],[end,shape.end]]){
      circle.style.display=at?'':'none';
      if(at){circle.setAttribute('cx',at[0]);circle.setAttribute('cy',at[1])}
    }
  }
  function rotate(deg){
    yaw=(yaw+deg+360)%360;
    turn.querySelector('span').textContent=yaw+'°';
    turn.setAttribute('aria-label','Rotate 90 degrees, currently '+yaw+' degrees');
    refresh()
  }
  function set(on,item){
    hide();
    enabled=on;source=item;yaw=0;
    scene.classList.toggle('placing',enabled);
    scene.classList.toggle('placingReady',ready());
    bar.hidden=!enabled;
    turn.hidden=!source;
    title.textContent=source?.title||'Repeat placement';
    title.title=title.textContent;
    pick.innerHTML=source?.kind?pic(source.kind):icon(source?'Layers3':'LayoutGrid');
    setHint();
    if(source)rotate(0);
    change()
  }
  function arm(on){if(enabled!==on)set(on,null)}
  function choose(src){set(true,src)}
  function cancel(){arm(false)}
  pick.onclick=()=>$('#tabs [data-tab="tools"]').click();
  turn.onclick=()=>rotate(90);
  bar.querySelector('#placeDone').onclick=cancel;
  function key(e){
    if(!enabled||e.ctrlKey||e.metaKey||e.altKey||e.target?.isContentEditable||
       /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)||$('dialog')?.open)return false;
    const step=e.shiftKey?1:15;
    const delta={KeyR:90,BracketLeft:-step,BracketRight:step}[e.code];
    if(e.key==='Escape')cancel();
    else if(source&&delta){if(!e.repeat)rotate(delta)}
    else return false;
    e.preventDefault();
    return true
  }
  function tap(e){
    if(!source)return;
    const anchor=point(e,source.kind);
    setHint(!!anchor);
    if(anchor){place(source,anchor,yaw);refresh()}
  }
  function follow(e){
    if(!source||e.buttons||e.pointerType==='touch')return hide();
    pointer={clientX:e.clientX,clientY:e.clientY};
    refresh()
  }
  return {active,ready,arm,choose,cancel,tap,follow,hide,key,refresh}
}
