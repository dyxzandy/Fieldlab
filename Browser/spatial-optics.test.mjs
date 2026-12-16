import {ToolLines} from './tool-render.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,tick} from './model.js';
import {aimRayAtWater,rayEmission} from './ray-aim.js';
import {waterPreview} from './water-drop.js';
import {waterSpec} from './water.js';
import {environment} from './lessons.js';
import {Vector3} from 'three';
import {toolPlan,allTools,toolGroups} from './tools.js';
import {toolPoints} from './tool-points.js';
import {spatialLight,sensorIrradiance} from './spatial-optics.js';

const {point}=toolPoints({all:allTools});
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' vs '+y);
const at=(p,x,y,z)=>Object.assign(p,{x,lift:y,z,free:true});
const rayHeight=([x,y,z],[u,v,w],pos)=>[y+(pos-x)*(v-y)/(u-x),z+(pos-x)*(w-z)/(u-x)];

test('Guided and standalone sources trace from the same aperture and illuminate real targets',()=>{
  for(const id of ['grating','interference','polarizers']){
    const parts=layout(toolPlan([],{id,center:{x:1,z:0}},make));
    const paths=spatialLight(parts);
    assert.ok(paths.some(r=>r.hitId===parts.at(-1).id&&r.activeHit));
    assert.deepEqual(spatialLight(parts,toolGroups(parts)),paths);
    assert.deepEqual(spatialLight(parts,[]),paths);
    const source=parts[0];
    const rays=spatialLight([source]);
    assert.equal(rays.length,3);
    assert.deepEqual(rays[0].a,point(source,.07,.16,0));
    for(const {a,b} of rays){near(b[0]-a[0],3);near(b[1],a[1]);near(b[2],a[2])}
  }
});

test('Free beams stop at the nearest moving object, pass through a gate opening and reach the screen',()=>{
  const lamp=make('GratingSource',1),gate=make('Gate',2,.2),screen=make('AngleScreen',3,.8);
  const b=at(make('Block',4),.46,.13,0),parts=layout([lamp,screen,gate,b]);
  const before=structuredClone(parts);
  near(spatialLight(parts)[0].b[0],.46-b.length/2);
  assert.deepEqual(parts,before);
  b.z+=.2;
  near(spatialLight(parts)[0].b[0],.8-.0095);
  b.z=0;b.quat=[0,Math.SQRT1_2,0,Math.SQRT1_2];
  near(spatialLight(parts)[0].b[0],.46-b.width/2)
});

test('Converging and diverging lenses focus in front of and behind the principal plane',()=>{
  const lamp=make('SlitSource',1),lens=make('GlassLens',2,.3);
  for(const power of [5,-5,10]){
    lens.params.power=power;
    const rays=spatialLight([lamp,lens]);
    assert.equal(rays.length,6);
    for(const {a,b} of rays.filter((_,i)=>i%2)){
      near(a[0],.3);
      const [y,z]=rayHeight(a,b,.3+1/power);near(y,.16);near(z,0)
    }
  }
  lens.z=.12;assert.equal(spatialLight([lamp,lens]).length,3);
  lens.width*=2;assert.equal(spatialLight([lamp,lens]).length,6)
});

test('A plane mirror turns a beam through 90 degrees. A concave mirror has focus R/2',()=>{
  const lamp=make('PolarLamp',1),mirror=make('CurvedMirror',2,.5);
  mirror.yaw=45;mirror.params.curvature=0;
  const turned=spatialLight([lamp,mirror])[1];
  near(turned.b[0],.5);near(turned.b[1],.16);assert.ok(turned.b[2]>2);
  mirror.yaw=0;mirror.params.curvature=2.5;
  const rays=spatialLight([lamp,mirror]);
  for(const {a,b} of rays.filter((_,i)=>i%2)){
    near(a[0],.5);near(b[0],.07);
    const [y,z]=rayHeight(a,b,.3);near(y,.16);near(z,0)
  }
});

