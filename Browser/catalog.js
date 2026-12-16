import {fixtureOverlap,solidBody} from './colliders.js';
import {isFixture,fixtureValues} from './fixture-parts.js';
import {allTools,toolByKind,toolParams,isTool} from './tools.js';
// Dimensions for each piece before scaling, in metres. Masses in kilograms.
import {Vec3,Quaternion} from 'cannon-es';
export const DEG=Math.PI/180;
// Keep the design-file envelope wide while retaining millimetre precision
// in Unity's single-precision transforms. Trials continue across the plane.
export const WORLD_LIMIT=10000;
const sizes={
  Cart:[.16,.105,.078,.5], Block:[.105,.095,.09,.4], Mass:[.075,.075,.075,.5],
  Ramp:[.54,.225,0], Mat:[.46,.235,.003], Ball:[.1,.1,.1,.2], Marble:[.052,.052,.052,.17],
  Cylinder:[.08,.08,.14,.6], Puck:[.1,.1,.032,.24], Domino:[.025,.063,.135,.1],
  Plank:[.34,.10,.026,.45], Crate:[.14,.14,.14,.75], Wheel:[.145,.046,.145,.42],
  Cone:[.10,.10,.145,.24], Hoop:[.185,.033,.185,.25], Beam:[.5,.085,.04,.55],
  Platform:[.4,.24,.07], Wall:[.32,.04,.15], Bumper:[.25,.047,.073],
  Post:[.065,.065,.24], Steps:[.45,.225,.18], Wedge:[.22,.18,.10],
  Trampoline:[.28,.24,.038], Conveyor:[.48,.235,.033], Ice:[.46,.235,.004],
  Sand:[.46,.235,.007], Anchor:[.07,.07,.09],
  Spring:[0,0,0], Rope:[0,0,0], Rod:[0,0,0], Hinge:[0,0,0], Gate:[.055,.26,.23]
};
// The rigid-body mass is independent of readings such as fluid mass or load.
// All instruments start pinned, so existing experiments stay in place.
for(const d of allTools)sizes[d.kind]=[...d.size,.25];
const lengths=new Set('Ramp Mat Platform Wall Bumper Steps Wedge Trampoline Conveyor Ice Sand'.split(' '));
const supports=new Set('Ramp Mat Platform Trampoline Conveyor Ice Sand'.split(' '));
const links=new Set(['Spring','Rope','Rod','Hinge']);
const coefficient={Mat:.36, Platform:.3, Wall:.3, Bumper:.3, Post:.3, Steps:.3, Wedge:.3, Trampoline:.3, Conveyor:.6, Ice:.015, Sand:.72, Anchor:.3};
const restitution={Ball:.82, Bumper:.94, Trampoline:.96};
export const moving=p=>!!p&&!!sizes[p.kind]?.[3];
export const link=p=>!!p&&links.has(p.kind);
export const stretch=p=>!!p&&lengths.has(p.kind);
export const rotation=p=>p.quat ? new Quaternion(...p.quat) :
   new Quaternion().setFromEuler(p.roll*DEG,p.yaw*DEG,p.pitch*DEG,'YZX');
