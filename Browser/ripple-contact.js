// Propagate ideal circular wavefronts from immersed dipper tips. The free
// canvas and the probe share the same water, path lengths and phase offsets.
import {rotation} from './catalog.js';
import {waterSpec,inWater} from './water.js';

const tau=2*Math.PI;
export const dipper=p=>p.kind==='DipperA'||p.kind==='DipperB';

function liquid(vessel,wet){
  const w=vessel.water??wet?.get(vessel.id)?.water??waterSpec(vessel);
  if(!w?.volume)return;
  const q=rotation(vessel),inverse=q.conjugate();
  const tip=p=>inverse.vmult({x:p.x-vessel.x,y:p.y-vessel.y,z:p.z-vessel.z});
  const inside=r=>inWater(w,r.x,r.y,r.z);
  const level=(x,z)=>w.level+w.slopeX*x+w.slopeZ*z;
  // A beaker uses the ordinary ripple tank's default wavelength.
  return {w,q,tip,inside,level,wavelength:vessel.params.lambda??7}
}

export function rippleReading(parts,p,wet){
  for(const vessel of parts){
    const water=liquid(vessel,wet);
    if(!water)continue;
    const {w,tip,inside,wavelength}=water;
    const origin=tip(p);
    if(!inside(origin))continue;
    let a,b,count=0,real=0,imaginary=0;
    for(const source of parts){
      if(source===p||!dipper(source))continue;
      const r=tip(source);
      if(!inside(r))continue;
      const x=origin.x-r.x,z=origin.z-r.z;
      const length=Math.hypot(x,z,w.slopeX*x+w.slopeZ*z)*100;
      if(source.kind==='DipperA')a=Math.min(a??Infinity,length);
      else b=Math.min(b??Infinity,length);
      const angle=tau*(length/wavelength+(source.params.phase??0)/360);
      real+=Math.cos(angle);imaginary+=Math.sin(angle);count++
    }
    if(p.kind==='DipperA')return [b];
    if(p.kind==='DipperB')return [p.params.phase,a];
    const amplitude=Math.hypot(real,imaginary);
    return [count?amplitude<1e-12?0:amplitude:null,a,b]
  }
  return p.kind==='DipperB'?[p.params.phase]:[]
}

export function rippleLines(parts,wet,t){
  const out=[],sources=parts.filter(dipper);
  for(const vessel of parts){
    const water=liquid(vessel,wet);
    if(!water)continue;
    const {w,q,tip,inside,level,wavelength}=water;
    const time=vessel.water?w.time:t;
    for(const source of sources){
      const center=tip(source);
      if(!inside(center))continue;
      const ph=time*.65-(source.params.phase??0)/360;
      const color=source.kind==='DipperB'?'#ddfaff':'#ecfffe';
      for(let k=0;k<2;k++){
        const radius=(k+ph-Math.floor(ph))*wavelength*.01;
        if(radius<1e-5)continue;
        let previous;
        for(let i=0;i<=24;i++){
          const dx=Math.cos(tau*i/24),dz=Math.sin(tau*i/24);
          const r=radius/Math.hypot(1,w.slopeX*dx+w.slopeZ*dz);
          const x=center.x+r*dx,z=center.z+r*dz,y=level(x,z);
          if(!inWater(w,x,y,z)){previous=null;continue}
          const v=q.vmult({x,y:y+.001,z});
          const next=[v.x+vessel.x,v.y+vessel.y,v.z+vessel.z];
          if(previous)out.push({a:previous,b:next,color,radius:.0014});
          previous=next
        }
      }
    }
  }
  return out
}
