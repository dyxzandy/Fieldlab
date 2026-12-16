// A digital balance measures the support force on its pan. Calibrate the
// displayed grams on Earth. Average short impacts over the response time
// of the display so several substeps cannot read like separate impacts.
import {Body,Vec3} from 'cannon-es';
import {center,moving,rotation} from './catalog.js';
import {allTools,isTool} from './tools.js';
import {toolPoints} from './tool-points.js';
import {fixtureParts,fixtureValues} from './fixture-parts.js';
import {loadedMass} from './liquid-load.js';
import {appliedVector} from './force-vectors.js';

const {frame,point}=toolPoints({all:allTools});
const {abs,hypot}=Math;

const display=new WeakMap();
const up=new Vec3(0,1,0);
const earth=9.81;
const timeConstant=.025;

export function clearBalances(parts){
  for(const p of parts)if(p.kind==='LabBalance')display.delete(p)
}

export function liveBalance(parts,p,wet){
  return display.get(p)??estimate(parts,p,wet)
}

export function startBalances(all,gravity){
  let pans,parts;
  for(const b of all.values()){
    if(b._p.kind!=='LabBalance')continue;
    pans??=new Map();
    // fixture-matter builds the base, the circular weighing surface, then
    // the readout. A load on the case alone cannot activate the scale.
    const normal=b.quaternion.vmult(up);
    const state={pan:b.shapes[1],normal,loads:new Map(),current:new Map(),filter:new Float64Array(4)};
    pans.set(b,state);
    // Seed a preloaded scale at equilibrium. A released scale in the
    // air has no support. Once stepping, only contact impulses matter.
    parts??=Array.from(all.values(),b=>b._p);
    const initial=estimate(parts,b._p,null,gravity);
    state.filter.fill(initial.force);
    display.set(b._p,initial)
  }
  return pans
}

const stationary=b=>b.mass===0||b.sleepState===Body.SLEEPING;

function add(pans,self,other,c,sign){
  const s=pans.get(self);
  // Cannon can swap the shape order independently of the body order.
  if(!s||c.si!==s.pan&&c.sj!==s.pan)return;
  const pressure=sign*c.ni.dot(s.normal)*c.multiplier;
  if(pressure>0)s.current.set(other,(s.current.get(other)||0)+pressure)
}

export function sampleBalances(pans,contacts,h){
  if(!pans)return;
  for(const [b,s] of pans){
    b.quaternion.vmult(up,s.normal);
    s.current.clear();
    // Cannon drops the contact manifold once both bodies sleep. Retain
    // each pair's last support force only while both remain stationary.
    for(const other of s.loads.keys()){
      if(!stationary(other)||!stationary(b))s.loads.delete(other)
    }
  }
  for(const c of contacts){
    add(pans,c.bi,c.bj,c,1);
    add(pans,c.bj,c.bi,c,-1)
  }
  const alpha=-Math.expm1(-h/timeConstant);
  for(const [body,s] of pans){
    for(const [other,f] of s.current)s.loads.set(other,f);
    let force=0;
    const ids=[];
    for(const [other,load] of s.loads){
      force+=load;
      if(other._p)ids.push(other._p.id)
    }
    // A cascade of first-order filters rejects tiny contact vibrations.
    // Use simulated seconds, including adaptive collision substeps.
    for(let i=0;i<s.filter.length;i++)force=s.filter[i]+=alpha*(force-s.filter[i]);
    const value=Math.round(force*10000/earth)/10;
    display.set(body._p,{label:'Pan load',value,unit:'g',ids,force})
  }
}

// Extent below the geometric centre along the pan normal. Round bodies can
// turn freely without a rotating bounding-box corner spoiling the reading.
function depth(p,n,values){
  const {x,y,z}=n,l=p.length*p.scale/2,h=p.height*p.scale/2,w=p.width*p.scale/2;
  switch(p.kind){
    case 'Marble':case 'Ball':return l;
    case 'Puck':case 'Mass':case 'Cylinder':return l*hypot(x,z)+h*abs(y);
    case 'Cone':return Math.max(h*y+l*hypot(x,z),-h*y+.18*l*hypot(x,z));
    case 'Wheel':case 'Hoop':return l*hypot(x,y)+w*abs(z)
  }
  if(!isTool(p))return l*abs(x)+h*abs(y)+w*abs(z);
  // Use the real bases of released instruments, including offset feet.
  let d=-Infinity;
  for(const {type,axes,offset} of fixtureParts(p,values)){
    const a=axes.map(v=>abs(v.dot(n))*.5);
    const axis='xyz'.indexOf(type);
    let radius;
    if(type==='box')radius=a[0]+a[1]+a[2];
    else if(type==='sphere')radius=hypot(...a);
    else radius=a[axis]+hypot(a[(axis+1)%3],a[(axis+2)%3]);
    d=Math.max(d,radius-offset.dot(n))
  }
  return d
}

const contactTolerance=.0015;
const plates=new Set(['Block','Crate','Beam','Plank','Domino','Puck','Cylinder','Mass','Cart']);
function onPlate(top,load){
  if(abs(top.y-load.y-load.height)>contactTolerance)return false;
  const {p,q,c}=load;
  const {x,z}=q.vmult(top.c.vsub(c));
  if(['Puck','Cylinder','Mass'].includes(p.kind))return hypot(x,z)<=p.length*p.scale/2;
  return abs(x)<=p.length*p.scale/2&&abs(z)<=p.width*p.scale/2
}

function speedAlong(p,n){
  return n.x*(p.vx||0)+n.y*(p.vy||0)+n.z*(p.vz||0)
}

function estimate(parts,pan,wet,gravity){
  const origin=new Vec3(...point(pan,0,.05,-.013));
  const q=rotation(pan),normal=q.vmult(up),inverse=q.conjugate();
  const scale=frame(pan).scale,speed=speedAlong(pan,normal);
  const candidates=[],stack=[],ids=[];
  const g=Math.max(0,gravity?-normal.dot(gravity):normal.y*earth);
  let force=0,values;
  for(const p of parts){
    // A pin carries the load. Mounted masses are counted with their host.
    if(p===pan||p.locked||p.mount||!moving(p))continue;
    const c=center(p),pos=inverse.vmult(c.vsub(origin));
    if(pos.y<0||hypot(pos.x/scale.x,pos.z/scale.z)>.096)continue;
    if(abs(speedAlong(p,normal)-speed)>.03)continue;
    const local=rotation(p).conjugate(),n=local.vmult(normal);
    if(isTool(p))values??=fixtureValues(parts);
    const y=pos.y-depth(p,n,values);
    if(y>=-contactTolerance)candidates.push({p,c,y,q:local,level:n.y>.9999,height:p.height*p.scale})
  }
  for(const body of candidates.sort((a,b)=>a.y-b.y)){
    if(body.y>contactTolerance&&!stack.some(s=>onPlate(body,s)))continue;
    const {p}=body;
    ids.push(p.id);
    force+=g*loadedMass(p,wet)*(p.gravityScale??1)-normal.dot(appliedVector(p));
    if(body.level&&plates.has(p.kind))stack.push(body)
  }
  force=Math.max(0,force);
  if(gravity&&!pan.locked&&!pan.support&&!(pan.locks&2)&&pan.y>contactTolerance)force=0;
  return {label:'Pan load',value:force*1000/earth,unit:'g',ids,force}
}
