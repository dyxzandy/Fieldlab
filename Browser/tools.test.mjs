import test from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,attach,tick} from './model.js';
import {MAX_PARTS} from './capacity.js';
import {environment} from './lessons.js';
import {labs,defaults} from './investigations.js';
import {moveSelection,turnSelection,duplicateSelection} from './transforms.js';
import {allTools,toolsFor,toolByKind,toolGroups,groupOf,findStation,toolPlan,readingTools,setRigValues,inferMoved,placement,hasMeasurements,realign} from './tools.js';

const center={x:3.5,z:-.7};
function add(parts,options){
  const created=toolPlan(parts,{center,...options},make);
  parts.push(...created);layout(parts);return created
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
test('Every tool can start a setup and be kept in place when adding the other pieces',()=>{
  assert.equal(labs.length,18);
  assert.equal(allTools.length,71);
  assert.equal(new Set(allTools.map(t=>t.kind)).size,71);
  for(const t of allTools){
    const parts=[];
    const [p]=add(parts,{kind:t.kind,drop:center});
    assert.equal(p.x,center.x);assert.equal(p.z,center.z);
    assert.equal(readingTools(parts).length,0);
    assert.equal(findStation(parts,t,p.station),undefined);
    const expected=placement(t.id,defaults(t.lab));
    const ids=new Set([p.id]);
    turnSelection(parts,ids,90);
    add(parts,{id:t.id,station:p.station});
    const [g]=toolGroups(parts);
    assert.deepEqual(g.values,defaults(t.lab));
    assert.equal(readingTools(parts).length,1);
    g.parts.forEach((q,i)=>{
      assert.equal(q.kind,toolsFor(t.id)[i].kind);
      close(q.x,center.x+expected[i][1]-expected[t.index][1]);
      close(q.z,center.z-expected[i][0]+expected[t.index][0]);
      assert.equal(q.yaw,90);
      assert.ok(!q.crowded&&!q.overlap);
    });
    assert.throws(()=>add(parts,{id:t.id,station:p.station}),/already/)
  }
});

test('Adding a tool targets an available setup, respecting selection and placement',()=>{
  const parts=[];
  const [first]=add(parts,{kind:'GlassLens',drop:{x:0,z:0}});
  const [second]=add(parts,{kind:'GlassLens',drop:center});
  const d=toolByKind('LensArrow');
  assert.equal(findStation(parts,d,null,center).uid,second.station);
  assert.equal(findStation(parts,d,first.station,center).uid,first.station);
  add(parts,{kind:d.kind,station:first.station});
  assert.equal(findStation(parts,d,first.station).uid,second.station);
  const [arrow]=add(parts,{kind:d.kind,station:second.station,drop:{x:3.3,z:-.7}});
  inferMoved(parts,arrow);
  assert.equal(groupOf(parts,arrow).values.distance,20);
  assert.equal(groupOf(parts,first).values.distance,50)
});

test('Moving or editing a lens updates the setup while a copied group stays independent',()=>{
  const parts=[];
  const [lens,arrow]=add(parts,{id:'lens'});
  const ids=new Set(parts.map(p=>p.id));
  const result=duplicateSelection(parts,ids);
  assert.equal(result.ids.length,3);
  const [original,other]=toolGroups(result.parts);
  assert.notEqual(original.uid,other.uid);
  const newLens=other.parts[0];
  newLens.x+=.2;inferMoved(result.parts,newLens);
  assert.equal(groupOf(result.parts,newLens).values.distance,70);
  assert.equal(arrow.params.distance,50);
  setRigValues(other,{power:10});assert.equal(lens.params.power,5);
  moveSelection(parts,structuredClone(parts),ids,.8,-.4);
  assert.equal(inferMoved(parts,arrow).length,0);
  close(lens.x-arrow.x,.5)
});

test('Lifting a hydraulic input piston moves its partner by the area ratio',()=>{
  const parts=[];
  add(parts,{id:'hydraulics'});
  const [g]=toolGroups(parts),input=g.parts[1],output=g.parts[3];
  setRigValues(g,{stroke:8});
  const start=output.lift;
  input.lift-=.04;layout(parts);inferMoved(parts,input);
  assert.equal(groupOf(parts,input).values.stroke,12);
  close(output.lift,start+.04*g.values.inputArea/g.values.outputArea);
  close(output.y,output.lift)
});

test('A pinned instrument blocks a cart and can anchor a mechanical constraint',()=>{
  const cart=make('Cart',1,center.x,center.z),parts=[cart];cart.speed=.8;
  const [lens]=add(parts,{id:'lens'});
  assert.ok(cart.overlap&&lens.overlap);
  assert.equal(attach(parts,'Rope',5,cart.id,lens.id).b,lens.id);
  cart.x-=.24;layout(parts);
  assert.ok(!cart.overlap&&!lens.overlap);
  const x=lens.x;
  for(let i=0;i<130;i++)tick(parts,1/240,{...environment(4),gravity:0,rails:false});
  assert.ok(cart.x<x&&cart.vx<.2);assert.equal(lens.x,x);
  assert.ok(!lens.quat)
});

test('A setup that would exceed the table limit is rejected atomically',()=>{
  const parts=Array.from({length:MAX_PARTS-2},(_,i)=>make('Block',i+1,i,0));
  assert.throws(()=>add(parts,{id:'lens'}),/space/);
  assert.equal(parts.length,MAX_PARTS-2)
});

test('An arrow and lens provide image readings with no ruler, and realignment retains height and settings',()=>{
  const parts=[];
  const [lens]=add(parts,{kind:'GlassLens',drop:center,values:{power:7}});
  assert.ok(!hasMeasurements(groupOf(parts,lens)));
  lens.y=lens.lift=.25;
  const [arrow]=add(parts,{kind:'LensArrow',station:lens.station,values:{distance:35,power:5}});
  const g=groupOf(parts,lens);
  assert.ok(hasMeasurements(g));
  assert.equal(g.values.power,7);
  assert.equal(arrow.lift,.25);
  arrow.z+=.15;arrow.yaw=150;arrow.roll=30;
  realign(g);
  assert.equal(arrow.z,lens.z);close(lens.x-arrow.x,.35);
  assert.equal(arrow.yaw,lens.yaw);assert.equal(arrow.roll,0);
  assert.equal(g.values.distance,35)
});
