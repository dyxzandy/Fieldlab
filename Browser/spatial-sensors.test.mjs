import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,tick} from './model.js';
import {environment} from './lessons.js';
import {toolPoints} from './tool-points.js';
import {allTools,groupOf,toolPlan} from './tools.js';
import {sensorReading} from './spatial-sensors.js';
import {waterSpec} from './water.js';
import {loadedMass} from './liquid-load.js';
import {clearPlacement} from './placement-assist.js';

const {point}=toolPoints({all:allTools});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
const at=(p,[x,y,z])=>Object.assign(p,{x,z,lift:y,free:true});

test('A thermometer follows its tip between unrelated vessels, respecting temperature and fill',()=>{
  const hot=make('HotBeaker',1),cool=make('CoolBeaker',2,-.3),probe=make('ThermalProbe',3);
  const parts=[hot,cool,probe];
  const read=()=>sensorReading(layout(parts),probe);
  probe.lift=.025;
  hot.params.hotTemp=86;
  assert.deepEqual(read(),{label:'Water temperature',value:86,unit:'°C',ids:[hot.id]});
  probe.lift=.075;
  assert.equal(read(),null);
  hot.params.hotMass=270;
  assert.equal(read().value,86);
  probe.x=cool.x;
  assert.equal(read().value,cool.params.coldTemp);
  probe.z+=.08;
  assert.equal(read(),null);
  assert.equal(sensorReading(parts,cool).value,cool.params.coldTemp);
  assert.equal(sensorReading(parts,make('Puck',4)),null)
});

test('Stretched, rotated vessels and sensors use their physical tip and the live free surface',()=>{
  const tray=Object.assign(make('RippleTank',1,-2,.25),{yaw:85,length:.99,height:.116,width:.20,lift:.08});
  const probe=Object.assign(make('GasThermometer',2),{tilt:35,scale:1.25});
  const parts=layout([tray,probe]);
  const place=x=>at(probe,point(tray,x,.02,.05));
  place(.20);layout(parts);
  const before=structuredClone(parts);
  const reading=sensorReading(parts,probe);
  near(reading.value,293.15);assert.equal(reading.unit,'K');
  assert.deepEqual(parts,before);
  place(.28);layout(parts);
  assert.equal(sensorReading(parts,probe),null);
  place(.20);layout(parts);
  tray.water=waterSpec(tray);
  near(sensorReading(parts,probe).value,293.15);
  tray.water.slopeX=-.1;
  assert.equal(sensorReading(parts,probe),null)
});

test('Mixing cup uses the complete calorimetry model only when the tip is inside',()=>{
  const parts=layout(toolPlan([],{id:'calorimetry',center:{x:0,z:0}},make));
  const probe=parts.find(p=>p.kind==='ThermalProbe'),g=groupOf(parts,probe);
  near(sensorReading(parts,probe).value,g.lab.measure(g.values)[0][1]);
  assert.equal(sensorReading(parts.filter(p=>p.kind!=='HotBeaker'),probe),null);
  probe.lift+=.10;layout(parts);
  assert.equal(sensorReading(parts,probe),null)
});

test('Balance sums multiple loads, excluding off-pan, hovering, pinned and passing bodies',()=>{
  const pan=Object.assign(make('LabBalance',1,1,-1),{yaw:72,width:.19,length:.42,height:.08,lift:.11});
  layout([pan]);
  const item=(id,x)=>at(make('Marble',id),point(pan,x,.05,-.013));
  const a=item(2,.047),b=item(3,-.047),off=item(4,.11),pin=item(5,0);
  pin.locked=true;
  const parts=layout([pan,a,b,off,pin]);
  const read=()=>sensorReading(parts,pan);
  near(read().value,340);
  assert.deepEqual(read().ids,[a.id,b.id]);
  a.lift+=.01;layout(parts);
  near(read().value,170);
  b.vy=.5;
  near(read().value,0)
});

test('Pan follows a mounted mass and supported stack without double counting',()=>{
  const pan=make('LabBalance',1),base=make('Block',2),top=make('Puck',3),mass=make('Mass',4);
  base.lift=.05;top.lift=.14;
  const parts=layout([pan,top,base]);
  near(sensorReading(parts,pan).value,640);
  top.x=.08;layout(parts);
  near(sensorReading(parts,pan).value,400);
  const loaded=layout([pan,base,mass]);
  assert.equal(mass.mount,base.id);
  near(sensorReading(loaded,pan).value,900)
});

test('Scale registers a dropped block after it settles, even without a lab setup',()=>{
  const pan=make('LabBalance',1),block=make('Block',2);
  block.mass=.63;block.lift=.16;block.bounce=0;
  const parts=layout([pan,block]),settings={...environment(4),rails:false,bounce:0};
  near(sensorReading(parts,pan).value,0);
  for(let i=0;i<240;i++)tick(parts,1/240,settings);
  near(sensorReading(parts,pan).value,630)
});

