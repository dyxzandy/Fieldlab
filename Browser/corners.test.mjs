import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Vector3} from 'three';
import {make,layout} from './model.js';
import {pickCorner,cornerDrag,bracketShape} from './corners.js';
import {sizePanel} from './size-editor.js';

const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
const bounds={left:164,top:104,width:825,height:680};
function setup(kind,angle=.2,elevation=.8,scale=1){
  const p=make(kind,1),model=new Group(),camera=new PerspectiveCamera(26,bounds.width/bounds.height,.01,80);
  p.scale=scale;
  if(kind==='Ball')p.lift=.55;
  layout([p]);
  model.userData={part:p,marker:{visible:true}};
  model.scale.setScalar(scale);model.rotation.y=angle;model.position.set(.3,p.y,-.4);
  camera.position.copy(model.position).add(new Vector3(0,elevation,1.4));
  camera.lookAt(model.position);camera.updateMatrixWorld();model.updateMatrixWorld();
  const shape=bracketShape(p);
  function at(x,z){
    const v=new Vector3(x,shape.y,z).applyMatrix4(model.matrixWorld).project(camera);
    return [bounds.left+(1+v.x)*bounds.width/2,bounds.top+(1-v.y)*bounds.height/2]
  }
  return {p,model,camera,at,shape}
}

test('Touch and pointer hit the blue arms of a raised ball while its centre stays movable',()=>{
  const {model,camera,at,shape}=setup('Ball',-.12,1.2,1.4);
  for(const x of [-1,1])for(const z of [-1,1]){
    for(const pos of [[shape.x*x,shape.z*z],[(shape.x-shape.rx*.7)*x,shape.z*z],[shape.x*x,(shape.z-.75*shape.rz)*z]]){
      const hit=pickCorner(model,camera,bounds,...at(...pos));
      assert.deepEqual([hit.sx,hit.sz],[x,z])
    }
    const [px,py]=at(shape.x*x,shape.z*z);
    assert.ok(pickCorner(model,camera,bounds,px+x*11,py,true))
  }
  assert.equal(pickCorner(model,camera,bounds,...at(0,0),true),null);
  model.userData.marker.visible=false;
  assert.equal(pickCorner(model,camera,bounds,...at(shape.x,shape.z)),null)
});

test('All four corners change diameter together, preserve height above the platform and reverse at the limit',()=>{
  const {model,camera,at,shape}=setup('Ball',-.15,1.4);
  for(const x of [-1,1])for(const z of [-1,1]){
    const start=at(shape.x*x,shape.z*z);
    const hit=pickCorner(model,camera,bounds,...start,true);
    const drag=cornerDrag(model,camera,bounds,hit,...start);
    const next=drag(...at((shape.x+.02)*x,(shape.z+.02)*z));
    close(next.length,.12,.001);close(next.width,next.length);close(next.y,.55);
    close(drag(...at((shape.x+.4)*x,(shape.z+.4)*z)).length,.30);
    close(drag(...start).length,.1)
  }
});

test('Grabbing inside a rotated arm holds the opposite corner fixed at several camera angles and scales',()=>{
  for(const yaw of [-1.3,-.8,0,.7,1.4,2.8])for(const sign of [-1,1])for(const scale of [.5,1,2]){
    const {model,camera,p,at,shape}=setup('Block',yaw,1.3,scale);
    const start=at(shape.x*sign,shape.z-.006);
    const hit=pickCorner(model,camera,bounds,...start,true);
    assert.ok(hit);
    const drag=cornerDrag(model,camera,bounds,hit,...start);
    const next=drag(...at((shape.x+.035)*sign,shape.z-.026));
    close(next.length,(p.length+.035)*scale);close(next.width,(p.width-.020)*scale);
    const opposite=new Vector3(-sign*p.length/2,0,-p.width/2).applyMatrix4(model.matrixWorld);
    const after=new Vector3(-sign*next.length/2,0,-next.width/2).applyQuaternion(model.quaternion).add(new Vector3(next.x,next.y,next.z));
    close(opposite.distanceTo(after),0)
  }
});

test('Edge-on resizing, thin mats and aperture limits remain finite',()=>{
  for(const kind of ['Mat','Ramp','Hoop','Cylinder','Wheel','Steps']){
    const {model,camera,at,shape}=setup(kind,0,0);
    const start=at(shape.x,shape.z);
    const hit=pickCorner(model,camera,bounds,...start);
    const change=cornerDrag(model,camera,bounds,hit,...start);
    const sized=change(start[0]+25,start[1]);
    for(const v of Object.values(sized))assert.ok(Number.isFinite(v));
    assert.ok(sized.length>model.userData.part.length)
  }
});

test('Blue corners stretch both axes independently until the user opts into a fixed ratio',()=>{
  for(const kind of ['Cart','Gate','GlassLens','Block']){
    const {model,camera,p,at,shape}=setup(kind,.72,1.4);
    const control=/id="keepProportions"[^>]*checked/;
    assert.doesNotMatch(sizePanel(p,''),control);
    assert.match(sizePanel(p,'',true),control);
    const start=at(-shape.x,shape.z);
    const hit=pickCorner(model,camera,bounds,...start,true);
    const drag=cornerDrag(model,camera,bounds,hit,...start);
    for(const [sx,sz] of [[1.85,1],[1,.63],[1.85,.63],[.66,1.45],[1,1]]){
      const next=drag(...at(-shape.x-(sx-1)*p.length,shape.z+(sz-1)*p.width));
      close(next.length,p.length*sx);
      close(next.width,p.width*sz);
      assert.equal(next.height,undefined)
    }
  }
});

test('Proportional corner drags lock all three dimensions and hold the opposite corner through perspective',()=>{
  for(const kind of ['Cart','Gate','GlassLens','Ramp','Wheel','Block','Cylinder','Ball']){
    for(const yaw of [.4,1.9]){
      const {model,camera,at,shape,p}=setup(kind,yaw,.94,1.25);
      const start=at(shape.x,shape.z);
      const hit=pickCorner(model,camera,bounds,...start);
      const drag=cornerDrag(model,camera,bounds,hit,...start,false,true);
      const next=drag(...at(shape.x+.25*p.length,shape.z+.25*p.width));
      close(next.length/p.length,.25*1.25+1.25);
      close(next.width/p.width,1.25*1.25);close(next.height/p.height,1.25*1.25);
      const opposite=new Vector3(-p.length/2,0,-p.width/2).applyMatrix4(model.matrixWorld);
      const after=new Vector3(-next.length/2,0,-next.width/2).applyQuaternion(model.quaternion).add(new Vector3(next.x,next.y,next.z));
      close(opposite.distanceTo(after),0);
      const large=drag(start[0]+3000,start[1]+3000);
      close(large.length/p.length,large.width/p.width);
      close(large.height/p.height,large.width/p.width);
      close(drag(...start).height,p.height*p.scale)
    }
  }
});
