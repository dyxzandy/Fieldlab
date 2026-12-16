import {releaseWater,advancePours} from './water-pour.js';
// Open vessels use SI geometry in their own bottom-centred frame. The
// guided investigations have independently calibrated diagram scales.
import {Vec3,Box,Cylinder,Sphere} from 'cannon-es';

const {max,min,abs,sqrt,PI,hypot}=Math;
const vec=(x=0,y=0,z=0)=>new Vec3(x,y,z);
const clamp=(v,a,b)=>min(b,max(a,v));

export function waterSpec(p,values=p.params){
  const {kind,scale:s}=p;
  const tank=kind==='RippleTank',large=kind==='GraduatedBeaker';
  if(!tank&&!large&&kind!=='HotBeaker'&&kind!=='CoolBeaker')return null;
  const sx=s*p.length/(tank?.55:large?.184:.158);
  const sy=s*p.height/(tank?.058:large?.19:.162);
  const sz=s*p.width/(tank?.33:large?.184:.158);
  const halfX=sx*(tank?.264:large?.083:.070),halfZ=sz*(tank?.1545:large?.083:.070);
  const area=(tank?4:PI)*halfX*halfZ;
  const bottom=sy*(tank?.016:.006),rim=sy*(tank?.057:large?.19:.162);
  const hot=kind==='HotBeaker',grams=hot?values.hotMass:values.coldMass;
  const level=p.waterFill!=null?bottom+(rim-bottom)*p.waterFill/100:
    bottom+sy*(tank?.016:large?.12:.00046*grams);
  let density=large?values.density:1000;
  if(!large&&!tank){
    // Fresh water at room pressure, 0–95 °C.
    const t=hot?values.hotTemp:values.coldTemp;
    density*=1-((t+288.9414)/(508929.2*(t+68.12963)))*(t-3.9863)**2
  }
  return {bottom,rim,halfX,halfZ,area,round:!tank,density,level,slopeX:0,slopeZ:0,
    temperature:hot?values.hotTemp:kind==='CoolBeaker'?values.coldTemp:20,
    warmDye:hot?1:0,received:0,
    incomingMass:0,incomingImpulse:[0,0,0],
    volume:area*(level-bottom),displaced:0,spilled:0,time:0,events:[],gravity:9.81}
}

function inside(w,x,z){
  const u=x/w.halfX,v=z/w.halfZ;
  return w.round?u*u+v*v<=1:max(abs(u),abs(v))<=1
}
export function inWater(w,x,y,z){
  return !!(w&&w.volume>0&&inside(w,x,z)&&y>=w.bottom&&y<=w.rim&&y<=w.level+w.slopeX*x+w.slopeZ*z)
}

export function clearWater(parts){
  for(const p of parts)if(p.waterForce){
    delete p.water;delete p.waterForce;delete p.buoyancy;delete p.immersed;delete p.displaced
  }
}