test('Source height, orientation and wavelength follow the object. The table stops a downward beam',()=>{
  const lamp=Object.assign(make('GratingSource',1),{yaw:90,height:.304,lift:.08,scale:1.2});
  const parts=layout([lamp]);
  lamp.params.wavelength=430;
  const [{a,b,color}]=spatialLight(parts);
  near(a[1],.08+1.2*.16*.304/.201);
  near(b[2],a[2]-3);
  lamp.params.wavelength=650;lamp.tilt=-35;
  const [ray]=spatialLight(layout(parts));
  near(ray.b[1],0);
  assert.notEqual(color,ray.color)
});

test('Two crossed filters extinguish independent light while aligned filters pass it',()=>{
  const lamp=make('PolarLamp',1),a=make('PolarizerA',2,.2),b=make('PolarizerB',3,.4);
  a.params.first=0;b.params.middle=90;
  const crossed=spatialLight([lamp,a,b]);
  assert.equal(crossed.length,6);near(crossed[1].b[0],.4);
  b.params.middle=0;
  const aligned=spatialLight([lamp,a,b]);
  assert.equal(aligned.length,9);near(aligned[2].b[0],3.07);
  assert.ok(aligned[1].radius<aligned[0].radius)
});

const rad=Math.PI/180;
const direction=r=>new Vector3(...r.b).sub(new Vector3(...r.a)).normalize();
const primary=lines=>lines.filter(r=>!r.branch);
test('A ray box emits from its cap with no preset, including after a turn in flight',()=>{
  const box=make('RayBox',1);
  Object.assign(box,{x:1.14,z:.73,lift:.47,tilt:145,roll:15,yaw:38,scale:1.25,height:.105});
  const parts=layout([box]);
  for(const rotation of [null,[0,0,-Math.SQRT1_2,Math.SQRT1_2]]){
    box.quat=rotation;
    const before=structuredClone(parts),beams=spatialLight(parts);
    const {origin,dir}=rayEmission(box);
    assert.equal(beams.length,1);
    assert.deepEqual(beams[0].a,origin.toArray());
    near(direction(beams[0]).dot(dir),1);
    assert.equal(beams[0].sourceId,box.id);assert.equal(beams[0].hitId,null);
    assert.deepEqual(parts,before)
  }
});

test('Standalone ray box refracts into all four open vessels and reflects off the actual water surface',()=>{
  for(const kind of ['GraduatedBeaker','HotBeaker','CoolBeaker','RippleTank']){
    const v=make(kind,1,.6,.45),box=make('RayBox',2);
    Object.assign(v,{yaw:89,width:v.width*1.8,length:v.length*1.4,height:v.height*.83,scale:.8});
    const parts=layout([v,box]),water=waterSpec(v);
    Object.assign(box,aimRayAtWater(box,v,null,27,118));layout(parts);
    const beams=spatialLight(parts,[],waterPreview(parts));
    const [entry,inWater]=beams,r=entry.refraction;
    assert.equal(entry.hitId,v.id);assert.equal(r.id,v.id);assert.equal(r.surface,'water');
    near(entry.b[0],v.x);near(entry.b[1],v.y+water.level);near(entry.b[2],v.z);
    assert.deepEqual(inWater.a,entry.b);
    near(r.incident,27);near(r.to,1.333);near(r.from,1);
    near(Math.sin(rad*r.incident),1.333*Math.sin(rad*r.transmitted));
    near(-direction(inWater).y,Math.cos(rad*r.transmitted));
    assert.ok(r.power>.02&&r.power<.026);
    const reflected=beams.find(r=>r.branch);
    near(direction(reflected).y,-direction(entry).y);
    assert.ok(reflected.radius<entry.radius);
    if(kind==='RippleTank'){
      near(inWater.b[1],water.bottom);assert.equal(inWater.hitId,v.id);
      assert.equal(inWater.refraction,undefined)
    }else{
      assert.equal(inWater.refraction.surface,'bottom');
      near(inWater.refraction.transmitted,27)
    }
  }
});