export const orientation=p=>rotation(p).toArray();
export function launch(p){
  const v=rotation(p).vmult(new Vec3(p.speed,0,p.sideSpeed));
  v.y+=p.upSpeed;
  if(p.locks&1)v.x=0;
  if(p.locks&2)v.y=0;
  if(p.locks&4)v.z=0;
  return v;
}
export function center(p){
  const c=rotation(p).vmult(new Vec3(0,p.height*p.scale/2,0));
  c.x+=p.x; c.y+=p.y; c.z+=p.z;
  return c;
}
export function make(kind,id,x=0,z=0){
  const [length,width,h,mass=0]=sizes[kind];
  const angle=kind==='Ramp'?18:0;
  const tool=toolByKind(kind);
  return {id,kind,x,y:0,z,yaw:0,pitch:0,tilt:0,roll:0,lift:0,scale:1,length,width,
    height:angle ? length*Math.tan(angle*DEG) : h, mass,angle,
    mu:coefficient[kind]??.18,bounce:restitution[kind]??(mass&&!tool?-1:0),
    force:0,upForce:0,sideForce:0,speed:kind==='Conveyor'?.6:0,upSpeed:0,sideSpeed:0,
    spinX:0,spinY:0,spinZ:0,drag:0,gravityScale:1,locked:!!tool,locks:0,free:!!tool,...(tool?{station:id,params:toolParams(tool)}:{}),
    velocity:0,distance:0,payload:0,mount:0,support:0,a:0,b:0,stiffness:18,damping:.6,
    gateTime:0,gateCount:0,gateSpeed:0,beltTravel:0,quat:null};
}
export function normalize(parts){
  for(const p of parts){
    const defaults=make(p.kind,p.id);
    for(const k in defaults) if(p[k]===undefined)p[k]=defaults[k];
  }
  return parts;
}
export function attach(parts,kind,id,a,b){
  if(!links.has(kind)||a===b||parts.some(p=>p.id===id))return null;
  const A=parts.find(p=>p.id===a), B=parts.find(p=>p.id===b);
  if([A,B].some(p=>!p||link(p)||p.kind==='Gate'||p.mount) ||
     ![A,B].some(p=>moving(p)&&!p.locked) ||
     parts.some(p=>p.kind===kind&&((p.a===a&&p.b===b)||(p.a===b&&p.b===a))))return null;
  return {...make(kind,id),a,b,length:Math.max(.01,center(A).distanceTo(center(B)))};
}

const up=new Vec3(0,1,0);
const axes=[new Vec3(1,0,0),up,new Vec3(0,0,1)];
const half=(p,k)=>p[k]*p.scale*.5;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const spherical=p=>p.kind==='Ball'||p.kind==='Marble';
const drum=p=>['Cylinder','Puck','Post','Mass'].includes(p.kind);
const rim=p=>p.kind==='Wheel'||p.kind==='Hoop';
const circular=p=>drum(p)||p.kind==='Cone'||p.kind==='Anchor';
const axesOfSize=['length','width','height'];
// Parts keep dimensions in metres before the uniform scale. A diameter is
// one physical input even if it defines two or three axes of a collider.
export function sizeAxes(p){
  if(link(p))return [];
  if(spherical(p))return ['length'];
  if(rim(p))return ['length','width'];
  if(circular(p))return ['length','height'];
  return axesOfSize
}
export function sizeLimits(p,key){
  if(key==='length'&&stretch(p))return [.15,1.5];
  if(key==='height'&&p.kind==='Ramp')return [p.length*Math.tan(DEG),p.length*Math.tan(75*DEG)];
  const initial=sizes[p.kind][axesOfSize.indexOf(key)];
  return [initial*.5,initial*3]
}
export {cartGeometry} from './colliders.js';
export function resetSize(p){
  if(link(p))return;
  [p.length,p.width,p.height]=sizes[p.kind];
  p.scale=1;
  applyDimensions(p)
}
export function applyDimensions(p){
  if(link(p))return;
  const defaults=sizes[p.kind];
  for(const key of axesOfSize){
    if(key==='height'&&p.kind==='Ramp')continue;
    const [min,max]=sizeLimits(p,key);
    const val=p[key]||defaults[axesOfSize.indexOf(key)];
    p[key]=clamp(val,min,max)
  }
  if(spherical(p)||circular(p))p.width=p.length;
  if(spherical(p)||rim(p))p.height=p.length;
  if(p.kind==='Ramp')p.height=p.length*Math.tan(p.angle*DEG)
}
// Size controls show the final physical dimensions, including uniform scale.
export function sizeFields(p){
  const units=p.scale*100,keys=sizeAxes(p);
  return keys.map(key=>{
    const [low,high]=sizeLimits(p,key);
    const label=key==='length'?(keys.length<3?'Diameter':'Length X'):key==='width'?'Width Z':p.kind==='Ramp'?'Rise Y':'Height Y';
    return {key,label,min:low*units,max:high*units,value:p[key]*units}
  })
}
export function setSizeCm(p,key,value){
  if(!Number.isFinite(value)||!sizeAxes(p).includes(key))return;
  const [min,max]=sizeLimits(p,key);
  const metres=clamp(value/(100*p.scale),min,max);
  if(key==='height'&&p.kind==='Ramp')p.angle=Math.atan2(metres,p.length)/DEG;
  else p[key]=metres;
  applyDimensions(p)
}

