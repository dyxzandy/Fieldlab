// Force readouts and graphs use the solver's world frame. X and Z turn with
// the body while the vertical control always acts along the world's Y axis.
import {Vec3} from 'cannon-es';
import {Vector3} from 'three';
import {moving,rotation} from './catalog.js';

export function appliedVector(p){
  if(!p.force&&!p.sideForce)return {x:0,y:p.upForce,z:0};
  const {x,y,z}=rotation(p).vmult(new Vec3(p.force,0,p.sideForce));
  return {x,y:y+p.upForce,z}
}

const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const applied={ink:'#c25207',paper:'#fffaf4',edge:'#e2b591',text:'#933900'};
const magnetic={ink:'#4c53b7',paper:'#f6f7ff',edge:'#aeb7e3',text:'#323d91'};
const electric={ink:'#087f78',paper:'#f0fcfa',edge:'#8fcfc6',text:'#04615c'};
const format=n=>n<.01?+n.toPrecision(2):+n.toFixed(2);

// Use a short step on the ray through the actual centre, so perspective
// remains correct even for bodies well away from the camera's target.
export function projectForce(center,force,camera,w,h,scale=1){
  const magnitude=Math.hypot(force.x,force.y,force.z);
  if(!(magnitude*scale>1e-8))return null;
  const a=center.clone().project(camera);
  if(Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z))>1)return null;
  const x=(1+a.x)*w/2,y=(1-a.y)*h/2;
  const toEye=new Vector3().subVectors(camera.position,center);
  const facing=toEye.clone().normalize().dot(force)/magnitude;
  if(Math.abs(facing)>.9986)return {x,y,magnitude,endOn:Math.sign(facing),ux:0,uy:0,length:0};
  const b=center.clone().addScaledVector(force,.001*toEye.length()/magnitude).project(camera);
  const dx=(b.x-a.x)*w,dy=(a.y-b.y)*h,n=Math.hypot(dx,dy);
  const ux=dx/n,uy=dy/n;
  // Length is a visual cue. Keep low forces visible, cap large ones, and
  // show the full 3D magnitude in newtons regardless of foreshortening.
  const length=Math.min(116,44+24*Math.sqrt(magnitude*scale*(1-facing*facing)));
  return {x,y,magnitude,ux,uy,length}
}

// At a canvas edge let the head stay on-screen and move the tail back.
function clipShaft(mark,w,h,min){
  const {ux,uy}=mark;
  const room=(v,u,bound)=>Math.abs(u)<1e-6?Infinity:((u>0?bound-8:8)-v)/u;
  const space=Math.min(room(mark.x,ux,w),room(mark.y,uy,h));
  mark.length=Math.max(min,Math.min(mark.length,space));
  if(space<min){
    mark.x-=(min-space)*ux;mark.y-=(min-space)*uy
  }
}

// Show the resultant vector from all sources, including pinned sources.
// A probe reports E in N/C. It has no test charge or force of its own.
function fieldMark(view,p,w,h){
  const field=p.electricField||p.fieldForce;
  if(!field)return;
  const probe=!!p.electricField,magnet=!!p.fieldTorque;
  const origin=new Vector3().copy(p.fieldCenter);
  const mark=projectForce(origin,field,view.camera,w,h,probe ? .0002 : magnet ? 1 : 1e6);
  if(!mark)return;
  const n=mark.magnitude;
  const value=probe?+n.toPrecision(3)+' N/C':magnet?format(n)+' N':format(n*1e6)+' µN';
  mark.label=(probe?'E ':magnet?'Mag ':'Elec ')+value;
  mark.description=(probe?'Electric field ':magnet?'Magnetic force ':'Electric force ')+value;
  mark.tone=magnet?magnetic:electric;
  mark.part=p;
  if(!mark.endOn){
    // Opposed forces need separate shafts when bodies approach one another.
    const shift=probe?0:9;
    mark.x-=mark.uy*shift;mark.y+=mark.ux*shift;
    mark.length=Math.min(76,mark.length*.78);
    clipShaft(mark,w,h,24)
  }
  return mark
}