test('Refraction follows displaced liquid while editing and running, and a submerged body intercepts the ray',()=>{
  const v=make('GraduatedBeaker',1),box=make('RayBox',2),marble=make('Marble',3);
  const parts=layout([v,box,at(marble,0,.022,0)]);
  Object.assign(box,aimRayAtWater(box,v,null,0));layout(parts);
  const preview=waterPreview(parts),design=spatialLight(parts,[],preview);
  assert.equal(design.length,2);
  assert.ok(design[0].b[1]>waterSpec(v).level);
  near(design[0].b[1],preview.get(v.id).water.level);
  assert.equal(design[1].hitId,marble.id);
  near(design[1].b[1],marble.y+marble.height*marble.scale);
  tick(parts,0,environment(4));
  const live=spatialLight(parts,[],preview);
  near(live[0].b[1],v.water.level);
  assert.equal(live[1].hitId,marble.id);
  v.water.volume=0;
  const empty=spatialLight(parts,[],preview);
  assert.equal(empty.length,1);
  assert.equal(empty[0].hitId,marble.id)
});

test('Total internal reflection turns an underwater ray back down at a supercritical angle',()=>{
  const v=make('GraduatedBeaker',1),box=make('RayBox',2),a=60*rad;
  v.length*=2;
  Object.assign(box,{tilt:60,lift:.07,x:box.height*Math.sin(a)});
  const [incoming,bounce]=spatialLight(layout([box,v]));
  const r=incoming.refraction;
  assert.equal(r.surface,'water');near(r.incident,60);
  assert.equal(r.transmitted,null);assert.equal(r.reflected,true);near(r.power,1);
  near(direction(bounce).x,direction(incoming).x);
  near(direction(bounce).y,-direction(incoming).y)
});

test('The interface normal follows the water plane as a beaker tilts, including under horizontal gravity',()=>{
  const v=make('GraduatedBeaker',1),box=make('RayBox',2);
  v.tilt=12;v.lift=.1;
  Object.assign(box,{tilt:180,lift:.49,x:-.025});
  const parts=layout([v,box]);
  for(const gravityX of [0,2.8]){
    const preview=waterPreview(parts,{gravity:9.81,gravityX});
    const [entry,exit]=spatialLight(parts,[],preview);
    assert.equal(entry.refraction.surface,'water');
    near(entry.refraction.incident,Math.atan2(gravityX,9.81)/rad);
    if(!gravityX){
      assert.equal(exit.refraction.surface,'bottom');
      near(exit.refraction.incident,v.tilt)
    }
  }
});

test('Light travels both ways through clear beaker walls and bends at the cylindrical water boundary',()=>{
  const lamp=make('GratingSource',1,-.4,.038),v=make('GraduatedBeaker',2);
  lamp.height*=.5;
  const parts=layout([lamp,v]);
  const [entry,exit,after]=primary(spatialLight(parts));
  assert.equal(entry.refraction.surface,'side');near(entry.refraction.to,1.333);
  assert.equal(exit.refraction.surface,'side');near(exit.refraction.from,1.333);
  near(entry.refraction.incident,Math.asin(.038/.083)/rad);
  near(exit.refraction.transmitted,entry.refraction.incident);
  assert.ok(direction(after).z<0);
  v.waterFill=0;
  const beams=spatialLight(parts);
  assert.equal(beams.length,3);
  near(direction(beams[0]).x,1)
});

test('The optical block and the original aligned refraction experiment use the same physical interfaces',()=>{
  const lamp=make('RayBox',1),glass=make('OpticalBlock',2);
  Object.assign(lamp,{tilt:-90,yaw:315,lift:.024,x:-.3,z:-.3});
  const solo=spatialLight(layout([lamp,glass]))[0];
  assert.equal(solo.refraction.surface,'media');
  near(solo.refraction.incident,45);
  for(const values of [{angle:45,n1:1,n2:1.5},{angle:55,n1:1.5,n2:1}]){
    const parts=layout(toolPlan([],{id:'refraction',values,center:{x:0,z:0}},make));
    const path=primary(spatialLight(parts)),seam=path.find(l=>l.refraction?.surface==='media');
    near(seam.refraction.incident,values.angle);
    const ratio=values.n1*Math.sin(values.angle*rad)/values.n2;
    if(ratio>1)assert.equal(seam.refraction.transmitted,null);
    else near(seam.refraction.transmitted,Math.asin(ratio)/rad)
  }
});