// Projection onto a candidate support normal. Round solids use their radius
// so balls do not hover on an incline.
function radius(p,q,normal){
  const n=q.conjugate().vmult(normal);
  const l=half(p,'length'), w=half(p,'width'), h=half(p,'height');
  if(spherical(p))return l;
  if(drum(p))return l*Math.hypot(n.x,n.z)+h*Math.abs(n.y);
  if(rim(p))return l*Math.hypot(n.x,n.y)+w*Math.abs(n.z);
  return l*Math.abs(n.x)+h*Math.abs(n.y)+w*Math.abs(n.z);
}
// One-sided extent accounts for asymmetric solids. In particular the empty
// half of a ramp's enclosing box must remain usable for manual stacking.
function extent(p,q,axis){
  if(!['Ramp','Wedge','Cone','Steps'].includes(p.kind))return radius(p,q,axis);
  const n=q.conjugate().vmult(axis);
  const l=half(p,'length'), w=half(p,'width'), h=half(p,'height');
  if(p.kind==='Cone'){
    const r=l*Math.hypot(n.x,n.z);
    return Math.max(r-h*n.y,r*.18+h*n.y);
  }
  const side=w*Math.abs(n.z);
  if(p.kind==='Steps'){
    let d=-Infinity;
    for(let i=0;i<4;i++)d=Math.max(d,l*((i-1.5)*.5*n.x+.25*Math.abs(n.x))+h*Math.max(-n.y,(1-i*.5)*n.y));
    return side+d;
  }
  return side+Math.max(l*Math.abs(n.x)-h*n.y,h*n.y-(p.kind==='Ramp'?l*n.x:0));
}
function restHeight(p,n=up,point=new Vec3()){
  const q=rotation(p),offset=q.vmult(new Vec3(0,half(p,'height'),0));
  return point.y+((point.x-p.x)*n.x+(point.z-p.z)*n.z+extent(p,q,n.negate())-offset.dot(n))/n.y;
}
function local(p,x,z){
  const c=Math.cos(p.yaw*DEG),s=Math.sin(p.yaw*DEG);
  return {u:(x-p.x)*c-(z-p.z)*s,v:(x-p.x)*s+(z-p.z)*c};
}
function worldXZ(p,r,u,v){
  const c=Math.cos(r.yaw*DEG),s=Math.sin(r.yaw*DEG);
  p.x=r.x+c*u+s*v; p.z=r.z-s*u+c*v;
}
function over(p,r){
  const {u,v}=local(r,p.x,p.z);
  return Math.abs(u)<=half(r,'length')+1e-6&&Math.abs(v)<=half(r,'width')+1e-6;
}
function seat(p,surfaces,edited){
  const carrier=surfaces.find(s=>s.id===p.support&&s.id===edited);
  if(!p.free&&carrier&&p._u!=null&&p._yaw!=null){
    // Keep each rider at its fractional deck position through resizing.
    worldXZ(p,carrier,p._u*carrier.length*carrier.scale,p._v*carrier.width*carrier.scale);
    p.yaw=((carrier.yaw+p._yaw)%360+360)%360;
  }
  p.support=0;p.pitch=p.tilt;p._u=null;
  p.x=clamp(p.x,-WORLD_LIMIT,WORLD_LIMIT);
  p.z=clamp(p.z,-WORLD_LIMIT,WORLD_LIMIT);
  if(p.free){p.y=p.lift;return;}
  p.y=restHeight(p)+p.lift;
  if(!moving(p))return;
  const r=surfaces.find(s=>over(p,s));
  if(!r)return;
  const q=rotation(r),slope=r.kind==='Ramp'?r.angle:0;
  const normal=q.vmult(new Vec3(Math.sin(slope*DEG),Math.cos(slope*DEG),0));
  if(normal.y<.1)return;
  if(r.kind==='Ramp'){
    const delta=((p.yaw-r.yaw)%360+360)%360,reverse=delta>90&&delta<270;
    p.yaw=(r.yaw+(reverse?180:0))%360;
    p.pitch=p.tilt+(r.tilt-slope)*(reverse?-1:1);
    const {u,v}=local(r,p.x,p.z);
    const span=Math.max(0,half(r,'length')-half(p,'length')*Math.abs(Math.cos(p.pitch*DEG)));
    const lane=Math.max(0,half(r,'width')-half(p,'width'));
    worldXZ(p,r,clamp(u,-span,span),clamp(v,-lane,lane));
  }
  const point=q.vmult(new Vec3(0,r.height*r.scale*(slope?.5:1),0));
  point.x+=r.x;point.y+=r.y;point.z+=r.z;
  p.y=Math.max(restHeight(p),restHeight(p,normal,point))+p.lift;
  p.support=r.id;
  const pos=local(r,p.x,p.z);
  p._u=pos.u/(r.length*r.scale);p._v=pos.v/(r.width*r.scale);p._yaw=p.yaw-r.yaw;
}
function mountMass(m,p){
  const v=rotation(p).vmult(new Vec3(0,p.height*p.scale,0));
  m.x=p.x+v.x;m.y=p.y+v.y;m.z=p.z+v.z;
  m.yaw=p.yaw;m.pitch=p.pitch;m.roll=p.roll;
  m.mount=p.id;m.support=p.support;m._heldX=m.x;m._heldZ=m.z;
  p.payload=m.mass;
}

