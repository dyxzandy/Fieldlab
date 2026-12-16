import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {kits,rigs} from './tools-waves.js';
import {waves} from './waves.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' differs from '+b);
const values=(id,i=6)=>Object.fromEntries(waves.find(l=>l.id===id).controls.map(c=>[c[0],c[i]]));
const api={
  THREE,material:color=>new THREE.MeshStandardMaterial({color}),
  mesh(g,geometry,color,x,y,z,rx=0,ry=0,rz=0){
    const part=new THREE.Mesh(geometry,color.isMaterial?color:api.material(color));
    part.position.set(x,y,z);part.rotation.set(rx,ry,rz);g.add(part);return part
  },
  box(g,c,x,y,z,l,h,w,r,a){return api.mesh(g,new THREE.BoxGeometry(l,h,w),c,x,y,z,0,0,a)},
  disk(g,c,x,y,z,r,h,n,rx){return api.mesh(g,new THREE.CylinderGeometry(r,r,h,n),c,x,y,z,rx)}
};
const place=(id,v=values(id))=>(rigs[id].place?.(v)||kits[id].map(d=>d.at)).map(([x,z,lift=0],i)=>({
  kind:kits[id][i].kind,x,z,lift
}));

test('Each vibration, wave, electrostatic or pulley setting belongs to a separate pickable model',()=>{
  const names=new Set();
  for(const [id,kit] of Object.entries(kits)){
    assert.deepEqual(kit.flatMap(d=>d.keys).sort(),Object.keys(values(id)).sort());
    for(const d of kit){
      assert.ok(!names.has(d.kind));names.add(d.kind);
      for(const index of [3,4,6]){
        const g=new THREE.Group();d.build(g,values(id,index),api);
        assert.ok(g.children.some(m=>m.isMesh&&!m.material.transparent));
        const b=new THREE.Box3().setFromObject(g,true),[l,w,h]=d.size;
        const fits=(min,max)=>min>=-1e-6&&max>=-1e-6;
        assert.ok(fits(b.min.x+l/2,l/2-b.max.x)&&fits(b.min.y,h-b.max.y)&&fits(b.min.z+w/2,w/2-b.max.z),
          d.name+' exceeds bounds '+JSON.stringify(b))
      }
    }
  }
});

test('Wave rigs accept incomplete setups and preserve their measurements after 3D placement',()=>{
  for(const [id,rig] of Object.entries(rigs)){
    for(const index of [3,4,6]){
      const v=values(id,index),full=place(id,v);
      for(let mask=0;mask<(1<<full.length);mask++){
        const parts=full.map((p,i)=>mask&(1<<i)?null:p);
        const segments=rig.lines(parts,v,.48);
        assert.ok(segments.length<=80);
        if(!mask)assert.ok(segments.length>0);
        for(const s of segments)assert.ok([...s.a,...s.b,s.radius].every(Number.isFinite));
        for(const key of Object.keys(parts)){
          const changed=rig.infer?.(parts,v,+key)??{};
          for(const [k,n] of Object.entries(changed)){
            assert.ok(Number.isFinite(n));
            if(!mask)near(n,v[k])
          }
        }
      }
    }
  }
});

test('Dragged string, tube, dipper and charge instruments update their geometric controls',()=>{
  const s=place('string');s[1].x+=.3;
  near(rigs.string.infer(s,{},1).length,1.5);
  const r=place('resonance');
  for(const p of r){p.yaw=90;p.z=-p.x;p.x=0}
  r[2].z+=.12;
  near(rigs.resonance.infer(r,{},2).length,38);
  const tank=place('ripple');tank[3].x-=.12;tank[3].z+=.04;
  const p=rigs.ripple.infer(tank,{},3);
  near(p.x,-8);near(p.y,19);
  const pair=place('charges');pair[1].z=-.25;
  const changes=rigs.charges.infer(pair,{},1);
  near(changes.distance,25*Math.SQRT2);near(changes.angle,45);near(changes.y,-12.5)
});

test('The force gauge needle responds to signed physical readings and returns to zero without a pair',()=>{
  const g=new THREE.Group();
  kits.charges.find(d=>d.kind==='CoulombGauge').build(g,values('charges'),api);
  const needle=g.children.find(child=>child.isGroup);
  const display=g.userData.display;
  near(needle.rotation.z,0);
  assert.ok(display({value:-3}));
  assert.ok(needle.rotation.z>0);
  assert.equal(display({value:-3}),false);
  assert.ok(display({value:1}));
  assert.ok(needle.rotation.z<0);
  assert.ok(display(null));
  near(needle.rotation.z,0)
});
