import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Raycaster,Scene,Vector3} from 'three';
import {add,overlap,preset,sizedPose,solve,span,standardSize} from './circuit.js';
import {View} from './view.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);

test('Rotated circuit footprints respect independent length and width, including legacy devices',()=>{
  const a={x:0,z:0,yaw:90,scaleX:2,scaleY:2.5,scaleZ:.5};
  const b={x:.18,z:0,yaw:0};
  const [x,z]=span(a);
  near(x,.0375);near(z,.27);
  assert.deepEqual(span(b),[.135,.075]);
  assert.ok(!overlap(a,b)&&!overlap(b,a));
  b.x=.17;
  assert.ok(overlap(a,b)&&overlap(b,a));
  b.x=0;b.z=.34;
  assert.ok(overlap(a,b)&&overlap(b,a));
  const c=preset(4);
  add(c,'Switch');
  Object.assign(c.parts[0],a);
  const meter=add(c,'Voltmeter');
  assert.ok(!overlap(a,meter,.035));
});

test('Changing device size relocates only an obstructed component and preserves all readings',()=>{
  const c=preset(0),old=structuredClone(c),p=c.parts[1];
  for(const factor of [0,.499,2.501,NaN,Infinity])assert.equal(sizedPose(c,p.id,{scaleX:factor}),null);
  const size=sizedPose(c,p.id,{scaleX:2.5,scaleY:2,scaleZ:.5});
  assert.deepEqual(c,old);
  Object.assign(p,size);
  assert.equal(p.scaleX,2.5);
  assert.ok(p.x!==old.parts[1].x||p.z!==old.parts[1].z);
  assert.ok(c.parts.every(q=>q===p||!overlap(p,q)));
  solve(c);
  assert.deepEqual(c.wires,old.wires);
  for(const [i,q] of c.parts.entries()){
    if(q!==p)assert.deepEqual(q,old.parts[i]);
    for(const k of ['current','voltage','power'])near(q[k],old.parts[i][k]);
  }
  Object.assign(p,sizedPose(c,p.id,standardSize));
  assert.deepEqual(p,{...old.parts[1],x:size.x,z:size.z});
});

test('Resizing a rotated device updates the mesh, live lead endpoints and terminal hits',t=>{
  // Stub the offscreen label textures only. Use the lab's real Three.js
  // transforms, wire geometry and raycaster, without requiring a GPU.
  const ctx={beginPath(){},roundRect(){},fill(){},clearRect(){},fillText(){}};
  const prior=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior});
  const view=Object.assign(Object.create(View.prototype),{
    scene:new Scene(),models:new Map(),arrow:{},renderer:{shadowMap:{}},
    setTable(){},guideLayer(){},clearGesture(){},home(){},draw(){}
  });
  const c=preset(0),battery=c.parts[0];
  view.circuit(c,battery.id);
  t.after(()=>view.electrical.clear());
  const {leads,models}=view.electrical;
  const samples=leads[0].userData.samples;
  const start=samples[0].clone();
  Object.assign(battery,sizedPose(c,battery.id,{scaleX:1.5,scaleZ:.5,scaleY:2.5}));
  view.circuit(c,battery.id);
  view.scene.updateMatrixWorld();
  const post=view.electrical.posts.get(2);
  assert.deepEqual(models.get(1).scale.toArray(),[1.5,2.5,.5]);
  near(post.point.x,battery.x);near(post.point.y,.041*2.5);near(post.point.z,-battery.z-.108*1.5);
  assert.ok(samples[0].distanceTo(start)>.05);
  near(samples[0].distanceTo(post.point),0);
  near(samples.at(-1).distanceTo(view.electrical.posts.get(10).point),0);
  const camera=new PerspectiveCamera(42,4/3,.01,10);
  camera.position.set(0,1.4,.95);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const bounds={left:14,top:7,width:960,height:720};
  const target=new Vector3(battery.x,.049*2.5,-battery.z-.108*1.5).project(camera);
  const at=view.electrical.socket(2,camera,bounds);
  near(at.x,bounds.left+(1+target.x)*bounds.width/2);
  near(at.y,bounds.top+(1-target.y)*bounds.height/2);
  const ray=new Raycaster();
  ray.setFromCamera(target,camera);
  const hit=view.electrical.pick(camera,ray,{getBoundingClientRect:()=>bounds},at.x,at.y,true);
  assert.equal(hit.terminal,2);
});
