import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeDesign,decodeDesign,editableDiagram} from './design-files.js';
import {preset} from './model.js';
import * as dc from './circuit.js';
const design=lesson=>({lesson,settings:{gravity:9.81,gravityX:0,gravityZ:1,friction:.25,bounce:.35,rails:true},parts:preset(lesson)});
test('Editable designs round trip all 13 mechanics and 5 DC layouts',()=>{
  for(let i=0;i<13;i++){
    const a=design(i),b=decodeDesign(encodeDesign(a,false)).data;
    assert.deepEqual(b.settings,a.settings);assert.equal(b.parts.length,a.parts.length);
    b.parts.forEach((p,j)=>{assert.equal(p.kind,a.parts[j].kind);assert.equal(p.mount,a.parts[j].mount);assert.equal(p.a,a.parts[j].a);assert.ok(!p.overlap)})
  }
  for(let i=0;i<5;i++){
    const a=dc.preset(i),b=decodeDesign(encodeDesign(a,true)).data;
    assert.deepEqual(b.wires,a.wires);assert.equal(b.status,a.status);
    for(let j=0;j<a.parts.length;j++)assert.equal(b.parts[j].current,a.parts[j].current)
  }
});
test('Mirrored coordinate and angular conventions preserve a rotated 3D design',()=>{
  const a=design(6);Object.assign(a.parts[0],{roll:15,yaw:45,tilt:-21,spinX:-450,spinY:70,sideForce:2,z:.03});
  const file=JSON.parse(encodeDesign(a,false));assert.equal(file.mechanics.parts[0].yaw,315);assert.equal(file.mechanics.parts[0].z,-.03);
  const b=decodeDesign(JSON.stringify(file)).data;
  for(const k of ['roll','yaw','tilt','spinX','spinY','sideForce','z'])assert.equal(b.parts[0][k],a.parts[0][k])
});
test('Foreign files, bad types, invalid endpoints, duplicate IDs and huge spans rejected',()=>{
  assert.throws(()=>decodeDesign('{}'));
  const a=JSON.parse(encodeDesign(dc.preset(0),true));a.circuit.wires[0].a=23456;assert.throws(()=>decodeDesign(JSON.stringify(a)));
  for(const patch of [{id:2},{kind:-1},{length:1e7},{tilt:'abc'}]){
    const b=JSON.parse(encodeDesign(design(0),false));Object.assign(b.mechanics.parts[0],patch);
    assert.throws(()=>decodeDesign(JSON.stringify(b)))
  }
})

test('Read only the embedded Fieldlab data in an exported SVG',()=>{
  const data=encodeDesign(dc.preset(2),true);
  const svg=editableDiagram('<svg><text>Figure</text></svg>',data);
  assert.deepEqual(decodeDesign(svg),decodeDesign(data));
  assert.throws(()=>decodeDesign('<svg></svg>'))
})
