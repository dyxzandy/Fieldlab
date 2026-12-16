import {test} from 'node:test';
import assert from 'node:assert/strict';
import {layout,make} from './model.js';
import {start,advance} from './dynamics.js';
import {previewFields} from './spatial-fields.js';
import {instrumentReadings,appendInstrument,instrumentColumns,instrumentCsv} from './instrument-data.js';
import {sampleBody} from './measurements.js';
import {toolPlan,groupOf} from './tools.js';

const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const space={gravity:0,friction:0,bounce:0,rails:false};
const dt=1/240,K=8.9875517923e9;
const step=(sim,n)=>{for(let i=0;i<n;i++)assert.ok(advance(sim,dt))};
const live=(kind,id,x,extras)=>({...make(kind,id,x),locked:false,lift:.45,...extras});

test('Freespace dipoles respect real pole orientation across setups, including two left magnets',()=>{
  const a=make('LeftMagnet',1),b=make('LeftMagnet',2,.25);
  const parts=layout([a,b]);
  const attraction=a.fieldForce.x;
  assert.ok(attraction>.5);
  near(attraction,-b.fieldForce.x);
  near(a.fieldTorque.length(),0);
  b.yaw=180;layout(parts);
  near(a.fieldForce.x,-attraction);
  b.yaw=0;b.params.field=75;layout(parts);
  near(a.fieldForce.x,attraction/2);
  b.params.field=0;layout(parts);near(a.fieldForce.length(),0);
  b.params.field=150;b.x=0;b.z=.25;layout(parts);
  assert.ok(a.fieldForce.z<0);
  b.x=1;b.z=0;layout(parts);
  const distant=a.fieldForce.x;
  b.x=2;layout(parts);
  near(distant/a.fieldForce.x,16,.08)
});

test('A sideways pole pair exchanges linear and angular momentum, and rotates when released',()=>{
  const a=live('LeftMagnet',1,0),b=live('RightMagnet',2,.24,{yaw:90});
  const parts=layout([a,b]);
  assert.ok(b.fieldTorque.y<0);
  near(a.fieldForce.vadd(b.fieldForce).length(),0);
  const total=a.fieldTorque.vadd(b.fieldTorque).vadd(b.fieldCenter.vsub(a.fieldCenter).cross(b.fieldForce));
  near(total.length(),0);
  const sim=start(parts,space);
  const initial=b.fieldForce.clone();
  step(sim,1);
  near(b.mass*b.vz/dt,initial.z);
  assert.ok(b.wy<0);
  step(sim,14);
  for(const axis of ['vx','vy','vz'])near(a.mass*a[axis]+b.mass*b[axis],0);
  assert.ok(Math.abs(b.fieldForce.x)>.001);
  const end=b.fieldForce.clone();
  previewFields(parts);
  near(b.fieldForce.distanceTo(end),0)
});

test('A real stand can slide to its pinned neighbour or move away after reversing its poles',()=>{
  for(const yaw of [0,180]){
    const a=make('LeftMagnet',1),b=live('RightMagnet',2,.2,{lift:0,yaw});
    const sim=start(layout([a,b]),{...space,gravity:9.81,friction:.28});
    step(sim,100);
    near(a.x,0);
    if(yaw)assert.ok(b.x>.3);
    else assert.ok(b.x>.1&&b.x<.13);
    assert.ok(b.quat.every(Number.isFinite));
    near(a.fieldForce.vadd(b.fieldForce).length(),0)
  }
});

test('Extreme fields are bounded at close contact, and no artificial reaction remains after removal',()=>{
  const a=live('LeftMagnet',1,0,{scale:3,mass:.01}),b=live('RightMagnet',2,.34,{scale:3,mass:.01});
  a.params.field=400;
  const parts=layout([a,b]);
  assert.ok(a.fieldForce.x>0);
  assert.ok(a.fieldForce.x*dt*dt/(64*a.mass)<=.0020001);
  near(a.fieldForce.x,-b.fieldForce.x);
  const sim=start(parts,space);step(sim,24);
  assert.ok(Number.isFinite(b.velocity)&&b.x>a.x);
  layout([a]);near(a.fieldForce.length(),0);
  assert.equal(structuredClone(a).fieldForce,undefined);
  assert.ok(!JSON.stringify(a).includes('fieldCenter'))
});

test('Charges and probes agree with ideal Coulomb readings in the standard arrangement',()=>{
  const parts=toolPlan([],{id:'charges',center:{x:.09,z:-.3},values:{epsilon:4}},make);
  layout(parts);
  const [a,b,probe]=parts,g=groupOf(parts,a);
  const readings=g.lab.measure(g.values);
  near(b.fieldForce.x*1e6,readings[0][1]);
  near(probe.electricField.x,readings[2][1]);
  near(probe.electricPotential,readings[3][1]);
  near(probe.electricField.z,0);
  assert.equal(probe.fieldForce,undefined);
  assert.deepEqual(g.rig.lines(g.parts,g.values),[]);
  const saved=structuredClone(parts);previewFields(parts);assert.deepEqual(parts,saved)
});

