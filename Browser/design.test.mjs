import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encodeDesign,decodeDesign,editableDiagram} from './design-files.js';
import {preset,make,layout,attach} from './model.js';
import * as dc from './circuit.js';
const design=lesson=>({lesson,settings:{gravity:9.81,gravityX:0,gravityZ:1,friction:.25,bounce:.35,rails:true},parts:preset(lesson)});
test('Editable designs round trip all 19 mechanics and 5 DC layouts',()=>{
  for(let i=0;i<19;i++){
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

test('Wide scenes, long connections and lifted objects round trip',()=>{
  const model=design(4);
  model.settings.rails=false;
  model.parts=layout([
    {...make('Block',1,8642.25,-901.375),scale:.25,lift:20},
    {...make('Anchor',2,-873.25,9532),scale:3}
  ]);
  const link=attach(model.parts,'Rope',3,1,2);
  model.parts.push(link);
  const file=encodeDesign(model,false);
  const {data}=decodeDesign(file);
  assert.equal(data.parts[0].x,8642.25);assert.equal(data.parts[0].z,-901.375);
  assert.equal(data.parts[0].scale,.25);assert.equal(data.parts[0].y,20);
  assert.equal(data.parts[1].scale,3);
  assert.equal(data.parts[2].length,link.length);assert.ok(link.length>10000);
  assert.equal(data.settings.rails,false);
  for(const patch of [{x:10001},{z:-10001},{lift:22},{scale:3.1},{scale:.24},{length:700}]){
    const invalid=JSON.parse(file);
    Object.assign(invalid.mechanics.parts[0],patch);
    assert.throws(()=>decodeDesign(JSON.stringify(invalid)));
  }
});
test('Off-axis circuits outside the old table preserve exact yaw, wiring and polarity',()=>{
  const c=dc.preset(0);
  for(const p of c.parts){p.x+=150;p.z-=8400;p.yaw=p.id===1?359:p.id*13}
  const file=encodeDesign(c,true);
  assert.deepEqual(decodeDesign(file).data,c);
  for(const patch of [{x:-10001},{yaw:360},{yaw:123.45}]){
    const invalid=JSON.parse(file);
    Object.assign(invalid.circuit.parts[0],patch);
    assert.throws(()=>decodeDesign(JSON.stringify(invalid)));
  }
});
test('A load stays attached to its tilted host when a saved design is reopened',()=>{
  const model=design(4);model.settings.rails=false;
  const block=make('Block',1,-12,34),load=make('Mass',2,-12,34);
  model.parts=layout([block,load]);block.tilt=70;layout(model.parts,1);
  assert.ok(Math.abs(block.x-load.x)>block.length/2);
  const restored=decodeDesign(encodeDesign(model,false)).data.parts;
  assert.equal(restored[1].mount,1);
  assert.equal(restored[0].payload,load.mass);
  assert.equal(restored[1].pitch,70);
});
