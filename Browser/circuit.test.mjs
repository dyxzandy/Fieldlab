import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preset,add,connect,disconnect,remove,solve,names,title} from './circuit.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' ≠ '+b);
function design(...types){
  const c=preset(4);
  for(const t of types)assert.ok(add(c,t));
  return c;
}
function wire(c,...leads){
  for(const [a,b] of leads)assert.equal(connect(c,a,b),true);
}
function balanced(c){
  assert.equal(c.fault,false,c.status);
  near(c.parts.reduce((sum,p)=>sum+(p.kind==='Battery'?-1:1)*p.power,0),0);
}

test('All starters obey Ohm’s law and conserve power',()=>{
  assert.equal(names.length,5);
  assert.equal(preset(4).parts.length,0);
  for(const [i,amps,volts] of [[0,.06,6],[1,.02,2],[2,.09,6],[3,6/110,360/110]]){
    const c=preset(i),[src,r,a,v,s]=c.parts;
    assert.equal(title(src),'Battery 01');
    near(src.current,amps);near(a.current,amps);near(a.voltage,0);
    near(v.voltage,volts);near(v.current,0);
    near(r.voltage,r.current*r.value);
    balanced(c);
    s.closed=false;solve(c);
    near(src.current,0);near(s.voltage,6);near(a.current,0);
    assert.equal(s.floating,false);
    balanced(c);
  }
});
test('Changing a resistor and dimming a lamp update live readings',()=>{
  const c=preset(0);
  c.parts[1].value=200;solve(c);
  near(c.parts[2].current,.03);
  c.parts[0].value=12;solve(c);
  near(c.parts[2].current,.06);
  const d=preset(3),lamp=d.parts[5],start=lamp.power;
  d.parts[1].value=500;solve(d);
  assert.ok(lamp.power<start/10);
  near(lamp.power,60*(6/560)**2);balanced(d);
});
test('Reverse meter connections and open probes use correct sign and state',()=>{
  const c=design('Battery','Voltmeter','Ammeter','Resistor');
  wire(c,[2,5]);assert.ok(c.parts[1].floating);
  wire(c,[3,4]);near(c.parts[1].voltage,-6);near(c.parts[0].current,0);
  wire(c,[2,7],[6,8],[9,3]);near(c.parts[2].current,-.06);
  near(c.parts[1].voltage,-6);balanced(c);
});
test('Separate subnets do not share a ground through a voltmeter',()=>{
  const c=design('Battery','Resistor','Battery','Resistor','Voltmeter');
  c.parts[2].value=9;
  wire(c,[2,4],[3,5],[6,8],[7,9],[10,2],[11,6]);
  assert.ok(c.parts[4].floating);
  near(c.parts[0].current,.06);near(c.parts[2].current,.09);balanced(c);
  wire(c,[3,7]);near(c.parts[4].voltage,-3);assert.ok(!c.parts[4].floating);
});
test('Two ideal series batteries add and opposing sources may absorb power',()=>{
  const c=design('Battery','Battery','Resistor');
  c.parts[1].value=3;
  wire(c,[3,4],[5,7],[6,2]);near(c.parts[2].current,.09);balanced(c);
  disconnect(c,1);disconnect(c,0);
  wire(c,[3,5],[4,7]);near(c.parts[2].current,.03);
  near(c.parts[1].power,-.09);balanced(c);
});
test('Shorted battery, bypassed ammeter and parallel sources report faults and recover',()=>{
  const c=preset(0);
  wire(c,[2,3]);assert.equal(c.status,'Short circuit');
  assert.ok(c.fault&&c.parts.every(p=>p.current===0&&p.power===0));
  disconnect(c,c.wires.length-1);balanced(c);
  wire(c,[6,7]);assert.ok(c.fault);
  disconnect(c,c.wires.length-1);balanced(c);
  add(c,'Battery');wire(c,[2,12],[3,13]);assert.ok(c.fault);
  remove(c,6);balanced(c);
  const x=design('Battery','Ammeter');wire(x,[2,4],[3,5]);
  assert.ok(x.fault);
});
test('Bridge meter reads zero for equal ratios, then a signed voltage without drawing current',()=>{
  const c=design('Battery','Resistor','Resistor','Resistor','Resistor','Voltmeter');
  wire(c,[2,4],[4,8],[5,6],[9,10],[11,7],[7,3],[5,12],[9,13]);
  near(c.parts[5].voltage,0);near(c.parts[0].current,.06);
  c.parts[1].value=200;solve(c);
  near(c.parts[5].voltage,-1);near(c.parts[0].current,.05);balanced(c);
});
test('Remove cuts incident leads, duplicate and nonexistent terminals are rejected',()=>{
  const c=preset(0);
  assert.ok(!connect(c,2,2)&&!connect(c,10,2)&&!connect(c,2,700));
  remove(c,2);assert.equal(c.wires.length,2);assert.ok(c.parts[2].floating);
  near(c.parts[0].current,0);
  const fresh=add(c,'Rheostat');assert.equal(fresh.id,6);
  wire(c,[11,12],[13,6]);
  near(c.parts[0].current,.12);balanced(c);
});
test('Automatic placement respects all footprints and terminates on a full board',()=>{
  const c=preset(4);
  for(let i=0;i<35&&add(c,'Resistor');i++);
  assert.ok(c.parts.length>=10&&c.parts.length<35);
  const half=p=>p.yaw%180?[.075,.135]:[.135,.075];
  for(const a of c.parts){
    const [x,z]=half(a);
    assert.ok(Math.abs(a.x)+x<.8&&Math.abs(a.z)+z<.43);
    for(const b of c.parts)if(b!==a){
      const [w,h]=half(b);
      assert.ok(Math.abs(b.x-a.x)>=w+x||Math.abs(b.z-a.z)>=h+z);
    }
  }
});
