import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { equipment } from './equipment.js';
import { CircuitArt } from './circuit-art.js';

// All dimensions and contact points are in metres. The camera looks toward -Z.
const RAD = Math.PI / 180, HALF = Math.PI / 2, TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const ink = '#19354d', graphite = '#202d3c', teal = '#0aaba7', paper = '#e4edf2',
      steel = '#b7cdd9', blue = '#2463e8', amber = '#ffb32e', orange = '#fe8032';

const palette = new Map();
function material(color, roughness=.64, metalness=.03) {
  if (typeof color === 'object') return color;
  const key = color + '/' + roughness + '/' + metalness;
  if (!palette.has(key)) palette.set(key, new THREE.MeshStandardMaterial({color, roughness, metalness}));
  return palette.get(key);
}
const satin = material(steel, .29, .2);
function decal(w, h, paint, options={}) {
  const canvas = document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  paint(canvas.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map, roughness:.78, polygonOffset:true, polygonOffsetUnits:-3, polygonOffsetFactor:-1, ...options
  });
  mat.userData.local = true;
  return mat;
}
function label(text, color='#fff', aspect=3) {
  return decal(Math.round(128 * aspect),128, (c,w,h)=>{
    c.fillStyle=color;
    c.textAlign='center'; c.textBaseline='middle';
    c.font='bold 103px Arial, sans-serif';
    c.fillText(text, w/2,h*.54, w*.96);
  }, {transparent:true, depthWrite:false});
}
function mesh(parent, geometry, color, x,y,z, rx=0,ry=0,rz=0) {
  const m = new THREE.Mesh(geometry, material(color));
  m.position.set(x,y,z); m.rotation.set(rx,ry,rz);
  m.receiveShadow = true; m.castShadow = !m.material.transparent;
  parent.add(m); return m;
}
function box(parent, color, x,y,z, w,h,d, r=0, tilt=0) {
  const g = r ? new RoundedBoxGeometry(w,h,d,1,r) : new THREE.BoxGeometry(w,h,d);
  return mesh(parent, g, color, x,y,z,0,0,tilt);
}
function disk(parent, color, x,y,z, radius,h, segments=32, rx=0) {
  return mesh(parent, new THREE.CylinderGeometry(radius,radius,h,segments), color,x,y,z,rx);
}
function skin(parent, color, x,y,z, w,d, rx=-HALF,ry=0) {
  const m=mesh(parent, new THREE.PlaneGeometry(w,d),color,x,y,z,rx,ry);
  m.castShadow=false;
  return m;
}
function group(parent,x=0,y=0,z=0) {
  const g = new THREE.Group(); g.position.set(x,y,z); parent.add(g); return g;
}
// Combine rigid pieces once at design time. Transforms have no allocation cost during playback.
function bake(parent) {
  const sets = new Map();
  for (const node of parent.children) {
    if (!node.isMesh || node.material.transparent) continue;
    const mat=node.material;
    if (!sets.has(mat)) sets.set(mat,[]);
    sets.get(mat).push(node);
  }
  for (const [mat,parts] of sets) {
    if (parts.length<2) continue;
    const geos = parts.map(p => {
      p.updateMatrix(); parent.remove(p);
      const geo = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry;
      if (geo !== p.geometry) p.geometry.dispose();
      return geo.applyMatrix4(p.matrix);
    });
    mesh(parent, mergeGeometries(geos), mat,0,0,0);
    for (const geo of geos) geo.dispose();
  }
}
function release(root) {
  root.removeFromParent();
  const mats=new Set();
  root.traverse(m=>{
    if(!m.isMesh) return;
    m.geometry.dispose();
    if(m.material.userData.local) mats.add(m.material);
  });
  mats.forEach(mat=>{mat.map?.dispose();mat.dispose();});
}
function contact(parent, w, d, opacity, y=.0004, z=0, x=0, blur=.19) {
  const canvas = document.createElement('canvas');
  canvas.width=256; canvas.height=256;
  const c=canvas.getContext('2d'), b=128*blur;
  c.fillStyle='#0b2542'; c.filter='blur('+ b*.54 +'px)';
  c.beginPath(); c.roundRect(b,b,256-2*b,256-2*b,b); c.fill();
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity});
  mat.userData.local=true;
  const m=skin(parent,mat,x,y,z,w/(1-blur),d/(1-blur)); m.renderOrder=1;
  m.userData.contact=true;
  return m;
}
function grid() {
  return decal(3200,1720,(c,w,h)=>{
    c.fillStyle=paper; c.fillRect(0,0,w,h);
    c.translate(w/2,h/2);
    function rule(x,y,X,Y,col,weight) {
      c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.lineWidth=weight;
      c.strokeStyle=col; c.stroke();
    }
    for(let i=-15;i<=15;i++) {
      rule(100*i,-790,100*i,790,i%2?'#c4d8e4':'#a1bdce',i%2?1.9:2.4);
    }
    for(let i=-7;i<=7;i++) {
      rule(-1540,100*i,1540,100*i,i%2?'#c4d8e4':'#a1bdce',i%2?1.9:2.4);
    }
    for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++){
      const x=i*400,y=j*400;
      rule(x-9,y,x+9,y,'#809cac',3); rule(x,y-9,x,y+9,'#809cac',3);
    }
    c.fillStyle=ink; c.textAlign='center'; c.font='bold 32px Arial, sans-serif';
    for(let edge=0;edge<2;edge++) {
      rule(-1540,790,1540,790,'#7997ad',2);
      for(let i=-77;i<=77;i++) {
        const major=i%10===0;
        rule(20*i,790,20*i,major?824:i%5===0?811:802,major?ink:'#668393',major?3:2);
        if(major)c.fillText(Math.abs(i),20*i+32,834);
      }
      c.fillText('cm',1510,834);
      for(let i=-38;i<=38;i++) {
        rule(1540,20*i,i%10===0?1573:i%5===0?1560:1552,20*i,i%10===0?ink:'#7997ad',2.4);
      }
      rule(1540,-790,1540,790,'#7997ad',2);
      c.rotate(Math.PI);
    }
  });
}
function bench(scene) {
  const base=group(scene);
  box(base,ink,0,-.028,0,1.614,.043,.874,.018);
  box(base,teal,0,-.016,0,1.615,.007,.875,.003);
  box(base,paper,0,-.007,0,1.613,.014,.873,.0065);
  skin(base,grid(),0,.000025,0,1.60,.86);
  for (const s of [-1,1]) for(const t of [-1,1]) {
    disk(base,graphite,.719*s,-.054,t*.364,.036,.017);
    disk(base,'#7995a8',s*.787,.0003,t*.410,.008,.00045,20);
    disk(base,ink,s*.787,.0006,t*.410,.0036,.0005,6);
  }
  bake(base);
  contact(scene,1.63,.90,.19,-.0625,.012,.015,.26);
  contact(scene,1.56,.82,.24,-.062,.013,0,.48);
  const stops=group(scene);
  for(const s of [-1,1]){
    box(stops,ink,0,.003,s*.433,1.605,.006,.006,.002);
    box(stops,ink,s*.803,.003,0,.006,.006,.862,.002);
    for(const t of [-1,1]){
      box(stops,teal,t*.761,.005,s*.433,.084,.008,.007,.002);
      box(stops,teal,s*.803,.005,t*.394,.007,.008,.078,.002);
    }
  }
  bake(stops);
  return stops;
}

