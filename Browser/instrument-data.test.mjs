import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,tick,attach} from './model.js';
import {environment} from './lessons.js';
import {allTools,toolGroups,toolPlan} from './tools.js';
import {aimRayAtWater} from './ray-aim.js';
import {spatialLight} from './spatial-optics.js';
import {waterPreview,dropBall} from './water-drop.js';
import {sampleBody,sampleColumns,derivedColumns,sampleCsv,sampleLength} from './measurements.js';
import {appendInstrument,instrumentColumns,instrumentCsv,instrumentIds,instrumentMetrics,instrumentReadings} from './instrument-data.js';

const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-7,a+' vs '+b);
const g=environment(4);
const read=(...args)=>Object.fromEntries(instrumentReadings(...args).map(({id,value})=>[id,value]));
const metric=id=>instrumentMetrics.find(m=>m.id===id);
const light=(parts,wet)=>spatialLight(parts,toolGroups(parts),wet);

test('Each individual tool records a compact row, and CSV pads only at export',()=>{
  const headers=[...sampleColumns,...derivedColumns,...instrumentColumns];
  assert.equal(new Set(headers).size,headers.length);
  const ball=make('Ball',1),base=sampleBody(layout([ball])[0],0);
  assert.equal(base.length,sampleLength);
  assert.deepEqual(instrumentIds(ball),[]);
  assert.deepEqual(appendInstrument(base.slice(),[ball],ball),base);
  assert.ok(instrumentCsv(base,ball).every(value=>value===''));
  for(const {kind} of allTools){
    const p=make(kind,1),parts=layout([p]);
    tick(parts,0,g);
    const rays=light(parts),ids=instrumentIds({kind}),measurements=read(parts,p,rays);
    assert.ok(ids.length,kind);
    assert.deepEqual(Object.keys(measurements),ids,kind);
    const row=appendInstrument(sampleBody(p,0),parts,p,rays).slice();
    assert.equal(row.length,base.length+ids.filter(metric).length,kind);
    for(const id of ids){
      const m=metric(id);
      if(!m)assert.ok(['x','y','z','immersed','buoyancy','displaced'].includes(id),kind);
      else assert.equal(m.read(row,{kind}),measurements[id],kind+' '+id);
      assert.ok(measurements[id]===null||Number.isFinite(measurements[id]),kind+' '+id)
    }
    const csv=[...sampleCsv(row.slice(0,base.length),p.mass),...instrumentCsv(row,p)];
    assert.equal(csv.length,headers.length);
    assert.ok(!csv.some(value=>/NaN|Infinity|undefined/.test(value)),kind)
  }
});

test('Pinned ray box and water alone measure the actual hit, then a miss without erasing recorded angles',()=>{
  const box=make('RayBox',1),v=make('GraduatedBeaker',2);
  Object.assign(box,aimRayAtWater(box,v));
  const parts=layout([box,v]),wet=waterPreview(parts,g);
  assert.ok(box.locked&&v.locked);
  const preview=read(parts,box,light(parts,wet),wet);
  near(preview.incidence,35);
  near(preview.refraction,Math.asin(Math.sin(35*Math.PI/180)/1.333)*180/Math.PI);
  near(preview.beamElevation,-55);
  tick(parts,0,g);
  const row=appendInstrument(sampleBody(box,0),parts,box,light(parts)).slice();
  const missed=layout([make('RayBox',1)]);
  const empty=appendInstrument(sampleBody(missed[0],0),missed,missed[0],light(missed));
  for(const id of ['incidence','refraction','reflectance','beamDistance']){
    near(metric(id).read(row,{kind:'RayBox'}),preview[id]);
    assert.equal(metric(id).read(empty,box),null)
  }
  near(metric('beamElevation').read(empty,box),90);
  const index=instrumentColumns.indexOf('incidence_deg');
  assert.equal(instrumentCsv(row,box)[index],'35.000000');
  assert.equal(instrumentCsv(empty,box)[index],'')
});

test('Only the selected emitter and its primary ray contribute, with blank transmission under total internal reflection',()=>{
  const box=make('RayBox',1),parts=layout([box]);
  const segment={a:[0,0,0],b:[0,.1,0],sourceId:1,hitId:2,refraction:{incident:0,transmitted:0,power:.04}};
  const tir={...segment,refraction:{incident:59,transmitted:null,power:1,reflected:true}};
  const normal=read(parts,box,[segment]);
  assert.deepEqual([normal.incidence,normal.refraction,normal.reflectance],[0,0,4]);
  const reflected=read(parts,box,[{...segment,sourceId:3},{...segment,branch:true},tir]);
  assert.deepEqual([reflected.incidence,reflected.refraction,reflected.reflectance],[59,null,100]);
  const setup=layout(toolPlan([],{id:'refraction',center:{x:0,z:0}},make));
  for(const p of setup.slice(0,2)){
    const m=read(setup,p,light(setup));
    near(m.incidence,45);near(m.refraction,28.125505702)
  }
});

test('Water readings follow actual displaced volume in design and live trials',()=>{
  const v=make('GraduatedBeaker',1),initial=read(layout([v]),v);
  const ball=Object.assign(dropBall(v,2),{lift:.03,y:.03}),parts=layout([v,ball]);
  const preview=read(parts,v,[],waterPreview(parts,g));
  near(initial.waterDepth,12);
  assert.ok(preview.waterDepth>initial.waterDepth);
  near(preview.vesselDisplaced,Math.PI*(ball.length*ball.scale)**3/6*1e6);
  near(preview.waterVolume,initial.waterVolume);
  tick(parts,0,g);
  const live=read(parts,v);
  near(live.waterDepth,preview.waterDepth);
  near(live.vesselDisplaced,preview.vesselDisplaced);
  near(live.spilled,0)
});

