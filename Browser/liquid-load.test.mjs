import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout} from './model.js';
import {start,advance} from './dynamics.js';
import {environment} from './lessons.js';
import {loadedMass} from './liquid-load.js';
import {sampleBody,measuredMass,sampleCsv,sampleColumns,derivedColumns} from './measurements.js';
import {appendInstrument} from './instrument-data.js';
import {makeTrace} from './plots.js';
import {pourPose} from './pour-placement.js';
import {waterPreview} from './water-drop.js';
import {sensorReading} from './spatial-sensors.js';

const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const g=environment(4);
const step=(sim,n)=>{for(let i=0;i<n;i++)advance(sim,1/240)};

test('A given impulse changes a full beaker’s speed less than an empty one',()=>{
  let previous=Infinity;
  for(const waterFill of [0,25,90]){
    const p={...make('GraduatedBeaker',1),waterFill,lift:.4,force:1,locked:false};
    const sim=start(layout([p]),{...g,gravity:0});
    step(sim,48);
    near(loadedMass(p)*p.vx,.2);assert.ok(p.vx<previous);
    near(p.mass,.25);
    previous=p.vx
  }
});

test('A live pan weighs the water and shell together',()=>{
  for(const waterFill of [0,25,50,100]){
    const pan=make('LabBalance',1);
    const p={...make('GraduatedBeaker',2),locked:false,waterFill,lift:.05};
    const parts=layout([pan,p]);
    const expected=sensorReading(parts,pan,waterPreview(parts,g)).value;
    const sim=start(parts,g);step(sim,240);
    near(sensorReading(parts,pan).value,loadedMass(p)*1000,.1);
    near(expected,loadedMass(p)*1000,.1)
  }
});

test('Pour placement is editable, checks physical constraints and does not move the target',()=>{
  for(const kind of ['HotBeaker','CoolBeaker','GraduatedBeaker','RippleTank']){
    const a=make(kind,1,-.4,.3),b={...make('CoolBeaker',2),waterFill:0};
    const parts=layout([a,b]),old=structuredClone(parts);
    const pose=pourPose(parts,a,b,g);
    assert.deepEqual(parts,old);
    assert.throws(()=>pourPose(parts,a,b,{...g,gravity:0}),/gravity/);
    assert.throws(()=>pourPose(parts,b,a,g),/Fill/);
    Object.assign(a,pose);
    const sim=start(layout(parts),g);
    step(sim,192);
    assert.ok(b.water.received>0);
    near(a.water.spilled,b.water.received);
    near(b.x,0);near(b.z,0);
    layout(parts);assert.equal(b.water,undefined);
    a.x+=.5;
    const miss=start(layout(parts),g);step(miss,192);
    near(b.water.received,0)
  }
});

test('A moving receiver keeps the incoming momentum, graph and CSV use mass at each sample',()=>{
  const a=make('HotBeaker',1,.4),b={...make('CoolBeaker',2),waterFill:0};
  const parts=layout([a,b]);
  Object.assign(a,pourPose(parts,a,b,g));
  b.locked=false;
  // Hold the receiver against gravity. Let the stream push it along X.
  b.locks=2|4|8|16|32;
  const sim=start(layout(parts),g);
  const sample=()=>({t:sim.time,data:{2:appendInstrument(sampleBody(b,sim.time),parts,b)}});
  const first=sample();
  let impulse=0;
  for(let i=0;i<150;i++){step(sim,1);impulse+=b.water.incomingImpulse[0]}
  const second=sample();
  assert.ok(Math.abs(impulse)>.001);
  near(loadedMass(b)*b.vx,impulse,1e-5);
  const graph=id=>makeTrace({samples:[first,second]},{id:2,kind:b.kind,mass:b.mass,gravity:g.gravity},id).points.map(p=>p.value);
  assert.deepEqual(graph('totalMass'),[.25,loadedMass(b)]);
  near(graph('px')[1],impulse,1e-5);near(graph('jx')[1],impulse,1e-5);
  near(graph('weight')[1],loadedMass(b)*g.gravity);
  near(graph('received')[1],b.water.received*1e6);
  near(measuredMass(first.data[2]),.25);
  const header=[...sampleColumns,...derivedColumns];
  near(+sampleCsv(second.data[2],b.mass)[header.indexOf('translational_energy_J')],.5*loadedMass(b)*b.vx**2,1e-6)
});
