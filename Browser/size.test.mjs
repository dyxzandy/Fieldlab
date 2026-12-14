import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera} from 'three';
import {make,layout,attach,center} from './model.js';
import {setSizeCm,sizeFields,resetSize} from './catalog.js';
import {projectAxes,handleValue} from './resize-handles.js';
import {decodeDesign,encodeDesign,editableDiagram} from './design-files.js';
import {preset as circuit} from './circuit.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const scene=parts=>({parts:layout(parts),lesson:0,settings:{gravity:9.81,gravityX:0,gravityZ:0,rails:false,bounce:.25,friction:.3}});
test('Effective dimensions and loaded positions follow independent local axes and uniform scale',()=>{
  const cart=make('Cart',1),load=make('Mass',2);
  const parts=layout([cart,load]);
  assert.equal(load.mount,1);
  cart.scale=1.5;
  for(const [key,value] of [['length',33],['width',20],['height',18]])setSizeCm(cart,key,value);
  layout(parts,cart.id);
  close(load.y,.18);
  close(cart.width*cart.scale,.2);
  close(center(cart).y,.09);
  close(cart.mass,.5);
  close(cart.payload,.5);
  resetSize(cart);layout(parts,cart.id);
  close(load.y,.078);close(cart.length,.16);close(cart.scale,1)
});
test('Round geometry keeps real diameters and changing rise sets the ramp incline',()=>{
  for(const k of ['Ball','Marble','Puck','Cylinder','Mass','Wheel','Hoop','Cone','Post','Anchor']){
    const p=make(k,1);
    setSizeCm(p,'length',p.length*130);
    if(['Hoop','Wheel','Ball','Marble'].includes(k))close(p.height,p.length);
    if(!['Hoop','Wheel'].includes(k))close(p.width,p.length)
  }
  const ramp=make('Ramp',1);
  setSizeCm(ramp,'length',60);setSizeCm(ramp,'height',60);
  close(ramp.angle,45);
  setSizeCm(ramp,'length',80);close(ramp.height,.8);
  resetSize(ramp);close(ramp.angle,45);close(ramp.height,.54)
});
test('All 28 physical kinds keep their size through editable SVG, including old file defaults',()=>{
  const kinds='Cart Block Mass Ramp Mat Ball Marble Cylinder Puck Domino Plank Crate Wheel Cone Hoop Beam Platform Wall Bumper Post Steps Wedge Trampoline Conveyor Ice Sand Anchor Gate'.split(' ');
  const parts=kinds.map((k,i)=>make(k,i+1,i*5));
  for(const p of parts){
    for(const field of sizeFields(p))setSizeCm(p,field.key,field.value*1.32)
  }
  const json=encodeDesign(scene(parts),false);
  const result=decodeDesign(editableDiagram('<svg></svg>',json)).data.parts;
  for(const [i,p] of parts.entries()){
    for(const key of ['length','width','height','scale','angle','mass'])close(p[key],result[i][key])
  }
  const saved=JSON.parse(json);
  const first=saved.mechanics.parts[0];
  delete first.width;delete first.height;
  const cart=decodeDesign(JSON.stringify(saved)).data.parts[0];
  close(cart.width,.105);close(cart.height,.078);
  first.width=-.1;
  assert.throws(()=>decodeDesign(JSON.stringify(saved)));
  assert.equal(kinds.length,28)
});
test('Circuit size persists independently of electrical state and old files open at 100%',()=>{
  const c=circuit(0);
  Object.assign(c.parts[1],{scaleX:1.4,scaleY:.75,scaleZ:1.05});
  const raw=JSON.parse(encodeDesign(c,true));
  const d=decodeDesign(JSON.stringify(raw)).data;
  close(d.parts[1].current,c.parts[1].current);
  close(d.parts[1].scaleZ,1.05);
  const p=raw.circuit.parts[1];
  delete p.scaleX;
  close(decodeDesign(JSON.stringify(raw)).data.parts[1].scaleX,1);
  p.scaleY=5;
  assert.throws(()=>decodeDesign(JSON.stringify(raw)))
});
test('A resized body keeps its connection and does not rewrite spring rest length',()=>{
  const list=[make('Anchor',1),make('Block',2,.4)];
  const spring=attach(layout(list),'Spring',3,1,2),length=spring.length;
  list.push(spring);
  setSizeCm(list[1],'height',18);
  layout(list,2);close(spring.length,length);
  assert.equal(sizeFields(spring).length,0)
});
test('Projected grip movement follows rotated geometry and clamps at the dimension limits',()=>{
  const cam=new PerspectiveCamera(30,1,.01,100);cam.position.set(0,.7,1);cam.lookAt(0,0,0);cam.updateMatrixWorld();
  const m=new Group();m.userData.part=make('Block',1);m.updateMatrixWorld();
  const [x,z,y]=projectAxes(m,cam,500,500,false);
  close(x.ux,1);close(y.uy,-1);close(z.uy,1);
  m.rotation.y=Math.PI/2;m.updateMatrixWorld();
  const [turned]=projectAxes(m,cam,500,500,false);
  close(turned.uy,-1);
  const start={value:10,axis:x,min:5,max:30};
  close(handleValue(start,0,99),10);close(handleValue(start,10000,0),30);
  close(handleValue(start,-10000,0),5)
});
