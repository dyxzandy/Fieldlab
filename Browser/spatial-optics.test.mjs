import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout} from './model.js';
import {toolPlan,allTools} from './tools.js';
import {toolPoints} from './tool-points.js';
import {spatialLight} from './spatial-optics.js';

const {point}=toolPoints({all:allTools});
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' vs '+y);
const at=(p,x,y,z)=>Object.assign(p,{x,lift:y,z,free:true});
const rayHeight=([x,y,z],[u,v,w],pos)=>[y+(pos-x)*(v-y)/(u-x),z+(pos-x)*(w-z)/(u-x)];

test('All three standalone sources emit from their own apertures and leave guided setups alone',()=>{
  for(const id of ['grating','interference','polarizers']){
    const parts=layout(toolPlan([],{id,center:{x:1,z:0}},make));
    assert.deepEqual(spatialLight(parts),[]);
    assert.deepEqual(spatialLight(parts,[{uid:parts[0].station}]),[]);
    assert.ok(spatialLight(parts,[]).length>=3);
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