// Each triangle of a clipped convex hull spans a signed tetrahedron with
// the projection of the origin onto the water plane. The plane itself adds
// zero volume. This also gives the centroid where buoyancy should act.
function primitive(shape,offset,q){
  if(shape instanceof Sphere){
    const r=shape.radius;
    return {offset,r,volume:4*PI*r**3/3}
  }
  const hull=shape instanceof Box?shape.convexPolyhedronRepresentation:shape;
  const points=hull.vertices.map(v=>q.vmult(v).vadd(offset));
  const triangles=[];
  let total=0;
  for(const face of hull.faces)for(let k=2;k<face.length;k++){
    const i=face[0],j=face[k-1],l=face[k],a=points[i];
    const normal=points[j].vsub(a).cross(points[l].vsub(a)).scale(1/6);
    const volume=normal.dot(a);
    triangles.push({i,j,l,normal,volume});
    total+=volume
  }
  // Restore the small circular segments outside a faceted cylinder.
  let scale=1;
  if(shape instanceof Cylinder){
    const {radiusTop:a,radiusBottom:b,height}=shape;
    scale=PI*height*(a*a+b*b+a*b)/(3*total)
  }
  return {points,triangles,scale,depth:new Float64Array(points.length),volume:total*scale}
}
function cut(s,n,d,out){
  if(s.r){
    // Exact cap of a sphere, including its first moment about the centre.
    const {r,offset}=s,h=clamp(d-n.dot(offset)+r,0,2*r);
    offset.addScaledVector(-.75*(2*r-h)**2/(3*r-h),n,out);
    return PI*h*h*(r-h/3)
  }
  const {points,triangles,depth}=s;
  let any=false;
  for(let i=0;i<points.length;i++){
    depth[i]=d-n.dot(points[i]);
    if(depth[i]>0)any=true
  }
  if(!any)return 0;
  let volume=0,x=0,y=0,z=0;
  for(const tri of triangles){
    let {i,j,l}=tri;
    const wet=Number(depth[i]>0)+Number(depth[j]>0)+Number(depth[l]>0);
    if(!wet)continue;
    const v=tri.volume-d*n.dot(tri.normal);
    if(wet>=2){
      volume+=v;
      x+=v*(points[i].x+points[j].x+points[l].x);
      y+=v*(points[i].y+points[j].y+points[l].y);
      z+=v*(points[i].z+points[j].z+points[l].z);
      if(wet===3)continue
    }
    // One vertex is on its own side. Keep or subtract that small
    // triangle, interpolating the two intersections along its edges.
    const lone=wet===1;
    if((depth[i]>0)!==lone){
      if((depth[j]>0)===lone)[i,j]=[j,i];
      else [i,l]=[l,i]
    }
    const u=depth[i]/(depth[i]-depth[j]),t=depth[i]/(depth[i]-depth[l]);
    const w=(lone?v:-v)*u*t,r=3-u-t;
    volume+=w;
    x+=w*(points[i].x*r+points[j].x*u+points[l].x*t);
    y+=w*(points[i].y*r+points[j].y*u+points[l].y*t);
    z+=w*(points[i].z*r+points[j].z*u+points[l].z*t)
  }
  if(volume<1e-15)return 0;
  out.set((x/volume+n.x*d)/4,(y/volume+n.y*d)/4,(z/volume+n.z*d)/4);
  return min(s.volume,volume*s.scale)
}

// A rigid vessel's floor and walls keep each connected convex solid either
// inside or outside below the rim. Test its wet centroid for containment.
// Separate shapes preserve gaps between wheels, legs and hollow tubes.
function candidate(b,origin,inverse,up){
  const solids=b._waterSolids??=b.shapes.map((s,i)=>primitive(s,b.shapeOffsets[i],b.shapeOrientations[i]));
  const full=solids.reduce((n,s)=>n+s.volume,0);
  return {b,solids,full,wet:0,center:vec(),pos:inverse.vmult(b.position.vsub(origin)),
    q:inverse.mult(b.quaternion),n:b.quaternion.conjugate().vmult(up)}
}
function immerse(c,w,level,normal){
  const d=level*normal.y-c.pos.dot(normal);
  const center=vec(),local=vec();
  c.wet=0;c.center.setZero();
  for(const s of c.solids){
    const v=cut(s,c.n,d,center);
    if(v<=0)continue;
    c.q.vmult(center,local);local.vadd(c.pos,local);
    if(local.y<w.bottom||local.y>w.rim||!inside(w,local.x,local.z))continue;
    c.wet+=v;
    c.center.addScaledVector(v,center,c.center)
  }
  if(c.wet)c.center.scale(1/c.wet,c.center);
  return c.wet
}

// Integrate the positive depth over a tilted ellipse or rectangle, even
// after the high side of the floor has emerged from the water.
function capacity(w,h,a,b,span){
  if(h>=span)return w.area*h;
  if(h<=-span)return 0;
  if(w.round){
    const u=h/span,s=sqrt(max(0,1-u*u));
    return w.area*(h*(.5+(Math.asin(u)+u*s)/PI)+2*span*s**3/(3*PI))
  }
  if(min(a,b)<span*1e-6)return w.area*(span+h)**2/(4*span);
  return w.area*((h+span)**3-max(0,h+a-b)**3-max(0,h-a+b)**3)/(24*a*b)
}

