import {waterSpec} from './water.js';

// A vessel's editable body mass describes the dry shell. Keep the liquid
// inventory out of design files and use the current SI volume in a trial.
export function loadedMass(p,wet){
  const w=p.water??wet?.get(p.id)?.water??waterSpec(p);
  return p.mass+(p.payload||0)+(w?w.volume*w.density:0)
}

// Treat retained water as a co-moving layer with the same volume. Keep the
// vessel's structural reference point fixed so existing joints, sensors and
// wetted colliders never jump as it fills. A tilted free surface is approximated
// by a layer of average depth for the diagonal rotational inertia only.
export function loadWater(body,w){
  if(!body.mass||!w)return;
  const dry=body._shellInertia??=body.inertia.clone();
  const liquid=w.density*w.volume,previous=body.mass;
  const mass=body._p.mass+liquid;
  if(w.incomingMass){
    // Merge incoming momentum inelastically. Any simultaneous overflow
    // leaves with the velocity of the newly mixed liquid.
    const [ix,iy,iz]=w.incomingImpulse,total=previous+w.incomingMass;
    const v=body.velocity,free=body.linearFactor;
    v.set(free.x*(previous*v.x+ix)/total,free.y*(previous*v.y+iy)/total,free.z*(previous*v.z+iz)/total);
    body.wakeUp()
  }
  if(Math.abs(mass-previous)<1e-12)return;
  const depth=w.volume/w.area;
  const x=w.halfX**2/(w.round?4:3),z=w.halfZ**2/(w.round?4:3);
  const c=body._p.height*body._p.scale*.5,base=body._anchor;
  const y=depth**2/12+(w.bottom+depth/2-c+(base?.y||0))**2;
  const xx=x+(base?.x||0)**2,zz=z+(base?.z||0)**2;
  const i=body.inertia;
  i.set(dry.x+liquid*(y+zz),dry.y+liquid*(xx+zz),dry.z+liquid*(xx+y));
  body.mass=mass;body.invMass=1/mass;
  body.invInertia.set(1/i.x,1/i.y,1/i.z);
  body.updateInertiaWorld(true)
}
export function syncLiquidLoads(state){
  if(state)for(const v of state.vessels)loadWater(v.b,v.w)
}
