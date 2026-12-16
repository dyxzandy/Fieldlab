import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {make,layout,tick} from './model.js';
import {waterSpec} from './water.js';
import {buildWater} from './water-view.js';
import {environment} from './lessons.js';

const settings=environment(4);
const near=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
const hot=()=>({...make('HotBeaker',1,.18),tilt:75,lift:.30});
const run=(parts,env=settings)=>{
  layout(parts);tick(parts,0,env);
  return n=>{for(let i=0;i<n;i++)tick(parts,1/240,env)}
};
const mass=w=>w.volume*w.density;
const heat=w=>mass(w)*w.temperature;

test('A tilted beaker pours into an unrelated colder one with flight time and mass-weighted heating',()=>{
  for(const reverse of [false,true]){
    const a=hot(),b=make('CoolBeaker',2);
    const start=waterSpec(a),cold=waterSpec(b);
    const advance=run(reverse?[b,a]:[a,b]);
    near(a.water.spilled*1e6,459.87589,.001);
    near(b.water.temperature,18);
    advance(35);near(b.water.received,0);
    near(a.water.pours.reduce((sum,p)=>sum+p.volume,0),a.water.spilled);
    advance(15);
    assert.ok(b.water.received>0&&b.water.received<a.water.spilled);
    assert.ok(b.water.events.some(e=>e.type==='pour'&&e.speed>1));
    advance(30);
    near(b.water.temperature,32.42034,.0001);
    near(b.water.received,a.water.spilled,1e-12);
    near(a.water.volume+b.water.volume,start.volume+cold.volume,1e-12);
    near(mass(a.water)+mass(b.water),mass(start)+mass(cold));
    near(heat(a.water)+heat(b.water),heat(start)+heat(cold));
    assert.equal(a.water.pours.length,0);
    assert.equal(b.params.coldTemp,18);
    layout([a,b]);assert.equal(b.water,undefined)
  }
});

test('A missed opening and a solid plate above the receiving cup both prevent transfer',()=>{
  const lid={...make('Block',3),lift:.194,height:.03,locked:true,free:true};
  for(const blocked of [true,false]){
    const a=hot(),b=make('CoolBeaker',2,blocked?0:-.14);
    const advance=run(blocked?[a,b,lid]:[a,b]);
    advance(100);
    assert.ok(a.water.spilled>0);
    near(b.water.received,0);near(b.water.temperature,18);
    assert.equal(a.water.pours.length,0)
  }
});

test('Empty beakers and trays fill, full ones overflow, and the water budget closes',()=>{
  for(const kind of ['GraduatedBeaker','RippleTank'])for(const waterFill of [0,98]){
    const a=hot(),b={...make(kind,2),waterFill};
    const start=waterSpec(b).volume;
    run([a,b])(150);
    near(b.water.received,a.water.spilled);
    assert.ok(b.water.received>0);
    near(b.water.volume+b.water.spilled,start+a.water.spilled);
    if(!waterFill){
      near(b.water.temperature,78);near(b.water.spilled,0);
      near(b.water.level,b.water.bottom+b.water.received/b.water.area)
    }else{
      assert.ok(b.water.spilled>0);near(b.water.level,b.water.rim)
    }
  }
});

test('The pour follows all components of gravity and a zero-gravity tilt has no low lip',()=>{
  const a=hot(),env={...settings,gravity:9.4,gravityX:1.1,gravityZ:-.55};
  const advance=run([a],env),parcel=a.water.pours[0];
  const initial=parcel.position.clone(),v=parcel.velocity.clone();
  advance(12);
  for(const [axis,g] of [['x',env.gravityX],['y',-env.gravity],['z',env.gravityZ]]){
    near(parcel.position[axis],initial[axis]+v[axis]*.05+.5*g*.05**2)
  }
  const b=hot();run([b],{...settings,gravity:0})(12);
  near(b.water.spilled,0);near(b.water.level,waterSpec(b).level)
});

test('A visible stream uses the transfer parcels, follows pause and clears after impact',()=>{
  const a=hot(),b=make('CoolBeaker',2),art=new Group();
  buildWater(art,waterSpec(a),'#369dda');
  const advance=run([a,b]);
  const stream=()=>art.children[0].children.filter(m=>m.name==='Pour stream'&&m.visible);
  const update=art.userData.water;
  update(a.water);assert.equal(stream().length,0);
  advance(27);update(a.water);
  assert.ok(stream().length>2);
  assert.equal(update(a.water),false);
  art.position.fromArray(a.water.pos);
  art.quaternion.fromArray(a.water.quat);
  const tip=stream()[0].localToWorld(new Vector3(0,1,0));
  near(tip.distanceTo(a.water.pours[0].position),0);
  advance(80);update(a.water);assert.equal(stream().length,0)
});

test('Each arriving parcel contributes its world momentum on exactly one solver step',()=>{
  const a=hot(),b=make('CoolBeaker',2);
  const advance=run([a,b]);
  let total=0,contacts=0;
  for(let j=0;j<80;j++){
    const front=a.water.pours[0];
    advance(1);
    const {incomingMass:m,incomingImpulse:impulse}=b.water;
    if(m){
      near(m,front.volume*front.density);
      near(impulse[0],front.velocity.x*m);near(impulse[1],front.velocity.y*m);
      near(impulse[2],front.velocity.z*m);assert.ok(impulse[1]<0);
      total+=m;contacts++
    }else assert.deepEqual(impulse,[0,0,0])
  }
  assert.ok(contacts>1);
  near(total,a.water.spilled*a.water.density)
});

test('The warm tracer mixes by volume and restores the original tint after reset',()=>{
  const a=hot(),b=make('CoolBeaker',2),art=new Group();
  buildWater(art,waterSpec(b),'#369dda');
  const dye=()=>art.getObjectByName('Water surface').material.color.clone();
  const initial=dye();
  run([a,b])(80);art.userData.water(b.water);
  near(b.water.warmDye,b.water.received/b.water.volume);
  assert.ok(dye().r>initial.r&&dye().b<initial.b);
  art.userData.water();assert.ok(initial.equals(dye()))
});
