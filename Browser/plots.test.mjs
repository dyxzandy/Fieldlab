import {sampleLength} from './measurements.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alignTraces, compatibleAxes, makeTrace, nearestSample, pinTrial, plotBounds, plotDefaults, plotRows, timeTicks} from './plots.js';
import {appendInstrument, instrumentIds} from './instrument-data.js';
import {allTools} from './tools.js';
import {preset, tick} from './model.js';
import {environment} from './lessons.js';

const ball={id:1,label:'Ball 01',mass:.5};
const sample=(t,v)=>({t,data:{1:[Math.abs(v),2*t,.25*v*v,-3,.6,0,v,-.45,.3,.1,.2,-.2]}});
const run=()=>({runId:1,lesson:'Free fall',samples:[sample(0,1),sample(1,-2)]});

test('A lone instrument has graph axes without a setup, even when pinned',()=>{
  for(const [kind,metric] of Object.entries({
    Cart:'speed',RayBox:'incidence',OpticalBlock:'incidence',ThermalProbe:'probeTemperature',
    LabBalance:'panLoad',Gate:'crossings',GraduatedBeaker:'waterDepth',ElectricProbe:'electricField'
  })){
    const defaults=plotDefaults({kind,locked:true});
    assert.equal(defaults.metric,metric,kind);
    assert.equal(defaults.xMetric,'time');
    assert.equal(defaults.compare,metric==='incidence'?'metric:refraction':'none',kind);
  }
  for(const {kind} of allTools){
    const body={kind,locked:true};
    const {metric}=plotDefaults(body);
    assert(compatibleAxes(body,metric),kind);
    assert.notEqual(metric,'speed',kind);
    for(const id of instrumentIds(body)){
      const trace=makeTrace(run(),{...body,id:1,label:kind},id);
      assert.equal(plotRows([trace]).length,3);
    }
  }
});

test('Comparison instruments must support both chosen axes',()=>{
  const ray={kind:'RayBox'},block={kind:'OpticalBlock'},cup={kind:'HotBeaker'};
  assert(compatibleAxes(ray,'refraction','incidence'));
  assert(compatibleAxes(block,'refraction','incidence'));
  assert(!compatibleAxes(block,'refraction','beamDistance'));
  assert(!compatibleAxes(cup,'refraction'));
  assert(!compatibleAxes(cup,'y','refraction'));
  assert(compatibleAxes(cup,'speed','y'));
  assert(!compatibleAxes(undefined,'speed'));
});

test('A stationary gate records zero crossings before the first speed reading',()=>{
  const gate={kind:'Gate',id:1,label:'Gate 01',gateCount:0};
  const sample=t=>({t,data:{1:appendInstrument(Array(sampleLength).fill(0),[gate],gate)}});
  const samples=[sample(0)];
  Object.assign(gate,{gateCount:1,gateSpeed:2.5,gateTime:.4});
  samples.push(sample(.4));
  const traces=['crossings','gateSpeed'].map(id=>makeTrace({runId:8,samples},gate,id));
  assert.deepEqual(plotRows(traces).slice(1),[[0,0,''],[.4,1,2.5]]);
});

test('Pinned optical graphs retain zero angles and leave gaps at a missed or totally reflected ray',()=>{
  const ray={kind:'RayBox',id:2,label:'Ray box 02',locked:true};
  const sample=(t,refraction)=>{
    const light={sourceId:2,a:[0,1,0],b:[0,0,0],refraction};
    return {t,data:{2:appendInstrument(Array(sampleLength).fill(0),[ray],ray,[light])}};
  };
  const state={runId:14,samples:[
    sample(0),sample(1,{incident:0,transmitted:0}),sample(2,{incident:35,transmitted:23}),
    sample(3,{incident:65,transmitted:null})
  ]};
  const saved=pinTrial(state,ray);
  state.samples[2].data[2].fill(0);
  const traces=['incidence','refraction'].map(id=>makeTrace(saved,saved.body,id));
  assert.deepEqual(plotRows(traces),[
    ['time_s','trial_14_ray_box_02_incidence_deg','trial_14_ray_box_02_refraction_deg'],
    [0,'',''],[1,0,0],[2,35,23],[3,65,'']
  ]);
});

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

