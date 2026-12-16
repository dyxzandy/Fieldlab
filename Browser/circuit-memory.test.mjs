import {test} from 'node:test';
import assert from 'node:assert/strict';
import {add,connect,disconnect,preset,solve,transient} from './circuit.js';
import {encodeDesign,decodeDesign} from './design-files.js';
import {sampleCircuit} from './sweep.js';
import {timeSettings,timeSamples} from './time-graph.js';

const near=(actual,expected,tolerance=1e-9)=>assert.ok(Math.abs(actual-expected)<tolerance,actual+' vs '+expected);
const reopen=c=>decodeDesign(encodeDesign(c,true)).data;
function wire(c,...leads){for(const [a,b] of leads)assert.ok(connect(c,a,b))}

test('Opening the supply holds charge, including across an attached voltmeter and in a switched discharge',()=>{
  const c=preset(5),sensor=c.parts[3],cap=c.parts[5],initial=timeSettings(c,6);
  c.parts[4].closed=false;solve(c);
  assert.equal(sensor.floating,false);near(sensor.voltage,6);
  near(cap.current,0);near(cap.charge,.006);near(cap.energy,.018);
  const hold=timeSettings(c,6,initial);
  assert.equal(hold.mode,'held');
  near(timeSamples(c,hold).samples.at(-1).parts[5].voltage,6);
  near(timeSamples(c,{...hold,mode:'zero'}).samples.at(-1).parts[5].voltage,0);
  const discharge=timeSamples(c,{...hold,mode:'switch:7'});
  near(discharge.samples[0].parts[5].voltage,6);
  near(discharge.samples[100].parts[5].voltage,6/Math.E,3e-6);
  near(reopen(c).parts[5].charge,.006);
  c.parts[6].closed=true;solve(c);
  near(cap.energy,0);near(cap.voltage,0);near(cap.charge,0)
});

test('Initially neutral series plates divide voltage inversely with capacitance and agree with charging plots',()=>{
  const c=preset(4);
  for(const kind of ['Battery','Resistor','Capacitor','Capacitor','Voltmeter','Voltmeter'])add(c,kind);
  wire(c,[2,4],[5,6],[7,8],[9,3],[10,6],[11,7],[12,9],[13,8]);
  const [battery,,a,b,first,second]=c.parts;
  near(first.voltage,3);near(second.voltage,-3);
  b.value=2000;solve(c);
  near(a.charge,b.charge);near(a.charge,.004);
  near(a.voltage,4);near(b.voltage,2);near(first.voltage,4);near(second.voltage,-2);near(battery.current,0);
  assert.equal(timeSettings(c,3).mode,'zero');
  const final=transient(c,3,101).samples.at(-1);
  near(final.parts[2].voltage,a.voltage);near(final.parts[3].voltage,b.voltage);
  const loaded=reopen(c);
  near(loaded.parts[4].voltage,4);near(loaded.parts[5].voltage,-2);
  battery.value=9;solve(c);
  near(first.voltage,6);near(second.voltage,-3)
});

test('Disconnected components retain signed plate charge. Reconnecting oppositely charged capacitors cancels it',()=>{
  const c=preset(4);
  for(const kind of ['Battery','Capacitor','Capacitor','Voltmeter'])add(c,kind);
  wire(c,[2,4],[3,5],[2,7],[3,6]);
  while(c.wires.length)disconnect(c,0);
  const [,a,b,meter]=c.parts;
  near(a.voltage,6);near(b.voltage,-6);
  assert.equal(reopen(c).parts[2].charge,-.006);
  wire(c,[4,8],[9,6]);assert.ok(meter.floating);
  wire(c,[4,6],[5,7]);
  near(a.voltage,0);near(b.voltage,0);near(a.energy+b.energy,0);
  assert.ok(!meter.floating)
});

test('Sharing charge with another capacitor conserves coulombs without creating stored energy',()=>{
  const c=preset(4);
  for(const kind of ['Battery','Capacitor','Capacitor'])add(c,kind);
  const [,a,b]=c.parts;
  b.value=2000;
  wire(c,[2,4],[3,5]);
  disconnect(c,1);disconnect(c,0);
  const initial=a.energy;
  a.value=2000;solve(c);
  near(a.voltage,3);near(a.charge,.006);
  wire(c,[4,6],[5,7]);
  near(a.voltage,1.5);near(b.voltage,1.5);near(a.charge+b.charge,.006);
  assert.ok(a.energy+b.energy<initial)
});

test('A tripped fuse survives reduced load, reopening the design and switch cycles until replacement',()=>{
  const c=preset(10),fuse=c.parts[5],load=c.parts[1],sw=c.parts[4];
  assert.ok(fuse.tripped);
  load.value=100;solve(c);
  sw.closed=false;solve(c);sw.closed=true;solve(c);
  assert.ok(fuse.tripped);near(fuse.current,0);near(fuse.voltage,6);
  assert.ok(reopen(c).parts[5].tripped);
  fuse.tripped=false;solve(c);
  near(fuse.current,.06);near(fuse.voltage,0);
  load.value=50;solve(c);
  assert.ok(fuse.tripped);
  fuse.tripped=false;solve(c);assert.ok(fuse.tripped);
  fuse.value=150;solve(c);near(fuse.current,.12)
});

test('A sweep does not carry a trip to the next test point or replace the live fuse',()=>{
  const c=preset(10),before=structuredClone(c);
  const ratings=sampleCircuit(c,{input:6,output:3,metric:'current',from:100,to:140,steps:3});
  near(ratings.points[0].y,0);near(ratings.points[1].y,.12);near(ratings.points[2].y,.12);
  assert.deepEqual(c,before);
  c.parts[1].value=100;c.parts[5].tripped=false;solve(c);
  const loads=sampleCircuit(c,{input:2,output:3,metric:'current',from:50,to:100,steps:3});
  near(loads.points[0].y,0);near(loads.points[1].y,.08);near(loads.points[2].y,.06);
  assert.ok(!c.parts[5].tripped)
});

test('Old designs remain loadable and invalid stored states are rejected',()=>{
  const c=JSON.parse(encodeDesign(preset(5),true)),p=c.circuit.parts[5];
  delete p.chargeC;
  near(decodeDesign(JSON.stringify(c)).data.parts[5].voltage,6);
  for(const patch of [{chargeC:'6'},{chargeC:1e40},{chargeC:0,tripped:true}]){
    Object.assign(p,patch);
    assert.throws(()=>decodeDesign(JSON.stringify(c)))
  }
});
