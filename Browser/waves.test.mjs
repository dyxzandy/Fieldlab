import {test} from 'node:test';
import assert from 'node:assert/strict';
import {waves} from './waves.js';

const lab=id=>waves.find(l=>l.id===id);
const params=(id,overrides={})=>({...Object.fromEntries(lab(id).controls.map(c=>[c[0],c[6]])),...overrides});
const measure=(id,p={})=>lab(id).measure(params(id,p)).map(([,x])=>x);
const near=(a,b)=>assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)),a+' vs '+b);

test('Fixed string resonances have n half-wavelengths and frequency proportional to √T',()=>{
  const [speed,wavelength,freq,ms,nodes]=measure('string');
  near(speed,100);near(wavelength,.8);near(freq,125);near(ms,8);assert.equal(nodes,4);
  near(measure('string',{tension:10})[2],freq/2);
  near(measure('string',{mode:1})[2],freq/3)
});
test('A tube closed at one end supports odd harmonics and a quarter-wave fundamental',()=>{
  const [c,lambda,f]=measure('resonance',{mode:1,temp:0});
  near(c,331.3);near(lambda,2);near(f,165.65);
  for(let mode=1;mode<=5;mode++){
    const [,l,frequency,h]=measure('resonance',{mode,temp:0});
    assert.equal(h,2*mode-1);near(frequency,h*f);near(l,lambda/h)
  }
  assert.ok(measure('resonance',{mode:1,temp:25})[2]>f)
});
test('Ripple path lengths and source phase jointly control interference',()=>{
  const [a,b,d,A]=measure('ripple',{x:0});near(a,b);near(d,0);near(A,2);
  near(measure('ripple',{x:0,phase:180})[3],0);
  near(measure('ripple',{x:0,phase:90})[3],Math.SQRT2);
  // A 3,4,5 triangle scaled to a 15 cm offset gives paths 25 and 15.
  const [r1,r2,,node]=measure('ripple',{spacing:20,x:10,lambda:4});
  near(r1,25);near(r2,15);near(node,0)
});
test('The Coulomb force is signed, follows inverse square and scales inversely with permittivity',()=>{
  const [f,e,E,V]=measure('charges');
  near(f,-3.59502071692);near(e,-898.75517923);near(V,0);assert.ok(E>0);
  near(measure('charges',{distance:50})[0],f/4);
  near(measure('charges',{epsilon:4})[0],f/4);
  const same=measure('charges',{second:5});
  near(same[0],-f);near(same[2],0);near(measure('charges',{first:0})[0],0)
});
test('Atwood tension satisfies both free-body equations and the final kinetic energy matches the drop',()=>{
  const [a,T,t,speed]=measure('pulley');
  near(T-.15*9.81,.15*a);near(.2*9.81-T,.2*a);
  near(a*t*t/2,.5);near(.5*.35*speed**2,.05*9.81*.5);
  const [a2,T2]=measure('pulley',{left:200,right:150});
  near(a2,-a);near(T2,T);
  const balanced=measure('pulley',{left:200});near(balanced[1],.2*9.81);
  assert.equal(balanced[2],null);assert.equal(measure('pulley',{gravity:0})[2],null)
});
