// Fields act through the actual 3D locations of the poles, charged spheres and
// probe tips. Station membership only supplies shared instrument settings.
import {Vec3,Quaternion} from 'cannon-es';
import {rotation} from './catalog.js';
import {fixtureValues} from './fixture-parts.js';
import {toolByKind} from './tools.js';

const K=8.9875517923e9,magneticK=1e-7;
const magnet=k=>k==='LeftMagnet'||k==='RightMagnet';
const charge=k=>k==='ChargeA'||k==='ChargeB';
const participates=p=>magnet(p.kind)||charge(p.kind)||p.kind==='ElectricProbe'||p.kind==='InductionRotor';

// Cached measurements do not belong in saved designs, undo or blueprints.
function reading(p,key,value){
  Object.defineProperty(p,key,{value,writable:true,configurable:true,enumerable:false});
  return value
}
function source(p,v,b){
  const isMagnet=magnet(p.kind),probe=p.kind==='ElectricProbe',coil=p.kind==='InductionRotor';
  const [l,w,h]=toolByKind(p.kind).size;
  const sx=p.scale*p.length/l,sy=p.scale*p.height/h,sz=p.scale*p.width/w;
  const local=new Vec3(0,sy*(isMagnet ? .153 : coil ? .158 : .134),0);
  // Body.position is the physical centre of mass. Preview poses instead use
  // the centre of the base as their origin.
  if(b){
    local.y-=p.height*p.scale/2;
    if(b._anchor)local.vadd(b._anchor,local)
  }
  const s={p,b,local,offset:new Vec3(),q:b?.quaternion??rotation(p),
    center:reading(p,'fieldCenter',new Vec3())};
  if(coil){
    // Armature normal at angle t in the rendered local frame:
    // (sy*sz*cos(t), 0, -sy*sx*sin(t)). Preserve the two projected areas
    // separately, including when a student stretches just one axis.
    const area=v.turns*v.area*1e-4*sy;
    s.areaX=area*sz;s.areaZ=area*sx;
    s.induction=new Vec3();
    s.angularSpeed=2*Math.PI*v.rate;
    const world=b?.world,omega=s.angularSpeed;
    s.signal=reading(p,'coilSignal',{
      get angle(){return world ? omega*world.time : null},
      emf(angle=this.angle){
        if(angle==null)return null;
        const e=this.sine*Math.sin(angle)+this.cosine*Math.cos(angle);
        return Math.abs(e)<this.peak*1e-11 ? 0 : e
      }
    })
  }else if(isMagnet){
    // Two opposite poles at the centres of the red and blue halves. Approximate
    // the magnetic core by an ellipsoid, magnetization M = B / mu0. Pole
    // strength times separation is the resulting dipole moment M * volume.
    const gap=.048*sx,volume=4*Math.PI/3*.048*sx*.0725*sy*.049*sz;
    s.pole=v.field*.001*volume/(4*Math.PI*magneticK*gap);
    s.poleAxis=new Vec3(gap/2,0,0);
    s.arm=new Vec3();
    // Spread each pole over a finite area instead of singular point contact.
    s.soft2=Math.min(gap/2,.5*Math.sqrt(.0725*sy*.049*sz))**2;
    s.torque=reading(p,'fieldTorque',new Vec3());
    // At extreme stretch and very low mass a single pair could otherwise
    // accelerate through a face even at the solver's finest subdivision.
    // Scale both reactions together. The default field stays below this
    // limit at contact even for a 10 g body with its original dimensions.
    s.maxForce=p.locked?Infinity:p.mass*(240*8)**2*Math.min(.002,.1*gap);
    s.maxTorque=p.locked?Infinity:s.maxForce*.5*Math.min(.098*sz,.096*sx,.145*sy)
  }else{
    // Geometric mean of the two settings when mixing dielectrics. For a
    // shared medium, combining two factors gives Coulomb's law with epsilon_r.
    const medium=Math.sqrt(v.epsilon);
    if(probe){
      s.medium=medium;
      s.field=reading(p,'electricField',new Vec3());
      reading(p,'electricPotential',0)
    }else{
      s.electric=reading(p,'electricSource',{
        strength:(p.kind==='ChargeA'?v.first:v.second)*1e-9/medium,
        radius:.038*Math.min(sx,sy,sz)
      })
    }
  }
  if(!probe&&!coil)s.force=reading(p,'fieldForce',new Vec3());
  return s
}