function bounds(p){
  const q=rotation(p),c=center(p);
  return {p,q,c,ax:axes.map(a=>q.vmult(a)),extent:axes.map(a=>radius(p,q,a))};
}
// Separating axes on oriented bodies, with a small contact tolerance.
function overlap(A,B){
  const {p:a}=A,{p:b}=B;
  if(a.support===b.id||b.support===a.id||a.mount===b.id||b.mount===a.id)return false;
  const delta=A.c.vsub(B.c);
  if(Math.abs(delta.x)>=A.extent[0]+B.extent[0]-.002||
     Math.abs(delta.y)>=A.extent[1]+B.extent[1]-.002||
     Math.abs(delta.z)>=A.extent[2]+B.extent[2]-.002)return false;
  const candidates=[...A.ax,...B.ax];
  if(spherical(a)||spherical(b))candidates.push(delta.clone());
  for(const x of A.ax)for(const y of B.ax)candidates.push(x.cross(y));
  for(const [shape,other] of [[A,B],[B,A]]){
    const {p,q}=shape;
    if(p.kind==='Hoop'){
      const d=q.conjugate().vmult(delta);
      const inside=p.length*(.5-.012/.185)*p.scale;
      const clearance=spherical(other.p)?half(other.p,'length'):
        Math.hypot(other.p.length,other.p.height,other.p.width)*other.p.scale/2;
      if(Math.hypot(d.x,d.y)+clearance<=inside+.001)return false;
    }
    if(p.kind==='Ramp')candidates.push(q.vmult(new Vec3(Math.tan(p.angle*DEG),1,0)));
    if(p.kind==='Wedge')for(const dir of [-1,1])candidates.push(q.vmult(new Vec3(2*dir*p.height/p.length,1,0)));
  }
  for(const n of candidates){
    if(n.normalize()<1e-6)continue;
    const d=n.dot(delta),neg=n.negate();
    if(extent(a,A.q,neg)+extent(b,B.q,n)-d<.002 ||
       extent(a,A.q,n)+extent(b,B.q,neg)+d<.002)return false;
  }
  return true;
}