function cart(g, p, kg) {
  const {length:l,width:d,height:h} = p;
  box(g,ink,0,.033,0,l-.029,.022,d-.041,.007);
  box(g,blue,0,.055,0,l-.009,.038,d-.002,.006);
  box(g,'#5389f9',0,.072,0,l-.012,.009,d-.007,.004);
  box(g,'#174fc6',0,h-.001,0,l-.033,.002,d-.024,.001);
  for(let i=-4;i<=4;i++)box(g,'#487cf0',.013*i,h+.0001,0,.003,.0003,.069);
  const tag=label(kg);
  for(const s of [-1,1]) {
    box(g,graphite,s*(l/2-.004),.052,0,.008,.022,d-.017,.003);
    box(g,'#b1d5ff',0,.068,s*(d/2-.0009),l-.024,.0016,.0004);
    skin(g,tag,0,.054,s*(d/2-.00065),.067,.022,0,s===1?0:Math.PI);
    for(const t of [-1,1]) {
      disk(g,satin,s*(l/2-.013),h-.001,t*(d/2-.013),.003,.0025,12);
      const wheel=group(g,s*(l/2-.031),.022,t*(d/2-.008));
      g.userData.wheels.push(wheel);
      disk(wheel,graphite,0,0,0,.022,.0155,32,HALF);
      disk(wheel,'#33465c',0,0,t*.0075,.0175,.0012,32,HALF);
      disk(wheel,amber,0,0,t*.008,.013,.002,28,HALF);
      disk(wheel,ink,0,0,t*.009,.006,.0015,16,HALF);
      disk(wheel,satin,0,0,t*.0099,.0037,.002,6,HALF);
      for(let j=0;j<3;j++){
        disk(wheel,'#cb7827',Math.cos(j*TAU/3)*.0095,Math.sin(j*TAU/3)*.0095,t*.009,.0019,.0005,10,HALF);
      }
      bake(wheel);
    }
  }
  contact(g,l*.87,d*.86,.22,.0005,0,0,.44);
}
function block(g,p,kg) {
  const {length:l,width:d,height:h} = p;
  box(g,orange,0,h/2,0,l,h,d,.008);
  box(g,'#d5581a',0,.012,0,l+.00025,.005,d+.00025,.002);
  const tag=label(kg);
  for(const s of [-1,1]){
    skin(g,tag,0,h*.54,s*(d/2+.0002),l*.78,.027,0,s===1?0:Math.PI);
    for(let j=-1;j<=1;j++){
      box(g,'#e86925',s*(l/2),.052,.016*j,.00035,.046,.006);
    }
  }
  box(g,'#ff9953',0,h,0,l-.023,.00035,d-.023);
  contact(g,l,d,.26);
}
function weight(g,p,kg) {
  const r=p.length/2, h=p.height;
  const profile=[
    [0,0],[r-.003,0],[r,.003],[r,.012],[r-.002,.015],
    [r-.002,h-.015],[r,h-.012],[r,h-.003],[r-.003,h],[0,h]
  ].map(([x,y])=>new THREE.Vector2(x,y));
  mesh(g,new THREE.LatheGeometry(profile,48),satin,0,0,0);
  disk(g,ink,0,h*.51,0,r-.0015,.019,48);
  disk(g,teal,0,h*.51,0,r-.001,.009,48);
  disk(g,ink,0,h+.0001,0,r-.005,.0003,48);
  skin(g,label(kg,'#ffffff',2.6),0,h+.00038,0,r*1.54,r*.54);
  contact(g,r*1.67,r*1.67,.22,.0004,0,0,.35);
}
function ramp(g,p) {
  const {length:l,width:d} = p;
  const h=l*Math.tan(p.angle*RAD), hyp=Math.hypot(l,h);
  const slope=group(g,0,h*.5,0);
  slope.rotation.z=-p.angle*RAD;
  // The running surface is coplanar with the simulated incline. Trim the underside at the toe.
  const lip=Math.min(hyp*.25,.012/Math.max(.018,Math.sin(p.angle*RAD)));
  box(slope,ink,-lip*.5,-.009,0,hyp-lip,.014,d-.002,.004);
  box(slope,'#48657a',0,-.0021,0,hyp,.0042,d,.0017);
  for(let s of [-1,1]) {
    box(slope,'#ffc23f',0,-.0038,s*(d/2-.005),hyp,.008,.009,.0018);
    box(slope,'#8398a6',0,.0001,s*(d/2-.018),hyp-.016,.00025,.0017);
  }
  const markings = decal(1024,256,(c,w,h)=>{
    c.strokeStyle='#96aaba'; c.lineWidth=9; c.lineJoin='round'; c.lineCap='round';
    for(let i=0;i<3;i++) {
      c.beginPath(); c.moveTo(740+40*i,90);
      c.lineTo(763+40*i,128); c.lineTo(740+40*i,166); c.stroke();
    }
    c.fillStyle='#8398a6';
    const n=Math.floor(hyp/.01);
    for(let i=0;i<n;i++){
      const len=i%10===0?22:i%5===0?15:8;
      c.fillRect((i+.5)*w/n,0,3,len);
      c.fillRect((i+.5)*w/n,h-len,3,len);
    }
  },{transparent:true,depthWrite:false});
  skin(slope,markings,0,.00033,0,hyp-.011,d-.036);
  bake(slope);
  const dark='#223d53', trim='#6c8b9e';
  const tag=label(Math.round(p.angle)+'°','#ffffff',1.75);
  const upright=Math.max(0,h-.022);
  if(upright>.02){
    const postW=Math.min(.065,l*.21);
    const left=-l/2+postW/2;
    const right=l/2-Math.min(l*.45,Math.max(.035,l*.038/h));
    const cornerY=Math.max(.022,h*(1-postW/l)-.015);
    const beam=(x,y,X,Y,z,w)=>{
      box(g,dark,(x+X)/2,(y+Y)/2,z,Math.hypot(X-x,Y-y),w,.013,.002,Math.atan2(Y-y,X-x));
    };
    for(const s of [-1,1]){
      const z=s*(d/2-.014);
      box(g,dark,left,cornerY/2,z,postW,cornerY,.015,.004);
      beam(left,.011,right,.011,z,.020);
      if(cornerY>.046) {
        // Repeated triangular cells between the lower and upper chords.
        const n=Math.max(2,Math.floor((right-left)/.115));
        for(let i=0;i<n;i++){
          const a=left+(right-left)*i/n;
          const b=left+(right-left)*(i+1)/n;
          const top=x=>Math.max(.015,h*(.5-x/l)-.017);
          if(i%2===0)beam(a,.011,b,top(b),z,.015);
          else beam(a,top(a),b,.011,z,.015);
          disk(g,trim,a,.011,z+s*.006,.005,.003,16,HALF);
        }
        const size=Math.min(.035,cornerY*.65,postW*.51);
        skin(g,tag,left,cornerY*.56,z+s*.0078,size*1.74,size,0,s===1?0:Math.PI);
      }
      disk(g,'#ffc23f',left,.011,z+s*.008,.005,.002,16,HALF);
      disk(g,'#ffc23f',left,cornerY-.008,z+s*.008,.005,.002,16,HALF);
    }
    box(g,ink,left,.009,0,postW,.018,d-.014,.004);
    box(g,ink,right,.0065,0,.032,.013,d-.014,.003);
    box(g,dark,left,cornerY-.009,0,.023,.018,d-.018,.002);
  }
  contact(g,l*.97,d*.97,.14,.0005);
}
function mat(g,p) {
  const {length:l,width:d,height:h} = p;
  const mu = p.mu ?? .3;
  const tint=new THREE.Color('#70dfc9').lerp(new THREE.Color('#087f80'),clamp(mu,0,1));
  const surface='#'+tint.getHexString();
  box(g,'#146967',0,h*.46,0,l,h*.92,d,.0013);
  const w=Math.floor(1600*l), z=Math.floor(1600*d);
  const texture=decal(w,z,(c,w,h)=>{
    c.fillStyle=surface; c.fillRect(0,0,w,h);
    c.lineJoin='round'; c.lineWidth=4;
    const freq=Math.round(26-12*clamp(mu,0,1));
    for(let x=0;x<w+30;x+=freq) {
      c.beginPath();
      for(let y=0;y<=h+30;y+=30) c.lineTo(x-(y%60===0?15:0),y);
      c.strokeStyle='#06435d44';c.stroke();
      c.save(); c.translate(4,0); c.strokeStyle='#edfff639'; c.stroke(); c.restore();
    }
    c.strokeStyle='#166b6b';c.lineWidth=9;c.strokeRect(0,0,w,h);
    const text='μ '+mu.toFixed(2);
    c.fillStyle='#11595d'; c.fillRect(0,h-55,Math.min(159,w),55);
    c.fillStyle='white'; c.font='bold 34px Arial, sans-serif';
    c.fillText(text,21,h-17,Math.min(118,w-22));
  });
  skin(g,texture,0,h+.00015,0,l-.002,d-.002);
  contact(g,l,d,.13,.00027,0,0,.064);
}
function selection(g,p) {
  const brackets=group(g);
  const x=p.length*.5+.012, z=p.width*.5+.012;
  const y=['Mat','Ice','Sand'].includes(p.kind)?p.height+.002:.003;
  const r=Math.min(.038,x*.6,z*.6);
  for(const [color,w,dy] of [['#ffffff',.010,0],['#0766ff',.0065,.00055]]) {
    const m = new THREE.MeshBasicMaterial({color});
    m.userData.local=true;
    for(const s of [-1,1])for(const t of [-1,1]) {
      box(brackets,m,s*(x-r*.5),y+dy,t*z,r+w,.0003,w);
      box(brackets,m,s*x,y+dy,t*(z-r*.5),w,.0003,r+w);
    }
  }
  bake(brackets);
  for (const m of brackets.children) m.castShadow=m.receiveShadow=false;
  // Keep the active item legible when viewed at table height.
  const posts=group(brackets);
  const accent=new THREE.MeshBasicMaterial({color:'#1264ff'});
  accent.userData.local=true;
  for(const s of [-1,1])for(const t of [-1,1]){
    box(posts,accent,s*x,y+.010,t*z,.006,.021,.006);
  }
  bake(posts);
  for(const post of posts.children) post.castShadow=post.receiveShadow=false;
  brackets.userData.posts=posts;
  return brackets;
}
// The two terminals stay circular while the pitch of the coil changes.
const springAxis=new THREE.Vector3(1,0,0);
function spring(g,p) {
  class Coil extends THREE.Curve {
    getPoint(t, v = new THREE.Vector3()) {
      const phi=10*TAU*t;
      const r=.015*clamp(Math.min(t,1-t)*28,0,1);
      return v.set((t-.5)*.24, r*Math.cos(phi),r*Math.sin(phi));
    }
  }
  const wire=mesh(g,new THREE.TubeGeometry(new Coil(),160,.0039,6,false),material('#ef4550',.29,.05),0,0,0);
  const terminals=[];
  for(const s of [-1,1]) {
    const end=group(g);
    disk(end,ink,0,0,0,.012,.018,24).rotation.z=HALF;
    disk(end,amber,-s*.003,0,0,.0126,.0065,24).rotation.z=HALF;
    terminals.push(end);
  }
  const offset=new THREE.Vector3();
  g.userData.link=(a,b)=>{
    const length=offset.subVectors(b,a).length();
    g.position.copy(a).lerp(b,.5);
    if(length>.0001)g.quaternion.setFromUnitVectors(springAxis,offset.normalize());
    wire.scale.x=Math.max(.0001,length-.013)/.24;
    terminals[0].position.x= -Math.max(0,(length-.018)*.5);
    terminals[1].position.x= -terminals[0].position.x;
  };
}
function rod(g) {
  const axis=group(g);
  for(const s of [-1,1]){
    disk(axis,'#1cc0d6',s*.325,0,0,.0105,.35,20).rotation.z=HALF;
    disk(axis,ink,s*.174,0,0,.0115,.044,20).rotation.z=HALF;
  }
  disk(axis,satin,0,0,0,.007,.32,20).rotation.z=HALF;
  bake(axis);
  const offset=new THREE.Vector3();
  g.userData.link=(a,b)=>{
    const length=offset.subVectors(b,a).length();
    g.position.copy(a).lerp(b,.5);
    if(length>.0001)g.quaternion.setFromUnitVectors(springAxis,offset.normalize());
    axis.scale.x=Math.max(.0001,length);
  };
}
function hinge(g) {
  const pin=disk(g,'#6934bb',0,0,0,.010,1,24,HALF);
  const brace=disk(g,'#614a9c',0,0,0,.006,1,12);
  const arm=new THREE.Vector3(),inverse=new THREE.Quaternion(),up=new THREE.Vector3(0,1,0);
  const ends=[];
  for(const s of [-1,1]){
    const cap=group(g);
    disk(cap,'#805bf2',0,0,0,.022,.010,28,HALF);
    disk(cap,'#5622ad',0,0,s*.005,.015,.003,28,HALF);
    disk(cap,satin,0,0,s*.007,.009,.004,6,HALF);
    ends.push(cap);
  }
  g.userData.link=(a,b,first,second)=>{
    const half=Math.max(first.userData.width,second.userData.width)*.5+.007;
    g.position.copy(a);g.quaternion.copy(first.quaternion);
    pin.scale.y=half*2;
    ends[0].position.z=-half; ends[1].position.z=half;
    g.userData.marker.position.z=half+.008;
    // Connect an offset support to its pin even if the two pieces do not touch.
    arm.subVectors(b,a).applyQuaternion(inverse.copy(g.quaternion).invert());
    brace.position.copy(arm).multiplyScalar(.5);
    brace.scale.y=Math.max(.0001,arm.length());
    if(brace.scale.y>.0001)brace.quaternion.setFromUnitVectors(up,arm.normalize());
  };
}
// Reuse a tube's buffers for slack line. A bowed centreline returns to
// a straight segment under tension and rests sideways when it reaches the table.
function rope(g,p) {
  const n=32,sides=7,r=.004;
  const path=new THREE.LineCurve3(new THREE.Vector3(),new THREE.Vector3(1,0,0));
  const geo=new THREE.TubeGeometry(path,n,r,sides,false);
  const line=mesh(g,geo,'#df8a1b',0,0,0);
  line.frustumCulled=false;
  const {position,normal}=geo.attributes;
  position.setUsage(THREE.DynamicDrawUsage);normal.setUsage(THREE.DynamicDrawUsage);
  const dir=new THREE.Vector3(),side=new THREE.Vector3(),bend=new THREE.Vector3();
  const tangent=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3();
  const pt=new THREE.Vector3();
  g.userData.link=(a,b)=>{
    const length=dir.subVectors(b,a).length();
    g.position.copy(a);
    if(length<1e-6)dir.set(1e-6,0,0);
    const sag=.5*Math.sqrt(Math.max(0,p.length*p.length-length*length));
    side.set(-dir.z,0,dir.x);
    if(side.lengthSq()<1e-9)side.set(1,0,0);
    side.normalize();
    const down=clamp((a.y+b.y)*.5-r,0,sag);
    bend.copy(side).multiplyScalar(Math.sqrt(Math.max(0,sag*sag-down*down)));
    bend.y=-down;
    u.crossVectors(dir,bend);
    if(u.lengthSq()<1e-10)u.copy(side);else u.normalize();
    for(let i=0;i<=n;i++){
      const t=i/n;
      pt.copy(dir).multiplyScalar(t).addScaledVector(bend,4*t*(1-t));
      pt.y=Math.max(pt.y,r-a.y);
      if(i===n/2)g.userData.marker.position.copy(pt);
      tangent.copy(dir).addScaledVector(bend,4-8*t).normalize();
      v.crossVectors(tangent,u).normalize();
      for(let j=0;j<=sides;j++){
        const c=Math.cos(TAU*j/sides),s=Math.sin(TAU*j/sides),k=i*(sides+1)+j;
        const x=c*u.x+s*v.x,y=c*u.y+s*v.y,z=c*u.z+s*v.z;
        normal.setXYZ(k,x,y,z);
        position.setXYZ(k,pt.x+x*r,pt.y+y*r,pt.z+z*r);
      }
    }
    position.needsUpdate=true;normal.needsUpdate=true;
    geo.computeBoundingSphere();
  };
}
const links=new Set(['Spring','Rope','Rod','Hinge']);
function linkMarker(g){
  const marker=group(g);
  const paint=new THREE.MeshBasicMaterial({color:'#1762ff',depthTest:false,depthWrite:false});
  paint.userData.local=true;
  const loop=mesh(marker,new THREE.TorusGeometry(.024,.003,8,28),paint,0,0,0);
  loop.castShadow=loop.receiveShadow=false;
  loop.renderOrder=6;
  return marker;
}
const build={Cart:cart,Block:block,Mass:weight,Ramp:ramp,Mat:mat,
  Spring:spring,Rope:rope,Rod:rod,Hinge:hinge,
  ...equipment({mesh,box,disk,skin,label,decal,material,contact,group,bake,ink,satin,steel,graphite,blue,amber,teal})};

