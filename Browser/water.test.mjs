import {test} from 'node:test';
import assert from 'node:assert/strict';
import {start,advance} from './dynamics.js';
import {make,layout} from './model.js';
import {toolPlan} from './tools.js';
import {waterSpec,inWater} from './water.js';

const env={gravity:9.81,friction:.4,bounce:0,rails:false};
const trial=(parts,settings={})=>start(layout(parts),{...env,...settings});
const step=(sim,n)=>{for(let i=0;i<n;i++)assert.ok(advance(sim,1/240))};
const close=(value,target,tol=1e-7)=>assert.ok(Math.abs(value-target)<tol,value+' vs '+target);
const piece=(kind,id,lift,opts={})=>({...make(kind,id),free:true,lift,...opts});
const sphere=r=>4*Math.PI*r**3/3;

test('A falling marble splashes in each open vessel, sinks to the floor and raises the surface',()=>{
  for(const kind of ['GraduatedBeaker','HotBeaker','CoolBeaker','RippleTank']){
    const v=make(kind,1),p=piece('Marble',2,.34);
    const w0=waterSpec(v),sim=trial([v,p]);
    close(v.water.level,w0.level);
    step(sim,170);
    const w=v.water,entries=w.events.filter(e=>e.type==='entry');
    assert.equal(entries.length,1,kind);
    close(entries[0].time,Math.sqrt(2*(.34-w0.level)/env.gravity),.005);
    close(entries[0].speed,Math.sqrt(2*(.34-w0.level)*env.gravity),.05);
    close(entries[0].radius,.026);
    close(w.volume,w0.volume);
    close(w.level,w0.level+p.displaced/w.area);
    close(p.y,w.bottom,.0005);
    assert.ok(p.displaced>0&&w.level>w0.level);
    close(p.buoyancy,p.displaced*w.density*env.gravity);
    const depth=Math.min(.052,w.level-p.y);
    close(p.displaced,Math.PI*depth**2*(.026-depth/3),1e-9);
    step(sim,420);
    assert.equal(w.events.length,0)
  }
});

test('A miss beside the glass does not splash or feel drag, including on a distant canvas',()=>{
  const v=piece('GraduatedBeaker',1,0,{x:9010,z:-8117});
  const p=piece('Marble',2,.3,{x:9010.118,z:-8117});
  const sim=trial([v,p]);step(sim,130);
  assert.equal(v.water.events.length,0);
  close(p.y,0,.0001);close(p.immersed,0);close(v.water.level,.126)
});

test('A ball has exact spherical cap displacement and feels Archimedes thrust in the chosen liquid',()=>{
  const v=make('GraduatedBeaker',1);
  v.params.density=1230;
  const half=sphere(.05)/2,target=.126+half/waterSpec(v).area;
  const p=piece('Ball',2,target-.05);
  const sim=trial([p,v],{gravity:3.7});
  close(p.immersed,.5,1e-6);close(p.displaced,half);
  close(p.buoyancy,half*1230*3.7,1e-6);
  close(p.waterForce.y,-v.waterForce.y);close(v.water.gravity,3.7);
  assert.equal(v.water.events.length,0);
  step(sim,1);
  assert.ok(p.vy>0)
});

test('A tilted block can float at half immersion and a cylinder displaces its circular volume',()=>{
  for(const kind of ['Block','Cylinder']){
    const v=piece('GraduatedBeaker',1,0,{scale:2});
    const full=kind==='Block'?.105*.09*.095:Math.PI*.04**2*.14;
    const tilt=kind==='Block'?32:0,angle=tilt*Math.PI/180;
    const p=piece(kind,2,0,{tilt,mass:full*500});
    p.x=Math.sin(angle)*p.height/2;
    p.lift=waterSpec(v).level+full*.5/waterSpec(v).area-Math.cos(angle)*p.height/2;
    trial([v,p]);
    close(p.immersed,.5,1e-6);
    close(p.buoyancy,p.mass*env.gravity,.00001)
  }
});

test('Independent dimensions and rotation preserve immersion in vessel-local coordinates',()=>{
  const v=piece('GraduatedBeaker',1,.026,{length:.368,width:.138,height:.38,yaw:90,x:.6,z:-.4});
  const p=piece('Marble',2,.09,{x:.6,z:-.514});
  const dry=piece('Marble',3,.09,{x:.714,z:-.4});
  trial([v,p,dry]);
  const w=v.water;
  close(w.halfX,.166);close(w.halfZ,.06225);close(w.bottom,.012);
  close(w.displaced,sphere(.026));
  close(p.immersed,1);close(dry.immersed,0);
  assert.ok(inWater(w,.114,.09,0));
  assert.ok(!inWater(w,0,.09,.114));
  assert.ok(!inWater(w,0,w.level+.001,0))
});