function locate(s){
  s.q.vmult(s.local,s.offset);
  s.offset.vadd(s.b?.position??s.p,s.center);
  s.force?.setZero();
  s.induction?.setZero();
  if(s.torque){
    s.q.vmult(s.poleAxis,s.arm);
    s.torque.setZero()
  }
  if(s.field){
    s.field.setZero();s.p.electricPotential=0
  }
}

function pairFactor(a,b,distance){
  const r=Math.max(a.radius+b.radius,distance);
  return K*a.strength*b.strength/(r*r*r)
}

export function electricPairForce(a,b){
  const distance=a.fieldCenter.distanceTo(b.fieldCenter);
  return distance*pairFactor(a.electricSource,b.electricSource,distance)
}

function electric(a,b,d){
  b.center.vsub(a.center,d);
  if(b.field){
    const distance=d.length(),r=Math.max(a.electric.radius,distance);
    const volts=K*a.electric.strength/(b.medium*r);
    b.field.addScaledVector(volts/(r*r),d,b.field);
    // Inside a uniformly charged sphere, the linear field corresponds to
    // a quadratic potential. Both match the exterior law at the surface.
    b.p.electricPotential+=distance<r ? volts*(3-(distance/r)**2)/2 : volts
  }else{
    const f=pairFactor(a.electric,b.electric,d.length());
    b.force.addScaledVector(f,d,b.force);
    a.force.addScaledVector(-f,d,a.force)
  }
}

// Sum the four pole pairs about the magnetic centres. Each is a central
// force, so a rotated magnet turns as well as translating. Reuse scratch
// vectors even on a board with many sources.
function magnetic(a,b,tmp){
  const k=magneticK*a.pole*b.pole;
  if(!k)return;
  const {d,f,ta,tb,r,cross}=tmp;
  b.center.vsub(a.center,d);
  f.setZero();ta.setZero();tb.setZero();
  for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2){
    d.addScaledVector(-i,a.arm,r);
    r.addScaledVector(j,b.arm,r);
    const r2=r.lengthSquared()+a.soft2+b.soft2;
    const strength=k*i*j/(r2*Math.sqrt(r2));
    f.addScaledVector(strength,r,f);
    a.arm.cross(r,cross);ta.addScaledVector(-i*strength,cross,ta);
    b.arm.cross(r,cross);tb.addScaledVector(j*strength,cross,tb)
  }
  const scale=1/Math.max(1,f.length()/Math.min(a.maxForce,b.maxForce),
    ta.length()/a.maxTorque,tb.length()/b.maxTorque);
  a.force.addScaledVector(-scale,f,a.force);
  b.force.addScaledVector(scale,f,b.force);
  a.torque.addScaledVector(scale,ta,a.torque);
  b.torque.addScaledVector(scale,tb,b.torque)
}

// Sample the same finite magnetic poles that move the physical stands.
// A small loop sees the vector field at its centre, from all magnets.
function fieldAtCoil(magnet,coil,{d,r}){
  coil.center.vsub(magnet.center,d);
  for(const sign of [-1,1]){
    d.addScaledVector(-sign,magnet.arm,r);
    const r2=r.lengthSquared()+magnet.soft2;
    coil.induction.addScaledVector(magneticK*sign*magnet.pole/(r2*Math.sqrt(r2)),r,coil.induction)
  }
}
function flux(s,tmp){
  const signal=s.signal,omega=s.angularSpeed;
  s.q.conjugate(tmp.inverse).vmult(s.induction,tmp.d);
  // Suppress roundoff at exact cancellation (e.g. a 180° pole reversal).
  const x=Math.abs(tmp.d.x)<1e-15?0:tmp.d.x,z=Math.abs(tmp.d.z)<1e-15?0:tmp.d.z;
  const u=x*s.areaX, v=z*s.areaZ;
  // Differentiate the flux linkage u cos(theta) - v sin(theta).
  // Geometry is sampled on the physics clock, so moving a magnet can
  // also induce a voltage when the spindle is completely stationary.
  const time=s.b?.world?.time,dt=time-s.previousTime;
  const du=dt>0?(u-s.u)/dt:0,dv=dt>0?(v-s.v)/dt:0;
  s.previousTime=time;s.u=u;s.v=v;
  signal.transverse=1000*Math.hypot(x,z);
  signal.sine=omega*u+dv;
  signal.cosine=omega*v-du;
  signal.peak=omega?Math.hypot(signal.sine,signal.cosine):Math.abs(signal.cosine)
}

