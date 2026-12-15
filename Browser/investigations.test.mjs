import test from 'node:test';
import assert from 'node:assert/strict';
import {labs,defaults,scanLab} from './investigations.js';
import {decodeDesign,encodeDesign} from './design-files.js';
import {createLibrary} from './library.js';
import {preset,solve} from './circuit.js';
import {sweepAxis} from './sweep.js';

test('Every lab can be opened independently from a named save',()=>{
  const store=createLibrary(null);
  for(const lab of labs){
    const investigation={id:lab.id,values:defaults(lab)};
    const text=JSON.stringify({format:'Fieldlab',version:1,workspace:'labs',investigation});
    const entry=store.save(lab.title,text);
    assert.deepEqual(decodeDesign(entry.text),{electric:'labs',data:investigation});
    const [key]=lab.controls[0];investigation.values[key]=1e8;
    assert.throws(()=>decodeDesign(JSON.stringify({format:'Fieldlab',version:1,workspace:'labs',investigation})))
  }
  assert.equal(store.list().designs.length,labs.length);assert.equal(labs.length,18)
});
test('Sweeping every input against every output gives finite axes, includes the actual setting and respects discrete steps',()=>{
  for(const l of labs){
    const v=defaults(l);
    for(const [key,,,min,max,step] of l.controls)for(const i of l.measure(v).keys()){
      const {points,index}=scanLab(l,v,key,i);
      assert.equal(points[index].value,v[key]);
      assert.equal(points[0].value,min);assert.equal(points.at(-1).value,max);
      let previous=-Infinity;
      for(const p of points){
        assert.ok(p.value>previous);previous=p.value;
        const n=(p.value-min)/step;
        assert.ok(Math.abs(n-Math.round(n))<1e-6,l.id+' '+key+' '+p.value);
        assert.ok(p.reading==null||Number.isFinite(p.reading))
      }
      const valid=points.map(p=>p.reading).filter(Number.isFinite);
      const axis=sweepAxis(valid.length?valid:[0]);
      assert.ok(axis.max>axis.min&&axis.ticks.length>1)
    }
  }
});
test('All new circuits survive export without losing reactive values, trip behavior, meters or sensor inputs',()=>{
  for(const i of [5,6,7,8,9,10]){
    const c=preset(i),d=decodeDesign(encodeDesign(c,true)).data;
    solve(d);assert.equal(d.fault,false);assert.deepEqual(d.wires,c.wires);
    assert.deepEqual(d.parts.map(p=>[p.kind,p.value,p.current,p.energy,!!p.tripped]),c.parts.map(p=>[p.kind,p.value,p.current,p.energy,!!p.tripped]))
  }
});
