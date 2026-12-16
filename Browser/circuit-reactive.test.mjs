import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preset,add,connect,solve,transient} from './circuit.js';

const near=(actual,expected,eps=1e-8)=>assert.ok(Math.abs(actual-expected)<eps,actual+' vs '+expected);
function series(...kinds){
  const c=preset(4);
  for(const kind of ['Battery',...kinds])assert.ok(add(c,kind));
  for(let j=0;j<kinds.length;j++)assert.ok(connect(c,j===0?2:2*j+3,2*j+4));
  assert.ok(connect(c,kinds.length*2+3,3));
  return c;
}
const power=parts=>parts.reduce((sum,p)=>sum+(p.kind==='Battery'?-p.power:p.power),0);

test('DC operating point charges a capacitor and short-circuits a coil, with SI storage units',()=>{
  const c=preset(5),l=preset(6);
  near(c.parts[5].voltage,6);near(c.parts[5].charge,.006);near(c.parts[5].energy,.018);
  near(c.parts[0].current,0);near(c.parts[3].voltage,6);
  near(l.parts[5].current,.6);near(l.parts[5].energy,.18);near(l.parts[5].voltage,0);
  near(l.parts[2].current,.6);
  const isolated=preset(4);
  assert.equal(add(isolated,'Capacitor').floating,true);
});

test('RC and RL charge and decay follow exponential curves at each sample, including both endpoints',()=>{
  for(const [i,tau] of [[5,1],[6,.1]])for(const discharge of [false,true]){
    const c=preset(i),original=structuredClone(c);
    const {samples,error}=transient(c,5*tau,201,discharge?'switch:5,7':'zero');
    assert.equal(error,undefined);assert.equal(samples.length,201);
    assert.deepEqual(c,original);
    near(samples[0].t,0);near(samples.at(-1).t,5*tau);
    for(const {t,parts} of samples){
      const exponent=Math.exp(-t/tau),growth=discharge?exponent:1-exponent;
      const p=parts[5];
      near(power(parts),0,1e-8);
      near(parts[3].voltage,p.voltage);near(parts[2].current,p.current);
      if(i===5){
        near(p.voltage,6*growth,3e-6);
        near(p.current,(discharge?-1:1)*.006*exponent,3e-9);
        near(p.charge,.001*p.voltage);near(p.energy,.0005*p.voltage**2);
      }else{
        near(p.current,.6*growth,3e-7);
        near(p.voltage,(discharge?-1:1)*6*exponent,3e-6);
        near(p.energy,.5*p.current**2)
      }
    }
  }
});

test('Parallel capacitors sum and series inductors add without false ideal loops in time-domain runs',()=>{
  const c=series('Resistor','Capacitor');add(c,'Capacitor');
  connect(c,8,6);connect(c,9,7);
  const cap=transient(c,.2,101).samples.at(-1).parts;
  near(cap[2].voltage,6*(1-Math.exp(-1)),2e-6);near(cap[2].current,cap[3].current);
  const l=series('Resistor','Inductor','Inductor');
  const coil=transient(l,.01,101).samples.at(-1).parts;
  near(coil[2].current,.06*(1-Math.exp(-1)),2e-8);near(coil[2].voltage,coil[3].voltage);
});

test('Unphysical storage jumps and invalid transient controls yield errors and no samples',()=>{
  for(const result of [transient(series('Capacitor'),1,31),transient(preset(6),1,31,'switch:5'),
      transient(preset(5),-1,10),transient(preset(6),1,2.5),transient(preset(6),1,5002),
      transient(preset(5),1,11,'switch:7,71')]){
    assert.ok(result.error);assert.deepEqual(result.samples,[])
  }
  const isolated=transient(preset(5),10,51,'switch:5');
  near(isolated.samples.at(-1).parts[5].voltage,6);
});

test('Diode and LED thresholds and reverse bias follow the red-to-black terminal convention',()=>{
  const c=series('Resistor','Diode','LED');
  near(c.parts[0].current,(6-.7-2)/(100+1+10));
  near(power(c.parts),0);
  const p=preset(7);
  near(p.parts[0].current,4/340);near(p.parts[5].voltage,2+40/340);
  p.parts[0].value=1;solve(p);near(p.parts[5].current,0);
  p.parts[0].value=6;
  for(const w of p.wires)for(const k of ['a','b'])if(w[k]===2||w[k]===3)w[k]^=1;
  solve(p);near(p.parts[5].voltage,-6);near(p.parts[5].current,0);near(power(p.parts),0)
});

test('Temperature and light alter divider readings, including a thermistor at 0 °C',()=>{
  for(const [i,low,high] of [[8,0,75],[9,10,1000]]){
    const c=preset(i),s=c.parts[5];
    near(s.resistance,1000);near(s.voltage,c.parts[0].value/2);
    s.value=low;solve(c);assert.equal(c.fault,false);
    assert.ok(s.resistance>1000);assert.ok(s.voltage>c.parts[0].value/2);
    s.value=high;solve(c);assert.ok(s.resistance<1000);assert.ok(s.voltage<c.parts[0].value/2);
    near(s.current*s.resistance,s.voltage);near(power(c.parts),0)
  }
});

test('A fuse opens at overload, protects a direct short and can be replaced at a higher rating',()=>{
  const c=preset(10),f=c.parts[5];
  assert.equal(c.status,'Fuse tripped');assert.ok(f.tripped);near(f.voltage,6);near(f.current,0);
  f.value=120;solve(c);assert.equal(f.tripped,false);near(f.current,.12);near(f.voltage,0);
  const direct=series('Fuse');assert.ok(direct.parts[1].tripped);assert.equal(direct.fault,false);
  assert.ok(series('Inductor').fault)
});

test('An inrush can trip a fuse even when the DC load is zero and stays latched during the trial',()=>{
  const c=series('Resistor','Fuse','Capacitor');
  c.parts[2].value=20;solve(c);assert.ok(!c.parts[2].tripped);
  const t=transient(c,1,51);
  for(const {parts} of t.samples){assert.ok(parts[2].tripped);near(parts[3].charge,0)}
  assert.equal(t.samples.length,51);assert.ok(!c.parts[2].tripped);
});

test('An RC time constant ten times shorter than the sample interval cannot cause apparent overshoot',()=>{
  const c=preset(5);c.parts[5].value=1;c.parts[1].value=1;
  const {samples}=transient(c,.01,1001);
  near(samples[1].parts[5].voltage,6*(1-Math.exp(-10)),1e-5);
  for(const sample of samples)assert.ok(sample.parts[5].voltage<6.000001)
});
