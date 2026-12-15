import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleBody,sampleCsv,sampleColumns,derivedColumns} from './measurements.js';
import {make,tick,layout} from './model.js';
import {environment} from './lessons.js';

function trial(settings={},gravity=9.81){
  const p=Object.assign(make('Ball',1),{lift:1,mass:.5},settings);
  const parts=[p],g={...environment(),gravity};
  layout(parts);tick(parts,0,g);
  const first=sampleBody(p,0);
  for(let i=0;i<4;i++)tick(parts,1/240,g);
  const next=sampleBody(p,1/60,{t:0,data:{1:first}});
  return {first,next}
}
const row=data=>Object.fromEntries([...sampleColumns,...derivedColumns].map((k,i)=>[k,sampleCsv(data,.5)[i]]));
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' vs '+b);
test('Free fall has no applied force and no acceleration measurement until two samples exist',()=>{
  const {first,next}=trial();
  assert.deepEqual(first.slice(12,15),[null,null,null]);
  assert.equal(row(first).net_force_N,'');
  assert.equal(row(first).acceleration_m_s2,'');
  assert.equal(row(next).applied_force_N,'0.000000');
  near(row(next).ay_m_s2,-9.81);
  near(row(next).net_Fy_N,-4.905);
  near(row(next).net_force_N,4.905)
});
test('A positive upward applied force reduces net downward acceleration',()=>{
  const {next}=trial({upForce:2});
  near(row(next).applied_Fy_N,2);
  near(row(next).ay_m_s2,-5.81);
  near(row(next).net_Fy_N,-2.905)
});
test('The measured world force matches mass times acceleration of a rotated body in zero gravity',()=>{
  const {next}=trial({yaw:65,force:2,sideForce:-1,upForce:3},0);
  for(const axis of 'xyz')near(row(next)['applied_F'+axis+'_N'],row(next)['net_F'+axis+'_N']);
  near(row(next).applied_force_N,Math.sqrt(14));
  assert.equal(sampleColumns.length+derivedColumns.length,sampleCsv(next,.5).length)
})
