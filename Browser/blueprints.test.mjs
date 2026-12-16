import test from 'node:test';
import assert from 'node:assert/strict';
import {blueprintSelection,blueprintStore} from './blueprints.js';
import {make,layout,preset} from './model.js';
import {toolPlan,toolGroups} from './tools.js';
import {MAX_PARTS} from './capacity.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);
const point={x:13.5,z:-4};
function storage(){
  const data=new Map();
  return {
    get length(){return data.size},
    key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)
  }
}

test('Selecting a connector or both ends captures a working independent assembly',()=>{
  const parts=preset(7),store=blueprintStore();
  const selected=ids=>blueprintSelection(parts,new Set(ids));
  assert.deepEqual(selected([1]).map(p=>p.id),[1]);
  assert.deepEqual(selected([4]).map(p=>p.id),[1,3,4]);
  const entry=store.save('Oscillator',selected([1,3]));
  assert.equal(entry.count,3);
  const [block,anchor,spring]=store.make(entry.id,parts,point);
  assert.equal(spring.a,block.id);assert.equal(spring.b,anchor.id);
  assert.equal(block.id,5);assert.equal(anchor.id,6);
  near(spring.length,.55);near(spring.damping,.35);
  near((block.x+anchor.x)/2,point.x);near(block.z,point.z);
  near(block.x-anchor.x,parts[0].x-parts[2].x);
  const p=selected([1])[0];
  assert.equal(p.free,true);near(p.lift,parts[0].y);
  assert.equal(parts[0].support,2)
});

test('Mounted loads and riders stay attached after a stamp across the canvas',()=>{
  const [cart,ramp]=preset(15);
  const load=make('Mass',3,cart.x,cart.z);
  const parts=layout([cart,ramp,load]),store=blueprintStore(null);
  assert.equal(load.mount,cart.id);
  const end=blueprintSelection(parts,new Set([1]));
  assert.equal(end.length,2);
  const {id}=store.save('Gravity',parts);
  const [c,r,m]=store.make(id,parts,point);
  assert.equal(c.support,r.id);assert.equal(m.mount,c.id);near(c.payload,load.mass);
  for(const [a,b] of [[cart,c],[ramp,r],[load,m]]){
    near(a.y,b.y);near(a.pitch,b.pitch);near(a.yaw,b.yaw)
  }
  const detached=store.save('Rider',end);
  const [cartCopy,loadCopy]=store.make(detached.id,parts,point);
  near(cartCopy.y,cart.y);near(cartCopy.pitch,cart.pitch);
  assert.equal(loadCopy.mount,cartCopy.id)
});

test('A user kit retains independent station assignments and values across repeat placement',()=>{
  const original=toolPlan([],{id:'pulley',center:point},make);
  original.push(...toolPlan(original,{kind:original[0].kind,center:{x:11,z:11}},make));
  const store=blueprintStore(storage());
  const {id}=store.save('Two stations',layout(original));
  const first=store.make(id,original,{x:34,z:0});
  const second=store.make(id,[...original,...first],{x:-20,z:11});
  const all=[...original,...first,...second];
  assert.equal(new Set(all.map(p=>p.id)).size,all.length);
  const groups=toolGroups(all);
  assert.equal(groups.length,6);
  assert.deepEqual(groups[0].values,groups[2].values);
  assert.equal(groups[3].parts.filter(Boolean).length,1);
  assert.notEqual(second[0].params,first[0].params);
  first[0].params.changed=true;
  assert.ok(!second[0].params.changed&&!original[0].params.changed);
  assert.ok(!store.make(id,original,point)[0].params.changed)
});

test('Blueprint names, cross-tab conflicts and restricted storage use safe independent records',()=>{
  const disk=storage(),a=blueprintStore(disk),b=blueprintStore(disk);
  const old=a.save('  Pulley   rig ',preset(8));
  assert.equal(old.title,'Pulley rig');
  assert.throws(()=>b.save('PULLEY RIG',preset(8)));
  assert.throws(()=>a.save('blank',[]));
  assert.throws(()=>a.save('invalid',[{...make('Block',1),mass:-1}]));
  const changed=b.rename(b.scan().entries[0],'Pendulum');
  assert.throws(()=>a.remove(old));
  assert.equal(a.scan().entries[0].title,'Pendulum');
  b.remove(changed);
  assert.equal(a.scan().entries.length,0);
  assert.throws(()=>a.make(old.id,[],point));
  disk.setItem('fieldlab.blueprint.1.bad','{}');
  disk.setItem('unrelated','keep');
  disk.setItem=()=>{throw Error('Quota')};
  const temporary=a.save('Local',preset(8));
  assert.ok(temporary.session);
  assert.equal(a.scan().entries.length,1);
  assert.ok(a.scan().damaged);
  assert.equal(b.scan().entries.length,0);
  a.remove(temporary);
  assert.equal(disk.getItem('unrelated'),'keep')
});

test('Oversized or out-of-bounds inserts fail before the canvas is changed',()=>{
  const store=blueprintStore(),{id}=store.save('Gate trial',preset(17));
  const full=Array.from({length:MAX_PARTS-2},(_,i)=>make('Block',i+1));
  const before=structuredClone(full);
  assert.throws(()=>store.make(id,full,point),/spaces/);
  assert.throws(()=>store.make(id,[],{x:10000,z:0}),/edge/);
  assert.throws(()=>store.make(id,[],{}),/edge/);
  assert.deepEqual(full,before);
  const high=[make('Cart',1000000),make('Cart',2)];
  const batch=store.make(id,high,point);
  assert.deepEqual(batch.map(p=>p.id),[1,3,4])
});
