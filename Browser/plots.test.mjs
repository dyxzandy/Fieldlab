import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alignTraces, makeTrace, pinTrial, plotBounds, plotRows, timeTicks} from './plots.js';
import {preset, tick} from './model.js';
import {environment} from './lessons.js';

const ball={id:1,label:'Ball 01',mass:.5};
const sample=(t,v)=>({t,data:{1:[Math.abs(v),2*t,.25*v*v,-3,.6,0,v,-.45,.3,.1,.2,-.2]}});
const run=()=>({runId:1,lesson:'Free fall',samples:[sample(0,1),sample(1,-2)]});

test('A pinned run preserves the original mass, samples and signed physical quantities',()=>{
  const state=run(), body={...ball}, saved=pinTrial(state,body);
  body.mass=9;
  state.samples[1].data[1][6]=55;
  state.samples.push(sample(1.2,2));
  state.samples.length=0;
  for(const [metric,value] of Object.entries({
    speed:2,distance:2,energy:1,x:-3,y:.6,z:0,vx:-2,vy:-.45,vz:.3,
    px:-1,py:-.225,pz:.15,wx:.1,wy:.2,wz:-.2
  })){
    const trace=makeTrace(saved,saved.body,metric);
    assert.equal(trace.points.length,2);
    assert.equal(trace.points[1].value,value,metric);
  }
});

test('CSV aligns by time and leaves missing measurements blank instead of extrapolating',()=>{
  const a=makeTrace(run(),ball,'px');
  const b=makeTrace({runId:2,samples:[sample(0,1),sample(.5,3),sample(1,2),sample(1.5,-2)]},ball,'px');
  assert.deepEqual(plotRows([a,b]),[
    ['time_s','trial_1_ball_01_px_kg_m_s','trial_2_ball_01_px_kg_m_s'],
    [0,.5,.5],[.5,'',1.5],[1,-1,1],[1.5,'',-1]
  ]);
  const missing=makeTrace({runId:3,samples:[{t:0,data:{}},sample(1,Infinity)]},ball,'vx');
  assert.deepEqual(alignTraces([missing]),[[0,null],[1,null]]);
  assert.deepEqual(plotRows([missing]),[['time_s','trial_3_ball_01_vx_m_s'],[0,''],[1,'']]);
});

test('Auto scaling keeps signed, flat and far-away traces inside readable bounds',()=>{
  for(const [min,max] of [[0,0],[-5,-5],[2,2],[-2,4],[.1,.11],[1e-10,1e-9],[9355.633,9355.636],[-7931.62,-7931.62]]){
    const a=plotBounds([{min,max,points:[{t:1.983}]}],4);
    assert(a.lo<=min && a.hi>=max && a.lo<a.hi);
    assert(a.ticks.length>=2&&a.ticks.length<=8);
    assert.equal(a.end,1.983);
  }
  const flat=plotBounds([],3);
  assert(flat.lo===0 && flat.hi===1);
  for(const duration of [1/60, .3, 1.9, 1.01, 30]){
    const ticks=timeTicks(duration,4);
    assert.equal(ticks[0],0);assert.equal(ticks.at(-1),duration);
    assert(ticks.length<=6);
    assert(ticks.slice(1).every((t,i)=>t>ticks[i]));
  }
});

test('Two-body momentum includes the cart load in a simulated Newton’s law trial',()=>{
  const carts=preset(3);
  const samples=[];
  for(let i=1;i<=120;i++){
    tick(carts,1/240,environment(3));
    if(i%4===0) samples.push({t:i/240,data:Object.fromEntries(carts.slice(0,2).map(p=>[p.id,[0,0,0,0,0,0,p.vx]]))});
  }
  const traces=carts.slice(0,2).map(p=>makeTrace({runId:1,samples},
    {id:p.id,label:'Cart 0'+p.id,mass:p.mass+p.payload},'px'));
  assert.notEqual(traces[0].body.mass,traces[1].body.mass);
  for(const [t,a,b] of alignTraces(traces)){
    assert(Math.abs(a-.8*t)<.005);
    assert(Math.abs(b-.8*t)<.005);
  }
});
