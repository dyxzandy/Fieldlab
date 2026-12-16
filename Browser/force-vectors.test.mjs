import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3,Quaternion} from 'three';
import {layout,make,preset,tick,center} from './model.js';
import {appliedVector,forceLayer,forceMarks,projectForce} from './force-vectors.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);
const vec=(...p)=>new Vector3(...p);
const camera=(eye=vec(0,0,4),target=vec())=>{
  const c=new PerspectiveCamera(19,4/3,.01,100);
  c.position.copy(eye);c.lookAt(target);c.updateMatrixWorld();
  return c
};
function scene(parts,c=camera()){
  const models=new Map(parts.map(part=>[part.id,{visible:true,userData:{part,center:vec().copy(center(part))}}]));
  return {models,parts,camera:c,forceVisible:true,arrow:{visible:false}}
}

test('Applied arrows agree with the solver for a tilted and spinning body at every step',()=>{
  const p={...make('Block',1),force:1.4,upForce:.8,sideForce:-.5,lift:1,yaw:30,tilt:-14,roll:34,spinY:90};
  const parts=layout([p]);
  const start=appliedVector(p);
  const settings={gravity:0,rails:false,friction:0,bounce:0};
  const dt=1/240;
  for(let i=0;i<60;i++){
    const f=appliedVector(p);
    const prev=vec(p.vx,p.vy,p.vz);
    assert.equal(tick(parts,dt,settings),true);
    for(const k of ['x','y','z'])close(f[k],p.mass*(p['v'+k]-prev[k])/dt);
  }
  assert.notDeepEqual(appliedVector(p),start);
  p.force=p.sideForce=0;
  assert.deepEqual(appliedVector(p),{x:0,y:.8,z:0});
});

test('Force directions follow the camera, with front and back marks for end-on forces',()=>{
  const origin=vec();
  const project=f=>projectForce(origin,f,camera(),800,600);
  assert.equal(project(vec()),null);
  assert.equal(project(vec(0,0,3)).endOn,1);
  assert.equal(project(vec(0,0,-3)).endOn,-1);
  const mark=project(vec(3,4,0));
  close(mark.ux,.6);close(mark.uy,-.8);close(mark.magnitude,5);
  assert.ok(project(vec(-.01)).length>=28);
  assert.ok(project(vec(10)).length>project(vec(1)).length);
  assert.equal(projectForce(vec(0,0,5),vec(1),camera(),800,600),null);
  const at=vec(271,0,-85),eye=vec(272,3,-83),c=camera(eye,at);
  const point=at.clone().add(vec(.23,-.12,.19));
  const toward=eye.clone().sub(point);
  assert.equal(projectForce(point,toward,c,800,600).endOn,1);
  for(const force of [vec(1),vec(-1,.5,.2),vec(0,1),vec(0,0,-1)]){
    const f=projectForce(point,force,c,800,600);
    const delta=point.clone().addScaledVector(force,.1).project(c).sub(point.clone().project(c));
    const len=Math.hypot(delta.x*400,delta.y*300);
    close(f.ux,delta.x*400/len);close(f.uy,-delta.y*300/len)
  }
});

test('Force and mass displays both carts at their effective centres, without double-counting the mounted load',()=>{
  const parts=preset(3),[cart,loaded,mass]=parts;
  const target=vec(-.55,0,0),view=scene(parts,camera(vec(-.55,3,4),target));
  mass.force=1;
  const before=structuredClone(parts);
  const marks=forceMarks(view,800,600);
  assert.deepEqual(marks.map(m=>m.label),['F 0.8 N','F 0.8 N']);
  const com=vec().copy(center(loaded)).lerp(center(mass),.5).project(view.camera);
  close(marks[1].x,(1+com.x)*400);close(marks[1].y,(1-com.y)*300);
  assert.deepEqual(parts,before);
  cart.locked=true;
  loaded.force=0;
  assert.deepEqual(forceMarks(view,800,600),[])
});

