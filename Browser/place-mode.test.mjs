import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {projectFootprint} from './place-mode.js';

test('The build preview follows the snapped anchor, local offsets and positive-Y turns',()=>{
  const camera=new PerspectiveCamera(30,1.4,.01,100);
  camera.position.set(.6,1,3);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  const source={length:.6,width:.22,offsetX:.15,offsetZ:-.02};
  const anchor={x:-.15,z:.33};
  const pixel=(x,z,yaw)=>{
    const v=new Vector3(x,0,z).applyAxisAngle(new Vector3(0,1,0),yaw*Math.PI/180);
    v.add(new Vector3(anchor.x,0,anchor.z)).project(camera);
    return [(1+v.x)*350,(1-v.y)*250]
  };
  for(const yaw of [0,15,90,180,270,359]){
    const {corners,center,end}=projectFootprint(source,anchor,yaw,camera,700,500);
    const matches=(pos,x,z)=>{
      const [u,v]=pixel(x,z,yaw);
      assert.ok(Math.hypot(u-pos[0],v-pos[1])<1e-9)
    };
    matches(center,0,0);
    matches(corners[0],-.15,-.13);
    matches(corners[2],.45,.09);
    matches(end,.45,-.02)
  }
});

test('The preview hides for a miss or when facing away and keeps its center near a clipped edge',()=>{
  const camera=new PerspectiveCamera(45,1,.01,10);
  camera.position.set(0,.1,1);camera.updateMatrixWorld();
  const source={length:1,width:3};
  const preview=p=>projectFootprint(source,p,0,camera,400,400);
  assert.equal(preview(null),null);
  assert.equal(preview({x:0,z:2}),null);
  const clipped=preview({x:0,z:0});
  assert.equal(clipped.corners.length,0);
  assert.equal(clipped.center[0],200)
});
