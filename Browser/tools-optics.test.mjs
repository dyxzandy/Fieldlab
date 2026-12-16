import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {kits,rigs} from './tools-optics.js';
import {optics} from './optics.js';

function mesh(g,geo,material,x,y,z,rx=0,ry=0,rz=0){
  const part=new THREE.Mesh(geo,typeof material==='object'?material:api.material(material));
  part.position.set(x,y,z);part.rotation.set(rx,ry,rz);g.add(part);
  return part
}
const api={THREE,mesh,
  material:color=>new THREE.MeshStandardMaterial({color}),
  box:(g,c,x,y,z,l,h,w)=>mesh(g,new THREE.BoxGeometry(l,h,w),c,x,y,z),
  disk:(g,c,x,y,z,r,h,n)=>mesh(g,new THREE.CylinderGeometry(r,r,h,n),c,x,y,z),
  group(g,x,y,z){const sub=new THREE.Group();sub.position.set(x,y,z);g.add(sub);return sub}
};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const start=(id,k=6)=>Object.fromEntries(optics.find(l=>l.id===id).controls.map(c=>[c[0],c[k]]));
const pose=(id,v=start(id))=>(rigs[id].place?.(v)||kits[id].map(p=>p.at)).map(([x,z,y=0])=>({x,y,z,yaw:0,scale:1}));

test('Each piece of optics equipment has distinct controls and a pickable mesh within its dimensions',()=>{
  const kinds=new Set();
  for(const lab of optics){
    const kit=kits[lab.id];
    assert.deepEqual(kit.flatMap(tool=>tool.keys).sort(),lab.controls.map(c=>c[0]).sort());
    for(const tool of kit){
      assert.ok(!kinds.has(tool.kind));kinds.add(tool.kind);
      const [length,width,height]=tool.size;
      for(const k of [3,4,6]){
        const g=new THREE.Group();tool.build(g,start(lab.id,k),api);
        const {min,max}=new THREE.Box3().setFromObject(g,true);
        assert.ok(Math.max(Math.abs(min.x),Math.abs(max.x))<=length/2+1e-7,tool.kind+' length');
        assert.ok(Math.max(Math.abs(min.z),Math.abs(max.z))<=width/2+1e-7,tool.kind+' width');
        assert.ok(min.y>=-1e-7&&max.y<=height+1e-7,tool.kind+' height');
        assert.ok(g.children.some(p=>p.isMesh&&!p.material.transparent),tool.kind+' pick');
      }
    }
  }
});
test('Optical paths stay finite with missing parts and placement recovers the selected distances and angles',()=>{
  for(const id of Object.keys(kits))for(const k of [3,4,6]){
    const rig=rigs[id],v=start(id,k),parts=pose(id,v);
    for(let i=0;i<parts.length;i++){
      const patch=rig.infer?.(parts,v,i)||{};
      for(const [key,value] of Object.entries(patch))near(value,v[key])
    }
    for(let mask=0;mask<2**parts.length;mask++){
      const subset=parts.map((p,i)=>mask&(1<<i)?p:null);
      const lines=rig.lines(subset,v,0);
      for(const {a,b,radius} of lines)assert.ok([...a,...b,radius].every(Number.isFinite)&&radius>0);
      if(mask===0)assert.equal(lines.length,0)
    }
  }
});
test('Lens rays converge at the real image and mirror rays reflect to the source side',()=>{
  for(const [id,dir] of [['lens',1],['mirror',-1]]){
    const v=start(id),p=pose(id);
    p[1].x=-.4;Object.assign(v,rigs[id].infer(p,v,1));
    const lines=rigs[id].lines(p,v);
    const image=lines[4].b;
    near(image[0],dir*.4);near(image[1],.1);
    for(const i of [1,3]){
      const {a,b}=lines[i];
      near(a[1]+(b[1]-a[1])*(image[0]-a[0])/(b[0]-a[0]),image[1])
    }
  }
});
test('Moving the ray box can trigger total internal reflection',()=>{
  const v={...start('refraction'),n1:1.5,n2:1,angle:15},parts=pose('refraction',v);
  assert.equal(rigs.refraction.lines(parts,v).length,3);
  parts[0].x=-.3;parts[0].z=-.2;
  Object.assign(v,rigs.refraction.infer(parts,v,0));
  assert.equal(rigs.refraction.lines(parts,v).length,2)
});
test('Crossed polarizers extinguish the beam unless the middle axis is turned',()=>{
  const v=start('polarizers'),parts=pose('polarizers',v);
  assert.equal(rigs.polarizers.lines(parts,v).length,4);
  v.middle=0;assert.equal(rigs.polarizers.lines(parts,v).length,3)
});
test('The highlighted grating order follows the diffraction angle and disappears when forbidden',()=>{
  const v=start('grating'),parts=pose('grating',v);
  const rays=()=>rigs.grating.lines(parts,v);
  const {a,b}=rays().find(l=>l.radius===.003);
  near((b[2]-a[2])/Math.hypot(b[2]-a[2],b[0]-a[0]),v.order*v.wavelength*v.density*1e-6);
  Object.assign(v,{density:1600,wavelength:750});
  assert.equal(rays().length,2)
});
test('Ray endpoints follow a lifted, stretched, tilted source',()=>{
  const v=start('lens'),parts=pose('lens',v),obj=parts[1];
  Object.assign(obj,{kind:'LensArrow',height:.62,y:.1,pitch:90,scale:1.5});
  const {a}=rigs.lens.lines(parts,v)[0];
  near(a[0],obj.x-3*(.16+v.height/100));near(a[1],.1);near(a[2],obj.z)
});

test('Moving shadows extinguish the projected marks and the live photometer LEDs',()=>{
  for(const id of ['interference','grating','polarizers']){
    const tool=kits[id].at(-1),root=new THREE.Group();
    tool.build(root,start(id),api);
    const part={id:4,kind:tool.kind,params:{order:1}};
    const surface=root.children.at(-1);
    const sample={hitId:4,activeHit:true,screen:{x:-.0095,y:.18,z:.03},color:'#19ed67',order:1,spacing:.003,irradiance:41};
    const count=()=>surface.children.filter(p=>p.visible&&
      (id!=='polarizers'||p.material.color.getHexString()==='00999d')).length;
    root.userData.optical([],part);
    assert.equal(count(),0);
    root.userData.optical([sample],part);
    assert.equal(count(),id==='polarizers'?3:2);
    const size=surface.children.length;
    if(id!=='polarizers'){
      for(const spot of surface.children){
        near(spot.position.z,.03);near(spot.position.y,.18);
        near(spot.scale.z,.003*.38)
      }
    }
    root.userData.optical([{...sample,hitId:99}],part);
    assert.equal(count(),0);
    root.userData.optical([sample],part);
    assert.equal(surface.children.length,size)
  }
});