function guideLayer(scene){
  const layer=group(scene);
  const stroke=()=>new THREE.MeshBasicMaterial({color:'#2565ef',transparent:true,opacity:.93,depthTest:false,depthWrite:false});
  const x=stroke(),z=stroke(),lift=stroke();
  lift.color.set('#ec951e');
  for(let i=0;i<64;i++)box(layer,z,(i-31.5)*.025,0,0,.016,.003,.003);
  for(let i=0;i<34;i++)box(layer,x,0,0,(i-16.5)*.025,.003,.003,.016);
  // Merge the dashes into one geometry for each axis.
  function dashed(mat){
    const copies=layer.children.filter(m=>m.material===mat);
    const geos=copies.map(m=>{
      layer.remove(m);m.updateMatrix();return m.geometry.applyMatrix4(m.matrix);
    });
    const line=mesh(layer,mergeGeometries(geos),mat,0,.006,0);
    geos.forEach(g=>g.dispose());
    return line;
  }
  const axisX=dashed(x),axisZ=dashed(z);
  const height=disk(layer,lift,0,0,0,.0023,1,10);
  const ring=mesh(layer,new THREE.TorusGeometry(.013,.002,8,24),lift,0,0,0,HALF);
  for(const m of layer.children){m.castShadow=m.receiveShadow=false;m.renderOrder=15;}
  layer.visible=false;
  return (px,y,pz,alignedX,alignedZ)=>{
    layer.visible=Number.isFinite(px)&&Number.isFinite(pz);
    if(!layer.visible)return;
    axisX.position.x=px;axisZ.position.z=pz;
    x.color.set(alignedX?'#009d70':'#2565ef');z.color.set(alignedZ?'#009d70':'#2565ef');
    height.visible=ring.visible=y>.009;
    height.position.set(px,y/2,pz);height.scale.y=Math.max(y,.0001);
    ring.position.set(px,.006,pz);
  };
}

