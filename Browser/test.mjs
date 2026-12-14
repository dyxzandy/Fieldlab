import assert from 'node:assert/strict';
import {test} from 'node:test';
import {make,layout,tick,preset,attach,center,normalize,moving,link,stretch} from './model.js';

const settings={gravity:9.81,gravityX:0,gravityZ:0,rails:false,friction:.18,bounce:.35};
const dt=1/240;
const run=(parts,seconds,changes={})=>{
  const env={...settings,...changes};
  for(let i=0;i<Math.round(seconds/dt);i++)if(!tick(parts,dt,env))break;
  return parts;
};
function close(actual,expected,tolerance=1e-7){
  assert.ok(Math.abs(actual-expected)<tolerance,actual+' ≠ '+expected+' ± '+tolerance);
}
const catalog='Cart Block Mass Ramp Mat Ball Marble Cylinder Puck Domino Plank Crate Wheel Cone Hoop Beam Platform Wall Bumper Post Steps Wedge Trampoline Conveyor Ice Sand Anchor Spring Rope Rod Hinge Gate'.split(' ');
const usable=parts=>parts.every(p=>!p.overlap&&!p.crowded);

test('All 32 pieces and 13 starters are usable, including blank table',()=>{
  const all=catalog.map((k,i)=>make(k,i+1));
  assert.equal(all.filter(moving).length,14);
  assert.equal(all.filter(link).length,4);
  assert.equal(all.filter(stretch).length,11);
  for(let n=0;n<=12;n++){
    const design=preset(n);
    assert.ok(usable(design));
    assert.ok(!design.some(p=>p.beyondRails||p.buried));
    assert.equal(design.length===0,n===4);
    for(const item of all.filter(p=>!link(p))){
      const pieces=structuredClone(design);
      pieces.push(make(item.kind,pieces.length+1,0,.235));
      layout(pieces,pieces.length);
      assert.ok(usable(pieces),n+' + '+item.kind);
      assert.ok(usable(layout(pieces)));
    }
  }
});

test('Each solid builds a collider or sensor, and designs remain serializable',()=>{
  for(const kind of catalog){
    const part=make(kind,1);
    if(link(part))continue;
    const p=layout([part]);
    run(p,.05);
    assert.ok(Number.isFinite(part.y)&&Number.isFinite(part.velocity));
    JSON.stringify(p);
  }
  const old=normalize([{id:1,kind:'Block',x:.25,z:-.1,mass:.8}])[0];
  assert.equal(old.mass,.8);
  assert.equal(old.scale,1);
  assert.equal(old.gravityScale,1);
  assert.equal(old.free,false);
});

test('Independent trials of a ramp run agree and transfer momentum to the block',()=>{
  const saved=preset(0), trial=run(structuredClone(saved),1.3);
  const again=run(layout(structuredClone(saved)),1.3);
  assert.ok(trial[3].distance>.1);
  assert.ok(trial[0].distance>1);
  close(trial[0].x,again[0].x,1e-5);
  assert.equal(saved[0].x,-.595);
});

test('Coulomb stopping distances agree with v²/(2μg) to within 4 mm',()=>{
  const [a,b,ma,mb]=run(preset(1),1.3);
  for(const [p,r] of [[a,ma],[b,mb]]){
    close(p.distance,p.speed**2/(2*r.mu*9.81),.004);
    close(p.velocity,0,.002);
  }
});

test('Static friction and sliding acceleration on an incline',()=>{
  const r=make('Ramp',1),b=make('Block',2,-.17);
  r.mu=.35;
  run(layout([r,b]),.2);
  assert.ok(b.distance<.001&&b.velocity<.001);
  r.mu=.15;
  run(layout([r,b]),.2);
  const theta=r.angle*Math.PI/180;
  close(b.velocity,.2*9.81*(Math.sin(theta)-r.mu*Math.cos(theta)),.005);
});

test('Unequal-mass collision conserves momentum and models restitution',()=>{
  const a=make('Ball',1,-.2),b=make('Ball',2,.2);
  a.speed=1;b.speed=-.4;b.mass=.5;
  a.bounce=b.bounce=.6;
  const initial=a.mass*a.speed+b.mass*b.speed;
  run(layout([a,b]),.4,{gravity:0,friction:0});
  close(a.vx*a.mass+b.vx*b.mass,initial,.0001);
  close(b.vx-a.vx,.6*(a.speed-b.speed),.003);
});

