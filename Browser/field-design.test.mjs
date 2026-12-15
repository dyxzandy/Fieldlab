import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fieldSetup,readField,encodeField,labs} from './field-design.js';
import {decodeDesign} from './design-files.js';
import {createLibrary,suggestName} from './library.js';
import {fieldAt} from './magnetism.js';

test('All magnetic designs survive a named save and export without changing position or polarity',()=>{
  const lib=createLibrary(null);
  for(const i of labs.keys()){
    const data=fieldSetup(i);
    const saved=lib.save(labs[i][0],encodeField(data));
    assert.deepEqual(decodeDesign(saved.text),{electric:'magnetism',data});
    assert.equal(suggestName(labs[i][0],lib.list().designs,false),labs[i][0]);
    assert.equal(suggestName(labs[i][0],lib.list().designs,'magnetism'),labs[i][0]+' 2')
  }
  assert.equal(lib.list().designs.length,5);
  assert.equal(lib.list().damaged,0)
});
test('Opposite and like poles produce reinforcement and cancellation at the center',()=>{
  assert.ok(fieldAt(fieldSetup(1).sources,0,0).x>100);
  assert.ok(fieldAt(fieldSetup(2).sources,0,0).magnitude<1e-9)
});
test('Magnetic file reader rejects invalid strengths, duplicate ids and unsafe coordinates',()=>{
  const data=fieldSetup(1);
  for(const patch of [{x:NaN},{y:Infinity},{x:21},{id:2},{strength:-1},{length:0},{angle:500},{kind:'other'}])
    assert.throws(()=>readField({...data,sources:[{...data.sources[0],...patch},data.sources[1]]}));
  assert.throws(()=>readField({...data,probe:null}))
});