// A mounted weight belongs to the host's rigid body. Both its mass and
// position contribute to the centre used for the force in the solver.
export function forceMarks(view,w,h,grips=[]){
  const marks=[],fields=[];
  for(const model of view.models.values()){
    const {part:p,center}=model.userData;
    if(!model.visible||!moving(p)||p.mount)continue;
    const field=fieldMark(view,p,w,h);
    if(field)fields.push(field);
    if(p.locked||!(p.force||p.upForce||p.sideForce))continue;
    const load=p.payload&&view.parts.find(piece=>piece.mount===p.id);
    const origin=load?center.clone().lerp(view.models.get(load.id).userData.center,p.payload/(p.mass+p.payload)):center;
    const mark=projectForce(origin,appliedVector(p),view.camera,w,h);
    if(!mark)continue;
    if(!mark.endOn){
      // Shift the shaft sideways if a size grip or the launch arrow would
      // mask the direction. The world-space force itself stays unchanged.
      const {ux,uy}=mark;
      let shift=0;
      if(view.arrow.visible&&p.id===view.selectedId){
        const launch=new Vector3(0,1,0).applyQuaternion(view.arrow.quaternion);
        const velocity=projectForce(center,launch,view.camera,w,h);
        if(velocity&&velocity.ux*ux+velocity.uy*uy>.92)shift=ux<0?14:-14
      }
      for(const grip of grips){
        const dx=grip.x-mark.x,dy=grip.y-mark.y;
        const along=dx*ux+dy*uy,across=dy*ux-dx*uy;
        if(along>0&&along<mark.length+16&&Math.abs(across-shift)<21)
          shift=across<0?23:-23;
      }
      mark.x-=uy*shift;mark.y+=ux*shift;
      clipShaft(mark,w,h,28)
    }
    mark.label='F '+format(mark.magnitude)+' N';
    mark.part=p;
    marks.push(mark)
  }
  // In a crowded field prioritize the selected instrument. Keep all shafts
  // visible, but avoid burying the apparatus under dozens of labels.
  for(const mark of fields){
    mark.hideLabel=fields.length>6&&view.selectedId!==mark.part.id;
    marks.push(mark)
  }
  return marks;
}

function arrow(c,{x,y,ux,uy,length,endOn,tone=applied}){
  c.save();
  c.translate(x,y);
  c.lineJoin='round';c.lineCap='round';
  if(endOn){
    // Standard vector notation for an arrowhead or tail viewed head-on.
    c.beginPath();c.arc(0,0,9,0,Math.PI*2);
    c.lineWidth=5;c.strokeStyle='#fff';c.stroke();
    c.fillStyle='#fff';c.fill();
    c.lineWidth=2.5;c.strokeStyle=tone.ink;c.stroke();
    c.beginPath();
    if(endOn>0){c.arc(0,0,3.3,0,Math.PI*2);c.fillStyle=tone.ink;c.fill()}
    else{c.moveTo(-4,-4);c.lineTo(4,4);c.moveTo(-4,4);c.lineTo(4,-4);c.stroke()}
  }else{
    c.rotate(Math.atan2(uy,ux));
    c.beginPath();
    c.moveTo(0,-1.9);c.lineTo(length-12,-1.9);c.lineTo(length-14,-6.5);
    c.lineTo(length,0);
    c.lineTo(length-14,6.5);c.lineTo(length-12,1.9);c.lineTo(0,1.9);
    c.arc(0,0,3.7,.54,Math.PI*2-.54);
    c.closePath();
    c.lineWidth=3.5;c.strokeStyle='#fff';c.stroke();
    c.fillStyle=tone.ink;c.fill()
  }
  c.restore()
}