test('Equal forces on two carts give the predicted unloaded and loaded accelerations',()=>{
  const [a,b,m]=run(preset(3),1);
  close(a.velocity,.8/.5-.18*.12*9.81,.005);
  close(b.velocity,.8-.18*.12*9.81,.005);
  close(m.y,b.y+b.height,.001);
  close(m.distance,b.distance);
  assert.equal(m.mount,b.id);
});

test('Rotating a support carries the loaded cart and the weight detaches on drag',()=>{
  const a=preset(0),[c,r,,,m]=a;
  m.x=c.x;m.z=c.z;
  layout(a,m.id);
  assert.equal(m.mount,c.id);
  const y=c.y;
  r.yaw=90;
  layout(a,r.id);
  close(c.x,r.x);close(c.z,r.z+.17);close(c.y,y);
  close(c.pitch,-18);
  assert.ok(m.z<c.z);
  m.x=.4;m.z=-.2;
  layout(a,m.id);
  assert.equal(m.mount,0);
  close(c.payload,0);
});

test('Full 3D pose, launch vectors, velocity and angular DOF',()=>{
  const c={...make('Crate',1),free:true,lift:.55,yaw:90,speed:1,upSpeed:.5,sideSpeed:.25,
    spinX:90,spinY:45,spinZ:60,gravityScale:.5};
  const a=layout([c]);
  tick(a,0,settings);
  close(c.vx,.25);close(c.vy,.5);close(c.vz,-1);
  close(c.wx,Math.PI/3);close(c.wy,Math.PI/4);close(c.wz,-Math.PI/2);
  run(a,.1);
  close(c.vy,.5-.5*9.81*.1);
  close(Math.hypot(...c.quat),1);
  assert.ok(Math.abs(c.quat[0])>.01&&Math.abs(c.quat[2])>.01);
});

test('Axis locks, fixed bodies, local force and global gravity vector',()=>{
  const a={...make('Block',1),lift:.6,locks:2|32,spinZ:180,sideForce:.8};
  const b={...make('Ball',2,-.4),lift:.6,locked:true,speed:2};
  run(layout([a,b]),.2,{gravityX:2,gravityZ:-.5});
  close(a.vx,.4);close(a.vy,0);close(a.vz,.3);close(a.wz,0);
  close(b.y,.6);close(b.x,-.4);close(b.velocity,0);
});

test('Manual stack and suspended hoop permit touching without interpenetration',()=>{
  const lower=make('Block',1),higher={...make('Crate',2),free:true,lift:lower.height};
  assert.ok(usable(layout([lower,higher])));
  higher.lift-=.02;
  assert.ok(!usable(layout([lower,higher])));
  const hoop=make('Hoop',1),ball={...make('Ball',2),free:true,lift:(hoop.height-.1)/2};
  assert.ok(usable(layout([hoop,ball])));
});

test('Domino wave and gated chain reach their last tile',()=>{
  const line=run(preset(5),2),chain=run(preset(12),2);
  assert.ok(line.every(p=>Math.abs(p.quat[2])>.4));
  assert.ok(Math.abs(chain.at(-1).quat[2])>.4);
  assert.equal(chain[2].gateCount,1);
  assert.ok(chain[2].gateTime>0&&chain[2].gateSpeed>.5);
});

test('Bounce heights depend on the square of the coefficient of restitution',()=>{
  const a=preset(6),peaks=[0,0,0];
  for(let i=0;i<185;i++){
    tick(a,dt,settings);
    if(i>=79)a.forEach((p,j)=>peaks[j]=Math.max(peaks[j],p.y));
  }
  a.forEach((p,j)=>close(peaks[j],p.lift*p.bounce**2,.015));
});

test('A spring oscillates on ice around its rest length, with decaying amplitude',()=>{
  const a=preset(7),[b]=a;
  run(a,.5);
  assert.ok(b.x<-.3&&b.vx>0);
  run(a,.5);
  assert.ok(b.x>0&&b.x<.2);
});

test('A pendulum swings freely at constant radius within a millimetre',()=>{
  const a=preset(8),[b,p,rod]=a;
  let minX=1;
  for(let i=0;i<360;i++){
    tick(a,dt,settings);
    close(center(b).distanceTo(center(p)),rod.length,.001);
    minX=Math.min(minX,b.x);
  }
  assert.ok(minX<-.3);
});

test('Rope is slack at first and develops tension, invalid links are rejected',()=>{
  const a=layout([{...make('Ball',1),lift:.36},{...make('Anchor',2),lift:.56}]);
  a.push({...attach(a,'Rope',3,1,2),length:.35});
  assert.equal(attach(a,'Rope',4,2,1),null);
  assert.equal(attach(a,'Rod',4,1,1),null);
  assert.equal(attach(a,'Rod',4,1,3),null);
  run(a,.05);close(a[0].vy,-.05*9.81,.0001);
  run(a,.5);close(center(a[0]).distanceTo(center(a[1])),.35,.001);
});

