import {test} from 'node:test';
import assert from 'node:assert/strict';
import {induction} from './induction.js';

const values=(lab,v={})=>lab.measure({...Object.fromEntries(lab.controls.map(q=>[q[0],q[6]])),...v}).map(q=>q[1]);
const near=(v,expected)=>assert.ok(Number.isFinite(v)&&Math.abs(v-expected)<1e-9,`${v} vs ${expected}`);

test('Faraday peak, RMS and meter current respect flux conversion and vanish at rest',()=>{
  const [generator]=induction;
  const [flux,peak,rms,current]=values(generator);
  near(flux,1.5);near(peak,.6*Math.PI);near(peak,rms*Math.sqrt(2));near(current,5*peak);
  near(values(generator,{turns:200})[1],2*peak);
  near(values(generator,{rate:0})[1],0);
  near(values(generator,{field:0})[3],0)
});

test('Step-up and step-down transformer powers agree on both sides',()=>{
  const transformer=induction[1];
  for(const secondary of [50,100,200,500]){
    const [ratio,output,primaryCurrent,loadCurrent,power]=values(transformer,{secondary});
    near(ratio,secondary/200);near(output,6*ratio);near(primaryCurrent*6,power);
    near(output*loadCurrent,power);near(output,loadCurrent*100)
  }
});

test('Stopping voltage is independent of photon rate and absent below threshold',()=>{
  const cell=induction[2];
  const [energy,threshold,kinetic,stop,current]=values(cell);
  near(energy*405,1239.841984);near(threshold*2.3,1239.841984);
  near(energy-2.3,kinetic);near(stop,kinetic);
  const bright=values(cell,{photons:16});near(bright[3],stop);near(bright[4],2*current);
  near(values(cell,{bias:stop})[4],0);near(values(cell,{bias:0})[4],8*1.602176634);
  assert.deepEqual(values(cell,{wavelength:650}).slice(2),[null,null,0])
})