test('Thermometers follow actual contact and balances distinguish no load from a mass',()=>{
  const v=make('HotBeaker',1);
  v.params.hotTemp=81;
  for(const [kind,id,expected] of [['ThermalProbe','probeTemperature',81],['GasThermometer','probeKelvin',354.15]]){
    const probe=Object.assign(make(kind,2),{lift:.025});
    near(read(layout([probe,v]),probe)[id],expected);
    probe.lift=.21;
    assert.equal(read(layout([probe,v]),probe)[id],null)
  }
  const pan=make('LabBalance',1),mass=Object.assign(make('Mass',2),{lift:.05,z:-.013});
  near(read(layout([pan]),pan).panLoad,0);
  near(read(layout([pan,mass]),pan).panLoad,500)
});

test('Spring load comes from physical connections and gate readings wait for a crossing',()=>{
  const scale=make('SpringScale',1),anchor=make('SpringScale',2,.3);
  anchor.locked=false;
  const parts=layout([scale,anchor]);
  assert.equal(read(parts,scale).springLoad,null);
  const spring=Object.assign(attach(parts,'Spring',3,1,2),{length:.2,stiffness:15,damping:0});
  parts.push(spring);
  near(read(layout(parts),scale).springLoad,1.5);
  const gate=make('Gate',1);
  assert.deepEqual(read([gate],gate),{crossings:0,gateSpeed:null,gateTime:null});
  Object.assign(gate,{gateCount:1,gateSpeed:1.25,gateTime:.4});
  assert.deepEqual(read([gate],gate),{crossings:1,gateSpeed:1.25,gateTime:.4})
});

test('Field instruments follow live force and field vectors without a station',()=>{
  const a=make('ChargeA',1),b=make('ChargeB',2,.25),probe=make('ElectricProbe',3,.45),gauge=make('CoulombGauge',4);
  const parts=layout([a,b,probe,gauge]);
  const pair=read(parts,gauge).pairForce;
  assert.ok(pair<0);
  near(read(parts,a).electricForce,-pair);
  near(read(parts,probe).electricField,probe.electricField.length());
  near(read(parts,probe).electricPotential,probe.electricPotential);
  const m=make('LeftMagnet',1),n=make('RightMagnet',2,.22);
  const magnets=layout([m,n]),channels=read(magnets,m);
  near(channels.magneticForce,m.fieldForce.length());
  near(channels.magneticTorque,m.fieldTorque.length())
});

test('Meters use only the attached components they need, including on partial benches',()=>{
  for(const [id,kind,channel,absent,extra,index] of [
    ['hydraulics','HydraulicGauge','addedPressure','PumpPiston','LiftCylinder',1],
    ['idealgas','GasGauge','pressure','GasPlunger',null,0],
    ['transformer','AcMeter','rmsOutput','PrimaryWinding','TransformerLoad',1],
    ['photoelectric','Nanoammeter','photoCurrent','VacuumPhotocell',null,4]
  ]){
    const parts=layout(toolPlan([],{id,center:{x:0,z:0}},make));
    const meter=parts.find(p=>p.kind===kind);
    const [group]=toolGroups(parts);
    const expected=group.lab.measure(group.values)[index][1];
    assert.equal(read([meter],meter)[channel],null);
    near(read(parts.filter(p=>p.kind!==extra),meter)[channel],expected);
    parts.find(p=>p.kind===absent).station+=1;
    assert.equal(read(parts,meter)[channel],null)
  }
});

test('A wave probe follows the nearest immersed dippers across stations and stops measuring when lifted',()=>{
  const parts=layout(toolPlan([],{id:'ripple',center:{x:0,z:0}},make));
  const [tank,a,b,probe]=parts;
  a.station=2;b.station=3;probe.station=4;
  probe.x=0;
  near(read(parts,probe).rippleAmplitude,2);
  near(read(parts,a).dipperGap,(b.x-a.x)*100);
  b.params.phase=180;
  near(read(parts,probe).rippleAmplitude,0);
  b.y=.2;
  const partial=read(parts,probe);
  assert.ok(partial.pathA>0);
  assert.equal(partial.pathB,null);
  near(partial.rippleAmplitude,1);
  tank.waterFill=0;
  assert.equal(read(parts,probe).pathA,null)
});

test('Isolated control readings use the instrument’s own settings',()=>{
  const source=make('PhotonSource',1),supply=make('AcSupply',2),tube=make('AirColumn',3);
  const parts=layout([source,supply,tube]);
  source.params.wavelength=500;
  supply.params.voltage=9;
  tube.params.temp=0;
  near(read(parts,source).photonEnergy,1239.841984/500);
  near(read(parts,supply).rmsInput,9);
  near(read(parts,tube).soundSpeed,331.3)
});

test('Light detectors ignore mount collisions and measure only calibrated light on the sensor',()=>{
  const sensor=make('PolarSensor',1),parts=layout([sensor]);
  const hit={hitId:1,irradiance:64},stand={...hit,activeHit:false};
  assert.deepEqual(read(parts,sensor,[stand]),{irradiance:0,illuminated:0});
  assert.deepEqual(read(parts,sensor,[stand,hit,hit]),{irradiance:128,illuminated:1});
  assert.deepEqual(read(parts,sensor,[{hitId:1}]),{irradiance:null,illuminated:1});
  const lens=make('GlassLens',1);
  assert.equal(read([lens],lens,[stand]).illuminated,0);
  assert.equal(read([lens],lens,[hit]).illuminated,1)
});
