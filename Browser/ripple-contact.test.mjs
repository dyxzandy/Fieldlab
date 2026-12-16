import {test} from 'node:test';
import assert from 'node:assert/strict';
import {layout,make} from './model.js';
import {toolPlan,toolGroups} from './tools.js';
import {ToolLines} from './tool-render.js';
import {rippleReading,rippleLines} from './ripple-contact.js';
import {waterSpec} from './water.js';

test('The same free-canvas waves drive the visible rings and the probe outside presets',()=>{
  const tank=make('RippleTank',1);
  const a=Object.assign(make('DipperA',2,-.05),{lift:.029});
  const b=Object.assign(make('DipperB',3,.05),{lift:.029});
  const probe=Object.assign(make('RippleProbe',4),{lift:.029});
  const parts=layout([tank,a,b,probe]),view=new ToolLines();
  function sample(){
    layout(parts);view.setGroups(toolGroups(parts),parts);
    return rippleReading(parts,probe)[0]??null
  }
  assert.equal(sample(),2);
  assert.ok(view.visible);
  b.params.phase=180;assert.equal(sample(),0);
  b.lift=.11;assert.equal(sample(),1);
  assert.ok(view.visible);
  a.lift=.11;assert.equal(sample(),null);
  assert.equal(view.visible,false);
  a.lift=.029;b.lift=.029;tank.waterFill=0;
  assert.equal(sample(),null);assert.equal(view.visible,false)
});

test('A dipper raised out of its own tank leaves no phantom waves on the canvas',()=>{
  const parts=layout(toolPlan([],{id:'ripple',center:{x:0,z:0}},make));
  const view=new ToolLines();
  view.setGroups(toolGroups(parts),parts);assert.ok(view.visible);
  for(const source of parts.slice(1,3))source.lift+=.08;
  layout(parts);view.setGroups(toolGroups(parts),parts);
  assert.equal(view.visible,false);
  assert.ok(view.children.every(line=>!line.visible))
});

test('A free dipper works in a filled beaker, follows its level and cannot excite a neighboring cup',()=>{
  const a=make('GraduatedBeaker',1),b=make('GraduatedBeaker',2,.42);
  const dipper=Object.assign(make('DipperB',3),{lift:.029});
  const probe=Object.assign(make('RippleProbe',4,.42),{lift:.029});
  const parts=layout([a,b,dipper,probe]);
  assert.equal(rippleReading(parts,probe)[0],null);
  probe.x=.045;layout(parts);
  assert.equal(rippleReading(parts,probe)[0],1);
  for(const fill of [50,90]){
    a.waterFill=fill;
    const w=waterSpec(a),segments=rippleLines(parts,null,.2);
    assert.ok(segments.length);
    for(const {a:[x,y,z]} of segments){
      assert.ok(Math.abs(y-w.level-.001)<1e-9);
      assert.ok(Math.hypot(x,z)<=w.halfX)
    }
  }
});