const group=()=>({all:[],magnets:[],charges:[],probes:[],coils:[]});
function within({magnets,charges,probes,coils},tmp){
  for(let i=0;i<magnets.length;i++)
    for(let j=i+1;j<magnets.length;j++)magnetic(magnets[i],magnets[j],tmp);
  for(const coil of coils)for(const magnet of magnets)fieldAtCoil(magnet,coil,tmp);
  for(let i=0;i<charges.length;i++){
    for(let j=i+1;j<charges.length;j++)electric(charges[i],charges[j],tmp.d);
    for(const probe of probes)electric(charges[i],probe,tmp.d)
  }
}
function prepare(parts,values,bodies){
  if(!parts.length)return null;
  const fixed=group(),mobile=group();
  const tmp={d:new Vec3(),f:new Vec3(),ta:new Vec3(),tb:new Vec3(),r:new Vec3(),cross:new Vec3(),inverse:new Quaternion()};
  for(const p of parts){
    const s=source(p,values.get(p.station),bodies?.get(p.id));
    const g=s.b?.mass?mobile:fixed;
    g.all.push(s);
    (s.arm?g.magnets:s.induction?g.coils:s.field?g.probes:g.charges).push(s)
  }
  // Compute pinned-to-pinned contributions once. Do not repeat an entire
  // array of fixed magnets at 240 Hz just because a probe is moving.
  for(const s of fixed.all)locate(s);
  within(fixed,tmp);
  if(!mobile.all.length){
    for(const s of fixed.coils)flux(s,tmp);
    return null
  }
  for(const s of fixed.all){
    s.initialForce=s.force?.clone();
    s.initialTorque=s.torque?.clone();
    s.initialField=s.field?.clone();
    s.initialInduction=s.induction?.clone();
    s.initialPotential=s.p.electricPotential
  }
  const state={fixed,mobile,tmp};
  sampleFields(state);
  return state
}

export function previewFields(parts){
  const tools=parts.filter(participates);
  if(tools.length)prepare(tools,fixtureValues(parts));
  return parts
}
export function startFields(all,values){
  const parts=[];
  for(const b of all.values())if(participates(b._p))parts.push(b._p);
  return prepare(parts,values,all)
}
export function sampleFields(state){
  if(!state)return;
  const {fixed,mobile,tmp}=state;
  for(const s of fixed.all){
    s.force?.copy(s.initialForce);
    s.torque?.copy(s.initialTorque);
    s.induction?.copy(s.initialInduction);
    if(s.field){
      s.field.copy(s.initialField);s.p.electricPotential=s.initialPotential
    }
  }
  for(const s of mobile.all)locate(s);
  within(mobile,tmp);
  for(const a of mobile.magnets)for(const b of fixed.magnets)magnetic(a,b,tmp);
  for(const coil of mobile.coils){
    for(const m of fixed.magnets)fieldAtCoil(m,coil,tmp);
    flux(coil,tmp)
  }
  for(const coil of fixed.coils){
    for(const m of mobile.magnets)fieldAtCoil(m,coil,tmp);
    flux(coil,tmp)
  }
  for(const a of mobile.charges){
    for(const b of fixed.charges)electric(a,b,tmp.d);
    for(const probe of fixed.probes)electric(a,probe,tmp.d)
  }
  for(const probe of mobile.probes)for(const a of fixed.charges)electric(a,probe,tmp.d)
}
export function applyFields(state){
  if(!state)return;
  for(const {b,force,torque,offset} of state.mobile.all){
    if(!force||force.isZero()&&(!torque||torque.isZero()))continue;
    b.applyForce(force,offset);
    if(torque)b.torque.vadd(torque,b.torque)
  }
}
