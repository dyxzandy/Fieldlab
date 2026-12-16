// The free ray box emits through the red end cap. Its beam follows the
// bottom-pivot transform of the case, including motion during a trial.
import {Euler,Quaternion,Vector3} from 'three';
import {waterSpec} from './water.js';

const rad=Math.PI/180;
const baseY=p=>p.y??p.lift??0;
const position=p=>new Vector3(p.x,baseY(p),p.z);
const orientation=p=>p.quat?new Quaternion().fromArray(p.quat):
  new Quaternion().setFromEuler(new Euler((p.roll||0)*rad,(p.yaw||0)*rad,(p.pitch??p.tilt??0)*rad,'YZX'));
const height=(p,h)=>(p.height??h)*(p.scale??1);
const near=(x,y)=>Math.abs(x-y)<.001;
const vertical=p=>new Vector3(0,1,0).applyQuaternion(orientation(p)).y>.999999;
export const SIDE_PORT=.053;

// A box on the original protractor bench uses its horizontal port. A lifted,
// turned or independently placed source instead follows the axis of its cap.
// Station membership alone does not redirect a ray toward the media.
export function guidedRay(parts){
  if(!parts)return false;
  const [box,block,dial]=parts;
  if(!box||!block||!dial||!vertical(box)||!vertical(block)||!vertical(dial))return false;
  if(Math.hypot(block.x-dial.x,block.z-dial.z)>.003||
     !near(baseY(block),baseY(dial)+height(dial,.012)+.001)||
     !near(baseY(box)+height(box,.072)*.037/.072,baseY(block)+height(block,.048)/2))return false;
  const q=orientation(box);
  if(q.angleTo(orientation(block))>.001||q.angleTo(orientation(dial))>.001)return false;
  const delta=position(block).sub(position(box)).applyQuaternion(q.invert());
  const r=Math.hypot(delta.x,delta.z);
  if(r<.195||r>.65||delta.x<-.001||delta.z<-.001)return false;
  // Manually positioning the source can round its incidence to whole degrees.
  const a=box.params?.angle;
  return a==null||Math.abs(a-Math.atan2(delta.x,delta.z)/rad)<=1.01
}

export function rayEmission(box,parts){
  const q=orientation(box),h=height(box,.072),origin=position(box);
  if(parts?.[0]===box&&guidedRay(parts)){
    const block=parts[1],target=position(block);
    const angle=box.params?.angle!=null?box.params.angle*rad:
      Math.atan2(block.x-box.x,block.z-box.z)-(box.yaw||0)*rad;
    const sx=(box.length??.11)/.11*(box.scale??1),sz=(box.width??.11)/.11*(box.scale??1);
    origin.add(new Vector3(SIDE_PORT*Math.sin(angle)*sx,.037*h/.072,SIDE_PORT*Math.cos(angle)*sz).applyQuaternion(q));
    target.y+=height(block,.048)/2;
    return {origin,dir:target.sub(origin).normalize()}
  }
  const dir=new Vector3(0,1,0).applyQuaternion(q).normalize();
  origin.addScaledVector(dir,h);
  return {origin,dir}
}

const liquid=(p,preview)=>p.water||preview?.get(p.id)?.water||waterSpec(p);
const caseRadius=box=>(box.length??.11)*(box.scale??1)/2;
// Calculate the half-opening in the vessel's frame. This matters for glass
// that has been stretched independently in two directions and then rotated.
function opening(vessel,w,ux,uz){
  const u=new Vector3(ux,0,uz).applyQuaternion(orientation(vessel).invert());
  const a=Math.abs(u.x)/w.halfX,b=Math.abs(u.z)/w.halfZ;
  return 1/(w.round?Math.hypot(a,b):Math.max(a,b))
}
function pose(x,lift,z,yaw,tilt){
  if(lift>20||Math.max(Math.abs(x),Math.abs(z))>10000)
    throw Error('Move the equipment farther from the edge of the workspace.');
  return {x,y:lift,z,lift,free:true,roll:0,yaw,tilt,pitch:tilt,quat:null}
}

// These instruments share a nominal 16 cm optical axis before stretching.
// Their geometric midpoints would put the beam below the center of the glass.
const benchHeights={
  GlassLens:.26,CurvedMirror:.26,PolarizerA:.243,PolarizerB:.243,PolarizerC:.243,
  SlitPlate:.227,GratingPlate:.227,SlitScreen:.261,AngleScreen:.261,PolarSensor:.216,
  SlitSource:.201,GratingSource:.201,PolarLamp:.201,LensArrow:.31,MirrorArrow:.31
};

