import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Euler,Object3D,Quaternion,Vector3} from 'three';
import {layout,make} from './model.js';
import {toolByKind,toolPlan} from './tools.js';
import {waterSpec,inWater} from './water.js';
import {waterPreview} from './water-drop.js';
import {guidedRay,rayEmission,aimRayAtWater,pointRayAt} from './ray-aim.js';
import {spatialLight} from './spatial-optics.js';

const rad=Math.PI/180;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
const check=(actual,expected)=>near(actual.distanceTo(expected),0);
const beamAt=({origin,dir},y)=>origin.clone().addScaledVector(dir,(y-origin.y)/dir.y);
const base=p=>new Vector3(p.x,p.y,p.z);

test('Free beam starts at the red cap after arbitrary stretch, lift and rotation',()=>{
  const box=make('RayBox',1);
  Object.assign(box,{x:.42,lift:.65,z:-.68,height:.13,scale:1.5,tilt:109,yaw:57,roll:-31});
  layout([box]);
  const q=new Quaternion().setFromEuler(new Euler(box.roll*rad,box.yaw*rad,box.pitch*rad,'YZX'));
  const dir=new Vector3(0,1,0).applyQuaternion(q);
  const emission=rayEmission(box);
  check(emission.dir,dir);check(emission.origin,base(box).addScaledVector(dir,.13*1.5));
  // The trial quaternion supersedes the initial Euler pose.
  box.quat=new Quaternion().setFromEuler(new Euler(0,0,Math.PI/2)).toArray();
  check(rayEmission(box).dir,new Vector3(-1,0,0))
});

test('An independent ray can point into stretched open vessels without crossing the high side',()=>{
  const box=make('RayBox',1);
  for(const kind of ['GraduatedBeaker','CoolBeaker','HotBeaker','RippleTank']){
    for(const yaw of [0,45,135]){
      const v=make(kind,2,-.88,.23);
      Object.assign(v,{yaw,lift:.22,length:v.length*1.5,width:v.width*.7,height:v.height*1.4,scale:1.4});
      layout([box,v]);
      const w=waterSpec(v),point=base(v);point.y+=w.level;
      for(const requested of [0,15,35,65])for(const azimuth of [0,30,90,180,298]){
        const saved=JSON.stringify([box,v]);
        const pose=aimRayAtWater(box,v,null,requested,azimuth);
        assert.equal(saved,JSON.stringify([box,v]));
        const aimed={...box,...pose},r=rayEmission(aimed);
        assert.ok(r.origin.y>v.y+w.rim);
        check(beamAt(r,point.y),point);
        const angle=Math.acos(-r.dir.y)/rad;
        assert.ok(angle<=requested+1e-7);
        near(180-pose.tilt,angle);
        const rim=beamAt(r,v.y+w.rim).sub(base(v)).applyAxisAngle(new Vector3(0,1,0),-yaw*rad);
        assert.ok(inWater(w,rim.x,w.level,rim.z),'centerline clears the rim');
        near(aimed.yaw,azimuth)
      }
    }
  }
});

test('Aim uses the displaced water surface once, then later edits move the beam independently',()=>{
  const box=make('RayBox',1,.5,.1),cup=make('GraduatedBeaker',2),
    ball={...make('Ball',3),lift:.009};
  const list=layout([box,cup,ball]),preview=waterPreview(list);
  const level=preview.get(cup.id).water.level;
  assert.ok(level>waterSpec(cup).level);
  Object.assign(box,aimRayAtWater(box,cup,preview));
  layout(list);
  check(beamAt(rayEmission(box),level),new Vector3(0,level,0));
  const start=rayEmission(box);
  cup.x=.5;layout(list);
  check(rayEmission(box).origin,start.origin);
  check(rayEmission(box).dir,start.dir);
  box.x+=.2;layout(list);
  near(rayEmission(box).origin.x-start.origin.x,.2);
  cup.waterFill=0;
  assert.throws(()=>aimRayAtWater(box,cup),/water/);
  cup.waterFill=60;cup.tilt=12;layout(list);
  assert.throws(()=>aimRayAtWater(box,cup),/Level/)
});

