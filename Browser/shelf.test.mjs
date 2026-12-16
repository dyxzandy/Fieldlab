import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matchesTool,filterShelf} from './shelf.js';
import {inventory,sections} from './tool-shelf.js';
import {allTools} from './tools.js';
import {labs} from './investigations.js';

test('Search distinguishes abbreviations for the two meters',()=>{
  const tools=['Ammeter','Voltmeter','Rheostat','Resistor'];
  const find=q=>tools.filter(k=>matchesTool(k,k,q));
  assert.deepEqual(find('A meter'),['Ammeter']);
  assert.deepEqual(find(' v-meter '),['Voltmeter']);
  assert.deepEqual(find('Ω'),['Rheostat','Resistor']);
  assert.deepEqual(find('resistance variable'),['Rheostat']);
  assert.deepEqual(find(''),tools)
});
test('Search recognizes common names and body numbers',()=>{
  assert.ok(matchesTool('Gate','Photogate','photo gate'));
  assert.ok(matchesTool('Ramp','Ramp','Incline'));
  assert.ok(matchesTool('Cart','Cart 03','trolley 03'));
  assert.ok(!matchesTool('Cart','Cart 02','trolley 03'))
});

const groups={Bodies:['Cart','Block'],Structures:['Ramp'],Connections:['Rope','Rod','Spring','Hinge']};
const catalog=inventory(groups,k=>k);
const flatten=rows=>rows.flatMap(([,items])=>items);
test('All instruments appear exactly once in the default inventory, with a mix of subjects up front',()=>{
  const rows=sections(catalog.tools),tools=flatten(rows);
  const kinds=[...Object.values(groups).flat(),...allTools.map(t=>t.kind)];
  assert.deepEqual(tools.map(t=>t.kind).sort(),kinds.sort());
  assert.equal(new Set(rows[0][1].map(t=>t.topic)).size,catalog.topics.length);
  assert.deepEqual(tools.filter(t=>!t.draggable).map(t=>t.kind),groups.Connections);
  assert.deepEqual(flatten(sections(catalog.setups)).map(t=>t.lab.id).sort(),labs.map(l=>l.id).sort())
});
test('Subject filters restore quick picks to the same section as the rest of their setup',()=>{
  const byTopic=topic=>flatten(sections(catalog.tools,topic));
  for(const topic of catalog.topics){
    const tools=byTopic(topic);
    assert.ok(tools.length>0);
    const setups=flatten(sections(catalog.setups,topic));
    assert.deepEqual(new Set(setups.map(t=>t.lab)),new Set(tools.filter(t=>!t.core).map(t=>t.lab)))
  }
  assert.equal(catalog.topics.flatMap(byTopic).length,catalog.tools.length)
});
test('Shelf search hides empty sections and preserves instrument and circuit aliases',()=>{
  const heading=()=>({tagName:'H3'}),item=(textContent,dataset)=>({textContent,dataset,tagName:'BUTTON'});
  const root={children:[heading(),item('Photogate',{tool:'Gate',kind:'Mechanics Sensors'}),
    heading(),item('Spring balance',{piece:'SpringScale',kind:'Fluids newton meter'}),
    heading(),item('Ammeter',{dc:'Ammeter'})]};
  for(const [q,idx] of [['photo gate',0],['mechanics',0],['newton meter',2],['A meter',4]]){
    assert.equal(filterShelf(root,q),1);
    assert.deepEqual(root.children.filter(b=>!b.hidden),root.children.slice(idx,idx+2))
  }
  assert.equal(filterShelf(root,'',b=>!!b.dataset.piece),1);
  assert.equal(filterShelf(root,''),3)
});
