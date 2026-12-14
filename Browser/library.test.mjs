import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLibrary,suggestName} from './library.js';
import {decodeDesign,encodeDesign} from './design-files.js';
import {preset} from './model.js';
import {preset as circuit} from './circuit.js';
import {environment} from './lessons.js';

const mechanics=lesson=>({lesson,parts:preset(lesson),settings:environment(lesson)});
const ramp=encodeDesign(mechanics(15),false),drop=encodeDesign(mechanics(13),false);
const ohm=encodeDesign(circuit(0),true);
class Store extends Map{
  get length(){return this.size}
  key(i){return Array.from(this.keys())[i]}
  getItem(key){return this.get(key)??null}
  setItem(key,value){if(this.full)throw Error('Quota exceeded');this.set(key,value)}
  removeItem(key){this.delete(key)}
}

test('Named mechanics and circuit designs survive reopening and round-trip',()=>{
  const store=new Store(),library=createLibrary(store);
  library.save(' Lab 1 ',ramp);
  library.save('Lab 1',ohm);
  library.save('LAB 1 2',drop);
  const {designs}=createLibrary(store).list();
  assert.equal(designs.length,3);
  assert.equal(suggestName('Lab 1',designs,false),'Lab 1 3');
  assert.equal(suggestName('Lab 1',designs,true),'Lab 1 2');
  assert.deepEqual(designs.map(d=>decodeDesign(d.text).data.lesson).sort((a,b)=>a-b),[0,13,15]);
  assert.equal(designs.find(d=>d.electric).art,'Resistor');
  assert.deepEqual(decodeDesign(designs.find(d=>d.electric).text),decodeDesign(ohm));
});

test('Names cannot implicitly overwrite a design or change a design in the other workspace',()=>{
  const store=new Store(),lib=createLibrary(store);
  const a=lib.save('Trial A',ramp);
  assert.throws(()=>lib.save('  TRIAL   a ',drop),/already saved/);
  assert.throws(()=>lib.save('  ',drop),/name/);
  assert.throws(()=>lib.save('Test','{}'));
  assert.throws(()=>lib.save('Trial A',ohm,a));
  const b=lib.save('Trial A',drop,a);
  assert.throws(()=>lib.remove(a),/another tab/);
  assert.throws(()=>lib.save('Trial A',ramp,a),/another tab/);
  assert.equal(decodeDesign(lib.list().designs[0].text).data.lesson,13);
  lib.remove(b);
  assert.equal(lib.list().designs.length,0);
});

test('Both former single-slot saves can be loaded without changing the legacy keys',()=>{
  const store=new Store();
  const mechanical=mechanics(15);
  delete mechanical.settings.gravityZ;
  store.set('fieldlab.design',JSON.stringify(mechanical));
  store.set('fieldlab.circuit.1',JSON.stringify({c:circuit(0),id:2,group:[2]}));
  store.set('other-app','invalid JSON');
  const lib=createLibrary(store);
  const {designs}=lib.list();
  assert.equal(designs.length,2);
  assert.equal(store.size,3);
  const old=designs.find(d=>d.electric);
  assert.deepEqual(decodeDesign(old.text),decodeDesign(ohm));
  assert.deepEqual(decodeDesign(designs.find(d=>!d.electric).text),decodeDesign(ramp));
  lib.save('My own circuit',old.text);
  assert.equal(store.size,4);
  lib.remove(old);
  assert.equal(store.has('fieldlab.circuit.1'),false);
  assert.ok(store.has('fieldlab.design'));
});

test('Quota fallback keeps the last persistent version and marks session-only saves',()=>{
  const store=new Store(),memory=new Map(),lib=createLibrary(store,memory);
  const old=lib.save('Keep',ramp);
  store.full=true;
  assert.throws(()=>lib.save('Keep',drop,old),/Could not update/);
  const session=lib.save('Compare',drop);
  assert.equal(session.session,true);
  assert.equal(createLibrary(store,memory).list().designs.length,2);
  assert.equal(createLibrary(store).list().designs[0].text,old.text);
  store.full=false;
  assert.equal(lib.save('Compare',drop,session).session,false);
  assert.equal(memory.size,0);
  assert.equal(createLibrary(store).list().designs.length,2);
});

test('Unavailable and malformed storage do not prevent saving an independent design',()=>{
  const lib=createLibrary(undefined);
  assert.equal(lib.list().unavailable,true);
  const temp=lib.save('Temporary',ramp);
  assert.equal(temp.session,true);
  assert.deepEqual(lib.list().designs,[temp]);
  lib.remove(temp);
  assert.equal(lib.list().designs.length,0);
  const store=new Store([['fieldlab.design','not JSON'],['fieldlab.library.1.damage','{}']]);
  const next=createLibrary(store);
  const valid=next.save('Valid',ohm);
  assert.deepEqual(next.list(),{designs:[valid],damaged:2,unavailable:false});
});
