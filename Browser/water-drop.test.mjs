import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,tick} from './model.js';
import {dropBall,aimAtWater,waterPreview,initialFill} from './water-drop.js';
import {toolPlan} from './tools.js';
import {waterSpec} from './water.js';
import {sensorReading} from './spatial-sensors.js';
import {environment} from './lessons.js';
import {encodeDesign,decodeDesign} from './design-files.js';
import {sampleBody,sampleCsv,sampleColumns,derivedColumns} from './measurements.js';
import {makeTrace} from './plots.js';
import {freeBody} from './diagrams.js';
import {ToolLines} from './tool-render.js';

const near=(x,y,eps=1e-6)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const g=environment(4);
const save=parts=>encodeDesign({parts,settings:g,lesson:4},false);
test('Dropping on a visible opening follows the camera ray above the floor',()=>{
  const v=make('GraduatedBeaker',1,.23,.1);
  const from={x:.23,y:.626,z:1.1},dir={x:0,y:-.5,z:-1};
  assert.deepEqual(aimAtWater([v],from,dir,'Ball'),{x:.23,z:.1});
  assert.ok(!aimAtWater([v],from,dir,'Ramp'));
  assert.ok(!aimAtWater([v],{...from,x:1},dir,'Ball'));
  const t=make('RippleTank',2,.2,.1);
  const drop=aimAtWater([t],{x:.29,y:1,z:.15},{x:0,y:-1,z:0},'Ball');
  near(drop.x,.29);near(drop.z,.15)
});
test('The convenient drop produces an editable, unlinked, resizable ball, even over a tiny vessel',()=>{
  for(const kind of ['GraduatedBeaker','HotBeaker','CoolBeaker','RippleTank']){
    const v=make(kind,1,.22,.3);
    for(const scale of [.25,1,3]){
      v.scale=scale;
      const b=dropBall(v,2);
      const parts=layout([v,b]);
      assert.ok(!b.locked&&!b.support&&!b.mount&&!b.overlap);
      near(b.y,v.y+waterSpec(v).rim+.18);
      const copy=decodeDesign(save(parts)).data.parts[1];
      near(copy.length*copy.scale,b.length*b.scale);
      near(copy.y,b.y);
      assert.equal(copy.station,undefined)
    }
    v.pitch=10;
    assert.throws(()=>dropBall(v,2),/upright/)
  }
});
test('Water fill is independent across vessels, editable up to the rim, and validated on import',()=>{
  const parts=layout([make('GraduatedBeaker',1),make('RippleTank',2,1),make('HotBeaker',3,2),make('CoolBeaker',4,3),make('GlassLens',5,4)]);
  near(initialFill(parts[0]),65.2);near(initialFill(parts[1]),39);
  parts[0].waterFill=0;parts[1].waterFill=100;parts[2].waterFill=50;parts[3].waterFill=0;
  const doc=JSON.parse(save(parts)),restored=decodeDesign(JSON.stringify(doc)).data.parts;
  tick(restored,0,g);
  near(restored[0].water.volume,0);
  near(restored[1].water.level,restored[1].water.rim);
  near(initialFill(restored[2]),50);near(restored[3].water.volume,0);
  for(const [i,n] of [[0,-1],[1,101],[0,'45'],[2,102],[3,-1],[4,50]]){
    const bad=structuredClone(doc);bad.mechanics.tools[i].waterFill=n;
    assert.throws(()=>decodeDesign(JSON.stringify(bad)))
  }
});
test('Editing preview and running water levels agree without altering undo or serialization',()=>{
  for(const tilt of [0,18,63]){
    const v=make('GraduatedBeaker',1),b=make('Ball',2);
    Object.assign(v,{tilt,waterFill:80,lift:.22});
    Object.assign(b,{lift:.25});
    const parts=layout([v,b]),before=save(parts),preview=waterPreview(parts,g);
    assert.equal(v.water,undefined);
    tick(parts,0,g);
    near(preview.get(1).water.level,v.water.level);
    near(preview.get(1).water.spilled,v.water.spilled);
    near(preview.get(2).displaced,b.displaced);
    assert.equal(save(parts),before)
  }
});
test('A thermometer tip above an empty beaker has no water temperature',()=>{
  const cup=make('GraduatedBeaker',1),probe=make('ThermalProbe',2);
  probe.lift=.035;
  const parts=layout([cup,probe]);
  const actual=()=>sensorReading(parts,probe,waterPreview(parts,g));
  assert.equal(actual().value,20);
  cup.waterFill=0;
  assert.equal(actual(),null)
});
test('Editable ball mass determines sinking. Water readings reach graphs, CSV and the trial diagram',()=>{
  for(const mass of [.14,.45]){
    const cup=make('GraduatedBeaker',1),ball=dropBall(cup,2);
    ball.mass=mass;
    const parts=layout([cup,ball]);
    for(let i=0;i<1200;i++)tick(parts,1/240,g);
    if(mass>.3){near(ball.y,.006,.0003);near(ball.immersed,1)}
    else {assert.ok(ball.y>.07&&ball.y<.12);near(ball.buoyancy,mass*9.81,.04)}
    const row=sampleBody(ball,5),values=sampleCsv(row,mass);
    const header=[...sampleColumns,...derivedColumns];
    near(+values[header.indexOf('displaced_mL')],ball.displaced*1e6);
    const state={samples:[{t:5,data:{2:row}}]};
    near(makeTrace(state,ball,'immersed').points[0].value,ball.immersed*100);
    near(makeTrace(state,ball,'buoyancy').points[0].value,ball.buoyancy);
    assert.match(freeBody(parts,ball,g,'XY',false),/Water force/)
  }
});
test('Independent beam geometry is removed on switching designs',()=>{
  const lamp=make('SlitSource',1),lines=new ToolLines();
  lines.setGroups([],layout([lamp]));
  assert.ok(lines.visible);
  lines.setGroups([]);
  assert.equal(lines.visible,false)
});
test('Previously calibrated buoyancy setups still use the original water mark',()=>{
  const parts=toolPlan([],{id:'buoyancy',center:{x:0,z:0}},make);
  layout(parts);
  near(waterPreview(parts,g).get(parts[0].id).water.level,.1468)
});
