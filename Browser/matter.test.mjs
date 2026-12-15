import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matter} from './matter.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8*Math.max(1,Math.abs(b)),a+' vs '+b);
function sample(id,inputs={}){
  const lab=matter.find(l=>l.id===id);
  const base=Object.fromEntries(lab.controls.map(([key,,,,,,initial])=>[key,initial]));
  return lab.measure({...base,...inputs}).map(q=>q[1])
}

test('Calorimeter balances heat among hot water, cool water and the cup',()=>{
  const [temp,lost,gained,cup,mass]=sample('calorimetry');
  near(temp,38);near(lost,16.736);near(gained,lost);near(cup,0);near(mass,300);
  const [t,qh,qc,qv]=sample('calorimetry',{capacity:160});
  assert.ok(18<t&&t<temp);
  near(qh,qc+qv);near(qv,160*(t-18)/1000)
});
test('Argon obeys both ideal gas and kinetic theory scalings',()=>{
  const [p,pv,c,speed,energy]=sample('idealgas');
  near(p,99.773551416);near(pv,p*.1);near(c,.04);near(energy,1.5*pv);
  const [p2,pv2,c2,v2]=sample('idealgas',{volume:200});
  near(p2,p/2);near(pv2,pv);near(c2,c/2);near(v2,speed);
  const [p3,,,v3]=sample('idealgas',{temperature:450});
  near(p3,1.5*p);near(v3/speed,Math.sqrt(1.5))
});
test('Buoyant force equals displaced weight and reduces the spring load',()=>{
  for(const fraction of [0,.4,1]){
    const [tension,b,w,volume,level]=sample('buoyancy',{submerged:fraction*100,density:850});
    near(volume,120*fraction);near(level,450+volume);
    near(w,.4*9.81);near(b,volume*1e-6*850*9.81);near(tension+b,w)
  }
});
test('Ideal lift transfers equal volumes and work at a common pressure',()=>{
  const [out,pressure,gain,lift,work]=sample('hydraulics');
  near(gain,5);near(out,300);near(pressure,120);near(lift,2);
  near(25*lift,5*10);near(work,6);near(work,out*lift/100);
  const [out2,,,d2,w2]=sample('hydraulics',{inputArea:10,outputArea:10,stroke:0});
  near(out2,60);near(d2,0);near(w2,0)
});
test('Every end-point combination has finite readings and keeps the suspended block in tension',()=>{
  for(const lab of matter){
    for(let mask=0;mask<2**lab.controls.length;mask++){
      const v=Object.fromEntries(lab.controls.map(([key,,,min,max],i)=>[key,(mask>>i)&1?max:min]));
      const readings=lab.measure(v);
      for(const [label,value] of readings)assert.ok(Number.isFinite(value),lab.id+' / '+label);
      if(lab.id==='buoyancy')assert.ok(readings[0][1]>0)
    }
  }
})