test('Neither guided nor mixed lamps auto-steer, bypass a blocker, or leave stale screen marks',()=>{
  for(const id of ['interference','grating','polarizers']){
    const parts=toolPlan([],{id,center:{x:0,z:0}},make);
    const lamp=parts[0],screen=parts.at(-1),lines=new ToolLines();
    const sample=()=>{
      layout(parts);
      lines.setGroups(toolGroups(parts),parts);
      // No duplicate ideal paths drawn on top of measured ones.
      assert.equal(lines.children.filter(m=>m.visible).length,lines.rays.length);
      return lines.rays
    };
    const detected=()=>sample().some(r=>r.hitId===screen.id&&r.activeHit);
    assert.ok(detected());
    const wall=Object.assign(make('Wall',40,lamp.x+.101),{height:.4,yaw:90,length:.42,width:.02});
    parts.push(wall);
    assert.ok(!detected());
    assert.equal(sample().length,3);
    for(const ray of sample())near(ray.b[0],wall.x-wall.width/2);
    // Even a completely covered aperture must start tracing again
    // when a moving obstruction uncovers it during the same trial.
    wall.x=lamp.x+.071;
    assert.equal(sample().length,0);
    assert.ok(lines.rigs.length);
    parts.pop();lamp.yaw=180;
    assert.ok(!detected());
    for(const ray of sample())assert.ok(ray.b[0]<lamp.x);
    lamp.yaw=0;screen.z=1.8;
    assert.ok(!detected());
    screen.z=0;
    for(const p of parts)p.station=p.id;
    assert.ok(detected());
    parts.shift();
    assert.equal(sample().length,0)
  }
});

test('A photometer follows actual polarization, occlusion and orientation and counts one lamp once',()=>{
  const parts=toolPlan([],{id:'polarizers',center:{x:0,z:0}},make);
  const [lamp,a,b,c,sensor]=parts;
  const read=()=>sensorIrradiance(spatialLight(layout(parts)),sensor);
  near(read(),12.5);
  b.z=.3;near(read(),0);
  c.z=.3;near(read(),50);
  a.z=.3;near(read(),100);
  lamp.params.input=350;near(read(),350);
  sensor.yaw=180;near(read(),0);
  assert.ok(spatialLight(parts).some(r=>r.hitId===sensor.id&&!r.activeHit));
  sensor.yaw=0;sensor.lift=.10;near(read(),0);
  sensor.lift=0;parts.push(make('Ball',6,.3));parts.at(-1).scale=2;
  near(read(),0);
  parts.pop();lamp.kind='SlitSource';lamp.params={wavelength:520};
  assert.equal(read(),null)
});

test('Diffraction maxima land where the beam reaches the screen, not on a stored position',()=>{
  for(const id of ['interference','grating']){
    const parts=toolPlan([],{id,center:{x:0,z:0}},make);
    const [lamp,plate,screen]=parts;
    const sample=()=>spatialLight(layout(parts)).find(r=>r.order===1&&r.screen);
    const ratio=id==='grating'?lamp.params.wavelength*plate.params.density*1e-6:
      lamp.params.wavelength*1e-6/plate.params.separation;
    const initial=sample();
    near(direction(initial).z,ratio);
    near(initial.screen.z,(screen.x-plate.x-.0095)*ratio/Math.sqrt(1-ratio**2));
    screen.x=(screen.x+plate.x)/2;
    near(sample().screen.z,(screen.x-plate.x-.0095)*ratio/Math.sqrt(1-ratio**2));
    plate.z=.28;
    assert.equal(sample(),undefined);
    assert.ok(spatialLight(parts).some(r=>r.screen&&r.order==null));
    if(id==='grating'){
      plate.z=0;plate.params.density=1600;lamp.params.wavelength=750;
      assert.deepEqual(spatialLight(parts).filter(r=>r.order!=null).map(r=>r.order),[0])
    }
  }
});