test('A standalone field probe samples all sources in world space without a paired station',()=>{
  const a=make('ChargeA',1),b=make('ChargeA',2,.5),probe=make('ElectricProbe',3,.25);
  const parts=layout([a,b,probe]);
  near(probe.electricField.length(),0);
  near(probe.electricPotential,2*K*5e-9/.25);
  assert.ok(b.fieldForce.x>0);near(b.fieldForce.x,K*25e-18/.5**2,1e-15);
  b.params.first=-5;layout(parts);
  near(probe.electricPotential,0);near(probe.electricField.x,2*K*5e-9/.25**2);
  assert.ok(b.fieldForce.x<0);
  probe.x=0;probe.lift=.3;probe.height*=2;
  b.params.first=0;layout(parts);
  near(a.fieldForce.length(),0);near(probe.electricField.y,K*5e-9/(.3+.134)**2);
  probe.lift=0;probe.height/=2;layout(parts);
  assert.ok(Number.isFinite(probe.electricPotential)&&Number.isFinite(probe.electricField.length()));
  layout([probe]);near(probe.electricPotential,0);near(probe.electricField.length(),0)
});

test('Electric probe potential and field agree inside a charged sphere and across its surface',()=>{
  const source=make('ChargeA',1),probe=make('ElectricProbe',2),radius=.038;
  const potential=x=>{
    probe.x=x;layout([source,probe]);return probe.electricPotential
  };
  for(const sign of [-1,1]){
    source.params.first=5*sign;
    const surface=sign*K*5e-9/radius;
    near(potential(0),surface*1.5);
    near(probe.electricField.length(),0);
    near(potential(radius),surface);
    near(probe.electricField.x,surface/radius);
    const x=radius/2,h=1e-6;
    const gradient=(potential(x+h)-potential(x-h))/(2*h);
    potential(x);near(probe.electricField.x,-gradient,1e-5)
  }
});

test('Electrostatic forces remain in SI units and fixed and moving probes follow moving charges',()=>{
  const a=live('ChargeA',1,-.25,{speed:.12}),b=live('ChargeB',2,.25,{locked:true});
  const c=live('ChargeA',3,.5,{locked:true});
  const fixed=live('ElectricProbe',4,0,{locked:true}),moving=live('ElectricProbe',5,.1,{sideSpeed:.1});
  const parts=layout([a,b,c,fixed,moving]);
  const sim=start(parts,space),startForce=a.fieldForce.x,initial=fixed.electricField.x;
  step(sim,1);near((a.vx-.12)*a.mass/dt,startForce,1e-13);
  step(sim,90);assert.ok(fixed.electricField.x>initial&&moving.electricField.z!==0);
  const states=parts.map(p=>(p.fieldForce||p.electricField).clone());
  const voltages=[fixed.electricPotential,moving.electricPotential];
  previewFields(parts);
  for(const [i,p] of parts.entries())near((p.fieldForce||p.electricField).distanceTo(states[i]),0);
  near(fixed.electricPotential,voltages[0]);near(moving.electricPotential,voltages[1])
});

test('Uniform generator lines are restricted to a coil between opposed poles',()=>{
  const parts=toolPlan([],{id:'faraday',center:{x:0,z:0}},make);
  const [rotor,left,right]=layout(parts);
  const group=groupOf(parts,rotor);
  const lines=()=>group.rig.lines(group.parts,group.values).filter(s=>s.color==='#008e94');
  assert.equal(lines().length,3);
  right.yaw=180;assert.equal(lines().length,0);
  right.yaw=0;left.x=-1;assert.equal(lines().length,0)
});

const generator=()=>layout(toolPlan([],{id:'faraday',center:{x:0,z:0}},make));
const read=(parts,p)=>Object.fromEntries(instrumentReadings(parts,p).map(({id,value})=>[id,value]));
const diagram=(parts,clock)=>{
  const g=groupOf(parts,parts[0]);
  return g.rig.lines(g.parts,g.values,clock)
};
const needle=(parts,clock)=>{
  const segment=diagram(parts,clock).find(s=>s.color==='#d83c42'&&Math.abs(s.a[1]-.061)<1e-8);
  return segment.b[0]-segment.a[0]
};