test('Independent bodies share one waterline and feel opposing form drag',()=>{
  const cup=make('GraduatedBeaker',1);
  const a=piece('Marble',2,.025,{x:-.035,speed:.2});
  const b=piece('Marble',3,.025,{x:.035,speed:-.2});
  const sim=trial([cup,a,b]);
  close(cup.water.displaced,2*sphere(.026));
  close(cup.water.level,.126+2*sphere(.026)/cup.water.area);
  close(a.waterForce.x,-b.waterForce.x);
  assert.ok(a.waterForce.x<0);
  step(sim,4);assert.ok(a.vx<.2&&b.vx>-.2)
});

test('Light solids settle at the buoyant equilibrium, including a released instrument',()=>{
  for(const [kind,mass] of [['Block',.4],['Ball',.01],['ImmersionBlock',.2]]){
    const cup=make('GraduatedBeaker',1),p=piece(kind,2,.45,{mass,locked:false});
    const sim=trial([cup,p]);
    step(sim,1200);
    assert.ok(p.y>.03&&p.immersed>0&&p.immersed<1);
    close(p.displaced,mass/1000,mass/1000*.025);
    close(p.vy,0,.01)
  }
});

test('A sloped free surface spills only over the low rim, with no spontaneous refill',()=>{
  for(const kind of ['GraduatedBeaker','RippleTank']){
    const v=piece(kind,1,.4,{tilt:59}),initial=waterSpec(v);
    const sim=trial([v]),w=v.water;
    close(w.slopeX,-Math.tan(59*Math.PI/180));close(w.level-w.slopeX*w.halfX,w.rim);
    assert.ok(w.volume>0&&w.spilled>0);
    assert.equal(w.events[0].type,'spill');close(w.events[0].x,-w.halfX);
    close(w.volume+w.spilled,initial.volume);
    const left=w.volume;
    sim.all.get(v.id).quaternion.set(0,0,0,1);step(sim,1);
    close(w.volume,left);close(w.level,w.bottom+left/w.area);
    const inverted=piece(kind,2,.45,{tilt:90});
    trial([inverted]);assert.equal(inverted.water.volume,0);
    assert.ok(!inWater(inverted.water,0,.02,0))
  }
});

test('A sinking body can overflow a small vessel without changing its selected mass',()=>{
  const v=make('HotBeaker',1);v.params.hotMass=300;
  const p=piece('Ball',2,.32,{mass:2,bounce:0});
  const sim=trial([v,p]),startVolume=v.water.volume;
  step(sim,120);
  const w=v.water;
  close(w.level,w.rim,.00001);close(w.spilled+w.volume,startVolume);
  assert.ok(w.spilled>0&&w.events.some(e=>e.type==='spill'));
  close(p.mass,2);
  assert.ok(w.density<waterSpec(make('CoolBeaker',3)).density)
});

test('Free-falling vessels and contents descend together and generate a wave on landing',()=>{
  const cup=piece('GraduatedBeaker',1,.4,{locked:false}),p=piece('Marble',2,.44);
  const sim=trial([cup,p]);
  step(sim,20);
  close(p.vy,cup.vy);close(p.buoyancy,0);close(p.y-cup.y,.04);
  step(sim,67);
  assert.ok(cup.water.events.some(e=>e.type==='jolt'));
  assert.ok(p.buoyancy>0)
});

test('The guided test block starts at its calibrated mark only while in its own beaker',()=>{
  const parts=toolPlan([],{id:'buoyancy',center:{x:0,z:0}},make);
  const [cup,block]=parts;
  const sim=trial(parts);
  close(cup.water.level,.1468);assert.equal(cup.water.events.length,0);
  const volume=cup.water.volume;
  sim.all.get(block.id).position.x+=.4;step(sim,1);
  close(cup.water.volume,volume);close(cup.water.displaced,0);
  block.x+=.4;trial(parts);
  close(cup.water.level,.126)
});

test('Water history and live readings are trial-only and repeat deterministically after reset',()=>{
  const v=make('GraduatedBeaker',1),p=piece('Ball',2,.32);
  const parts=[v,p];
  const sim=trial(parts);step(sim,60);
  const events=structuredClone(v.water.events);
  assert.ok(events.length>0);
  assert.equal(structuredClone(v).water,undefined);
  assert.equal(structuredClone(p).waterForce,undefined);
  layout(parts);
  assert.equal(v.water,undefined);assert.equal(p.immersed,undefined);
  step(trial(parts),60);assert.deepEqual(v.water.events,events)
});
