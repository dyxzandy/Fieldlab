import test from 'node:test';
import assert from 'node:assert/strict';
import {make,layout} from './model.js';
import {MAX_PARTS} from './capacity.js';
import {environment} from './lessons.js';
import {labs} from './investigations.js';
import {allTools,readingTools,toolPlan,toolsFor} from './tools.js';
import {newLabItem} from './lab-objects.js';
import {encodeDesign,decodeDesign,editableDiagram} from './design-files.js';
import {createLibrary} from './library.js';

const piece=(t,id,station)=>({...make(t.kind,id,id*.29,-id*.17),station,lift:.15});
const table=parts=>({lesson:4,settings:{...environment(4),rails:false},parts:layout(parts)});
const write=data=>JSON.parse(encodeDesign(data,false));
const read=file=>decodeDesign(JSON.stringify(file)).data;

test('Every instrument keeps its own settings and mirrored pose, including in partial setups',()=>{
  for(const lab of labs){
    const tools=toolsFor(lab.id);
    assert.ok(tools.length>1,lab.id);
    const values=Object.fromEntries(lab.controls.map(c=>[c[0],c[4]]));
    const parts=toolPlan([],{id:lab.id,center:{x:1,z:-1},values},make);
    const extra=piece(tools[0],100,31);
    Object.assign(extra,{scale:1.2,yaw:31,tilt:13,roll:-29,width:extra.width*1.1});
    const cart=make('Cart',200,-1,.2);
    parts.splice(1,0,cart);parts.push(extra);
    const data=table(parts),file=write(data);
    assert.deepEqual(file.mechanics.parts.map(p=>p.id),[cart.id]);
    const tool=file.mechanics.tools.at(-1);
    assert.equal(tool.z,-extra.z);assert.equal(tool.yaw,329);assert.equal(tool.roll,29);
    const restored=read(file);
    assert.deepEqual(restored.parts.map(p=>p.id),parts.map(p=>p.id));
    assert.deepEqual(write(restored),file,lab.id);
    assert.equal(readingTools(restored.parts).length,1);
    assert.deepEqual({...readingTools(restored.parts)[0].values},values)
  }
});

test('A table with only tools reopens from the local library or an exported SVG',()=>{
  const t=allTools.find(tool=>tool.keys.length);
  const data=table([piece(t,9,1),piece(t,2,2)]);
  const store=createLibrary(null),text=encodeDesign(data,false);
  assert.equal(JSON.parse(text).mechanics.parts.length,0);
  const entry=store.save('Two stations',text);
  const {data:reopened}=decodeDesign(entry.text);
  const svg=editableDiagram('<svg></svg>',text);
  assert.deepEqual(decodeDesign(svg).data,reopened);
  const [a,b]=reopened.parts;
  assert.notEqual(a.station,b.station);
  assert.deepEqual(a.params,b.params);
  assert.notEqual(a.params,b.params)
});

test('Reading links between two complete setups and a body survive reload',()=>{
  const pulley=toolsFor('pulley');
  const data=table([make('Cart',50),...pulley.map((t,i)=>piece(t,i+1,1)),
    ...pulley.map((t,i)=>piece(t,i+20,2))]);
  data.labLinks=[
    {source:1000001,reading:'right',type:'lab',target:1000002,key:'left'},
    {source:1000002,reading:'index1',type:'body',target:50,key:'force'}
  ];
  const file=write(data),restored=read(file);
  assert.deepEqual(restored.labLinks,data.labLinks);
  assert.equal(restored.parts[0].force,1.95);
  assert.equal(restored.parts.find(p=>p.station===2&&'left' in p.params).params.left,200);
  file.mechanics.tools.pop();
  assert.throws(()=>read(file))
});

test('Legacy canvas panels and new tools with the same station number remain distinct',()=>{
  const data=table(toolPlan([],{id:'pulley',center:{x:1,z:-1}},make));
  const old=newLabItem({id:'pulley'},[],{x:0,y:0,z:0});
  data.labItems=[old];
  data.labLinks=[{source:1,reading:'right',type:'lab',target:1000001,key:'left'}];
  const restored=read(write(data));
  assert.deepEqual(restored.labItems,[old]);
  assert.deepEqual(restored.labLinks,data.labLinks);
  assert.equal(readingTools(restored.parts)[0].values.left,old.values.right)
});

test('Tools reject inconsistent station metadata, bad parameters, duplicate IDs and dangling physical links',()=>{
  const t=allTools.find(tool=>tool.keys.length),key=t.keys[0];
  const file=write(table([make('Cart',1),piece(t,2,1),piece(t,3,2),make('Anchor',4)]));
  for(const patch of [{id:1},{id:3},{kind:'Cart'},{kind:'unknown'},{kind:'constructor'},
      {station:2},{station:0},{station:1.2},{index:200},{index:-1},{index:1.5},
      {params:null},{params:{}},{params:[]},{a:1},{mount:1},{scale:10},{z:1e5}]){
    const bad=structuredClone(file);
    Object.assign(bad.mechanics.tools[0],patch);
    assert.throws(()=>read(bad),JSON.stringify(patch))
  }
  for(const patch of [{[key]:1e12},{[key]:'1'},{[key]:null},{unknown:1}]){
    const bad=structuredClone(file);
    Object.assign(bad.mechanics.tools[0].params,patch);
    assert.throws(()=>read(bad))
  }
  const other=allTools.find(tool=>tool.lab.id!==t.lab.id);
  assert.throws(()=>read(write(table([piece(t,1,5),piece(other,2,5)]))));
  const spring={...make('Spring',5),a:1,b:2,length:.2};
  const linked=write(table([make('Cart',1),piece(t,2,1),spring]));
  assert.equal(read(linked).parts.at(-1).b,2);
  linked.mechanics.toolLinks[0].a=999;
  assert.throws(()=>read(linked));
  const many=Array.from({length:MAX_PARTS},(_,i)=>piece(t,i+1,i+1));
  assert.throws(()=>read(write(table([...many,make('Cart',MAX_PARTS+1)]))));
  assert.equal(read(write(table(many))).parts.length,MAX_PARTS)
});