// Overlay coordinates are CSS pixels. Keep pointer capture on the WebGL
// canvas even when the rectangle or patch lead extends beyond the workbench.
function gestureLayer(canvas) {
  const layer=document.createElementNS('http://www.w3.org/2000/svg','svg');
  layer.setAttribute('aria-hidden','true');
  layer.style.cssText='display:none;position:fixed;pointer-events:none;overflow:hidden;z-index:9;max-width:none;max-height:none';
  document.body.appendChild(layer);
  const show=(bounds,svg)=>{
    Object.assign(layer.style,{display:'block',left:bounds.left+'px',top:bounds.top+'px',
      width:bounds.width+'px',height:bounds.height+'px'});
    layer.setAttribute('viewBox','0 0 '+bounds.width+' '+bounds.height);
    layer.innerHTML=svg;
  };
  return {
    hide(){layer.style.display='none';},
    box(b,x,y,w,h,n){
      const u=x-b.left,v=y-b.top;
      const badgeX=Math.min(b.width-40,Math.max(2,u+w-38)),badgeY=Math.min(b.height-23,Math.max(2,v-24));
      show(b,`<rect x="${u}" y="${v}" width="${w}" height="${h}" fill="#2161ed" fill-opacity=".11" stroke="#2161ed" stroke-width="1.7" rx="3"/>
        <rect x="${badgeX}" y="${badgeY}" width="38" height="21" rx="6" fill="#2161ed"/>
        <text x="${badgeX+19}" y="${badgeY+15}" text-anchor="middle" fill="white" font-family="Arial,sans-serif" font-weight="700" font-size="13">${n}</text>`);
    },
    lead(b,source,end,valid){
      const x=source.x-b.left,y=source.y-b.top,u=end.x-b.left,v=end.y-b.top;
      const bend=Math.min(48,Math.hypot(x-u,y-v)*.19);
      const path='M '+x+' '+y+' Q '+((x+u)/2)+' '+((y+v)/2+bend)+' '+u+' '+v;
      const color=valid?'#00876d':'#2265ed';
      show(b,`<path d="${path}" fill="none" stroke="white" stroke-width="7" stroke-opacity=".85"/>
        <path d="${path}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${valid?'none':'8 6'}"/>
        <circle cx="${x}" cy="${y}" r="13" fill="none" stroke="#2565ed" stroke-width="3"/>
        <circle cx="${u}" cy="${v}" r="${valid?16:6}" fill="${color}" fill-opacity=".14" stroke="${color}" stroke-width="3"/>`);
    },
    cut(hit){
      const b=canvas.getBoundingClientRect(),x=hit.x-b.left,y=hit.y-b.top;
      show(b,`<g transform="translate(${x} ${y})">
        <circle r="10" fill="#e42d4b" stroke="white" stroke-width="2"/>
        <path d="M -3 -3 L 3 3 M -3 3 L 3 -3" stroke="white" stroke-width="2" stroke-linecap="round"/></g>`);
    }
  };
}