// Leave the box where it was placed in plan view. This is a one-time change
// of pose, so intervening objects continue to block or redirect the light.
export function pointRayAt(box,target,wet){
  if(box?.kind!=='RayBox')throw Error('Select a ray box to aim.');
  if(!target||target===box||target.id!=null&&target.id===box.id||!(target.height>0))
    throw Error('Choose another piece of equipment to aim at.');
  const w=liquid(target,wet),bench=benchHeights[target.kind];
  const offset=w?.volume?w.level:height(target,bench)*(bench ? .16/bench : .5);
  const center=new Vector3(0,offset,0).applyQuaternion(orientation(target)).add(position(target));
  const dx=center.x-box.x,dz=center.z-box.z,d=Math.hypot(dx,dz);
  const h=height(box,.072),r=caseRadius(box),gap=.003;
  let lift=baseY(box);
  if(bench&&lift<r+gap)lift=Math.max(lift,center.y);
  if(w?.volume&&vertical(target)){
    const headroom=Math.max(0,w.rim-w.level);
    const radius=opening(target,w,d?dx/d:1,d?dz/d:0);
    lift=Math.max(lift,center.y+Math.max(headroom+h+r+gap,d*headroom/(.82*radius)))
  }
  // The pivot is at the base of the case. Aiming horizontally at table
  // height would put half the box below the floor.
  const span=Math.hypot(d,lift-center.y);
  if(span<=h+gap)throw Error('Move the ray box farther from the target.');
  if(lift<(r*d+h*Math.max(lift-center.y,0))/span+gap){
    const drop=Math.max(0,r+gap-center.y);
    lift=r+gap+(d>h?Math.min(h,h*drop/(d-h)):h)
  }
  const range=Math.hypot(d,lift-center.y);
  if(range<=h+gap)throw Error('Move the ray box farther from the target.');
  if(range>h+3)
    throw Error('Move the ray box closer. The visible beam reaches 3 m.');
  const yaw=d>1e-8?(Math.atan2(dz,-dx)/rad+360)%360:box.yaw||0;
  return pose(box.x,lift,box.z,yaw,Math.atan2(d,center.y-lift)/rad)
}

// Place a *normal editable pose* on an arc above the vessel. It is not a
// persistent constraint. Moving either piece afterwards changes the light path.
// incidence is measured from the surface normal, azimuth from +X toward -Z.
export function aimRayAtWater(box,vessel,preview,incidence=35,azimuth){
  if(box?.kind!=='RayBox')throw Error('Select a ray box to aim.');
  const w=vessel&&liquid(vessel,preview);
  if(!w)throw Error('Select a water beaker or ripple tank.');
  if(!w.volume)throw Error('Add water to the vessel first.');
  if(!vertical(vessel)||Math.hypot(w.slopeX,w.slopeZ)>.001)
    throw Error('Level the vessel to aim automatically, or rotate the ray box in Pose.');
  if(azimuth==null){
    const dx=box.x-vessel.x,dz=box.z-vessel.z;
    azimuth=Math.hypot(dx,dz)<1e-5?0:Math.atan2(-dz,dx)/rad
  }
  if(!Number.isFinite(incidence)||!Number.isFinite(azimuth))throw Error('Enter a finite angle.');
  const yaw=((azimuth%360)+360)%360,ux=Math.cos(yaw*rad),uz=-Math.sin(yaw*rad);
  const radius=opening(vessel,w,ux,uz);
  const gap=Math.max(0,w.rim-w.level);
  const limit=Math.atan2(.82*radius,gap)/rad;
  const angle=Math.max(0,Math.min(incidence,Math.floor(limit),70));
  const tilt=180-angle,rise=gap+Math.max(.105,.025+caseRadius(box)*Math.sin(angle*rad));
  const reach=rise/Math.cos(angle*rad)+height(box,.072);
  const r=reach*Math.sin(angle*rad),x=vessel.x+r*ux,z=vessel.z+r*uz;
  const lift=baseY(vessel)+w.level+reach*Math.cos(angle*rad);
  return pose(x,lift,z,yaw,tilt)
}
