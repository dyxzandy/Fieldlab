import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Resvg} from '@resvg/resvg-js';
import {preset as circuit,connect} from './circuit.js';
import {preset,make,layout,tick,moving} from './model.js';
import {schematic,freeBody} from './diagrams.js';

const g={gravity:9.81,gravityX:0,gravityZ:0,friction:.18,bounce:.35};
function valid(svg){
  assert.match(svg,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.doesNotMatch(svg,/NaN|Infinity|undefined|<script|<image|xlink/);
  assert.match(svg,/<\/svg>$/);
  return svg;
}
function raster(svg){
  const image=new Resvg(valid(svg),{font:{defaultFontFamily:'Liberation Sans'}}).render();
  assert.equal(image.width,1120);assert.equal(image.height,660);
}
test('All DC starters render and route each lead without modifying the source',()=>{
  for(let i=0;i<5;i++){
    const c=circuit(i),copy=structuredClone(c),svg=schematic(c);
    assert.equal((svg.match(/data-lead=/g)||[]).length,c.wires.length);
    assert.equal((svg.match(/data-device=/g)||[]).length,c.parts.length);
    assert.deepEqual(c,copy);raster(svg);
  }
});
test('Schematic meters respond to switch edits, resistance and short circuits',()=>{
  const c=circuit(0);
  assert.match(schematic(c),/0.060 A/);
  c.parts[1].value=200;
  assert.match(schematic(c),/0.030 A/);
  c.parts[4].closed=false;
  assert.match(schematic(c),/0.000 A/);
  connect(c,2,3);
  assert.match(schematic(c),/Short circuit/);
  assert.doesNotMatch(schematic(c),/0.030 A/);
});
test('Repositioned parts and crossing leads give valid vector drawings',()=>{
  const c=circuit(2);c.parts[0].yaw=270;c.parts[3].yaw=90;
  connect(c,7,4);connect(c,10,9);
  raster(schematic(c));
  c.parts.forEach(p=>{p.x=p.z=0});
  raster(schematic(c));
});
test('Free-body projections render for each preset before and during a trial',()=>{
  for(let i=0;i<19;i++){
    const a=preset(i),p=a.find(moving);
    const initial=structuredClone(a);
    for(const plane of ['XY','XZ','ZY'])valid(freeBody(a,p,g,plane));
    assert.deepEqual(a,initial);
    if(!p)continue;
    tick(a,1/240,g);
    valid(freeBody(a,p,g,'XY',false));
  }
  for(const i of [0,3,7,8,9,11]){
    const a=preset(i);raster(freeBody(a,a[0],g));
  }
});
test('Support and friction estimates use effective mass, incline and friction limits',()=>{
  const a=preset(0),svg=freeBody(a,a[0],g);
  for(const value of ['4.91','≈ 4.66','≈ 0.101','Ramp 02'])assert.ok(svg.includes(value),value);
  const b=preset(3),loaded=freeBody(b,b[2],g);
  assert.match(loaded,/9.81/);assert.match(loaded,/payload/);
  assert.match(loaded,/≈ 0.212/);
});
test('Force arrows show projected components and do not invent support in flight',()=>{
  const p={...make('Block',1),lift:.3,force:1,gravityScale:2};
  const a=layout([p]);
  const xy=freeBody(a,p,g);
  assert.match(xy,/data-force="W"/);assert.match(xy,/data-force="F"/);
  assert.doesNotMatch(xy,/data-force="N"/);
  assert.match(xy,/7.85/);
  const top=freeBody(a,p,g,'XZ');
  assert.doesNotMatch(top,/data-force="W"/);
  assert.match(freeBody(a,p,{...g,gravityZ:2},'XZ'),/data-force="W"/);
});
test('Projected lengths scale with force and enforce a visible 25% floor',()=>{
  const p={...make('Block',1),mass:1,lift:.2,force:5},a=layout([p]);
  const render=()=>freeBody(a,p,{...g,gravity:10});
  assert.match(render(),/data-force="W" data-length="144"/);
  assert.match(render(),/data-force="F" data-length="72"/);
  p.force=.1;
  assert.match(render(),/data-force="F" data-length="36"/);
});
test('Distant devices and free rotations route into a compact schematic',()=>{
  const c=circuit(0);
  for(const p of c.parts){p.x+=128.555;p.z-=299.999;p.yaw=(p.yaw+343)%360}
  const near=schematic(c);
  assert.match(near,/0.060 A/);
  assert.equal((near.match(/data-lead=/g)||[]).length,c.wires.length);
  raster(near);
  c.parts[0].x=-9000;c.parts[1].z=9100;c.parts[2].yaw=50;
  const copy=structuredClone(c),far=schematic(c);
  assert.equal((far.match(/data-device=/g)||[]).length,c.parts.length);
  assert.equal((far.match(/data-lead=/g)||[]).length,c.wires.length);
  assert.deepEqual(c,copy);raster(far);
});
test('Floor forces far from the origin distinguish the plane and finite tabletop',()=>{
  const p=make('Block',1,-877,867.25),a=layout([p]);
  const svg=freeBody(a,p,{...g,rails:false});
  assert.match(svg,/data-force="N"/);
  assert.match(svg,/Floor/);raster(svg);
  assert.doesNotMatch(freeBody(a,p,{...g,rails:true}),/data-force="N"/);
});