test('Thermometer just above the unloaded water line responds to the test block',()=>{
  const [beaker,block]=toolPlan([],{id:'buoyancy',center:{x:2,z:0}},make);
  const probe=Object.assign(make('ThermalProbe',3,beaker.x+.063),{lift:.132});
  const parts=layout([beaker,block,probe]);
  assert.equal(sensorReading(parts,probe).value,20);
  assert.equal(sensorReading([beaker,probe],probe),null);
  assert.equal(sensorReading(parts,probe).value,20)
});

test('Balance weighs the actual mass of released tools and spinning spheres',()=>{
  const pan=make('LabBalance',1),cold=Object.assign(make('CoolBeaker',2),{lift:.05,mass:.46});
  const ball=Object.assign(make('Ball',3),{lift:.05,tilt:130});
  near(sensorReading(layout([pan,cold]),pan).value,0);
  cold.locked=false;
  near(sensorReading(layout([pan,cold]),pan).value,1000*loadedMass(cold));
  near(sensorReading(layout([pan,ball]),pan).value,200)
});

test('Assisted drops seat both thermometer types in open water and a cart on a balance',()=>{
  const drop={x:.02,z:.01};
  for(const [kind,temp] of [['GraduatedBeaker',20],['RippleTank',20],['HotBeaker',78],['CoolBeaker',18]]){
    for(const probeKind of ['ThermalProbe','GasThermometer']){
      const vessel=make(kind,1);
      const [probe]=toolPlan([vessel],{kind:probeKind,drop,center:drop},make);
      const parts=layout([vessel,probe]),expected=probeKind==='GasThermometer'?temp+273.15:temp;
      clearPlacement(parts,probe.id,{drop:true});
      assert.ok(!probe.overlap);
      near(sensorReading(parts,probe).value,expected);
      tick(parts,0,environment(4));
      near(sensorReading(parts,probe).value,expected)
    }
  }
  const pan=make('LabBalance',1),cart=make('Cart',2),parts=layout([pan,cart]);
  clearPlacement(parts,cart.id,{drop:true});
  near(sensorReading(parts,pan).value,500);
  for(let i=0;i<120;i++)tick(parts,1/240,environment(4));
  near(sensorReading(parts,pan).value,500)
});

test('A loose force gauge samples the closest two charge centres including charges from other stations',()=>{
  const a=make('ChargeA',1,0),b=make('ChargeB',2,.25),c=make('ChargeB',3,1);
  const gauge=make('CoulombGauge',4,.1,.18);
  const read=parts=>sensorReading(layout(parts),gauge);
  assert.equal(read([gauge,a]),null);
  const parts=[gauge,c,a,b];
  const force=read(parts);
  assert.deepEqual(force.ids,[1,2]);
  assert.equal(force.unit,'µN');
  near(force.value,-8.9875517923e-3*25/.25**2);
  gauge.x=.7;
  const moved=read(parts);
  assert.deepEqual(moved.ids,[3,2]);
  near(moved.value,8.9875517923e-3*25/.75**2);
  c.lift=1;
  assert.deepEqual(read(parts).ids,[2,1])
});

test('An immersion block moved clear of the vessel cannot keep the water level raised',()=>{
  const [beaker,block]=toolPlan([],{id:'buoyancy',center:{x:2,z:0}},make);
  const probe=Object.assign(make('ThermalProbe',3,beaker.x+.063),{lift:.132});
  const parts=layout([beaker,block,probe]);
  assert.equal(sensorReading(parts,probe).value,20);
  block.x+=1;layout(parts);
  assert.equal(sensorReading(parts,probe),null);
  block.x-=1;block.station=5;layout(parts);
  assert.equal(sensorReading(parts,probe).value,20)
});

test('A thermometer and beaker display both read the actual result after pouring between independent vessels',()=>{
  const hot=Object.assign(make('HotBeaker',1,.18),{lift:.3,tilt:75});
  const cool=make('CoolBeaker',2),thermometer=Object.assign(make('ThermalProbe',3,-.03),{lift:.035});
  const parts=layout([hot,cool,thermometer]),settings=environment(4);
  const before=sensorReading(parts,thermometer).value;
  for(let i=0;i<120;i++)tick(parts,1/240,settings);
  const after=sensorReading(parts,thermometer).value;
  assert.ok(after>before&&after<hot.params.hotTemp);
  near(after,sensorReading(parts,cool).value);
  near(after,cool.water.temperature);
  near(cool.params.coldTemp,before)
});