const loaded={id:3,label:'Cart 03',mass:2,gravity:4,gravityX:3,gravityZ:12};
const forceRun=()=>({runId:3,lesson:'Force and mass',samples:[
  {t:0,data:{3:[1,0,1,0,1,0,1,0,0,0,0,0,null,null,null,0,-2,0]}},
  {t:1,data:{3:[5,2,25,-1,2,3,-3,4,0,2,3,-6,-4,4,0,3,0,-4]}}
]});

test('Graph quantities retain the signs of world vectors, mass, gravity and applied power',()=>{
  const state=forceRun(),body={...loaded},saved=pinTrial(state,body);
  body.mass=1; body.gravity=1;
  state.samples[1].data[3][15]=8;
  const value=metric=>makeTrace(saved,saved.body,metric).points[1].value;
  for(const [metric,expected] of Object.entries({
    ax:-4,ay:4,az:0,acceleration:Math.hypot(-4,4),
    fx:-8,fy:8,fz:0,netForce:Math.hypot(-8,8),
    appliedFx:3,appliedFy:0,appliedFz:-4,appliedForce:5,
    weight:26,potential:-50,power:-9,momentum:10,spin:7,
    jx:-8,jy:8,jz:0,impulse:Math.hypot(-8,8)
  }))assert.equal(value(metric),expected,metric);
});

test('Interval quantities leave the initial sample empty. Zero applied force and impulse are valid measurements',()=>{
  const state=forceRun();
  for(const metric of ['acceleration','ax','ay','az','netForce','fx','fy','fz']){
    const trace=makeTrace(state,loaded,metric);
    assert.equal(trace.points[0].value,null,metric);
    assert.equal(trace.min,trace.points[1].value);
    assert.equal(trace.max,trace.points[1].value);
    assert.equal(plotRows([trace])[1][1],'');
  }
  for(const metric of ['appliedFx','impulse','jx','jy','jz','power']){
    assert.equal(makeTrace(state,loaded,metric).points[0].value,0,metric);
  }
  state.samples[0].data={};
  for(const metric of ['impulse','jx','jy','jz']){
    assert.equal(makeTrace(state,loaded,metric).points[1].value,null);
  }
});

test('Custom axes export time, a shared horizontal coordinate and both quantities with units',()=>{
  const state=forceRun();
  const [x,a,f]=['y','ax','fx'].map(metric=>makeTrace(state,loaded,metric));
  assert.deepEqual(plotRows([a,f],[x,x]),[
    ['time_s','trial_3_cart_03_y_m','trial_3_cart_03_ax_m_s2','trial_3_cart_03_fx_n'],
    [0,1,'',''],[1,2,-4,-8]
  ]);
  assert.deepEqual(plotRows([f],[a]),[
    ['time_s','trial_3_cart_03_ax_m_s2','trial_3_cart_03_fx_n'],[0,'',''],[1,-4,-8]
  ]);
});

test('Two trials keep separate X coordinates and do not extrapolate at unmatched times',()=>{
  const a=run();
  const b={runId:2,samples:[sample(0,2),sample(1,-3),sample(1.5,6)]};
  const data=plotRows([a,b].map(s=>makeTrace(s,ball,'speed')),[a,b].map(s=>makeTrace(s,ball,'vx')));
  assert.deepEqual(data.slice(1),[[0,1,2,1,2],[1,-2,-3,2,3],[1.5,'',6,'',6]]);
});

test('Scrubbing a loop resolves the nearest point on either axis rather than assuming monotone X',()=>{
  const area={time:false,x:v=>100+v*20,ys:[v=>80-v*10,v=>40-v*2]};
  const rows=[[0,null,null,3,-2],[1,4,7,3,-2],[2,8,9,0,3],[3,-3,-5,3,0]];
  assert.equal(nearestSample(rows,area,159,42),1);
  assert.equal(nearestSample(rows,area,159,109),3);
  assert.equal(nearestSample(rows,area,162,22),2);
  assert.equal(nearestSample(rows.slice(0,1),area,160,80),-1);
  assert.equal(nearestSample(rows,{...area,time:true},130,110),2);
  assert.equal(nearestSample(rows,{...area,time:true},90,110),0);
});

test('Include zero shows the origin for either axis without concealing a nonzero flat force',()=>{
  for(const [min,max] of [[-100,-99],[.6,.61],[8,8],[-9.81,-9.81]]){
    const a=plotBounds([{min,max,points:[{t:1}]}],4,true);
    assert(a.lo<=0&&a.hi>=0&&a.lo<=min&&a.hi>=max);
    if(min===max)assert(a.hi-a.lo>=Math.abs(min));
  }
});
