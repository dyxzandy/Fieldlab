import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,tick} from './model.js';
import {environment} from './lessons.js';
import {previewEnergy,kineticEnergy} from './kinetic.js';
import {makeTrace} from './plots.js';
import {sampleBody,sampleCsv,sampleColumns,derivedColumns} from './measurements.js';

const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const vacuum={...environment(4),gravity:0};
const read=(p,metric)=>makeTrace({samples:[{t:0,data:{1:sampleBody(p,0)}}]},{id:1,mass:p.mass,gravity:0},metric).points[0].value;

test('A wheel spinning in place stores kinetic energy and coasts without drag',()=>{
  const p={...make('Wheel',1),spinZ:720,lift:1,yaw:45};
  const parts=layout([p]);
  const energy=.25*p.mass*(p.length/2)**2*(4*Math.PI)**2;
  near(previewEnergy(parts,p),energy);
  tick(parts,0,vacuum);
  for(let i=0;i<480;i++)tick(parts,1/240,vacuum);
  near(kineticEnergy(p),energy);
  near(read(p,'translational'),0);
  near(read(p,'rotational'),energy);
  near(read(p,'kineticGravity'),energy)
});

test('Graph, live energy and export agree on a moving spinning ball',()=>{
  const p={...make('Ball',1),lift:.5,speed:1,spinY:360,scale:1.5,mass:.4};
  const parts=layout([p]),linear=.5*p.mass,rot=.2*p.mass*(p.length*p.scale*.5)**2*(2*Math.PI)**2;
  near(previewEnergy(parts,p),linear+rot);
  tick(parts,0,vacuum);
  near(read(p,'translational'),linear);
  near(read(p,'rotational'),rot);
  near(read(p,'energy'),linear+rot);
  const names=[...sampleColumns,...derivedColumns],csv=sampleCsv(sampleBody(p,0),p.mass);
  for(const [id,expected] of [['kinetic_energy_J',linear+rot],['translational_energy_J',linear],['rotational_energy_J',rot]])
    near(+csv[names.indexOf(id)],expected,1e-6);
});

test('Spin preview respects a world lock and a mounted load',()=>{
  const p={...make('Cart',1),spinX:360,yaw:90,locks:32};
  const parts=layout([p,make('Mass',2)]);
  assert.equal(parts[1].mount,1);
  near(previewEnergy(parts,p),0);
  p.locks=0;layout(parts);
  const expected=previewEnergy(parts,p);
  tick(parts,0,vacuum);
  assert.ok(expected>0);
  near(kineticEnergy(p),expected)
});