export class View {
  constructor(canvas,handlers) {
    this.canvas=canvas; this.h=handlers;
    this.scene=new THREE.Scene();
    this.scene.background=new THREE.Color('#e9eef2');
    this.camera=new THREE.PerspectiveCamera(19,1,.12,100);
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(2,window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=this.renderer.extensions.has('EXT_color_buffer_float')
      ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate=false;
    this.scene.add(new THREE.HemisphereLight(0xffffff,0xb5c8dc,1.64));
    const key=new THREE.DirectionalLight(0xfff7ee,1.56);
    key.position.set(-.85,1.94,1.16);
    key.castShadow=true; key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera,{left:-1.15,right:1.15,bottom:-1,top:1,near:.25,far:5});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.radius=3.4;key.shadow.blurSamples=6;
    key.shadow.bias=-.00028; key.shadow.normalBias=.0008;
    this.scene.add(key);
    const rim=new THREE.DirectionalLight(0xe3eeff,.79);
    rim.position.set(1.8,1.45,-2.1); this.scene.add(rim);
    this.models=new Map(); this.targets=[]; this.parts=[];
    this.selectionIds=new Set();
    this.orientation=new THREE.Quaternion();
    this.euler=new THREE.Euler(0,0,0,'YZX');
    this.forward=new THREE.Vector3();
    this.target=new THREE.Vector3(); this.ray=new THREE.Raycaster();
    this.plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
    this.stops=bench(this.scene);
    this.guideLayer=guideLayer(this.scene);
    this.arrow=group(this.scene);
    this.arrow.visible=false;
    const paint=new THREE.MeshBasicMaterial({color:'#0761ff',depthTest:false,depthWrite:false});
    this.shaft=disk(this.arrow,paint,0,0,0,.0045,1,12);
    this.tip=mesh(this.arrow,new THREE.ConeGeometry(.014,.032,18),paint,0,0,0);
    for(const m of this.arrow.children){
      m.castShadow=m.receiveShadow=false;m.renderOrder=9;
    }
    this.home(); this.input();
    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe(canvas);
    this.renderer.shadowMap.needsUpdate=true;
    this.resize();
  }
  resize() {
    const w=this.canvas.clientWidth, h=this.canvas.clientHeight;
    if(!w || !h) return;
    this.renderer.setSize(w,h,false);
    this.camera.aspect=w/h;
    this.camera.updateProjectionMatrix();
    this.positionCamera();
  }
  home() {this.preset('home');}
  preset(name) {
    const [az,el]=({top:[0,89.999],front:[0,0],side:[90,0],home:this.electrical?[0,65]:[21,38]})[name]||[21,38];
    this.azimuth=az*RAD;this.elevation=el*RAD;this.scale=1;this.verticalPan=0;
    this.target.set(0,.038,0);
    this.fitTall();
    this.positionCamera();
  }
  fitTall() {
    let top=.07;
    this.fitPoints=[];
    for(const p of this.parts) {
      const m=this.models.get(p.id);
      if(!m || m.userData.link)continue;
      for(const x of [-p.length*.5,p.length*.5])for(const y of [0,p.height])for(const z of [-p.width*.5,p.width*.5]){
        if(p.kind==='Ramp' && y>0 && x>0)continue;
        const v=new THREE.Vector3(x,y,z).applyMatrix4(m.matrix);
        if(v.y>.10 || Math.abs(v.x)>.81 || Math.abs(v.z)>.44)this.fitPoints.push(v);
        top=Math.max(top,v.y);
      }
    }
    // Avoid shifting the working view for small moves on the ordinary tabletop.
    const ceiling=top>.25 || this.elevation<.2 ? top+.045 : .109;
    const y=ceiling>.109 ? (ceiling-.054)/2 : .038;
    const changed=this.ceiling!==ceiling || this.target.y!==y || this.fitPoints.length>0;
    this.target.y=y;this.ceiling=ceiling;
    return changed;
  }
  zoom(factor) {
    this.scale=clamp(this.scale*factor,.58,4.7);
    this.positionCamera();
  }
  positionCamera() {
    const cam=this.camera, ca=Math.cos(this.azimuth), sa=Math.sin(this.azimuth),
      ce=Math.cos(this.elevation),se=Math.sin(this.elevation);
    const right=new THREE.Vector3(ca,0,-sa), up=new THREE.Vector3(-sa*se,ce,-ca*se),
      back=new THREE.Vector3(sa*ce,se,ca*ce);
    // Fit the full board at any aspect, then apply user zoom and pan.
    const fy=Math.tan(cam.fov*RAD*.5)*.925, fx=fy*cam.aspect;
    let dist=0;
    const extents=[];
    const include=(corner)=>{
      dist=Math.max(dist,corner.dot(back)+Math.max(Math.abs(corner.dot(right))/fx,Math.abs(corner.dot(up))/fy));
      extents.push([corner.dot(right),corner.dot(up),corner.dot(back)]);
    };
    for(const x of [-.81,.81])for(const y of [-.054,.109])for(const z of [-.44,.44])
      include(new THREE.Vector3(x,y-this.target.y,z));
    const tmp=new THREE.Vector3();
    for(const point of this.fitPoints)include(tmp.set(point.x,point.y-this.target.y,point.z));
    // Centre on the projected board, including perspective foreshortening.
    const xs=extents.map(([x,,z])=>x/(dist-z));
    const ys=extents.map(([,y,z])=>y/(dist-z));
    const width=cam.aspect*100, height=100;
    const offsetX=width*.25*.925*(Math.max(...xs)+Math.min(...xs))/fx;
    const offsetY=-height*.25*.925*(Math.max(...ys)+Math.min(...ys))/fy;
    cam.setViewOffset(width,height,offsetX,offsetY,width,height);
    this.distance=dist/this.scale;
    cam.position.copy(back).multiplyScalar(this.distance).add(this.target);
    cam.position.y+=this.verticalPan;
    cam.lookAt(this.target.x,this.target.y+this.verticalPan,this.target.z);cam.updateMatrixWorld();
    this.draw();
  }
  draw() {
    if(this.pending)return;
    this.pending=requestAnimationFrame(()=>{
      this.pending=0;
      for(const active of (this.electrical||this).models.values()){
        const marker=active.userData.marker;
        if(!marker.visible)continue;
        if(active.userData.link)marker.quaternion.copy(active.quaternion).invert().multiply(this.camera.quaternion);
        else {
          const normal=this.forward.set(0,1,0).applyQuaternion(marker.quaternion).applyQuaternion(active.quaternion);
          const view=new THREE.Vector3().subVectors(this.camera.position,active.position).normalize();
          marker.userData.posts.visible=Math.abs(normal.dot(view))<.24;
        }
      }
      this.renderer.render(this.scene,this.camera);
    });
  }
  guides(x,y,z,alignedX,alignedZ){
    this.guideLayer(x,y,z,alignedX,alignedZ);
    this.draw();
  }
  showMarkers(ids){
    let changed=false;
    for(const [id,m] of (this.electrical||this).models){
      const marker=m.userData.marker;
      if(marker.visible!==ids.has(id)){marker.visible=ids.has(id);changed=true;}
    }
    if(changed)this.draw();
  }
  multi(ids){
    this.selectionIds=new Set(ids);
    this.showMarkers(this.selectionIds);
  }
  inBox(bounds,left,top,right,bottom){
    // Use centres instead of overlapping bounding boxes so a ramp underneath
    // a small object does not get selected just because one edge clips it.
    const ids=[],v=new THREE.Vector3();
    for(const [id,m] of (this.electrical||this).models){
      if(m.userData.link||!m.visible)continue;
      if(this.electrical)v.copy(m.position).setY(.04);
      else v.copy(m.userData.center);
      v.project(this.camera);
      if(v.z<=-1||v.z>=1)continue;
      const x=bounds.left+(1+v.x)*.5*bounds.width,y=bounds.top+(1-v.y)*.5*bounds.height;
      if(left<=x && x<=right && top<=y && y<=bottom)ids.push(id);
    }
    return ids;
  }
  resetMarkers(selectedId){
    if(this.draggingGroup && this.selectionIds.has(selectedId))this.showMarkers(this.selectionIds);
    else this.multi(selectedId==null?[]:[selectedId]);
  }
  circuit(c,selectedId=null,pendingTerminal=-1){
    if(!this.electrical){
      this.clearGesture();
      for(const m of this.models.values())release(m);
      this.models.clear();this.parts=[];this.targets=[];this.selectedId=null;
      this.arrow.visible=false;this.stops.visible=false;this.guideLayer();
      this.electrical=new CircuitArt(this.scene,{mesh,box,disk,skin,material,contact,group,bake,ink,satin,steel,selection,release});
      this.home();
    }
    this.electrical.sync(c,selectedId,pendingTerminal);
    this.resetMarkers(selectedId);
    this.renderer.shadowMap.needsUpdate=true;
    this.draw();
  }
  sync(parts,selectedId,settings) {
    const leaveCircuit=!!this.electrical;
    if(leaveCircuit){
      this.clearGesture();
      this.electrical.clear();this.electrical=null;
      this.guideLayer();this.stops.visible=settings?.rails!==false;
    }
    this.parts=parts;
    this.selectedId=selectedId;
    const ids=new Set(parts.map(p=>p.id));
    for(const [id,model] of this.models)if(!ids.has(id)){
      release(model);this.models.delete(id);
    }
    this.targets=[];
    for (const p of parts) {
      const key=[p.kind,p.length,p.width,p.height,p.mu,p.mass,p.angle,p.a,p.b].join('|');
      let model=this.models.get(p.id);
      if(!model || model.userData.key!==key) {
        if(model)release(model);
        model=group(this.scene);
        model.userData={id:p.id,key,wheels:[],shades:[],center:new THREE.Vector3()};
        const kg=+(p.mass || 0).toFixed(2)+' kg';
        build[p.kind](model,p,kg);
        bake(model);
        model.traverse(m=>{if(m.userData.contact)model.userData.shades.push(m);});
        model.userData.marker=links.has(p.kind)?linkMarker(model):selection(model,p);
        this.models.set(p.id,model);
      }
      model.userData.marker.visible=p.id===selectedId;
      model.userData.part=p;
      model.traverse(m=>{
        if(!m.isMesh || !m.castShadow)return;
        m.userData.id=p.id; this.targets.push(m);
      });
    }
    this.resetMarkers(selectedId);
    this.renderer.shadowMap.needsUpdate=true;
    this.frame(parts,settings);
    if(leaveCircuit)this.home();
    else if(this.h.editable() && this.fitTall())this.positionCamera();
    this.draw();
  }
  velocityArrow() {
    this.arrow.visible=false;
    if(!this.h.editable())return;
    const model=this.models.get(this.selectedId);
    if(!model || model.userData.link)return;
    const p=model.userData.part;
    if(!(p.mass>0) || p.mount || p.locked)return;
    const dir=this.forward.set(p.speed||0,0,p.sideSpeed||0).applyQuaternion(model.quaternion);
    dir.y+=p.upSpeed||0;
    if(p.locks&1)dir.x=0;
    if(p.locks&2)dir.y=0;
    if(p.locks&4)dir.z=0;
    const speed=dir.length();
    if(speed<.0001)return;
    dir.normalize();
    const local=new THREE.Vector3().copy(dir).applyQuaternion(this.orientation.copy(model.quaternion).invert());
    const reach=Math.min(
      p.length/Math.max(Math.abs(local.x),1e-6),
      p.height/Math.max(Math.abs(local.y),1e-6),
      p.width/Math.max(Math.abs(local.z),1e-6)
    )*(p.scale||1)*.5;
    const length=.054+Math.min(speed*.034,.108);
    this.arrow.position.copy(model.userData.center).addScaledVector(dir,reach+.009);
    this.arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
    this.shaft.position.y=length*.5;this.shaft.scale.y=length;
    this.tip.position.y=length+.015;
    this.arrow.visible=true;
  }
  frame(parts,settings) {
    if(this.electrical)return;
    let changed=false;
    if(settings && this.stops.visible!==(settings.rails!==false)){
      this.stops.visible=settings.rails!==false;changed=true;
    }
    for(const p of parts) {
      const m=this.models.get(p.id);if(!m || m.userData.link)continue;
      const data=m.userData;
      data.part=p;
      if(data.belt){
        const offset=-(p.beltTravel||0)/(.21*(p.scale||1));
        if(data.belt.offset.x!==offset){data.belt.offset.x=offset;changed=true;}
      }
      if(data.light && data.count!==p.gateCount){
        data.count=p.gateCount;
        data.light.color.set(p.gateCount>0?'#21ed9a':'#ff3454');changed=true;
      }
      const {x,z}=p, y=p.y||0;
      const scale=p.scale||1;
      data.width=p.width*scale;
      const q=p.quat ? this.orientation.fromArray(p.quat) :
        this.orientation.setFromEuler(this.euler.set((p.roll||0)*RAD,(p.yaw||0)*RAD,(p.pitch||0)*RAD,'YZX'));
      if(data.placed && m.position.x===x && m.position.y===y && m.position.z===z &&
         m.scale.x===scale && m.quaternion.equals(q))continue;
      if(m.userData.wheels.length && this.h.editable && !this.h.editable()) {
        const dir=this.forward.set(1,0,0).applyQuaternion(q);
        const dx=(x-m.position.x)*dir.x+(y-m.position.y)*dir.y+(z-m.position.z)*dir.z;
        for(const wheel of m.userData.wheels)wheel.rotation.z-=dx/(.022*scale);
      }
      // Grounding shadows are valid only when the bottom face rests on a surface.
      for(const s of m.userData.shades)s.visible=y<.006 && Math.abs(q.x)+Math.abs(q.z)<.04;
      m.position.set(x,y,z);m.quaternion.copy(q);m.scale.setScalar(scale);
      data.center.set(0,.5*p.height*scale,0).applyQuaternion(q).add(m.position);
      if(['Ball','Marble','Hoop','Wheel'].includes(p.kind)){
        // Do not spin the selection indicator as the object rolls.
        const marker=data.marker;
        if(p.quat){
          marker.quaternion.copy(q).invert();
          if(p.kind==='Hoop'||p.kind==='Wheel'){
            const axle=this.forward.set(0,0,1).applyQuaternion(q);
            marker.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(0,1,0),Math.atan2(axle.x,axle.z)));
          }
          marker.position.set(0,-.5*p.height,0).applyQuaternion(marker.quaternion);
          marker.position.y+=.5*p.height;
        }else{
          marker.quaternion.identity();marker.position.set(0,0,0);
        }
      }
      m.updateMatrix();data.placed=true;changed=true;
    }
    for(const p of parts) {
      if(!links.has(p.kind))continue;
      const m=this.models.get(p.id);if(!m)continue;
      const a=this.models.get(p.a),b=this.models.get(p.b);
      m.visible=!!(a && b);
      if(m.visible && (changed||!m.userData.placed)){
        m.userData.link(a.userData.center,b.userData.center,a,b);
        m.userData.placed=true;changed=true;
      }
    }
    this.velocityArrow();
    if(changed){this.renderer.shadowMap.needsUpdate=true;this.draw();}
  }
  screenRay(x,y) {
    const r=this.canvas.getBoundingClientRect();
    this.ray.setFromCamera({x:2*(x-r.left)/r.width-1,y:1-2*(y-r.top)/r.height},this.camera);
    return this.ray.ray;
  }
  input() {
    const canvas=this.canvas, h=this.h, pointers=new Map();
    let gesture=null;
    const manipulates=g=>g && (g.mode==='drag'||g.mode==='lift');
    const pair=()=>{
      const [a,b]=pointers.values();
      return {dist:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)), x:(a.x+b.x)*.5,y:(a.y+b.y)*.5};
    };
    const pan=(dx,dy)=>{
      const ratio=this.distance*2*Math.tan(this.camera.fov*RAD*.5)/canvas.clientHeight;
      const co=Math.cos(this.azimuth),si=Math.sin(this.azimuth);
      const ground=dy*Math.sin(this.elevation);
      this.target.x=clamp(this.target.x+(-dx*co-ground*si)*ratio,-.82,.82);
      this.target.z=clamp(this.target.z+(dx*si-ground*co)*ratio,-.46,.46);
      this.verticalPan=clamp(this.verticalPan+dy*Math.cos(this.elevation)*ratio,-this.target.y,2-this.target.y);
      this.positionCamera();
    };
    const overlay=gestureLayer(canvas);
    const additive=e=>Boolean(e.shiftKey || h.additive?.());
    const hitDevice=(x,y,touch,leads)=>{
      this.screenRay(x,y);
      return this.electrical?.pick(this.camera,this.ray,canvas,x,y,touch,leads);
    };
    const clearHover=()=>{
      if(this.electrical?.hoverLead(-1))this.draw();
      overlay.hide();
      canvas.style.cursor='grab';
    };
    this.clearGesture=()=>{
      if(gesture?.mode==='box')this.showMarkers(this.selectionIds);
      gesture=null;pointers.clear();this.draggingGroup=false;
      clearHover();
    };
    const rect=(g,x,y)=>{
      const b=canvas.getBoundingClientRect();
      const left=Math.max(b.left,Math.min(g.startX,x)),top=Math.max(b.top,Math.min(g.startY,y));
      const right=Math.min(b.right,Math.max(g.startX,x)),bottom=Math.min(b.bottom,Math.max(g.startY,y));
      const ids=this.inBox(b,left,top,right,bottom);
      const preview=new Set([...this.selectionIds,...ids]);
      this.showMarkers(preview);
      overlay.box(b,left,top,right-left,bottom-top,preview.size);
      return ids;
    };
    const lead=(g,x,y)=>{
      const b=canvas.getBoundingClientRect();
      const source=g.circuit.socket(g.terminal,this.camera,b);
      if(!source)return -1;
      const target=hitDevice(x,y,g.touch,false)?.terminal??-1;
      const valid=target>=0 && target!==g.terminal;
      const end=valid?g.circuit.socket(target,this.camera,b):{x,y};
      overlay.lead(b,source,end,valid);
      return valid?target:-1;
    };
    canvas.style.touchAction='none';
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      if(gesture)return;
      clearHover();this.zoom(Math.exp(-e.deltaY*(e.deltaMode ? .031 : .0016)));
    },{passive:false});
    canvas.addEventListener('pointerleave',()=>{if(!gesture)clearHover();});
    window.addEventListener('blur',()=>{
      if(manipulates(gesture)&&gesture.moved)h.end();
      this.clearGesture();
    });
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape' && (gesture?.mode==='box'||gesture?.mode==='wire'))this.clearGesture();
      if(e.key==='Shift'&&!gesture)clearHover();
    });
    canvas.addEventListener('pointerdown',e=>{
      clearHover();
      const x=e.clientX,y=e.clientY;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,{x,y});
      if(pointers.size>1) {
        if(manipulates(gesture) && gesture.moved)h.end();
        if(gesture?.mode==='box')this.showMarkers(this.selectionIds);
        this.draggingGroup=false;
        gesture={mode:'pinch',...pair()};return;
      }
      this.scene.updateMatrixWorld(true);
      const circuit=this.electrical,touch=e.pointerType==='touch';
      const add=additive(e);
      const pick=hitDevice(x,y,touch,!add && !!h.cut);
      const id=circuit?pick.id:(this.ray.intersectObjects(this.targets,false)[0]?.object.userData.id ?? null);
      const model=(circuit||this).models.get(id);
      const movable=model && !model.userData.link && (circuit || h.editable());
      const lift=!circuit && e.altKey && movable && typeof h.lift==='function';
      const box=add && !model && h.boxSelect && (circuit||h.editable());
      const wire=!add && pick?.terminal>=0;
      // Intersect the drag plane at the height where the body was picked.
      // In the elevation views the plane faces the camera, preserving depth.
      const origin=model?.position || this.target;
      if(this.elevation<.06){
        this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(Math.sin(this.azimuth),0,Math.cos(this.azimuth)),origin);
      }else this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0,1,0),origin);
      const hit=this.ray.ray.intersectPlane(this.plane,new THREE.Vector3());
      const drag=movable && hit;
      const mode=e.button!==0?'pan':box?'box':wire?'wire':pick?.lead?'cut':lift?'lift':drag?'drag':'orbit';
      gesture={mode,id,x,y,moved:false,circuit,terminal:pick?.terminal??-1,wire:pick?.lead?.wire,
        add,touch,startX:x,startY:y,lift:model?.userData.part?.lift||0,
        liftPerPixel:2*this.camera.position.distanceTo(origin)*Math.tan(this.camera.fov*RAD*.5)/
          (canvas.clientHeight*Math.max(.54,Math.cos(this.elevation))),
        offsetX:drag?model.position.x-hit.x:0,offsetZ:drag?model.position.z-hit.z:0};
      canvas.style.cursor=mode==='box'||mode==='wire'?'crosshair':mode==='lift'?'ns-resize':'grabbing';
    });
    canvas.addEventListener('pointermove',e=>{
      const x=e.clientX,y=e.clientY;
      if(!gesture){
        if(e.pointerType==='touch')return;
        if(!this.electrical || additive(e)){
          if(this.electrical)clearHover();
          canvas.style.cursor=additive(e)?'crosshair':'grab';
          return;
        }
        const hit=hitDevice(x,y,false,!!h.cut);
        if(this.electrical.hoverLead(hit.lead?.wire??-1))this.draw();
        if(hit.lead)overlay.cut(hit.lead);else overlay.hide();
        canvas.style.cursor=hit.terminal>=0?'crosshair':hit.lead?'pointer':'grab';
        return;
      }
      if(!pointers.has(e.pointerId))return;
      pointers.set(e.pointerId,{x,y});
      const prev=gesture;
      if(prev.mode==='pinch') {
        if(pointers.size<2)return;
        const next=pair();pan(next.x-prev.x,next.y-prev.y);
        this.zoom(next.dist/prev.dist);Object.assign(prev,next);return;
      }
      const dx=x-prev.x,dy=y-prev.y;
      if(!prev.moved && Math.hypot(dx,dy)<(prev.touch?7:4))return;
      if(prev.circuit!==this.electrical)return;
      if(manipulates(prev) && !prev.moved){
        this.draggingGroup=true;
        if(prev.circuit)h.device(prev.id,prev.add,true);else h.select(prev.id,prev.add,true);
      }
      prev.moved=true;prev.x=x;prev.y=y;
      if(prev.mode==='box')rect(prev,x,y);
      else if(prev.mode==='wire')lead(prev,x,y);
      else if(prev.mode==='drag'){
        const hit=this.screenRay(x,y).intersectPlane(this.plane,new THREE.Vector3());
        if(hit && prev.circuit)h.dragDevice(prev.id,hit.x+prev.offsetX,-(hit.z+prev.offsetZ));
        else if(hit && h.editable())h.move(prev.id,hit.x+prev.offsetX,hit.z+prev.offsetZ);
      }else if(prev.mode==='lift'){
        if(h.editable())h.lift(prev.id,Math.max(0,prev.lift+(prev.startY-y)*prev.liftPerPixel));
      }else if(prev.mode==='pan')pan(dx,dy);
      else {
        this.azimuth-=dx*.008;
        this.elevation=clamp(this.elevation+dy*.008,0,89.99*RAD);
        this.positionCamera();
      }
    });
    const finish=e=>{
      if(!pointers.delete(e.pointerId)||!gesture)return;
      const g=gesture;
      if(g.mode==='pinch'&&pointers.size>0)return;
      if(g.circuit===this.electrical){
        const release=e.type==='pointerup';
        if(manipulates(g)&&g.moved)h.end();
        else if(g.mode==='box'){
          const ids=release&&g.moved?rect(g,e.clientX,e.clientY):[];
          this.showMarkers(this.selectionIds);
          if(ids.length)h.boxSelect(ids);
        }else if(release && g.mode==='wire'){
          if(!g.moved)h.terminal(g.terminal);
          else{
            const target=lead(g,e.clientX,e.clientY);
            if(target>=0)h.join?.(g.terminal,target);
          }
        }else if(release&&!g.moved && g.mode!=='pinch' && g.mode!=='pan'){
          if(g.mode==='cut')h.cut(g.wire);
          else if(!g.circuit)h.select(g.id,g.add,false);
          else h.device(g.id,g.add,false);
        }
      }
      this.clearGesture();
    };
    for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,finish);
    canvas.style.cursor='grab';
  }
}
