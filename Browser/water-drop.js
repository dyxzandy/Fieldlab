import {Vec3} from 'cannon-es';
import {solidBody} from './colliders.js';
import {fixtureValues} from './fixture-parts.js';
import {make,moving,rotation,center,link} from './catalog.js';
import {waterSpec,startWater} from './water.js';

export const isVessel=p=>['GraduatedBeaker','HotBeaker','CoolBeaker','RippleTank'].includes(p?.kind);

// A drop on visible water should follow the screen ray to the vessel, even
// if the user's camera is low enough that the floor hit is far behind it.
export function aimAtWater(parts,origin,direction,kind){
  if(!moving({kind})||direction.y>=-.04)return;
  let best=Infinity,target;
  for(const p of parts){
    if(!isVessel(p))continue;
    const q=rotation(p);
    if(q.x*q.x+q.z*q.z>1e-6)continue;
    const w=waterSpec(p);
    for(const y of [w.level,w.rim]){
      const t=(p.y+y-origin.y)/direction.y;
      if(t<=0||t>best)continue;
      const x=origin.x+direction.x*t,z=origin.z+direction.z*t;
      const u=q.conjugate().vmult({x:x-p.x,y:0,z:z-p.z});
      const a=u.x/w.halfX,b=u.z/w.halfZ;
      if(w.round?a*a+b*b>1:Math.max(Math.abs(a),Math.abs(b))>1)continue;
      best=t;
      target=w.round?{x:p.x,z:p.z}:{x,z}
    }
  }
  return target
}

// A suggested drop is an ordinary editable ball. No simulation code
// depends on how the body was added or which vessel was selected.
export function dropBall(p,id){
  if(!isVessel(p))throw Error('Choose an open vessel first.');
  const q=rotation(p);
  if(q.x*q.x+q.z*q.z>1e-6)throw Error('Set the vessel upright first, or place a ball manually.');
  const w=waterSpec(p),lift=p.y+w.rim+.18;
  if(lift>20)throw Error('Lower the vessel to leave room above it.');
  const d=Math.min(.08,1.18*Math.min(w.halfX,w.halfZ));
  if(d<.0125)throw Error('Make the opening wider to fit a ball.');
  const scale=Math.min(1,d/.05),diameter=d/scale;
  const mass=Math.max(.01,Math.round(540*Math.PI*d**3/6*100)/100);
  return {...make('Ball',id,p.x,p.z),free:true,lift,y:lift,mass,
    length:diameter,width:diameter,height:diameter,scale,_laid:true}
}

// Reuse the trial's hydrostatic solution for the editing preview. Only build
// colliders near a vessel. Do not start a world or change the editable parts.
export function waterPreview(parts,settings){
  const vessels=parts.filter(isVessel);
  if(!vessels.length||vessels[0].water)return;
  const radius=p=>Math.hypot(p.length,p.width,p.height)*p.scale*.5;
  const near=vessels.map(p=>({c:center(p),r:radius(p)}));
  const values=fixtureValues(parts),bodies=[];
  for(const p of parts){
    if(link(p))continue;
    const c=center(p),r=radius(p);
    if(!near.some(v=>c.distanceSquared(v.c)<=(r+v.r)**2))continue;
    const body=solidBody({p,q:rotation(p),c},values);
    body._p={...p};bodies.push(body)
  }
  const g=new Vec3(settings?.gravityX||0,-(settings?.gravity??9.81),settings?.gravityZ||0);
  startWater(bodies,values,g);
  return new Map(bodies.map(b=>[b._p.id,b._p]))
}

export function initialFill(p){
  if(p.waterFill!=null)return p.waterFill;
  const w=waterSpec(p);
  return Math.round(1000*(w.level-w.bottom)/(w.rim-w.bottom))/10
}
