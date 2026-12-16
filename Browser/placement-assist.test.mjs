import test from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,preset,attach} from './model.js';
import {WORLD_LIMIT} from './catalog.js';
import {alignPlacement,clearPlacement} from './placement-assist.js';
import {labs} from './investigations.js';
import {allTools,toolPlan} from './tools.js';
import {waterSpec} from './water.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);
const clear=parts=>assert.ok(!parts.some(p=>p.overlap||p.crowded||p.buried));

test('Snaps to a centre line and a rotated, resized edge while leaving the design untouched',()=>{
  const base={...make('Block',1,.25,.121),yaw:90,width:.145,scale:1.2};
  const cart=make('Cart',2);
  const parts=layout([base,cart]),before=structuredClone(parts);
  const edge=base.x+base.width*base.scale/2,x=edge+cart.length/2;
  const point={x:x-.008,z:.127,tolerance:.012};
  const snap=alignPlacement(parts,2,point);
  near(snap.x,x);near(snap.z,base.z);
  near(snap.guides.x,edge);near(snap.guides.z,base.z);
  for(const tolerance of [0,.002]){
    const free=alignPlacement(parts,2,{...point,tolerance});
    near(free.x,point.x);near(free.z,point.z);assert.deepEqual(free.guides,{})
  }
  assert.deepEqual(parts,before)
});

test('Group drag snaps the outer face, ignoring the group itself and distant equipment',()=>{
  const group=layout([make('Block',1,.1,.5),make('Block',2,.25,.5),
    make('Block',3,.605,.6),make('Block',4,.352,25)]);
  const fixed=alignPlacement(group,1,{x:.346,z:.501,ids:[1,2]});
  near(fixed.x,.35);near(fixed.guides.x,.5525);
  near(fixed.z,.505);near(fixed.guides.z,.5525);
  const noPull=alignPlacement(group,1,{x:.251,z:.501,ids:[1,2]});
  near(noPull.x,.251)
});

test('Horizontal correction takes the shortest clear axis, and vertical gestures remain vertical',()=>{
  const block=make('Block',1),other=make('Block',2,.09);
  const parts=layout([block,other]);
  const fix=clearPlacement(parts,2);
  assert.ok(fix.moved);near(fix.dx,.015);near(fix.dz,0);near(fix.dy,0);
  near(other.x,.105);near(block.x,0);clear(parts);
  other.x=0;other.lift=.069;layout(parts);
  const up=alignPlacement(parts,2,{lift:.086});
  near(up.lift,.09);near(up.guides.y,.09);
  const lift=clearPlacement(parts,[2],{lift:true});
  near(lift.dy,.021);near(lift.dx,0);near(lift.dz,0);clear(parts)
});

test('Correction follows the normal of a rotated wall and the radius of a round body',()=>{
  const a={...make('Wall',1),yaw:45},b={...make('Wall',2),yaw:45};
  const parts=layout([a,b]),fix=clearPlacement(parts,[2]);
  near(Math.hypot(fix.dx,fix.dz),.04);near(fix.dx,fix.dz);near(b.yaw,45);clear(parts);
  const marbles=layout([make('Ball',1),make('Ball',2,.058,.058)]);
  const radial=clearPlacement(marbles,[2]);
  near(radial.dx,radial.dz);near(Math.hypot(marbles[1].x,marbles[1].z),.1);clear(marbles)
});

test('Shifts a whole linked build without splitting a load or moving the original obstruction',()=>{
  const cart=make('Cart',1),load=make('Mass',2),block=make('Block',3,.3);
  const parts=layout([cart,load,block,make('Block',4,.37)]);
  parts.push(attach(parts,'Spring',5,1,3));
  const length=parts[4].length;
  const fix=clearPlacement(parts,new Set([1,3,5]));
  assert.ok(fix.moved);near(block.x-cart.x,.3);near(parts[3].x,.37);
  near(load.x,cart.x);near(cart.payload,load.mass);assert.equal(load.mount,1);
  near(parts[4].length,length);clear(parts)
});

test('Riders stay on their ramp and failed translations leave input data intact',()=>{
  const [cart,ramp]=preset(15);
  const obstacle=make('Wall',3,ramp.x,.125);
  const pieces=layout([cart,ramp,obstacle]);
  const oldX=cart.x-ramp.x,oldZ=cart.z-ramp.z;
  assert.ok(clearPlacement(pieces,[2]).moved);clear(pieces);
  near(cart.x-ramp.x,oldX);near(cart.z-ramp.z,oldZ);assert.equal(cart.support,ramp.id);
  const internal=layout([make('Block',1),make('Block',2)]),before=structuredClone(internal);
  assert.ok(clearPlacement(internal,[1,2]).blocked);assert.deepEqual(internal,before)
});

test('Tries a different exit at a world boundary or around neighbouring equipment',()=>{
  const parts=layout([make('Block',1,WORLD_LIMIT-.1),make('Block',2,WORLD_LIMIT-.005),
    make('Block',3,WORLD_LIMIT-.005,.095)]);
  const fix=clearPlacement(parts,2);assert.ok(fix.moved);
  near(fix.dx,0);near(fix.dz,-.095);clear(parts)
});