function splash(v,type,spot,radius,speed){
  const {w,b,origin}=v;
  const velocity=vec();
  b.getVelocityAtWorldPoint(b.quaternion.vmult(spot).vadd(origin),velocity);
  w.events.push({type,time:w.time,x:spot.x,y:spot.y,z:spot.z,speed,radius,
    velocity:velocity.toArray(),quat:w.quat,pos:w.pos});
  if(w.events.length>64)w.events.shift()
}

function fill(v,near,normal,initial){
  const {w}=v;
  const a=abs(w.halfX*w.slopeX),b=abs(w.halfZ*w.slopeZ);
  const span=w.round?hypot(a,b):a+b;
  const high=w.rim-span,low=w.bottom-span;
  if(initial&&v.calibration&&span<1e-7&&normal.y>0){
    // The guided beaker and test block have enlarged diagram scales.
    // Start at the authored mark only if the block is actually in place.
    const test=near.find(c=>c.b._p.kind==='ImmersionBlock'&&c.b._p.station===v.b._p.station);
    const level=w.level+v.calibration;
    const displaced=test&&immerse(test,w,level,normal);
    if(displaced>0)w.volume=max(0,w.area*(level-w.bottom)-displaced)
  }
  const remaining=level=>{
    w.level=level;w.displaced=0;
    for(const c of near)w.displaced+=immerse(c,w,level,normal);
    return capacity(w,level-w.bottom,a,b,span)-w.displaced-w.volume
  };
  let left=low,right=high;
  let deficit=remaining(clamp(w.level,left,right));
  const tolerance=w.area*1e-8;
  const upright=normal.y>1e-4;
  if(upright&&abs(deficit)<tolerance)return;
  if(upright&&deficit<0)left=w.level;
  else right=w.level;
  // Solve for a common waterline for all bodies. Water beyond the lowest
  // lip leaves the system and is never silently restored as a body exits.
  let upper=upright?remaining(right):-w.volume;
  if(upper<0){
    let loss=min(w.volume,-upper);
    w.volume-=loss;w.spilled+=loss;
    if(w.volume<tolerance){loss+=w.volume;w.spilled+=w.volume;w.volume=0;w.displaced=0;w.level=w.bottom}
    const sx=Math.sign(w.slopeX),sz=Math.sign(w.slopeZ);
    const u=span&&w.round?a/span:1,t=span&&w.round?b/span:1;
    const spot=normal.y<-.999?vec(0,w.rim):vec((sx||(!sz?1:0))*w.halfX*u,w.rim,sz*w.halfZ*t);
    releaseWater(v,spot,loss);
    if(w.time-v.lastSpill>.04){
      splash(v,'spill',spot,min(.03,Math.cbrt(loss)),sqrt(2*w.gravity*loss/w.area));
      v.lastSpill=w.time
    }
    return
  }
  let lower=remaining(left);
  for(let i=0;i<22&&right-left>1e-8;i++){
    const f=i%4===3||upper===lower?.5:-lower/(upper-lower);
    const mid=left+(right-left)*clamp(f,0,1);
    deficit=remaining(mid);
    if(abs(deficit)<tolerance)break;
    if(deficit>0){right=mid;upper=deficit}
    else {left=mid;lower=deficit}
  }
}