// Try both sides of the tip, then above and below. Prefer an unclipped
// reading that covers neither an existing label nor any other arrowhead.
function caption(c,mark,w,h,busy){
  const {x,y,ux,uy,length,label,tone=applied}=mark;
  const tx=x+ux*length,ty=y+uy*length;
  const rx=Math.ceil(c.measureText(label).width/2)+7,ry=11;
  let best,score=Infinity;
  const sides=mark.endOn?[[1,0],[0,-1],[-1,0],[0,1]]:
    [[ux,uy],[uy,-ux],[-uy,ux],[0,-1],[0,1],[1,0],[-1,0]];
  for(const [dx,dy] of sides){
    const reach=(mark.endOn?17:8)+Math.min(rx/Math.abs(dx),ry/Math.abs(dy));
    const px=tx+dx*reach,py=ty+dy*reach;
    const cx=clamp(px,rx+4,w-rx-4),cy=clamp(py,ry+4,h-ry-4);
    let penalty=Math.abs(px-cx)+Math.abs(py-cy);
    for(const b of busy){
      if(Math.abs(cx-b.x)<rx+b.rx&&Math.abs(cy-b.y)<ry+b.ry)penalty+=100;
    }
    if(penalty<score){score=penalty;best={x:cx,y:cy,rx,ry}}
    if(!score)break
  }
  busy.push(best);
  c.beginPath();
  const left=best.x-rx,top=best.y-ry;
  if(c.roundRect)c.roundRect(left,top,2*rx,2*ry,5);
  else c.rect(left,top,2*rx,2*ry);
  c.fillStyle=tone.paper;c.fill();c.strokeStyle=tone.edge;c.lineWidth=1;c.stroke();
  c.fillStyle=tone.text;c.fillText(label,best.x,best.y+.5);
}

export function forceLayer(view){
  // A single screen-space layer serves both WebGL and the 2D renderer. Keep
  // it behind the ruler and handles and completely outside hit testing.
  const canvas=view.canvas,layer=document.createElement('canvas');
  layer.id='forceVectors';layer.hidden=true;layer.setAttribute('role','img');
  layer.style.cssText='position:absolute;pointer-events:none';
  canvas.after(layer);
  const c=layer.getContext('2d'),handles=document.getElementById('resizeHandles');
  // Switching inspector tabs can expose grips without re-rendering the lab.
  new ResizeObserver(draw).observe(handles);
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const busy=[];
    if(!handles.hidden)for(const b of handles.children){
      if(!b.hidden)busy.push({x:parseFloat(b.style.left),y:parseFloat(b.style.top),rx:16,ry:16});
    }
    const marks=c&&view.forceVisible&&!view.electrical&&w>0&&h>0?forceMarks(view,w,h,busy):[];
    if(!marks.length){if(!layer.hidden)layer.hidden=true;return}
    const ratio=view.renderer.getPixelRatio();
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(layer.width!==width||layer.height!==height){layer.width=width;layer.height=height}
    Object.assign(layer.style,{left:canvas.offsetLeft+'px',top:canvas.offsetTop+'px',width:w+'px',height:h+'px'});
    c.setTransform(width/w,0,0,height/h,0,0);c.clearRect(0,0,w,h);
    c.font='600 12px Inter, Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
    for(const m of marks){
      arrow(c,m);
      for(const d of [0,.5,1])busy.push({x:m.x+m.ux*m.length*d,y:m.y+m.uy*m.length*d,rx:7,ry:7});
    }
    for(const m of marks)if(!m.hideLabel)caption(c,m,w,h,busy);
    const text='Forces and fields. '+marks.map(m=>m.part.kind+' '+m.part.id+' '+(m.description||format(m.magnitude)+' N')+
      (m.endOn>0?' toward you':m.endOn<0?' away from you':'')).join(', ');
    if(layer.getAttribute('aria-label')!==text)layer.setAttribute('aria-label',text);
    if(layer.hidden)layer.hidden=false
  }
  return draw;
}