test('A post can deflect a placement into the gate opening, while hollow interiors stay available',()=>{
  const parts=layout([make('Gate',1),make('Ball',2,0,.112)]);
  const fix=clearPlacement(parts,2);
  assert.ok(fix.dz<0);near(fix.dx,0);near(parts[1].z,.07);clear(parts);
  for(const kind of ['Gate','GraduatedBeaker','RippleTank','Platform']){
    const fixture=make(kind,1);if(kind==='Platform')fixture.height=.24;
    const assembly=layout([fixture,{...make('Marble',2),free:true,lift:.031}]);
    const before=structuredClone(assembly);
    assert.equal(clearPlacement(assembly,2).moved,false,kind);
    assert.deepEqual(assembly,before)
  }
});

test('Pinned instruments clear each other but assembled sensors keep their legitimate openings',()=>{
  for(const {kind} of allTools){
    const parts=layout([make(kind,1),make(kind,2)]);
    assert.ok(clearPlacement(parts,2).moved,kind);
    parts[1].locked=false;layout(parts);clear(parts)
  }
  for(const {id} of labs){
    const parts=layout(toolPlan([],{id,center:{x:0,z:0}},make));
    for(const p of parts)assert.ok(!clearPlacement(parts,p.id).moved,id+' '+p.kind)
  }
});

test('An ordinary drag seats a submerged object. An explicit water drop starts above the rim.',()=>{
  for(const kind of ['GraduatedBeaker','HotBeaker','CoolBeaker','RippleTank']){
    const vessel={...make(kind,1),length:.23,width:.24,height:.153,yaw:32};
    const marble=make('Marble',2),parts=layout([vessel,marble]);
    const spec=waterSpec(vessel);
    assert.ok(clearPlacement(parts,2).moved);near(marble.y,spec.bottom);clear(parts);
    marble.lift=.6;layout(parts);assert.ok(!clearPlacement(parts,2).moved);near(marble.y,.6);
    marble.lift=0;layout(parts);
    assert.ok(clearPlacement(parts,2,{drop:true}).waterDrop);
    near(marble.y,spec.rim+.12);clear(parts)
  }
});

test('Splash trials preserve off-centre drops and avoid putting two balls in the same place',()=>{
  const tank=make('RippleTank',1),ball=make('Ball',2,.208,.005);
  const parts=layout([tank,ball]);
  const position=alignPlacement(parts,2,{x:ball.x,z:ball.z,drop:true});
  near(position.x,.208);near(position.z,.005);
  assert.ok(clearPlacement(parts,[2],{drop:true}).waterDrop);
  near(ball.x,.208);near(ball.z,.005);
  const copy=make('Ball',3,ball.x,ball.z);parts.push(copy);layout(parts);
  assert.ok(clearPlacement(parts,[3],{drop:true}).waterDrop);
  assert.ok(copy.lift>ball.lift);clear(parts);
  const nearWall=make('Ball',4,0,.14);parts.push(nearWall);layout(parts);
  assert.ok(clearPlacement(parts,4,{drop:true}).waterDrop);
  near(nearWall.z,0);clear(parts)
});

test('Scales support standalone loads and shelf-dropped sensors put their tips in water',()=>{
  const pan={...make('LabBalance',1,.1,.3),scale:1.5,yaw:90};
  const weight=make('Mass',2,.1,.3),parts=layout([pan,weight]);
  const aimed=alignPlacement(parts,2,{x:.082,z:.304});
  near(aimed.x,.1-.013*1.5);near(aimed.z,.3);
  assert.ok(clearPlacement(parts,2).balance);near(weight.y,.075);clear(parts);
  for(const kind of ['ThermalProbe','GasThermometer']){
    const vessel=make('HotBeaker',1),probe={...make(kind,2),lift:.133};
    const setup=layout([vessel,probe]);
    assert.ok(clearPlacement(setup,2,{drop:true}).probe);
    const water=waterSpec(vessel);
    assert.ok(probe.y>water.bottom&&probe.y+.004<water.level);clear(setup)
  }
});

test('A packed row of repeated placements finds a nearby slot without crossing empty space',()=>{
  const parts=[make('Block',1,54,1)];
  for(let i=2;i<=43;i++){
    parts.push(make('Block',i,0,1));layout(parts);
    const fix=clearPlacement(parts,i);
    assert.ok(!fix.blocked);assert.ok(Math.hypot(fix.dx,fix.dz)<.6);clear(parts)
  }
});

test('A corner tilted into the floor lifts by just enough to clear it',()=>{
  const box={...make('Block',1),free:true,roll:45};
  const parts=layout([box]);assert.ok(box.buried);
  const fix=clearPlacement(parts,1);
  near(fix.dy,box.width/2*Math.sin(Math.PI/4));
  near(box.x,0);near(box.z,0);clear(parts)
});
