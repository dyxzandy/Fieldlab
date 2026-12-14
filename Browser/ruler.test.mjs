import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Raycaster,Ray,Vector3} from 'three';
import {displacement,onRulerPlane,Ruler} from './ruler.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);
const v=(...coordinates)=>new Vector3(...coordinates);
const cameraAt=(target,azimuth,elevation)=>{
  const camera=new PerspectiveCamera(19,4/3,.1,100);
  const ca=Math.cos(azimuth),sa=Math.sin(azimuth),ce=Math.cos(elevation);
  camera.position.copy(target).addScaledVector(v(sa*ce,Math.sin(elevation),ca*ce),5);
  camera.lookAt(target);camera.updateMatrixWorld();
  return {camera,elevation,azimuth,target};
};
function through(point,view,reference,step){
  const ray=new Raycaster();
  ray.setFromCamera(point.clone().project(view.camera),view.camera);
  return onRulerPlane(ray.ray,view,reference,step);
}

test('Ruler uses full 3D displacement and maps circuit depth into the inspector convention',()=>{
  const a=v(-.3,.2,.15),b=v(0,.6,-.35);
  const d=displacement(a,b);
  close(d.x,.3);close(d.y,.4);close(d.z,-.5);
  close(d.distance,Math.sqrt(.5));
  const dc=displacement(a,b,true);
  close(dc.z,.5);close(dc.distance,d.distance);
  close(displacement(a,a).distance,0);
});

test('Perspective and top views measure real positions on the work plane at any camera target',()=>{
  for(const target of [v(0,0,0),v(412,.2,-567)]){
    const point=target.clone().add(v(.35,-target.y,-.33));
    for(const elevation of [.3,.65,1.56]){
      const view=cameraAt(target,.6,elevation);
      close(through(point,view).distanceTo(point),0);
      const snap=through(point,view,null,.05);
      close(snap.x,point.x);close(snap.y,0);close(snap.z,target.z-.35);
    }
  }
});

test('Front and side rulers pass through a snapped object, preserving its depth',()=>{
  const anchor=v(.057,.15,.123);
  const target=v(0,.2,0);
  const front=cameraAt(target,0,0),side=cameraAt(target,Math.PI/2,0);
  const a=v(.12,.33,anchor.z),b=v(anchor.x,.43,-.24);
  close(through(a,front,anchor).distanceTo(a),0);
  close(through(b,side,anchor).distanceTo(b),0);
  const snapped=through(b,side,anchor,.1);
  close(snapped.x,anchor.x);close(snapped.y,.4);close(snapped.z,-.2);
  close(through(v(0,.45,0),front).y,.45);
  assert.equal(onRulerPlane(new Ray(v(0,.1,0),v(0,0,1)),cameraAt(target,0,.5)),null);
});

test('Center anchors follow a moving body, but never a replacement with the same ID',()=>{
  const part={id:2},center=v(.2,.3,.4);
  const userData={part,center};
  const view={models:new Map([[2,{userData}]])};
  const ruler=Object.assign(Object.create(Ruler.prototype),{view});
  const fixed={point:v(-.11,0,.35)};
  assert.equal(ruler.position({part}),center);
  center.y+=.15;
  close(ruler.position({part}).y,.45);
  userData.part={...part};
  assert.equal(ruler.position({part}),null);
  assert.equal(ruler.position(fixed),fixed.point);
  const position=v(-.25,0,.17);
  view.electrical={models:new Map([[2,{position,userData:{part}}]])};
  assert.equal(ruler.position({part}),position);
});
