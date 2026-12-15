import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {kits,rigs} from './tools-induction.js';
import {induction} from './induction.js';
import {defaults} from './investigations.js';

function mesh(g,geometry,material,x,y,z,rx=0,ry=0,rz=0){
  const m=new THREE.Mesh(geometry,material?.isMaterial?material:api.material(material));
  m.position.set(x,y,z);m.rotation.set(rx,ry,rz);g.add(m);return m
}
const api={THREE,mesh,
  box:(g,c,x,y,z,l,h,w,r,tilt)=>mesh(g,new THREE.BoxGeometry(l,h,w),c,x,y,z,0,0,tilt),
  disk:(g,c,x,y,z,r,h,n,rx)=>mesh(g,new THREE.CylinderGeometry(r,r,h,n),c,x,y,z,rx),
  material:color=>new THREE.MeshStandardMaterial({color}),
  label:()=>new THREE.MeshStandardMaterial({transparent:true}),
  skin:(g,c,x,y,z,w,h,rx)=>mesh(g,new THREE.PlaneGeometry(w,h),c,x,y,z,rx)
};
const pose=id=>kits[id].map(({at:[x,z,y=0],size:[length,width,height]})=>({x,y,z,length,width,height}));
test('Electrical equipment models are separately pickable and fit their declared envelopes',()=>{
  const allKinds=new Set();
  for(const lab of induction){
    const list=kits[lab.id];
    assert.deepEqual(list.flatMap(d=>d.keys).sort(),lab.controls.map(([k])=>k).sort());
    for(const d of list){
      assert.ok(!allKinds.has(d.kind));allKinds.add(d.kind);
      const [l,w,h]=d.size;
      for(const k of [3,4,6]){
        const g=new THREE.Group(),v=Object.fromEntries(lab.controls.map(c=>[c[0],c[k]]));
        d.build(g,v,api);
        assert.ok(g.children.some(o=>o.isMesh&&!o.material.transparent));
        const {min,max}=new THREE.Box3().setFromObject(g,true);
        assert.ok(Math.max(-min.x,max.x)<=l/2+1e-6,d.kind+' length');
        assert.ok(Math.max(-min.z,max.z)<=w/2+1e-6,d.kind+' width');
        assert.ok(min.y>=-1e-6&&max.y<=h+1e-6,d.kind+' height')
      }
    }
  }
});
test('Removing independent instruments never leaves invalid or orphaned wires',()=>{
  for(const lab of induction){
    const list=pose(lab.id);
    for(let mask=0;mask<2**list.length;mask++){
      const subset=list.map((p,i)=>mask&(1<<i)?p:null);
      const lines=rigs[lab.id].lines(subset,defaults(lab),.01);
      if(!mask)assert.equal(lines.length,0);
      assert.ok(lines.length<=80);
      for(const {a,b,radius} of lines)assert.ok(radius>0&&[...a,...b,radius].every(Number.isFinite))
    }
  }
});
test('Induction coil area and speed determine the rotating loop geometry',()=>{
  const p=pose('faraday'),v={...defaults(induction.find(l=>l.id==='faraday')),area:100,rate:1};
  const line=t=>rigs.faraday.lines(p,v,t)[0];
  const a=line(0),b=line(1);
  assert.ok(Math.abs(a.a[2]-(p[0].z-.05))<1e-8);
  assert.ok(Math.abs(b.a[0]-(p[0].x-.05))<1e-8);
  assert.ok(Math.abs(a.b[1]-a.a[1]-.1)<1e-8)
});
test('Transformer leads stay on a moved, rotated and resized source',()=>{
  const p=pose('transformer'),v=defaults(induction.find(l=>l.id==='transformer'));
  Object.assign(p[3],{scale:2,yaw:90,x:.9,y:.28,z:-.78,length:p[3].length*1.5});
  const {a}=rigs.transformer.lines(p,v,.35)[0];
  const expected=[.9+.062*2,.28+.04*2,-.78+.057*3];
  a.forEach((component,i)=>assert.ok(Math.abs(component-expected[i])<1e-8))
});
test('A longer wavelength can halt emission without turning off the lamp',()=>{
  const p=pose('photoelectric'),v=defaults(induction.find(l=>l.id==='photoelectric'));
  const lines=nm=>rigs.photoelectric.lines(p,{...v,wavelength:nm},.55);
  const blue=lines(405),red=lines(740);
  assert.notEqual(blue[0].color,red[0].color);
  assert.equal(blue.length-red.length,2+v.photons)
});
test('Disconnected displays avoid ghost readings',()=>{
  for(const [id,kind,unit] of [['transformer','AcMeter','V'],['photoelectric','Nanoammeter','nA']]){
    const d=kits[id].find(d=>d.kind===kind),v=defaults(induction.find(l=>l.id===id));
    const texts=[];
    for(const complete of [false,true]){
      d.build(new THREE.Group(),{...v,complete},{...api,label:text=>{texts.push(text);return api.label()}});
    }
    assert.equal(texts[0],'— '+unit);
    assert.match(texts[1],/^\d/)
  }
});
