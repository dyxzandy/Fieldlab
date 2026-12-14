import test from 'node:test';
import assert from 'node:assert/strict';
import {preset,connect,solve} from './circuit.js';
import {initialSweep,sampleCircuit,sweepAxis,sweepCSV,sweepRange} from './sweep.js';

function near(actual,expected){
  assert.ok(Math.abs(actual-expected)<1e-8,actual+' differs from '+expected)
}

test('A voltage sweep follows Ohm’s law without changing a live circuit',()=>{
  const c=preset(0),before=structuredClone(c);
  const result=sampleCircuit(c,initialSweep(c,2));
  assert.equal(result.points.length,12);
  for(const {x,y} of result.points)near(y,x/100);
  assert.deepEqual(c,before);
  const csv=sweepCSV(result);
  assert.deepEqual(csv[0],['varied_component','voltage_V','measured_component','current_A']);
  assert.equal(csv.length,13);
  assert.deepEqual(csv[6],['Battery 01',6,'Resistor 02',.06]);
});

test('Sweep defaults measure drops in series, branch current in parallel, and power in a lamp',()=>{
  for(const lesson of [1,2,3]){
    const c=preset(lesson),plan=initialSweep(c,2);
    const {points}=sampleCircuit(c,plan);
    for(const {x,y} of points){
      near(y,lesson===1?x/3:lesson===2?x/100:60*(6/(60+x))**2)
    }
  }
});

test('Rounding uses the actual inspector increments and exports actual settings',()=>{
  const c=preset(0);
  const result=sampleCircuit(c,{input:2,output:3,metric:'current',from:100,to:111,steps:6});
  assert.deepEqual(result.points.map(p=>p.x),[100,102,104,107,109,111]);
  for(const {x,y} of result.points)near(y,6/x);
  assert.equal(sweepCSV(result)[0][1],'resistance_ohm');
  const tiny=sampleCircuit(c,{input:1,output:4,metric:'voltage',from:1.1,to:1.4,steps:4});
  assert.deepEqual(tiny.points.map(p=>p.x),[1.1,1.2,1.3,1.4]);
  for(const {x,y} of tiny.points)near(y,x);
  for(const value of [1,2,500,999,1000]){
    const config=sweepRange({kind:'Resistor',value});
    assert.ok(sampleCircuit(c,{input:2,output:3,metric:'current',...config}).points)
  }
});

test('Invalid, non-finite and duplicate-producing ranges fail before plotting',()=>{
  const c=preset(0),plan=initialSweep(c,2);
  for(const patch of [{from:0},{from:1.01},{to:NaN},{from:Infinity},{to:13},{to:1},
                     {steps:1},{steps:8.3},{steps:42},{from:1.1,to:1.3,steps:4},
                     {input:3},{output:120},{metric:'other'}]){
    const result=sampleCircuit(c,{...plan,...patch});
    assert.ok(result.error);
    assert.equal(result.points,undefined)
  }
  assert.ok(initialSweep(preset(4)).error)
});

test('Open circuits preserve real zero current and undefined readings stay distinct',()=>{
  const c=preset(0),plan=initialSweep(c,2);
  c.parts[4].closed=false;
  solve(c);
  const open=sampleCircuit(c,plan);
  assert.equal(open.status,'Open circuit');
  assert.ok(open.points.every(p=>p.y===0));
  c.wires=c.wires.filter(w=>w.b!==9);
  assert.ok(sampleCircuit(c,{...plan,output:4,metric:'voltage'}).error);
  connect(c,2,3);
  assert.match(sampleCircuit(c,plan).error,/Short circuit/);
});

test('Reversing meter probes preserves negative readings and graph bounds',()=>{
  const c=preset(0);
  for(const w of c.wires)if(w.b===8||w.b===9)w.b^=1;
  const data=sampleCircuit(c,initialSweep(c,4));
  for(const {x,y} of data.points)near(y,-x);
  for(const values of [data.points.map(p=>p.y),[0,0],[6,6],[-12,-12],[.006,.0069],[-.1,.2],[1e-7,-1e-6]]){
    const {min,max,ticks}=sweepAxis(values);
    assert.ok(min<max&&ticks.length>=2);
    assert.ok(values.every(v=>v>=min-1e-10&&v<=max+1e-10));
    assert.ok(ticks.every((v,i)=>!i||ticks[i-1]<v))
  }
});
