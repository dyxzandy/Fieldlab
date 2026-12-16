import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,tick} from './model.js';
import {environment} from './lessons.js';
import {sensorReading} from './spatial-sensors.js';
import {instrumentReadings} from './instrument-data.js';

const dt=1/240;
const near=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
function weigh(gravity,{upForce=0,free=false,steps=230}={}){
  const pan=make('LabBalance',1),load=make('Block',2);
  pan.locked=!free;pan.lift=free?1:0;
  load.lift=pan.lift+.05;load.upForce=upForce;
  const parts=layout([pan,load]),settings={...environment(4),gravity};
  for(let i=0;i<steps;i++)tick(parts,dt,settings);
  const readings=instrumentReadings(parts,pan);
  return {...Object.fromEntries(readings.map(r=>[r.id,r.value])),pan,parts}
}

test('A digital scale reads no weight in free fall or zero gravity',()=>{
  for(const result of [weigh(9.81,{free:true,steps:70}),weigh(0)]){
    near(result.panLoad,0);
    near(result.panForce,0);
    assert.equal(result.parts[1].mass,.4);
    layout(result.parts);
    near(sensorReading(result.parts,result.pan).value,400)
  }
});

test('Pan force follows gravitational field and external push with a fixed Earth calibration',()=>{
  const earth=weigh(9.81),moon=weigh(1.62),pressed=weigh(9.81,{upForce:-1});
  near(earth.panLoad,400);
  near(earth.panForce,3.924);
  near(moon.panLoad,66.1);
  near(moon.panForce,.648);
  near(pressed.panLoad,501.9);
  near(pressed.panForce,4.924)
});

test('A beam bridging two balances distributes its weight even with its center off both pans',()=>{
  const left=make('LabBalance',1,-.14),right=make('LabBalance',2,.14);
  const beam=Object.assign(make('Beam',3),{lift:.05});
  const parts=layout([left,right,beam]),settings=environment(4);
  for(let i=0;i<240;i++)tick(parts,dt,settings);
  const a=sensorReading(parts,left),b=sensorReading(parts,right);
  assert.ok(a.value>0&&b.value>0);
  near(a.force+b.force,beam.mass*settings.gravity,.01);
  near(a.value+b.value,1000*beam.mass,.2)
});

test('Preloading or emptying a vessel changes the projected pan load without changing its dry mass',()=>{
  const pan=make('LabBalance',1);
  const cup=Object.assign(make('GraduatedBeaker',2),{locked:false,waterFill:0,lift:.05});
  const parts=layout([pan,cup]),dry=sensorReading(parts,pan).value;
  near(dry,cup.mass*1000);
  cup.waterFill=25;layout(parts);
  const partial=sensorReading(parts,pan).value;
  cup.waterFill=50;layout(parts);
  const filled=sensorReading(parts,pan).value;
  assert.ok(partial>dry);near(filled-dry,2*(partial-dry));
  near(cup.mass*1000,dry);
  const settings=environment(4);
  for(let i=0;i<240;i++)tick(parts,dt,settings);
  near(sensorReading(parts,pan).value,filled,.05)
});
