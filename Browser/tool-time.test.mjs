import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ToolLines} from './tool-render.js';

test('A stationary apparatus steps forward with trial time and freezes on pause',()=>{
  const lines=new ToolLines();
  let shown;
  lines.setGroups([{rig:{animated:true,lines:(_parts,_values,t)=>{shown=t;return [{a:[0,0,0],b:[1,t,0]}]}}}]);
  lines.play(true);
  lines.tick(0);lines.tick(50);
  assert.equal(shown,.05);
  lines.play(false);
  assert.ok(lines.sample(0));assert.equal(shown,0);
  assert.ok(lines.sample(1/60));assert.equal(shown,1/60);
  assert.equal(lines.tick(3000),false);
  assert.equal(lines.sample(1/60),false);
  assert.equal(shown,1/60);
  assert.ok(lines.sample(2/60));assert.equal(shown,2/60);
});
