import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mechanics, mechanicsOrder, circuits, circuitsOrder, environment} from './lessons.js';
import {preset, tick} from './model.js';
import {preset as circuit} from './circuit.js';

function trial(id, frames=240) {
  const parts = preset(id), settings = environment(id);
  for (let i=0; i<frames; i++) tick(parts, 1/240, settings);
  return parts;
}
function near(value, expected, tolerance=1e-5) {
  assert.ok(Math.abs(value-expected)<tolerance, value+' should be near '+expected);
}

test('Each menu contains only the ordered labs, with separate empty workspaces',()=>{
  assert.deepEqual(mechanicsOrder.map(i=>mechanics[i][0]),[
    'Free fall','Projectile motion','Newton’s second law','Kinetic friction',
    'Energy on a ramp','Impulse and momentum','1D collisions','2D collisions',
    'Torque balance','Rolling motion','Spring oscillations','Simple pendulum'
  ]);
  assert.deepEqual(circuitsOrder.map(i=>circuits[i][0]),[
    'Ohm’s law','Electric power','Series circuits','Parallel circuits',
    'RC charging','RL circuit','LED circuit','Temperature sensor','Light sensor','Fuse protection'
  ]);
  assert.equal(preset(4).length,0);
  assert.equal(circuit(4).parts.length,0);
  for (const i of mechanicsOrder) assert.ok(preset(i).length>0);
  for (const i of circuitsOrder) assert.ok(circuit(i).wires.length>0);
  for (const i of [0,5,6,9,10,12]) {
    assert.ok(!mechanicsOrder.includes(i));
    assert.ok(preset(i).length>0);
  }
});

test('Free fall and projectile comparisons have simultaneous first landings',()=>{
  for (const i of [13,14]) {
    const [a,b,apparatus]=trial(i,78);
    near(a.y,b.y);
    near(a.vy,-9.81*78/240);
    near(b.vy,a.vy);
    if (i===13) assert.notEqual(a.mass,b.mass);
    else {
      near(a.x-b.x,2*78/240);
      near(apparatus.gateTime,.3,.005);
    }
    const [left,right]=trial(i,81);
    assert.ok(left.vy>0&&right.vy>0);
  }
});

test('The same force accelerates the unloaded cart twice as fast',()=>{
  const [a,b]=trial(3);
  near(a.vx,1.6,.01);
  near(b.vx,.8,.01);
});

test('Gates in the ramp and rolling setups record both lanes',()=>{
  const [cart,,gate]=trial(15);
  assert.ok(cart.x>gate.x && gate.gateSpeed>1 && gate.gateTime>0);
  const [wheel,ball,,,a,b]=trial(11);
  assert.ok(wheel.x>a.x && ball.x>b.x);
  assert.ok(a.gateTime>0 && b.gateTime>0);
  assert.ok(a.gateSpeed>0 && b.gateSpeed>0);
});

test('The impulse between the two gates equals the change in momentum',()=>{
  const [cart,first,second]=trial(17,252);
  assert.ok(first.gateTime>0&&second.gateTime>first.gateTime);
  near(cart.force*(second.gateTime-first.gateTime),
       cart.mass*(second.gateSpeed-first.gateSpeed),.005);
});

test('The offset puck collision transfers momentum along both axes',()=>{
  const [a,b]=trial(18);
  assert.ok(a.vz*b.vz<0&&b.vx>0);
  near(a.mass*a.vx+b.mass*b.vx,a.mass*a.speed,.001);
  near(a.mass*a.vz+b.mass*b.vz,0,.001);
});

test('The beam starts balanced with unequal loads on opposite sides',()=>{
  const [beam,,a,b]=trial(16);
  assert.notEqual(a.mass,b.mass);
  near(a.mass*(a.x-beam.x)+b.mass*(b.x-beam.x),0,.001);
  near(beam.wz,0,.01);
});