// Trial readings stay out of designs, blueprints and undo snapshots.
function live(p,key,value){
  Object.defineProperty(p,key,{value,configurable:true,writable:true,enumerable:false})
}
export function startWater(all,values,gravity){
  const vessels=[],bodies=[...all.values()];
  const g=gravity.length(),up=g?gravity.scale(-1/g):vec(0,1,0);
  for(const b of bodies){
    const p=b._p,params=values.get(p.station),w=waterSpec(p,params);
    if(!w)continue;
    w.gravity=g;w.gravityVector=gravity.toArray();w.pours=[];live(p,'water',w);
    const base=vec(0,-p.height*p.scale/2);
    if(b._anchor)base.vadd(b._anchor,base);
    const calibration=p.kind==='GraduatedBeaker'&&p.waterFill==null?
      params.volume*params.submerged/375000*p.scale*p.height/.19:0;
    if(b.mass)b.updateAABB();
    vessels.push({b,w,base,calibration,lastPour:-1,lastSpill:-1,lastJolt:-1,wet:new Map(),origin:vec(),
      lastVelocity:b.velocity.clone(),support:b.mass&&b.aabb.lowerBound.y>.0001?0:1})
  }
  if(!vessels.length)return null;
  for(const b of bodies){
    live(b._p,'buoyancy',0);live(b._p,'displaced',0);
    live(b._p,'immersed',0);live(b._p,'waterForce',vec())
  }
  for(const v of vessels)v.budget=clamp(Math.floor(192/vessels.length),1,24);
  const state={vessels,bodies,up,gravity,contacts:[]};
  sampleWater(state,0,0);
  return state
}

function recordContact(state,v,c){
  const {w,b}=v,p=c.b._p;
  const r=c.b.quaternion.vmult(c.center);
  const arm=c.b.position.vadd(r).vsub(b.position);
  const velocity=c.b.angularVelocity.cross(r).vadd(c.b.velocity);
  const relative=velocity.vsub(b.angularVelocity.cross(arm).vadd(b.velocity));
  const rise=relative.dot(state.up),speed=relative.length();
  const spot=c.q.vmult(c.center).vadd(c.pos);
  spot.y=w.level+w.slopeX*spot.x+w.slopeZ*spot.z;
  const radius=min(w.halfX,w.halfZ,Math.cbrt(3*c.full/(4*PI)));
  const old=v.wet.get(c.b),fraction=clamp(c.wet/c.full,0,1);
  let last=old?.last??w.time;
  if(!old&&w.time>0&&rise<-.04)splash(v,'entry',spot,radius,-rise);
  const lateral=sqrt(max(0,speed**2-rise**2));
  if(fraction<.995&&lateral>.05&&w.time-last>.12){
    splash(v,'wake',spot,radius,lateral);last=w.time
  }
  v.wet.set(c.b,{time:w.time,last,spot,radius,rise});
  p.displaced+=c.wet;
  p.immersed=min(1,p.immersed+fraction);
  const mass=c.wet*w.density,buoyancy=mass*w.gravity*v.support;
  p.buoyancy+=buoyancy;
  // Quadratic form drag with the immersed cross-section approximated by
  // an equal-volume sphere. The linear term damps small residual bobbing.
  const cd=c.solids.length===1&&c.solids[0].r ? .47 : 1.05;
  const drag=2*mass+.5*w.density*cd*PI*(3*c.wet/(4*PI))**(2/3)*speed;
  const force=state.up.scale(buoyancy).addScaledVector(-drag,relative);
  p.waterForce.vadd(force,p.waterForce);
  b._p.waterForce.vsub(force,b._p.waterForce);
  if(c.b.mass||b.mass)state.contacts.push({body:c.b,vessel:b,r,arm,force,relative,drag,buoyancy,mass})
}

