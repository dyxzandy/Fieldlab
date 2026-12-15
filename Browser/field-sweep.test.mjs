import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleField,fieldCSV} from './field-sweep.js';
import {fieldAt} from './magnetism.js';
import {fieldSetup} from './field-design.js';

const bounds={left:-.4,right:.4,bottom:-.24,top:.24};
const wire={id:2,kind:'wire',x:0,y:0,strength:5};
const magnet={id:1,kind:'magnet',length:.24,x:-.15,y:.08,angle:30,strength:6};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' differs from '+b);

test('A horizontal magnetic scan keeps probe Y and samples both sides of a wire',()=>{
  const probe={x:.12231,y:0};
  const {points,start}=sampleField({sources:[wire],bounds,probe});
  assert.equal(points[start].value,probe.x);
  assert.equal(points[0].value,bounds.left);
  assert.equal(points.at(-1).value,bounds.right);
  assert.ok(points.every((p,i)=>p.px===p.value&&p.py===0&&(!i||points[i-1].value<p.value)));
  assert.equal(points.find(p=>p.value===0).magnitude,0);
  for(const value of [-.1,.1]){
    const p=points.find(p=>p.value===value);
    close(p.x,0);
    close(p.y,1/value);
    close(p.magnitude,10)
  }
});

test('A vertical scan keeps probe X and exports signed fields in SI coordinates',()=>{
  const data=sampleField({sources:[wire],bounds,probe:{x:0,y:.2}},'y');
  const rows=fieldCSV(data);
  assert.deepEqual(rows[0],['probe_x_m','probe_y_m','B_magnitude_uT','Bx_uT','By_uT']);
  assert.deepEqual(rows[data.start+1],[0,.2,5,-5,0]);
  assert.ok(data.points.every(p=>p.px===0&&p.py===p.value));
  assert.equal(data.points[0].value,bounds.bottom);
  assert.equal(data.points.at(-1).value,bounds.top)
});

test('Current sweeps include the original setting, zero and negative current without editing sources',()=>{
  const state={sources:[{...wire,strength:.06}],bounds,probe:{x:.2,y:0},selected:2};
  const initial=structuredClone(state);
  const data=sampleField(state,'source:2'),rows=fieldCSV(data);
  assert.deepEqual(state,initial);
  assert.deepEqual(rows[0].slice(2,4),['source_id','current_A']);
  assert.deepEqual(rows[data.start+1],[.2,0,2,.06,.06,0,.06]);
  assert.equal(data.points[0].value,-20);
  assert.equal(data.points.at(-1).value,20);
  assert.equal(data.points.find(p=>p.value===0).magnitude,0);
  for(const p of data.points){
    close(p.y,p.value);
    close(p.magnitude,Math.abs(p.value))
  }
});

test('A pole-strength scan superposes the original wire and matches live probe data',()=>{
  const state={sources:[wire,magnet],bounds,probe:{x:.2,y:.1},selected:1};
  const initial=structuredClone(state);
  const data=sampleField(state,'source:1');
  assert.deepEqual(state,initial);
  assert.equal(data.points[0].value,.1);
  assert.equal(data.points.at(-1).value,20);
  assert.equal(data.points[data.start].value,magnet.strength);
  assert.equal(fieldCSV(data)[0][3],'pole_strength_A_m');
  for(const p of data.points){
    const visible=fieldAt([wire,{...magnet,strength:p.value}],.2,.1);
    close(p.x,visible.x);
    close(p.y,visible.y);
    close(p.magnitude,visible.magnitude)
  }
});

test('An empty magnetism design plots real zeros even with an off-center viewport',()=>{
  const data=sampleField({sources:[],probe:{x:.043,y:0},bounds:{...bounds,left:-.153242}});
  assert.ok(data.points.every(p=>p.x===0&&p.y===0&&p.magnitude===0));
  assert.equal(data.points.filter(p=>p.px===0).length,1);
  assert.equal(data.points[data.start].px,.043)
});

test('A zoomed-out scan captures the peak at each edge of a narrow wire',()=>{
  const {points}=sampleField({sources:[{...wire,x:.235}],probe:{x:0,y:0},
    bounds:{...bounds,left:-10,right:10}});
  for(const sign of [-1,1]){
    const edge=points.find(p=>Math.abs(p.px-(.235+sign*.012))<1e-10);
    close(edge.y,sign/.012)
  }
  close(points.find(p=>p.px===.235).magnitude,0)
});

test('Symmetric pole pairs preserve a true zero for the canceled field component',()=>{
  const opposite=sampleField({...fieldSetup(1),bounds},'y');
  const like=sampleField({...fieldSetup(2),bounds},'y');
  assert.ok(opposite.points.every(p=>p.y===0));
  assert.ok(like.points.every(p=>p.x===0));
  assert.equal(like.points[like.start].magnitude,0)
});