test('Launch and force shafts separate when projected in parallel, and edge arrows stay legible',()=>{
  const p={...make('Cart',1),speed:1,force:1};
  const view=scene([p]);
  const original=forceMarks(view,800,600)[0];
  view.selectedId=p.id;
  view.arrow={visible:true,quaternion:new Quaternion().setFromUnitVectors(vec(0,1),vec(1))};
  const moved=forceMarks(view,800,600)[0];
  close(moved.y,original.y-14);
  const grip={x:original.x+original.length,y:original.y};
  const shifted=forceMarks(view,800,600,[grip])[0];
  assert.ok(Math.abs(shifted.y-grip.y)>21);
  close(shifted.ux,moved.ux);close(shifted.uy,moved.uy);
  view.models.get(p.id).userData.center.set(.89,0,0);
  const edge=forceMarks(view,800,600)[0];
  assert.ok(edge.x+edge.length<=792&&edge.length>=28)
});

test('Force overlay is passive, tracks canvas bounds, and clears for circuits or a hidden preference',t=>{
  const ctx={
    labels:[],setTransform(...values){this.transform=values},
    clearRect(){this.labels=[]},save(){},restore(){},translate(){},rotate(){},beginPath(){},moveTo(){},lineTo(){},
    arc(){},closePath(){},fill(){},stroke(){},roundRect(){},measureText(){return {width:48}},
    fillText(...values){this.labels.push(values)}
  };
  const layer={style:{},getContext:()=>ctx,setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]}};
  const {document:doc,ResizeObserver:resize}=global;
  t.after(()=>{
    if(doc)global.document=doc;else delete global.document;
    if(resize)global.ResizeObserver=resize;else delete global.ResizeObserver
  });
  global.ResizeObserver=class{observe(){}};
  global.document={createElement:tag=>{assert.equal(tag,'canvas');return layer},getElementById:()=>({hidden:true})};
  const p={...make('Ball',1),force:.8};
  const view=scene([p]);
  view.canvas={clientWidth:800,clientHeight:600,offsetTop:48,offsetLeft:0,after:el=>assert.equal(el,layer)};
  view.renderer={getPixelRatio:()=>1.5};
  const draw=forceLayer(view);
  draw();
  assert.equal(layer.hidden,false);
  assert.match(layer.style.cssText,/pointer-events:none/);
  assert.equal(layer.style.top,'48px');
  assert.deepEqual(ctx.transform,[1.5,0,0,1.5,0,0]);
  assert.deepEqual([layer.width,layer.height],[1200,900]);
  assert.equal(ctx.labels[0][0],'F 0.8 N');
  assert.match(layer['aria-label'],/Ball 1 0.8 N/);
  view.forceVisible=false;draw();assert.equal(layer.hidden,true);
  view.forceVisible=true;view.electrical={};draw();assert.equal(layer.hidden,true);
  view.electrical=null;view.canvas.clientWidth=400;view.canvas.offsetTop=0;
  p.force=0;p.sideForce=2;draw();
  assert.equal(layer.hidden,false);assert.equal(layer.style.top,'0px');assert.equal(layer.width,600);
  assert.match(layer['aria-label'],/toward you/);
  p.sideForce=-2;draw();
  assert.match(layer['aria-label'],/away from you/);
  p.sideForce=0;draw();assert.equal(layer.hidden,true)
});

test('Pinned magnets, charges and probes show resultant vectors in the correct units',()=>{
  const a=make('LeftMagnet',1,-.15),b=make('RightMagnet',2,.15);
  const view=scene(layout([a,b]));
  const [left,right]=forceMarks(view,800,600);
  assert.ok(left.ux>0&&right.ux<0&&left.y!==right.y);
  assert.match(left.label,/^Mag .* N$/);
  b.yaw=180;layout([a,b]);
  assert.ok(forceMarks(view,800,600)[0].ux<0);
  const parts=layout([make('ChargeA',3,-.125),make('ChargeB',4,.125),make('ElectricProbe',5)]);
  const labels=forceMarks(scene(parts),800,600).map(m=>m.label);
  assert.deepEqual(labels,['Elec 3.6 µN','Elec 3.6 µN','E 5750 N/C']);
  assert.deepEqual(forceMarks(scene(layout([parts[2]])),800,600),[])
});