test('Hinge holds the seesaw pivot while the beam rotates and lifts the block',()=>{
  const a=preset(9),c=center(a[0]);
  run(a,.25);
  assert.ok(center(a[0]).distanceTo(c)<.001);
  assert.ok(Math.abs(a[0].wz)>1&&a[3].cy>.35);
});

test('Conveyor transfers belt speed, photogate timestamps a single crossing',()=>{
  const [,belt,gate]=run(preset(10),1.5);
  assert.equal(gate.gateCount,1);
  close(gate.gateTime,1.22,.03);
  close(gate.gateSpeed,belt.speed,.005);
  close(belt.beltTravel,1.5*belt.speed);
});

test('Rolling sphere and wheel develop distinct angular velocities',()=>{
  const [wheel,ball]=run(preset(11),.5);
  assert.ok(wheel.wz<-8&&ball.wz<-15);
  assert.ok(ball.vx>wheel.vx);
  close(Math.abs(ball.wz)*ball.height/2,ball.velocity,.005);
});

test('An object travels beyond 12 m on an infinite floor and crosses a distant photogate',()=>{
  const p={...make('Block',1,.7,8),speed:4,scale:.25};
  const gate=make('Gate',2,13.1,8);
  run(layout([p,gate]),4,{friction:0});
  close(p.x,16.7,.0001);close(p.y,0,.0001);close(p.z,8,.0001);
  assert.equal(p.outOfBounds,false);
  assert.equal(gate.gateCount,1);
  close(gate.gateTime,3.1,.0001);
});

test('Remote ramps still carry loads, support seating, and launch carts',()=>{
  const parts=preset(0),[cart,ramp,,,mass]=parts;
  mass.x=cart.x;mass.z=cart.z;layout(parts,mass.id);
  ramp.x=4123.5;ramp.z=-7412.25;
  layout(parts,ramp.id);
  assert.equal(cart.support,ramp.id);assert.equal(mass.mount,cart.id);
  close(cart.x,ramp.x-.17);close(cart.z,ramp.z);
  close(mass.z,ramp.z);
  run(parts,.3);
  assert.ok(cart.distance>.05&&!cart.outOfBounds);
  close(mass.distance,cart.distance);
});

test('Resizing and tilting a remote ramp carries a cart and its mounted weight',()=>{
  const ramp=make('Ramp',1,4.2,6.5),cart=make('Cart',2,4.05,6.5),mass=make('Mass',3,4.05,6.5);
  const parts=layout([ramp,cart,mass]);
  ramp.scale=2;ramp.tilt=7;ramp.yaw=90;layout(parts,1);
  assert.equal(cart.support,1);assert.equal(mass.mount,2);
  close(cart.x,4.2);close(cart.z,6.8);
  close(cart.pitch,-11);close(mass.pitch,-11);
});

test('Finite rails can still confine a trial, and escaped bodies fall',()=>{
  const p={...make('Ball',1,.7),speed:2};
  const outside=make('Ball',2,1.5,2);
  const a=run(layout([p,outside]),2,{rails:true});
  assert.ok(p.x<.76&&p.x>-.76&&p.y>-.01);
  assert.equal(outside.outOfBounds,true);
  assert.ok(outside.cy<-3);
  assert.equal(tick(a,dt,settings),false);
});

test('Distant blocks obey friction and cannot be buried under the infinite floor',()=>{
  const p={...make('Block',1,-8100.25,8300.67),speed:2,scale:3};
  run(layout([p]),1.5);
  close(p.distance,p.speed**2/(2*settings.friction*settings.gravity),.008);
  close(p.velocity,0,.002);
  p.free=true;p.tilt=45;layout([p]);assert.ok(p.buried);
});


test('Free placement flags closed edges and a submerged body, and speed accounts for axis locks',()=>{
  const block=make('Block',1);
  Object.assign(block,{free:true,x:.78,lift:.25,speed:3,upSpeed:4,locks:1});
  layout([block]);
  assert.ok(block.beyondRails);
  close(block.startSpeed,4);
  block.x=0;block.tilt=45;block.lift=0;
  layout([block]);
  assert.ok(!block.beyondRails);
  assert.ok(block.buried);
  block.lift=.15;block.locked=true;
  layout([block]);
  assert.ok(!block.buried);
  close(block.startSpeed,0);
});
