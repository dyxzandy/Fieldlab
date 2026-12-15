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
const amber='#c25207';
const format=n=>n<.01?+n.toPrecision(2):+n.toFixed(2);

// Use a short step on the ray through the actual centre, so perspective
// remains correct even for bodies well away from the camera's target.
export function projectForce(center,force,camera,w,h){
  const magnitude=Math.hypot(force.x,force.y,force.z);
  if(!(magnitude>1e-8))return null;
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
  const length=Math.min(116,44+24*Math.sqrt(magnitude*(1-facing*facing)));
  return {x,y,magnitude,ux,uy,length}
}

// A mounted weight belongs to the host's rigid body. Both its mass and
// position contribute to the centre used for the force in the solver.
export function forceMarks(view,w,h,grips=[]){
  const marks=[];
  for(const model of view.models.values()){
    const {part:p,center}=model.userData;
    if(!model.visible||!moving(p)||p.mount||p.locked||!(p.force||p.upForce||p.sideForce))continue;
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
      // At a canvas edge let the head stay on-screen and move the tail back.
      const room=(v,u,bound)=>Math.abs(u)<1e-6?Infinity:((u>0?bound-8:8)-v)/u;
      const space=Math.min(room(mark.x,mark.ux,w),room(mark.y,mark.uy,h));
      mark.length=Math.max(28,Math.min(mark.length,space));
      if(space<28){
        mark.x-=(28-space)*mark.ux;mark.y-=(28-space)*mark.uy;
      }
    }
    mark.label='F '+format(mark.magnitude)+' N';
    mark.part=p;
    marks.push(mark)
  }
  return marks;
}

function arrow(c,{x,y,ux,uy,length,endOn}){
  c.save();
  c.translate(x,y);
  c.lineJoin='round';c.lineCap='round';
  if(endOn){
    // Standard vector notation for an arrowhead or tail viewed head-on.
    c.beginPath();c.arc(0,0,9,0,Math.PI*2);
    c.lineWidth=5;c.strokeStyle='#fff';c.stroke();
    c.fillStyle='#fff';c.fill();
    c.lineWidth=2.5;c.strokeStyle=amber;c.stroke();
    c.beginPath();
    if(endOn>0){c.arc(0,0,3.3,0,Math.PI*2);c.fillStyle=amber;c.fill()}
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
    c.fillStyle=amber;c.fill()
  }
  c.restore()
}

// Try both sides of the tip, then above and below. Prefer an unclipped
// reading that covers neither an existing label nor any other arrowhead.
function caption(c,mark,w,h,busy){
  const {x,y,ux,uy,length,label}=mark;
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
  c.fillStyle='#fffaf4';c.fill();c.strokeStyle='#e2b591';c.lineWidth=1;c.stroke();
  c.fillStyle='#933900';c.fillText(label,best.x,best.y+.5);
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
    for(const m of marks)caption(c,m,w,h,busy);
    const text='Applied forces. '+marks.map(m=>m.part.kind+' '+m.part.id+' '+format(m.magnitude)+' N'+
      (m.endOn>0?' toward you':m.endOn<0?' away from you':'')).join(', ');
    if(layer.getAttribute('aria-label')!==text)layer.setAttribute('aria-label',text);
    if(layer.hidden)layer.hidden=false
  }
  return draw;
}
