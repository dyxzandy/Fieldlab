import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Euler,Matrix4,Quaternion,Vector3} from 'three';
import {make} from './catalog.js';
import {rigs as matter} from './tools-matter.js';
import {rigs as waves} from './tools-waves.js';

function resized(kind,quaternion=false){
  const p=make(kind,1,.15,-.08);
  p.length*=1.75;p.height*=.85;p.width*=1.25;
  Object.assign(p,{y:.32,scale:1.4,roll:22,pitch:-18,yaw:31});
  const q=new Quaternion().setFromEuler(new Euler(22*Math.PI/180,31*Math.PI/180,-18*Math.PI/180,'YZX'));
  if(quaternion)Object.assign(p,{quat:q.toArray(),roll:0,pitch:0,yaw:0});
  const transform=new Matrix4().compose(new Vector3(p.x,p.y,p.z),q,
    new Vector3(1.75,.85,1.25).multiplyScalar(p.scale));
  const world=(...coords)=>new Vector3(...coords).applyMatrix4(transform);
  return {p,world}
}
const coincident=(p,q)=>assert.ok(q.distanceTo(new Vector3(...p))<1e-9);

test('Cords and hoses attach to resized supports, hooks and fluid ports in the full 3D pose',()=>{
  const stand=resized('RetortStand'),meter=resized('SpringScale',true);
  const [cord]=matter.buoyancy.lines([null,null,meter.p,stand.p]);
  coincident(cord.a,stand.world(.125,.45,.017));
  coincident(cord.b,meter.world(0,.154,0));
  const input=resized('PumpCylinder'),output=resized('LiftCylinder',true);
  const [hose]=matter.hydraulics.lines([input.p,null,output.p],{inputArea:4,outputArea:25});
  coincident(hose.a,input.world(0,.017,.036));
  coincident(hose.b,output.world(0,.017,.072));
  const pulley=resized('AtwoodPulley',true),mass=resized('HangingLeft');
  const string=waves.pulley.lines([pulley.p,mass.p]).at(-1);
  coincident(string.a,pulley.world(-.072,.38,0));
  coincident(string.b,mass.world(0,.083,0))
});

test('A resized and tilted ripple tank keeps circular wavefronts in the plane of its water',()=>{
  const tank=resized('RippleTank',true);
  const origin=tank.world(0,.034,0),up=tank.world(0,.035,0).sub(origin).normalize();
  const dipper={kind:'DipperA',x:origin.x,y:origin.y-.005,z:origin.z};
  const rings=waves.ripple.lines([tank.p,dipper],{lambda:7},0);
  assert.ok(rings.length>8);
  for(const {a} of rings){
    const radial=new Vector3(...a).sub(origin);
    assert.ok(Math.abs(radial.dot(up))<1e-9);
    assert.ok(Math.abs(radial.length()-.07)<1e-9)
  }
});