test('Point at equipment uses optical centers, preserves placement, and respects obstacles',()=>{
  const box=make('RayBox',1,-.5,.3),lens=make('GlassLens',2,.1,.3);
  lens.height*=1.35;lens.scale=1.25;layout([box,lens]);
  const patch=pointRayAt(box,lens);
  near(patch.x,box.x);near(patch.z,box.z);
  near(patch.lift,.16*1.35*1.25);near(patch.tilt,90);
  assert.equal(box.lift,0);
  Object.assign(box,patch);
  const ray=spatialLight([box,lens])[0];
  assert.equal(ray.hitId,lens.id);
  check(new Vector3(...ray.b),new Vector3(lens.x,patch.lift,lens.z));
  const stop={...make('Wall',3,-.2,.3),height:.5};
  assert.equal(spatialLight([box,stop,lens])[0].hitId,stop.id);
  assert.throws(()=>pointRayAt(box,box),/another/);
  assert.throws(()=>pointRayAt(box,make('Rope',4)),/another/);
  assert.throws(()=>pointRayAt(box,{...lens,x:5}),/closer/)
});

test('Point at equipment follows the rotated center and clears the tabletop',()=>{
  const box=make('RayBox',1,.3,-.4),block=make('Block',2,.7,-.6);
  for(const yaw of [90,145,270])for(const tilt of [0,15,90]){
    Object.assign(block,{tilt,yaw,lift:.03,roll:11,height:.085});
    layout([box,block]);
    const aimed={...box,...pointRayAt(box,block)},beam=rayEmission(aimed);
    const q=new Quaternion().setFromEuler(new Euler(block.roll*rad,yaw*rad,tilt*rad,'YZX'));
    const center=base(block).add(new Vector3(0,block.height/2,0).applyQuaternion(q));
    check(beam.dir,center.sub(beam.origin).normalize());
    assert.ok(Math.min(aimed.y,beam.origin.y)>box.length/2*Math.sin(aimed.tilt*rad));
    assert.equal(spatialLight([aimed,block])[0].hitId,block.id)
  }
});

test('Pointing at a water surface keeps the chosen side and clears a high rim',()=>{
  const box=make('RayBox',1,-.36,.04),cup=make('GraduatedBeaker',2);
  cup.waterFill=28;layout([box,cup]);
  const aimed={...box,...pointRayAt(box,cup)},rays=spatialLight([aimed,cup]);
  near(aimed.x,box.x);near(aimed.z,box.z);
  assert.equal(rays[0].hitId,cup.id);
  check(new Vector3(...rays[0].b),new Vector3(cup.x,waterSpec(cup).level,cup.z));
  assert.ok(rays[0].refraction)
});

test('Only a coplanar aligned protractor bench switches to the horizontal port',()=>{
  const parts=layout(toolPlan([],{id:'refraction',center:{x:1,z:1}},make));
  const [box,block,dial]=parts;
  assert.equal(guidedRay(parts),true);
  const {origin,dir}=rayEmission(box,parts);
  near(origin.y,block.y+.024);near(dir.y,0);
  const atSplit=base(block);atSplit.y+=.024;
  check(atSplit.sub(origin).normalize(),dir);
  assert.equal(guidedRay([box,block]),false);
  for(const [p,k,x] of [[box,'lift',.3],[box,'yaw',15],[block,'z',.1],[block,'tilt',44],[dial,'x',2]]){
    const value=p[k];p[k]+=x;layout(parts);
    assert.equal(guidedRay(parts),false);
    check(rayEmission(box,parts).dir,rayEmission(box).dir);
    p[k]=value;layout(parts);
    assert.ok(guidedRay(parts))
  }
});

test('The visible aperture and emitted ray agree on and off the protractor',()=>{
  const tool=toolByKind('RayBox');
  for(const guided of [true,false])for(const angle of [5,30,45,80]){
    const parts=layout(toolPlan([],{id:'refraction',values:{angle},center:{x:.1,z:0,yaw:23}},make));
    const [box]=parts;
    if(!guided){box.tilt=137;layout(parts)}
    assert.equal(guidedRay(parts),guided);
    const disks=[];
    tool.build(null,{angle,guided},{
      box:()=>new Object3D(),
      disk:(_,c,x,y,z,r,h)=>{
        const part=new Object3D();part.position.set(x,y,z);
        disks.push({part,h});return part
      }
    });
    const {origin,dir}=rayEmission(box,parts);
    // Each cylinder's exposed face is half its length along local +Y.
    const q=new Quaternion().setFromEuler(new Euler(0,box.yaw*rad,box.pitch*rad,'YZX'));
    const coincides=disks.some(({part,h})=>{
      const axis=new Vector3(0,1,0).applyQuaternion(part.quaternion);
      const face=part.position.clone().addScaledVector(axis,h/2).applyQuaternion(q).add(base(box));
      return face.distanceTo(origin)<1e-7&&axis.applyQuaternion(q).distanceTo(dir)<1e-7
    });
    assert.ok(coincides)
  }
});
