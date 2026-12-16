import {loadedMass,loadWater} from './liquid-load.js';
// The rigid body already includes its payload, with inertia about the combined
// centre of mass. Use the solver's actual principal moments for every shape.
import {Body,Vec3} from 'cannon-es';
import {collider} from './colliders.js';
import {rotation,DEG} from './catalog.js';
import {fixtureValues} from './fixture-parts.js';

const moments=new WeakMap();
export function rememberInertia(body){
  if(body.mass)moments.set(body._p,body.inertia)
}
function spinEnergy(inertia,q,world){
  const local=q.conjugate().vmult(world);
  return .5*(inertia.x*local.x**2+inertia.y*local.y**2+inertia.z*local.z**2)
}

export function kineticEnergy(p){
  const linear=.5*loadedMass(p)*p.velocity**2;
  if(!p.wx&&!p.wy&&!p.wz)return linear;
  const inertia=moments.get(p);
  return inertia?linear+spinEnergy(inertia,rotation(p),new Vec3(p.wx,p.wy,p.wz)):linear
}

// Only build a temporary collider if an editable object actually has spin.
// Angular controls are local, axis locks are in the lab frame.
export function previewEnergy(parts,p,wet){
  if(!p||p.locked||p.mount||!p.mass)return 0;
  const mass=p.mass+p.payload,linear=.5*loadedMass(p,wet)*p.startSpeed**2;
  if(!p.spinX&&!p.spinY&&!p.spinZ)return linear;
  const q=rotation(p),omega=q.vmult(new Vec3(p.spinX*DEG,p.spinY*DEG,p.spinZ*DEG));
  if(p.locks&8)omega.x=0;
  if(p.locks&16)omega.y=0;
  if(p.locks&32)omega.z=0;
  const load=parts.find(m=>m.mount===p.id);
  const b=new Body({mass,quaternion:q});
  b._p=p;
  b._offset=load?load.mass/mass*(p.height*p.scale+load.height*load.scale)/2:0;
  collider(b,p,load,fixtureValues(parts));
  loadWater(b,wet?.get(p.id)?.water);
  return linear+spinEnergy(b.inertia,q,omega)
}

export function translational(row,mass){
  return .5*mass*row[0]**2
}
export function rotational(row,mass){
  return Math.max(0,row[2]-translational(row,mass))
}
