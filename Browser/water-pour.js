// A spill leaves the low lip as small parcels. Each uses world coordinates,
// so a moving cup cannot drag a stream along after it has left the glass.
import {Vec3,Ray} from 'cannon-es';
const vec=()=>new Vec3();
const {min,max,sqrt,hypot}=Math;
const ray=new Ray();
ray.mode=Ray.CLOSEST;

export function releaseWater(v,spot,loss){
  const {w,b,origin}=v;
  if(loss<=0||!w.gravity)return;
  const stream=w.pours,now=w.time;
  const last=stream.at(-1);
  // Aggregate consecutive substeps of a moving cup to a visible cadence.
  // Avoid allocating particles per solver substep for nearly-level vessels.
  if(last&&(stream.length>=v.budget||now-last.born<.012)){
    const m=last.volume*last.density,dm=loss*w.density;
    last.temperature=(last.temperature*m+w.temperature*dm)/(m+dm);
    last.warmDye=(last.volume*last.warmDye+w.warmDye*loss)/(last.volume+loss);
    last.volume+=loss;last.density=(m+dm)/last.volume;
    return
  }
  const point=b.quaternion.vmult(spot).vadd(origin);
  const lip=point.clone(),velocity=vec();b.getVelocityAtWorldPoint(point,velocity);
  const radial=hypot(spot.x,spot.z);
  // Start just beyond the lip, with a small outflow speed from the head.
  // A tilted beaker directs most of the velocity downwards.
  const outward=radial?new Vec3(spot.x/radial,0,spot.z/radial):vec();
  const exit=b.quaternion.vmult(outward);
  const forward=b.quaternion.vmult(new Vec3(0,1,0));
  const scale=min(w.halfX,w.halfZ);
  point.addScaledVector(.075*scale,exit,point);
  point.addScaledVector(.015*scale,forward,point);
  const speed=min(.32,sqrt(2*w.gravity*loss/w.area)*.36);
  velocity.addScaledVector(speed,exit,velocity);
  // Spread an initial surge from a fixed container over its drainage time.
  // A moving container emits at its current lip each time it loses volume.
  const duration=b.mass?0:min(.32,2.2*sqrt(loss/(w.area*w.gravity)));
  const count=min(v.budget-stream.length,1+Math.floor(duration*60));
  for(let i=0;i<count;i++){
    stream.push({born:now+i/60,position:point.clone(),lip,velocity:velocity.clone(),
      density:w.density,temperature:w.temperature,warmDye:w.warmDye,volume:loss/count})
  }
}

const from=vec(),to=vec(),axis=vec();
// First crossing from above the free surface, or the floor of an empty
// container. Keep rectangular and elliptical apertures in their local frames.
function crossing(v,a,b,up){
  const {w,origin}=v;
  const inverse=v.b.quaternion.conjugate();
  if(inverse.vmult(up).y<=1e-4)return;
  a.vsub(origin,from);inverse.vmult(from,from);
  b.vsub(origin,to);inverse.vmult(to,to);
  const y=p=>w.volume?w.level+p.x*w.slopeX+p.z*w.slopeZ:w.bottom;
  const h0=from.y-y(from),h1=to.y-y(to);
  // A previous parcel can raise the surface past the next one between
  // substeps. Capture that parcel in place before it crosses the bottom.
  const caught=w.volume>0&&h0<=0;
  if(!caught&&(h0<=0||h1>0))return;
  const t=caught?0:h0/(h0-h1);
  from.lerp(to,t,axis);
  const x=axis.x/w.halfX,z=axis.z/w.halfZ;
  if(axis.y<w.bottom-1e-8||axis.y>w.rim+1e-8||
     (w.round?x*x+z*z>1:max(Math.abs(x),Math.abs(z))>1))return;
  return {v,t,spot:axis.clone()}
}

function receive({v,spot},p,time){
  const {w}=v;
  // Adiabatic mixing with constant specific heat and additive volumes.
  const m=w.volume*w.density,dm=p.volume*p.density;
  w.temperature=(w.temperature*m+p.temperature*dm)/(m+dm);
  // The orange tracer follows liquid volume independently of heat.
  w.warmDye=(w.volume*w.warmDye+p.volume*p.warmDye)/(w.volume+p.volume);
  w.volume+=p.volume;
  w.received+=p.volume;
  w.incomingMass+=dm;
  w.incomingImpulse[0]+=p.velocity.x*dm;
  w.incomingImpulse[1]+=p.velocity.y*dm;
  w.incomingImpulse[2]+=p.velocity.z*dm;
  w.density=(m+dm)/w.volume;
  if(time-v.lastPour>.045){
    v.lastPour=time;
    v.impact={spot,speed:p.velocity.length(),radius:min(.03,w.halfX,w.halfZ,Math.cbrt(p.volume))}
  }
}

function travel(state,source,p,time,h){
  if(time<=p.born)return true;
  const dt=min(h,time-p.born);
  const a=ray.from,b=ray.to;
  a.copy(p.position);
  a.addScaledVector(dt,p.velocity,b);
  b.addScaledVector(.5*dt*dt,state.gravity,b);
  p.velocity.addScaledVector(dt,state.gravity,p.velocity);
  const length=a.distanceTo(b);
  let first;
  for(const v of state.vessels){
    if(v===source||a.distanceSquared(v.b.position)>(v.b.boundingRadius+length)**2)continue;
    const hit=crossing(v,a,b,state.up);
    if(hit&&(!first||hit.t<first.t))first=hit
  }
  // A shelf, lid or sidewall stops the stream before it reaches a receiver.
  // Use the same compound colliders and real openings as falling solids.
  if(length>1e-9){
    ray.hasHit=false;ray.result.reset();ray.updateDirection();
    for(const body of state.bodies){
      if(body===source.b||a.distanceSquared(body.position)>(body.boundingRadius+length)**2)continue;
      ray.intersectBody(body)
    }
    if(ray.hasHit&&(!first||ray.result.distance+1e-6<length*first.t))return false
  }
  if(first){receive(first,p,time);return false}
  p.position.copy(b);
  return b.y>0&&time-p.born<8
}

export function advancePours(state,time,h){
  if(!h)return;
  for(const source of state.vessels){
    const stream=source.w.pours;
    if(!stream.length)continue;
    let kept=0;
    for(const p of stream)if(travel(state,source,p,time,h))stream[kept++]=p;
    stream.length=kept
  }
}