export function arrange(parts,edited=0){
  if(parts.some(p=>p.scale===undefined||p.tilt===undefined))normalize(parts);
  const sorted=parts.filter(p=>p.id!==edited).concat(parts.filter(p=>p.id===edited));
  const pieces=sorted.filter(p=>!link(p));
  const existing=p=>p.id!==edited||p._laid;
  const surfaces=pieces.filter(p=>supports.has(p.kind)&&existing(p));
  const hosts=pieces.filter(p=>p.kind==='Cart'||p.kind==='Block');
  const joins=parts.filter(p=>p.kind==='Hinge');
  const linked=new Set(parts.filter(link).flatMap(p=>[p.a,p.b]));
  const exempt=(a,b)=>joins.some(j=>(j.a===a.id&&j.b===b.id)||(j.a===b.id&&j.b===a.id));
  for(const p of pieces){
    p.quat=null;p.pitch=p.tilt;
    p.distance=p.velocity=p.vx=p.vy=p.vz=p.wx=p.wy=p.wz=p.payload=0;
    p.gateTime=p.gateSpeed=p.gateCount=p.beltTravel=0;
    p.obstacle=0;
    p.outOfBounds=p.crowded=p.overlap=p.buried=false;
    applyDimensions(p);
    if(!moving(p))seat(p,[],edited);
  }
  // Restore existing attachments before placing any new loads. A steep
  // tilt can put a mounted mass outside its host's horizontal footprint.
  const placementOrder=p=>p.kind!=='Mass'?0:p.mount?1:2;
  for(const p of pieces.filter(moving).sort((a,b)=>placementOrder(a)-placementOrder(b))){
    if(p.kind==='Mass'){
      let host;
      if(!p.free&&!p.lift&&!p.locked&&!linked.has(p.id)){
        if(p._heldX==null||p.x===p._heldX&&p.z===p._heldZ)host=hosts.find(h=>h.id===p.mount&&!h.payload);
        host??=hosts.find(h=>!h.payload&&over(p,h));
      }
      p.mount=0;
      if(host){mountMass(p,host);continue;}
    }
    seat(p,surfaces,edited);
  }
  const previous=[],values=fixtureValues(parts);
  const fixed=p=>p.locked||!moving(p);
  function intersects(a,b){
    // Fixed apparatus can be assembled through other fixed apparatus. A
    // moving mass still sees every individual solid of the assembly.
    if((isTool(a.p)||isTool(b.p))&&fixed(a.p)&&fixed(b.p))return false;
    if(exempt(a.p,b.p)||!overlap(a,b))return false;
    if(isFixture(a.p)||isFixture(b.p))return fixtureOverlap(a,b,values);
    return true
  }
  for(const p of pieces){
    let box=bounds(p);
    const conflicts=()=>previous.filter(b=>intersects(box,b));
    let touching=conflicts();
    if(touching.length&&p.id===edited&&!p._laid&&!p.free&&!p.mount){
      const x=p.x,z=p.z,yaw=p.yaw;
      // Initial placement alone may search for room.
      outer: for(const angle of [yaw,yaw+90])for(let d=.055;d<1.7;d+=.055)for(let k=0;k<24;k++){
        p.x=x+d*Math.cos(k*Math.PI/12);p.z=z+d*Math.sin(k*Math.PI/12);p.yaw=angle;
        seat(p,moving(p)?surfaces:[],edited);
        box=bounds(p);touching=conflicts();
        if(!touching.length)break outer;
      }
      p.crowded=!!touching.length;
    }
    for(const b of touching){
      p.overlap=b.p.overlap=true;
      p.obstacle=b.p.id;b.p.obstacle=p.id
    }
    if(p.free&&p.y<restHeight(p)-.002){
      // The corner of a rotated instrument's bounding box can be below the
      // floor even when every solid (stand, stem, glass, etc.) is clear.
      if(!isTool(p))p.buried=true;
      else if(!p.locked){
        const body=solidBody(box,values);
        body.updateAABB();p.buried=body.aabb.lowerBound.y<-.002
      }
    }
    p.beyondRails=Math.abs(box.c.x)+box.extent[0]>.8005||Math.abs(box.c.z)+box.extent[2]>.4305;
    previous.push(box);p._laid=true;
    p.cx=box.c.x;p.cy=box.c.y;p.cz=box.c.z;
    p.startSpeed=moving(p)&&!p.locked&&!p.mount?launch(p).length():0;
  }
  return parts;
}