export function sampleWater(state,time,h){
  if(!state)return;
  state.contacts.length=0;
  for(const {_p:p} of state.bodies){
    p.displaced=p.immersed=p.buoyancy=0;
    p.waterForce.setZero()
  }
  for(const v of state.vessels){
    const {b,w,base,origin}=v;
    b.quaternion.vmult(base,origin);origin.vadd(b.position,origin);
    w.time=time;w.quat=b.quaternion.toArray();w.pos=origin.toArray();
    w.incomingMass=0;w.incomingImpulse.fill(0);
    while(w.events.length&&time-w.events[0].time>2)w.events.shift();
  }
  // Resolve arriving liquid before displacement. All current vessel transforms
  // must be available, independent of the order the tools were placed in.
  advancePours(state,time,h);
  for(const v of state.vessels){
    const {b,w,origin}=v;
    if(!w.volume)continue;
    const inverse=b.quaternion.conjugate();
    // Without gravity there is no low lip. Hold the original surface in
    // the vessel frame as a simple approximation of a clinging liquid.
    const up=w.gravity?state.up:b.quaternion.vmult(vec(0,1));
    const normal=inverse.vmult(up);
    w.slopeX=-normal.x/max(.0001,normal.y);
    w.slopeZ=-normal.z/max(.0001,normal.y);
    const change=b.velocity.vsub(v.lastVelocity);
    v.lastVelocity.copy(b.velocity);
    if(b.mass&&h&&w.gravity){
      // A dropped cup and its contents share the same acceleration.
      v.support=clamp(1+change.dot(state.up)/(h*w.gravity),0,1)
    }
    const near=[];
    for(const other of state.bodies){
      if(b===other||other.position.distanceSquared(b.position)>(b.boundingRadius+other.boundingRadius)**2)continue;
      near.push(candidate(other,origin,inverse,up))
    }
    fill(v,near,normal,!time);
    if(v.impact){
      const {spot,speed,radius}=v.impact;
      spot.y=w.level+w.slopeX*spot.x+w.slopeZ*spot.z;
      if(w.volume)splash(v,'pour',spot,radius,speed);
      v.impact=null
    }
    if(w.volume){
      // On landing, the contents retain their incoming velocity for an
      // instant. Locate the disturbance on the side opposite the impulse.
      if(change.length()>.25&&w.time-v.lastJolt>.1){
        const j=inverse.vmult(change.unit());
        const spot=vec(-.85*w.halfX*j.x,0,-.85*w.halfZ*j.z);
        spot.y=w.level+w.slopeX*spot.x+w.slopeZ*spot.z;
        if(spot.y>w.bottom){
          splash(v,'jolt',spot,.52*min(w.halfX,w.halfZ),change.length());
          v.lastJolt=w.time
        }
      }
      for(const c of near)if(c.wet>1e-13)recordContact(state,v,c)
    }
    for(const [other,old] of v.wet)if(old.time!==time){
      if(old.rise>.04&&w.volume)splash(v,'exit',old.spot,old.radius,old.rise);
      v.wet.delete(other)
    }
  }
}

// Include rotational compliance for off-centre contacts. Limiting the drag
// impulse to the relative motion prevents reversal in a single substep.
function inverseMass(b,r,axis){
  if(!b.mass)return 0;
  const lever=r.cross(axis);
  return b.invMass+lever.dot(b.invInertiaWorld.vmult(lever))
}
export function applyWater(state,h){
  if(!state)return;
  for(const {body,vessel,r,arm,force,relative,drag,buoyancy,mass} of state.contacts){
    const direction=relative.unit();
    const mobility=inverseMass(body,r,direction)+inverseMass(vessel,arm,direction);
    const cap=min(1,.8/(h*drag*mobility));
    const up=inverseMass(body,r,state.up)+inverseMass(vessel,arm,state.up);
    const lift=min(buoyancy,1/(up*h));
    const f=cap===1&&lift===buoyancy?force:state.up.scale(lift).addScaledVector(-drag*cap,relative);
    if(body.mass)body.applyForce(f,r);
    if(vessel.mass)vessel.applyForce(f.negate(),arm)
    const spin=body.angularVelocity.vsub(vessel.angularVelocity);
    if(spin.lengthSquared()>1e-14){
      const axis=spin.unit();
      const inertia=axis.dot(body.invInertiaWorld.vmult(axis))+axis.dot(vessel.invInertiaWorld.vmult(axis));
      if(inertia>0){
        const rate=min(.5/h,5*mass*(body.invMass+vessel.invMass))/inertia;
        if(body.mass)body.torque.addScaledVector(-rate,spin,body.torque);
        if(vessel.mass)vessel.torque.addScaledVector(rate,spin,vessel.torque)
      }
    }
  }
}
