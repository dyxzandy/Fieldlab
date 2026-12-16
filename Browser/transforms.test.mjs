import {MAX_PARTS} from './capacity.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {preset,layout,make,attach} from './model.js';
import {turnSelection,moveSelection,duplicateSelection} from './transforms.js';
import {decodeDesign,encodeDesign} from './design-files.js';
const near=(x,y)=>assert(Math.abs(x-y)<1e-6,x+' ≠ '+y);
const settings={gravity:9.81,gravityX:0,gravityZ:0,friction:.2,bounce:.3,rails:false};

test('A far-away spring assembly rotates together and copies with its own spring',()=>{
 const parts=preset(7), ids=new Set([1,2,3]);
 moveSelection(parts,structuredClone(parts),ids,123.25,-56);
 const before=structuredClone(parts);
 const distance=ps=>Math.hypot(ps[0].x-ps[2].x,ps[0].z-ps[2].z);
 assert(turnSelection(parts,ids,31));
 near(distance(parts),distance(before));
 const clone=duplicateSelection(parts,ids);
 assert.equal(clone.parts.length,8);
 assert.equal(clone.parts[7].a,clone.map.get(1));
 assert.equal(clone.parts[7].b,clone.map.get(3));
 const decoded=decodeDesign(encodeDesign({lesson:7,parts:clone.parts,settings},false));
 assert.equal(decoded.data.parts[4].yaw,31);
 assert.equal(decoded.data.parts[7].a,5)
});
test('Copying one endpoint leaves the original connector alone',()=>{
 const parts=[make('Block',1,-10,-10),make('Anchor',2,-9.7,-10)];
 parts.push(attach(layout(parts),'Rope',3,1,2));
 const copy=duplicateSelection(parts,new Set([1]));
 assert.equal(copy.parts.length,4);
 assert.equal(copy.parts[2].a,1);
 assert.equal(copy.parts[2].b,2);
 assert.equal(duplicateSelection(parts,new Set([3])).parts,undefined);
});
test('A duplicated loaded cart keeps its tilted load and full mass',()=>{
 const cart=make('Cart',1,4,4), load=make('Mass',2,4,4);
 const objects=layout([cart,load]);cart.tilt=62;layout(objects,1);
 const copy=duplicateSelection(objects,new Set([1]));
 assert.equal(copy.parts[3].mount,copy.parts[2].id);
 near(copy.parts[2].payload,load.mass);near(copy.parts[0].payload,load.mass)
});
test('A translated group preserves its spacing at the file coordinate limit',()=>{
 const p=preset(2), dx=p[1].x-p[0].x;
 moveSelection(p,structuredClone(p),new Set([1,2]),12000,5110);
 near(p[1].x,10000);near(p[1].x-p[0].x,dx);near(p[0].z,5110)
});
test('An empty selection and a full design are unchanged by duplicate',()=>{
 const p=Array.from({length:MAX_PARTS},(_,i)=>make('Block',i+1,2*i,50));
 const before=structuredClone(p);
 assert(duplicateSelection(p,new Set()).error);
 assert(duplicateSelection(p,new Set([1])).error);
 assert.deepEqual(p,before)
});
