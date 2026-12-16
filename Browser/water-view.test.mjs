import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {buildWater} from './water-view.js';
import {waterSpec} from './water.js';
import {make,layout} from './model.js';
import {start,advance} from './dynamics.js';
import {environment} from './lessons.js';

const near=(a,b,delta=1e-6)=>assert.ok(Math.abs(a-b)<delta,a+' vs '+b);
const xyz=[0,0,0],unit=[0,0,0,1];
function pool(kind='GraduatedBeaker',scale=[1,1,1]){
  const art=new Group(),rest=waterSpec(make(kind,1));
  buildWater(art,rest,'#369dda');
  art.scale.fromArray(scale);
  const setup={...rest,halfX:rest.halfX*scale[0],halfZ:rest.halfZ*scale[2],bottom:rest.bottom*scale[1],
    rim:rest.rim*scale[1],level:rest.level*scale[1],pos:xyz,quat:unit};
  const hit={time:.11,x:0,y:setup.level,z:0,speed:2.2,radius:.026,
    type:'entry',pos:xyz,quat:unit,velocity:xyz};
  function visible(name){
    const list=[];
    art.traverseVisible(m=>{if(m.name===name)list.push(m)});
    return list
  }
  function vertex(name,idx=0){
    const m=visible(name)[0];
    return m.localToWorld(new Vector3().fromBufferAttribute(m.geometry.attributes.position,idx))
  }
  return {art,setup,hit,visible,vertex,update:art.userData.water}
}

test('An impact lifts a crown, sends out real waves and leaves the water still on reset',()=>{
  for(const kind of ['GraduatedBeaker','HotBeaker','CoolBeaker','RippleTank']){
    const {setup,hit,update,visible,vertex}=pool(kind);
    const live={...setup,time:.17,events:[hit]};
    near(vertex('Water surface').y,setup.level);
    assert.ok(update(live));assert.equal(update(live),false);
    assert.ok(vertex('Splash crown',1).y>setup.level+.02);
    assert.ok(visible('Water droplet').length>5);
    const first=vertex('Wave crest').x;
    const {geometry}=visible('Water surface')[0];
    const version=geometry.attributes.position.version;
    assert.ok(geometry.attributes.normal.array.some(n=>n>.1&&n<.9));
    live.time+=.02;update(live);
    assert.ok(vertex('Wave crest').x>first);
    assert.equal(visible('Water surface')[0].geometry,geometry);
    assert.ok(geometry.attributes.position.version>version);
    live.events=[];live.level+=.005;live.time=2.5;update(live);
    near(vertex('Water surface').y,live.level);
    for(const name of ['Wave crest','Water droplet','Splash crown'])assert.equal(visible(name).length,0);
    assert.ok(update());near(vertex('Water surface').y,setup.level);assert.equal(update(),false)
  }
});

test('A wake makes waves without airborne spray, even on a stretched tray',()=>{
  const {setup,hit,update,vertex,visible}=pool('RippleTank',[1.9,1.1,.73]);
  const live={...setup,time:.17,events:[{...hit,type:'wake'}]};
  update(live);
  near(vertex('Wave crest',0).x,vertex('Wave crest',24).z);
  assert.equal(visible('Splash crown').length,0);
  assert.equal(visible('Water droplet').length,0);
  const tilted={...setup,slopeX:.01,slopeZ:-.02};
  update(tilted);
  const p=vertex('Water surface');
  near(p.y,tilted.level+tilted.slopeX*p.x+tilted.slopeZ*p.z);
  update({...tilted,volume:0});assert.equal(visible('Water surface').length,0)
});

test('Spray flies freely after launch and follows the chosen gravity as its vessel moves',()=>{
  const {art,setup,hit,update,visible}=pool();
  const live={...setup,gravity:4.7,time:.14,events:[{...hit,type:'spill',x:setup.halfX,y:setup.rim}]};
  const at=()=>{
    update(live);
    return visible('Water droplet')[0].getWorldPosition(new Vector3())
  };
  const a=at(),dt=.01;
  live.time+=dt;const b=at();
  live.time+=dt;const c=at();
  near((c.y-2*b.y+a.y)/dt**2,-live.gravity);
  live.pos=[.1,.01,.2];art.position.fromArray(live.pos);
  live.quat=art.quaternion.setFromAxisAngle(new Vector3(1,0,0),.25).toArray();
  live.time+=dt;
  near(at().x,2*c.x-b.x)
});

test('Repeated off-axis impacts are bounded, finite and reproducible across trials',()=>{
  const {setup,hit,update,visible,art}=pool();
  const active={...setup,time:.2,events:Array.from({length:48},(_,i)=>({...hit,
    time:.12+i/2000,x:.076,z:-.012,speed:2+i*.04}))};
  update(active);assert.ok(visible('Water droplet').length<=48);
  const drops=visible('Water droplet').map(d=>d.position.toArray());
  update();update(active);
  assert.deepEqual(visible('Water droplet').map(d=>d.position.toArray()),drops);
  art.traverseVisible(m=>{
    if(!m.isMesh)return;
    assert.ok(m.material.userData.local);
    for(const field of Object.values(m.geometry.attributes))assert.ok(field.array.every(Number.isFinite))
  })
});

test('An ordinary marble dropped into a standalone beaker triggers the live surface and spray',()=>{
  const p=make('GraduatedBeaker',1),ball={...make('Marble',2),free:true,lift:.37};
  const sim=start(layout([p,ball]),environment(4));
  const {visible,update,vertex,setup}=pool();
  let moved=false,sprayed=false;
  for(let i=0;i<27;i++){
    for(let j=0;j<4;j++)advance(sim,1/240);
    update(p.water);
    moved||=vertex('Water surface').y>setup.level+.001;
    sprayed||=visible('Water droplet').length>0&&visible('Splash crown').length>0
  }
  assert.ok(moved&&sprayed)
});

test('Airborne spray accelerates along a custom gravity vector',()=>{
  const {setup,hit,update,visible}=pool();
  const gravityVector=[.8,-5.6,.65],dt=.01;
  const live={...setup,gravityVector,gravity:Math.hypot(...gravityVector),time:.14,
    events:[{...hit,type:'spill',x:setup.halfX,y:setup.rim}]};
  function at(){
    update(live);live.time+=dt;
    return visible('Water droplet')[0].getWorldPosition(new Vector3())
  }
  const a=at(),b=at(),c=at();
  const acceleration=c.add(a).addScaledVector(b,-2).multiplyScalar(1/(dt*dt));
  near(acceleration.distanceTo(new Vector3(...gravityVector)),0)
});
