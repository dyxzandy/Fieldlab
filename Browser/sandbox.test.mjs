import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,preset,layout,attach} from './model.js';
import {footprint,turnPlaced,runBlocker} from './sandbox.js';
import {MAX_PARTS} from './capacity.js';
import {allTools,toolPlan} from './tools.js';
import {labs} from './investigations.js';
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' ≠ '+y);
test('Rotating all 18 setups around a stamp preserves local spacing and projected footprints',()=>{
  const center={x:0,z:0};
  for(const {id} of labs){
    const group=toolPlan([],{id,center},make);
    const first=footprint(group);
    turnPlaced(group,center,90);
    const second=footprint(group);
    near(first.length,second.width);near(first.width,second.length);
    near(first.offsetX,-second.offsetZ);near(first.offsetZ,second.offsetX);
    assert.ok(group.every(p=>p.yaw===90));
  }
});
test('Every instrument fits on one build with room for the regular tools',()=>{
  const parts=[];
  for(const {kind} of allTools)parts.push(...toolPlan(parts,{kind,center:{x:parts.length*4,z:2}},make));
  assert.equal(parts.length,71);
  assert.ok(MAX_PARTS>=parts.length+27);
  layout(parts);assert.equal(runBlocker(parts,{},p=>p.kind),null)
});
test('Run and guide share actionable diagnostics without mutating the model',()=>{
  const parts=layout([make('Block',1),make('Cart',2)]);
  const copy=structuredClone(parts);
  const blocked=()=>runBlocker(parts,{},p=>p.kind);
  assert.deepEqual(blocked().ids,[1,2]);
  assert.match(blocked().message,/Block and Cart/);
  assert.deepEqual(parts,copy);
  parts[1].x=.6;layout(parts);assert.equal(blocked(),null);
  parts.push(attach(parts,'Spring',3,1,2));
  parts[1].locked=parts[0].locked=true;
  assert.match(blocked().message,/Unpin/);
  assert.equal(runBlocker(preset(15),{},p=>p.kind),null)
});