test('Coil samples the finite pole field, cancels opposing magnets and reverses with the field',()=>{
  const parts=generator(),[rotor,left,right,meter]=parts;
  // At ±17 cm, each bar centre is 5 mm below the loop centre.
  const area=.01,turns=100,resistance=200,omega=4*Math.PI;
  const b=x=>x/(x*x+.005**2+.024**2)**1.5;
  const volume=4*Math.PI/3*.048*.0725*.049;
  const field=.15*volume/(4*Math.PI*.048)*2*(b(.146)-b(.194));
  const peak=omega*area*turns*field;
  near(read(parts,rotor).transverseField,1000*field);
  near(read(parts,rotor).peakEmf,peak);
  near(read(parts,meter).peakCurrent,1000*peak/resistance);
  const angle=needle(parts,.5);
  assert.ok(angle>0);
  right.yaw=180;layout(parts);
  assert.equal(read(parts,meter).peakCurrent,0);
  near(needle(parts,.5),0);
  left.yaw=180;layout(parts);
  near(needle(parts,.5),-angle);
  const arrow=diagram(parts,.5).find(a=>a.color==='#008e94');
  assert.ok(arrow.a[0]>arrow.b[0]);
  rotor.z+=1;layout(parts);
  assert.ok(read(parts,meter).peakCurrent<.001);
  assert.ok(Math.abs(needle(parts,.5))<angle/100);
  assert.equal(structuredClone(rotor).coilSignal,undefined)
});

test('Coil induction does not require a magnet kit, and an open meter reports no reading',()=>{
  const parts=generator(),[rotor,left,right,meter,load]=parts;
  const peak=read(parts,meter).peakCurrent;
  right.station+=1;layout(parts);
  near(read(parts,meter).peakCurrent,peak);
  parts.splice(parts.indexOf(right),1);layout(parts);
  near(read(parts,meter).peakCurrent,peak/2);
  left.station+=2;layout(parts);
  near(read(parts,meter).peakCurrent,peak/2);
  assert.equal(read([meter],meter).peakCurrent,null);
  assert.equal(read([rotor,meter],meter).peakCurrent,null);
  assert.equal(read([load,meter],meter).peakCurrent,null);
  load.station+=1;layout(parts);
  assert.equal(read(parts,meter).peakCurrent,null);
  near(needle(parts,.5),0);
  load.station=meter.station;
  parts.splice(parts.indexOf(left),1);layout(parts);
  assert.equal(read(parts,meter).peakCurrent,0);
  assert.equal(read(parts,rotor).transverseField,0)
});

test('Induced current, needle and CSV agree on trial time and keep the same value while paused',()=>{
  const parts=generator(),[rotor,,,meter,load]=parts;
  const sim=start(parts,space);
  const peak=read(parts,meter).peakCurrent;
  near(read(parts,meter).inducedCurrent,0);
  step(sim,30);
  near(read(parts,meter).inducedCurrent,peak);
  near(read(parts,rotor).rotorEmf,peak*.001*load.params.resistance);
  near(needle(parts,1),.072*Math.sin(peak));
  near(needle(parts,100),.072*Math.sin(peak));
  const row=appendInstrument(sampleBody(meter,sim.time),parts,meter);
  step(sim,30);near(read(parts,meter).inducedCurrent,0);
  step(sim,30);near(read(parts,meter).inducedCurrent,-peak);
  near(needle(parts,100),-.072*Math.sin(peak));
  near(+instrumentCsv(row,meter)[instrumentColumns.indexOf('induced_current_mA')],peak,1e-6);
  load.params.resistance=50;layout(parts);
  near(read(parts,meter).peakCurrent,4*peak);
  near(needle(parts,.5),.072*Math.sin(1))
});

test('Motion of either the coil or magnet generates a voltage at zero spindle speed',()=>{
  for(const which of ['coil','bar','both'])for(const speed of [-.1,.1]){
    const parts=generator(),[rotor,left,right,meter]=parts;
    parts.splice(parts.indexOf(right),1);
    rotor.params.rate=0;
    if(which!=='coil')Object.assign(left,{locked:false,speed});
    if(which!=='bar')Object.assign(rotor,{locked:false,speed});
    const sim=start(layout(parts),space);
    const before=read(parts,rotor).transverseField*.001;
    near(read(parts,meter).inducedCurrent,0);
    step(sim,1);
    const measured=read(parts,rotor),change=measured.transverseField*.001-before;
    near(measured.rotorEmf,-change*.01*100/dt);
    const i=read(parts,meter).inducedCurrent;
    near(i,1000*measured.rotorEmf/200);
    if(which==='both')near(i,0);
    else assert.ok(which==='bar'?i*speed<0:i*speed>0)
  }
});

test('Stretching a loop changes its flux area, and a field along the spindle induces nothing',()=>{
  const parts=generator(),[rotor,,,meter]=parts;
  const peak=read(parts,meter).peakCurrent;
  rotor.width*=2;layout(parts);
  near(read(parts,meter).peakCurrent,2*peak);
  rotor.width/=2;rotor.tilt=90;
  // Place the coil centre on the line joining the two magnetic centres.
  rotor.lift=.153;rotor.x=.158;layout(parts);
  near(read(parts,rotor).transverseField,0);
  near(read(parts,meter).peakCurrent,0)
});
