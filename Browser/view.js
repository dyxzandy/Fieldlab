import {guidedRay} from './ray-aim.js';
import {waterPreview} from './water-drop.js';
import {sensorReading} from './spatial-sensors.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { equipment } from './equipment.js';
import { CircuitArt } from './circuit-art.js';
import {CanvasRenderer,scaleAtFocus} from './canvas-renderer.js';
import {make,cartGeometry} from './catalog.js';
import {bracketShape,pickCorner,cornerDrag} from './corners.js';
import {resizeHandles} from './resize-handles.js';
import {forceLayer} from './force-vectors.js';
import {toolByKind,toolGroups} from './tools.js';
import {defaults} from './investigations.js';
import {ToolLines,thumbnail} from './tool-render.js';
import { Ruler } from './ruler.js';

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
  const mat=decal(Math.round(128 * aspect),128, (c,w,h)=>{
    c.fillStyle=color;
    c.textAlign='center'; c.textBaseline='middle';
    c.font='bold 103px Arial, sans-serif';
    c.fillText(text, w/2,h*.54, w*.96);
  }, {transparent:true, depthWrite:false});
  mat.userData.printed=true;
  return mat
}
// A screen or plaque can change shape independently of the lettering on it.
function fitLabels(root){
  const {x,y,z}=root.scale;
  if(Math.abs(x-y)+Math.abs(y-z)<1e-7)return;
  root.updateMatrixWorld(true);
  root.traverse(node=>{
    if(!node.material?.userData.printed)return;
    const m=node.matrixWorld;
    const width=new THREE.Vector3().setFromMatrixColumn(m,0).length();
    const height=new THREE.Vector3().setFromMatrixColumn(m,1).length();
    const fit=Math.min(width,height);
    if(fit>0){node.scale.x*=fit/width;node.scale.y*=fit/height}
  })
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
// The work plane moves in whole cells. Grid phases are evaluated in local
// metres so panning far from the origin doesn't make the fine rulings crawl.
function workPlane(scene) {
  const material=new THREE.ShaderMaterial({
    lights:true,
    uniforms:{
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      origin:{value:new THREE.Vector2()}, span:{value:1}, unit:{value:.01},
      dpi:{value:1}, range:{value:1}, gridStyle:{value:0},
      paperColor:{value:new THREE.Color('#f6f8fa')},
      inkColor:{value:new THREE.Color('#a2b4c6')}
    },
    vertexShader:`
      #include <common>
      #include <shadowmap_pars_vertex>
      uniform float span;
      varying vec2 local;
      void main(){
        local = vec2(position.x,-position.y)*span;
        vec3 transformedNormal = normalMatrix*normal;
        vec4 worldPosition = modelMatrix*vec4(position,1.);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <shadowmap_vertex>
      }
    `,
    fragmentShader:`
      #include <common>
      #include <packing>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      varying vec2 local;
      uniform vec2 origin;
      uniform vec3 paperColor, inkColor;
      uniform float dpi, unit, range, gridStyle;
      // Compute stroke widths in CSS pixels. Fade subdivisions before they
      // become too narrow to resolve, including towards the horizon.
      float lineGrid(vec2 point, vec2 delta, float spacing){
        vec2 period = spacing/delta;
        vec2 d = abs(fract(point/spacing+.5)-.5)*period;
        vec2 shade = smoothstep(vec2(10.),vec2(60.),period)*.22+.17;
        vec2 strength = shade*smoothstep(vec2(9.),vec2(22.),period)*
          (1.-smoothstep(vec2(.04),vec2(.96),d));
        return max(strength.x,strength.y);
      }
      float crossMarks(vec2 point, vec2 delta, float spacing){
        vec2 period = spacing/delta;
        float cell = min(period.x,period.y);
        vec2 d = abs(fract(point/spacing+.5)-.5)*period;
        return smoothstep(50.,96.,cell)*(1.-smoothstep(180.,360.,cell))*
          (1.-smoothstep(.14,1.,min(d.x,d.y)))*(1.-smoothstep(2.2,3.3,max(d.x,d.y)));
      }
      float dotGrid(mat2 toPixels, float cell, float spacing){
        float size=cell*spacing;
        float fade=smoothstep(12.,25.,size)*(1.-smoothstep(35.,76.,size));
        vec2 offset=(fract(local/spacing+.5)-.5)*spacing;
        return fade*(1.-smoothstep(.55,1.55,length(toPixels*offset)));
      }
      void main(){
        vec2 dx=dFdx(local), dy=dFdy(local);
        vec2 delta = max(vec2(.0000001),dpi*sqrt(dx*dx+dy*dy));
        float ink=0.;
        if(gridStyle<.5){
          float a = max(lineGrid(local,delta,unit*.5),lineGrid(local,delta,unit));
          float b = max(lineGrid(local,delta,unit*5.),lineGrid(local,delta,unit*10.));
          float c = lineGrid(local,delta,unit*100.);
          float crosses = max(crossMarks(local,delta,unit*2.),crossMarks(local,delta,unit*20.));
          vec2 axis = abs(local+origin)/delta;
          ink = max(max(max(a,b),c),.72*crosses);
          ink = .78*max(ink,.59*(1.-smoothstep(.05,1.15,min(axis.x,axis.y))));
        }else if(gridStyle<1.5){
          // Undo the local perspective transform so oblique views retain
          // round, screen-sized dots. Crossfade scales as the view zooms.
          float det=dx.x*dy.y-dy.x*dx.y;
          if(abs(det)>1.e-20){
            mat2 toPixels=mat2(dy.y,-dx.y,-dy.x,dx.x)/(det*dpi);
            float cell=1./max(delta.x,delta.y);
            float a=max(dotGrid(toPixels,cell,unit),dotGrid(toPixels,cell,unit*2.));
            float b=max(dotGrid(toPixels,cell,unit*5.),dotGrid(toPixels,cell,unit*10.));
            float c=max(dotGrid(toPixels,cell,unit*20.),dotGrid(toPixels,cell,unit*50.));
            ink=.61*max(max(a,b),max(c,dotGrid(toPixels,cell,unit*100.)));
          }
        }
        float depth = gl_FragCoord.w;
        ink *= 1.-smoothstep(1.45,4.,1./(depth*range));
        vec3 surface = mix(paperColor,inkColor,ink);
        surface *= mix(vec3(.63,.70,.8),vec3(1.),getShadowMask());
        gl_FragColor = vec4(surface,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const plane=skin(scene,material,0,0,0,1,1);
  plane.frustumCulled=false;
  return plane;
}

function drawBenchGrid(c,w,h,style){
    c.save();
    c.fillStyle=paper; c.fillRect(0,0,w,h);
    c.translate(w/2,h/2);
    function rule(x,y,X,Y,col,weight) {
      c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.lineWidth=weight;
      c.strokeStyle=col; c.stroke();
    }
    if(style===0){
      c.globalAlpha=.78;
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
      c.globalAlpha=1;
    }else if(style===1){
      c.fillStyle='#83a2bc';
      for(let i=-15;i<=15;i++)for(let j=-7;j<=7;j++){
        c.beginPath();c.arc(100*i,100*j,4,0,TAU);c.fill();
      }
    }
    // Keep the centimetre scale printed on the rails in every style.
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
    c.restore();
}
function bench(scene,style) {
  const base=group(scene);
  box(base,ink,0,-.028,0,1.614,.043,.874,.018);
  box(base,teal,0,-.016,0,1.615,.007,.875,.003);
  box(base,paper,0,-.007,0,1.613,.014,.873,.0065);
  const surface=decal(3200,1720,(c,w,h)=>drawBenchGrid(c,w,h,style));
  scene.userData.grid=surface.map;
  skin(base,surface,0,.000025,0,1.60,.86);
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

function cart(frame,p,kg) {
  const {length:l,width:w,height:h}=p;
  const {radius:r,tread,axleX,axleZ,bottom,axleRadius,deck,braceRadius,braceZ}=cartGeometry(p);
  const unit=Math.min(r,deck,w*.26);
  const cap=unit*.36;
  const span=l-2*cap;
  const edge=unit*.15;
  // A single extruded deck with replaceable end bumpers. Structural details
  // use local clearances so changing the wheelbase cannot stretch the trim.
  box(frame,blue,0,bottom+deck*.47,0,span,deck*.94,w-edge*.18,edge);
  box(frame,'#1545ad',0,bottom+deck*.06,0,span+edge*.4,deck*.12,w-edge,.34*edge);
  box(frame,'#5187f6',0,h-.076*deck,0,span-2*edge,.15*deck,w-2*edge,.47*edge);
  const bedLength=span-7*edge,bedWidth=w-6*edge;
  box(frame,'#1746a2',0,h-.042*deck,0,bedLength,.074*deck,bedWidth,.45*edge);
  // Keep the pitch of the load-bed ribs comparable across lengths.
  const n=Math.max(3,Math.round(bedLength/(unit*.64)));
  const pitch=bedLength/n;
  for(let i=0;i<n;i++)
    box(frame,'#3868c5',(i+.5-n/2)*pitch,h-.013*deck,0,.24*pitch,.026*deck,bedWidth-edge);
  const aspect=kg.length>7?3.7:3.1;
  const tagHeight=Math.min(deck*.55,r*.91,.63*l/aspect);
  const tag=label(kg,'#f8fcff',aspect);
  for(const s of [-1,1]){
    box(frame,graphite,s*(l-cap)/2,bottom+.5*deck,0,cap,deck*.78,w-.5*edge,.67*edge);
    box(frame,'#a0c7ff',0,bottom+.81*deck,s*(w/2-edge*.055),span-3*edge,.30*edge,.11*edge);
    const nameY=bottom+.46*deck;
    const plaqueWidth=tagHeight*(aspect+.24);
    box(frame,'#193e80',0,nameY,s*(w/2-edge*.065),plaqueWidth,tagHeight*1.08,.09*edge,.04*edge);
    skin(frame,tag,0,nameY,s*w/2,tagHeight*aspect,tagHeight,0,s===1?0:Math.PI);
    for(const t of [-1,1]){
      const screwX=t*(span/2-2.35*edge);
      disk(frame,satin,screwX,nameY,s*(w/2-.048*edge),edge*.59,.09*edge,16,HALF);
      disk(frame,ink,screwX,nameY,s*(w/2-.012*edge),edge*.25,.024*edge,6,HALF)
    }
    // Bearings sit between the tyres and the axle is visible from underneath.
    const brace=disk(frame,ink,0,bottom-.8*braceRadius,s*braceZ,braceRadius,2*axleX,16);
    brace.rotation.z=HALF;
    const x=s*axleX;
    disk(frame,satin,x,r,0,axleRadius,w-2*tread,16,HALF);
    for(const t of [-1,1]){
      disk(frame,satin,s*(span*.5-2.2*edge),h-.046*deck,t*(w*.5-2.2*edge),.71*edge,.09*deck,12);
      box(frame,ink,x,(r+bottom)/2,t*(axleZ-.91*tread),1.08*r,bottom-.54*r,tread*.57,.7*edge);
      const wheel=group(frame,x,r,t*axleZ);
      frame.userData.wheels.push(wheel);
      // Recess the hub inside the tyre envelope. All radial detail lives in
      // the wheel's own coordinates so the rim stays round as the wheel turns.
      disk(wheel,'#202937',0,0,0,r,tread*.975,40,HALF);
      disk(wheel,'#303f53',0,0,t*tread*.48,r*.85,tread*.026,36,HALF);
      disk(wheel,amber,0,0,t*tread*.487,r*.63,tread*.014,32,HALF);
      disk(wheel,ink,0,0,t*tread*.493,r*.305,tread*.008,24,HALF);
      disk(wheel,satin,0,0,t*tread*.496,r*.17,tread*.008,6,HALF);
      for(let j=0;j<3;j++){
        const a=j*TAU/3;
        disk(wheel,'#bc701e',Math.cos(a)*r*.46,Math.sin(a)*r*.46,t*tread*.494,r*.073,tread*.006,10,HALF)
      }
      bake(wheel)
    }
  }
  contact(frame,l*.9,w*.87,.2,.0004,0,0,.42)
}
function block(g,p,kg) {
  const {length:l,width:d,height:h}=p;
  const bevel=Math.min(.008,l*.10,h*.10,d*.10);
  box(g,orange,0,h/2,0,l,h,d,bevel);
  box(g,'#d5581a',0,h*.15,0,l+.00025,bevel*.62,d+.00025,bevel*.26);
  const aspect=Math.max(3,kg.length*.51),tag=label(kg,'#ffffff',aspect);
  const tagH=Math.min(l*.78/aspect,h*.36,.036);
  for(const s of [-1,1]){
    box(g,'#a14820',0,h*.54,s*d/2,tagH*(aspect+.21),tagH*1.07,.00028,.00013);
    skin(g,tag,0,h*.54,s*(d/2+.00023),tagH*aspect,tagH,0,s===1?0:Math.PI);
    for(let j=-1;j<=1;j++)
      box(g,'#e86925',s*l/2,h*.57,d*.17*j,.00035,h*.49,bevel*.76)
  }
  box(g,'#ff9953',0,h,0,l-2.9*bevel,.00035,d-2.9*bevel);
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
  const {x,z,y,rx:r}=bracketShape(p);
  for(const [color,w,dy] of [['#ffffff',.010,0],['#0766ff',.0065,.00055]]) {
    const m = new THREE.MeshBasicMaterial({color});
    m.userData.local=true;
    if(color!=='#ffffff')brackets.userData.accent=m.color;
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
// Build dimension-sensitive details in physical units. Round meshes
// already share a common radial scale and keep their cross sections.
const parametric=new Set(('Cart Gate Block Ramp Mat Domino Plank Crate Beam Platform Wall Bumper '+
  'Steps Wedge Trampoline Conveyor Ice Sand Anchor').split(' '));
const build={Cart:cart,Block:block,Mass:weight,Ramp:ramp,Mat:mat,
  Spring:spring,Rope:rope,Rod:rod,Hinge:hinge,
  ...equipment({mesh,box,disk,skin,label,decal,material,contact,group,bake,ink,satin,steel,graphite,blue,amber,teal})};

const toolArt={THREE,box,disk,skin,group,material,mesh,label};
// Rebuild meter faces as instruments join or leave an otherwise unchanged rig.
const displayValues=g=>({...g.values,complete:g.parts.every(Boolean),
  ...(g.id==='refraction'?{guided:guidedRay(g.parts)}:{}),
  ...(g.id==='buoyancy'&&!g.parts[1]?{submerged:0}:{})});
export function toolThumbnail(kind){
  const tool=toolByKind(kind);
  if(!tool)return '';
  const model=new THREE.Group();
  const groups=toolGroups([make(kind,1)]);
  try{
    tool.build(model,displayValues(groups[0]),toolArt);
    bake(model);
    return thumbnail(model,groups)
  }finally{release(model)}
}

function guideLayer(scene){
  const layer=group(scene);
  const stroke=()=>new THREE.MeshBasicMaterial({color:'#2565ef',transparent:true,opacity:.93,depthTest:false,depthWrite:false});
  const lift=stroke();
  lift.color.set('#ec951e');
  const makeAxis=turn=>{
    // Segment the axis so a near-plane crossing doesn't clip the entire guide.
    const geo=new THREE.BufferGeometry().setFromPoints(
      Array.from({length:33},(_,i)=>new THREE.Vector3(i/16-1,0,0))
    );
    const paint=new THREE.LineDashedMaterial({transparent:true,opacity:.96,
      depthTest:false,depthWrite:false,dashSize:12,gapSize:6});
    const line=new THREE.Line(geo,paint);
    line.computeLineDistances();
    line.rotation.y=turn;
    layer.add(line);
    return line;
  };
  const axisX=makeAxis(HALF),axisZ=makeAxis(0);
  const height=disk(layer,lift,0,0,0,.0023,1,10);
  const ring=mesh(layer,new THREE.TorusGeometry(.013,.002,8,24),lift,0,0,0,HALF);
  for(const m of layer.children){m.castShadow=m.receiveShadow=false;m.renderOrder=15;}
  layer.visible=false;
  return (px,y,pz,alignedX,alignedZ,range,pixels)=>{
    layer.visible=Number.isFinite(px)&&Number.isFinite(pz);
    if(!layer.visible)return;
    for(const axis of [axisX,axisZ]){
      axis.position.set(px,.002,pz);
      axis.scale.x=range;
      axis.material.scale=pixels;
    }
    axisX.material.color.set(alignedX?'#009d70':'#2565ef');
    axisZ.material.color.set(alignedZ?'#009d70':'#2565ef');
    height.visible=ring.visible=y>.009;
    height.position.set(px,y/2,pz);height.scale.y=Math.max(y,.0001);
    ring.position.set(px,.002,pz);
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
    corner(b,point){
      show(b,`<rect x="${point.x-b.left-5}" y="${point.y-b.top-5}" width="10" height="10" rx="1.5" fill="#fff" stroke="#175be6" stroke-width="2"/>`);
    },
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
    this.keepProportions=false;
    this.scene=new THREE.Scene();
    this.toolLines=new ToolLines();this.scene.add(this.toolLines);
    this.glassTargets=[];
    this.scene.background=new THREE.Color('#f6f8fa');
    this.camera=new THREE.PerspectiveCamera(19,1,.12,100);
    const options={antialias:true,alpha:false,powerPreference:'high-performance'};
    let gl;
    try{gl=canvas.getContext('webgl2',options)}catch{}
    this.renderer=gl?new THREE.WebGLRenderer({canvas,context:gl,...options}):new CanvasRenderer(this);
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
    this.key=key;this.scene.add(key,key.target);
    const rim=new THREE.DirectionalLight(0xe3eeff,.79);
    rim.position.set(1.8,1.45,-2.1); this.scene.add(rim);
    this.models=new Map(); this.targets=[]; this.parts=[];
    this.selectionIds=new Set();
    this.orientation=new THREE.Quaternion();
    this.euler=new THREE.Euler(0,0,0,'YZX');
    this.forward=new THREE.Vector3();
    this.target=new THREE.Vector3(); this.ray=new THREE.Raycaster();
    this.plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);
    this.floor=workPlane(this.scene);
    this.table=group(this.scene);
    this.table.visible=false;
    this.mode='select';
    this.ruler=new Ruler(this);
    const drawGuides=guideLayer(this.scene);
    this.guideLayer=(x,y,z,alignedX,alignedZ,...args)=>{
      this.guideState=Number.isFinite(x)&&Number.isFinite(z)?{x,y,z,alignedX,alignedZ}:null;
      drawGuides(x,y,z,alignedX,alignedZ,...args)
    };
    this.arrow=group(this.scene);
    this.arrow.visible=false;
    const paint=new THREE.MeshBasicMaterial({color:'#0761ff',depthTest:false,depthWrite:false});
    this.shaft=disk(this.arrow,paint,0,0,0,.0045,1,12);
    this.tip=mesh(this.arrow,new THREE.ConeGeometry(.014,.032,18),paint,0,0,0);
    for(const m of this.arrow.children){
      m.castShadow=m.receiveShadow=false;m.renderOrder=9;
    }
    this.resizeHandles=resizeHandles(this);
    this.forceVisible=true;
    this.drawForces=forceLayer(this);
    this.home(); this.input();
    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe(canvas);
    this.renderer.shadowMap.needsUpdate=true;
    this.resize();
  }
  setTable(enabled) {
    if(enabled&&!this.table.children.length)bench(this.table,this.floor.material.uniforms.gridStyle.value);
    this.table.visible=enabled;
    this.floor.visible=!enabled;
    this.renderer.shadowMap.needsUpdate=true;
  }
  setForceVisible(enabled) {
    this.forceVisible=!!enabled;
    this.draw();
  }
  setGridStyle(style){
    const uniform=this.floor.material.uniforms.gridStyle;
    const next=style===1||style===2?style:0;
    if(next===uniform.value)return;
    uniform.value=next;
    const texture=this.table.userData.grid;
    if(texture){
      const canvas=texture.image;
      drawBenchGrid(canvas.getContext('2d'),canvas.width,canvas.height,next);
      texture.needsUpdate=true;
    }
    this.draw();
  }
  resize() {
    const w=this.canvas.clientWidth, h=this.canvas.clientHeight;
    if(!w || !h) return;
    this.renderer.setSize(w,h,false);
    this.camera.aspect=w/h;
    if(this.autoFit&&!this.draggingGroup)this.fit(this.fitIds);
    else this.positionCamera();
  }
  home() {this.preset('home');}
  preset(name) {
    const [az,el]=({top:[0,89.999],front:[0,0],side:[90,0],home:this.electrical?[0,61]:[19,31]})[name]||[19,31];
    this.azimuth=az*RAD;this.elevation=el*RAD;
    this.fit(null);
  }
  setMode(mode) {
    if(!['select','orbit','pan','measure'].includes(mode))return;
    if(mode!==this.mode&&(this.mode==='measure'||mode==='measure')){
      this.clearGesture(true);
      this.ruler.enable(mode==='measure');
    }
    this.mode=mode;
    this.canvas.style.cursor=mode==='measure'?'crosshair':mode==='orbit'?'all-scroll':'grab';
    this.publishCamera();
  }
  center() {
    // The two labs have opposite handedness. Return a point on the working
    // surface in the active lab's convention, ready for adding a new piece.
    const offset=this.elevation>.2?this.target.y/Math.tan(this.elevation):0;
    return {x:this.target.x-Math.sin(this.azimuth)*offset,
      z:(this.target.z-Math.cos(this.azimuth)*offset)*(this.electrical?-1:1)};
  }
  publishCamera() {
    this.zoomPercent=Math.max(1,Math.round(100*this.baseDistance/this.distance));
    this.h.camera?.({...this.center(),zoom:this.zoomPercent,mode:this.mode,scale:scaleAtFocus(this)});
  }
  corners(ids) {
    const models=(this.electrical||this).models;
    const points=[],chosen=ids?new Set(ids):null;
    if(!this.electrical && chosen)for(const id of chosen){
      const m=models.get(id);
      if(m?.userData.link){chosen.add(m.userData.part.a);chosen.add(m.userData.part.b)}
    }
    for(const [id,m] of models){
      if(!m.visible || (chosen&&!chosen.has(id)))continue;
      const p=m.userData.part;
      if(m.userData.link){
        if(p.kind==='Rope')points.push(m.userData.marker.position.clone().add(m.position));
        continue;
      }
      const w=this.electrical ? .135 : p.length*.5, d=this.electrical ? .075 : p.width*.5;
      const h=this.electrical?(p.kind==='Lamp' ? .15 : p.kind==='Switch'&&!p.closed ? .14 : .09):p.height;
      for(const x of [-w,w])for(const y of [0,h])for(const z of [-d,d]){
        if(p.kind==='Ramp' && y>0 && x>0)continue;
        points.push(new THREE.Vector3(x,y,z).applyMatrix4(m.matrix));
      }
    }
    if(!this.electrical&&this.h.labCorners)points.push(...this.h.labCorners(this.azimuth,this.elevation,chosen));
    if(!chosen){
      if(this.table.visible || !points.length) {
        for(const x of [-.81,.81])for(const y of [-.054,.109])for(const z of [-.44,.44])
          points.push(new THREE.Vector3(x,y,z));
      }
      if(this.electrical)for(const lead of this.electrical.leads)
        if(lead.visible)points.push(...lead.userData.samples);
    }
    return points;
  }
  focus(ids=this.selectionIds) {
    const set=Number.isInteger(ids)?[ids]:[...ids];
    this.fit(set.length?set:null);
  }
  ensureVisible(ids=this.selectionIds) {
    const selected=Number.isInteger(ids)?[ids]:[...ids];
    const points=this.corners(selected);
    const t=new THREE.Vector3();
    if(points.every(p=>{
      t.copy(p).project(this.camera);
      return t.z>=-1 && t.z<=1 && Math.abs(t.x)<.91 && Math.abs(t.y)<.79;
    }))return;
    // Keep zoom when panning is enough. A multi-selection across distant
    // locations needs a wider view so no member disappears off screen.
    this.fit(selected,this.distance);
  }
  fit(ids,minimumDistance=0) {
    const points=this.corners(ids);
    if(!points.length)return this.fit(null);
    this.autoFit=!minimumDistance;this.fitIds=ids;
    const cam=this.camera, ca=Math.cos(this.azimuth), sa=Math.sin(this.azimuth),
      ce=Math.cos(this.elevation),se=Math.sin(this.elevation);
    const right=new THREE.Vector3(ca,0,-sa), up=new THREE.Vector3(-sa*se,ce,-ca*se),
      back=new THREE.Vector3(sa*ce,se,ca*ce);
    new THREE.Box3().setFromPoints(points).getCenter(this.target);
    const tangent=Math.tan(cam.fov*RAD*.5);
    const marginX=this.canvas.clientWidth<600 ? .905 : .845;
    const marginY=this.canvas.clientHeight<460 ? .645 : .665;
    const fx=tangent*cam.aspect*marginX, fy=tangent*marginY;
    // Fit both sides of each projected point, accounting for the depth
    // difference between near and far corners of a tilted apparatus.
    let left=Infinity,bottom=Infinity,rightmost=-Infinity,top=-Infinity,depth=0;
    const v=new THREE.Vector3();
    for(const point of points){
      v.subVectors(point,this.target);
      const x=v.dot(right), y=v.dot(up), z=v.dot(back);
      left=Math.min(left,x-fx*z);rightmost=Math.max(rightmost,x+fx*z);
      bottom=Math.min(bottom,y-fy*z);top=Math.max(top,y+fy*z);
      depth=Math.max(depth,z);
    }
    this.target.addScaledVector(right,(left+rightmost)*.5).addScaledVector(up,(top+bottom)*.5);
    // Keep individual parts at a useful working size when a design starts empty.
    if(!(this.electrical||this).models.size&&(this.electrical||!this.h.hasLabItems?.()))this.target.set(0,0,0);
    const minSpan=minimumDistance?0:ids ? .34 : .78;
    this.distance=Math.max(minimumDistance,depth*1.1+.04,minSpan/(2*tangent*Math.min(1,cam.aspect)),
      (rightmost-left)/(2*fx),(top-bottom)/(2*fy));
    if(!ids)this.baseDistance=this.distance;
    this.positionCamera();
  }
  zoom(factor, x, y) {
    if(Number.isFinite(x) && Number.isFinite(y))this.navigate(x,y,x,y,factor);
    else {
      this.autoFit=false;
      this.distance=clamp(this.distance/factor,.18,500000);
      this.positionCamera();
    }
  }
  navigate(x0,y0,x1,y1,factor=1) {
    // Anchor the floor under the pointer during a pan or a zoom. A vertical
    // plane takes over in front and side views near the horizon.
    const flat=this.elevation>.22;
    const normal=flat?new THREE.Vector3(0,1,0):this.camera.getWorldDirection(new THREE.Vector3());
    const plane=new THREE.Plane(normal,flat?0:-normal.dot(this.target));
    const anchor=this.screenRay(x0,y0).intersectPlane(plane,new THREE.Vector3());
    this.autoFit=false;
    if(factor!==1){
      this.distance=clamp(this.distance/factor,.18,500000);
      this.orientCamera();
    }
    const point=this.screenRay(x1,y1).intersectPlane(plane,new THREE.Vector3());
    if(point&&anchor)this.target.add(anchor.sub(point));
    this.positionCamera();
  }
  orientCamera() {
    const cam=this.camera,ce=Math.cos(this.elevation);
    this.target.y=Math.max(this.target.y,.0005-this.distance*Math.sin(this.elevation));
    cam.position.set(Math.sin(this.azimuth)*ce,Math.sin(this.elevation),Math.cos(this.azimuth)*ce)
      .multiplyScalar(this.distance).add(this.target);
    cam.lookAt(this.target);
    cam.near=this.distance*.024;
    cam.far=Math.max(this.distance*6,40);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
  }
  positionCamera() {
    this.orientCamera();
    const height=2*this.distance*Math.tan(this.camera.fov*RAD*.5);
    const unit=10**Math.floor(Math.log10(height*22/(this.canvas.clientHeight||700)));
    const step=100*unit;
    const x=Math.round(this.target.x/step)*step, z=Math.round(this.target.z/step)*step;
    const span=this.distance*(11+this.camera.aspect)+step*2;
    const uniforms=this.floor.material.uniforms;
    uniforms.origin.value.set(x,z);
    uniforms.unit.value=unit;uniforms.span.value=span;
    uniforms.range.value=this.distance;uniforms.dpi.value=this.renderer.getPixelRatio();
    this.floor.position.set(x,0,z);
    this.floor.scale.set(span,span,1);
    // Reuse a local shadow map while the view stays inside its guard band.
    // Recenter on long pans and change resolution in steps at different scales.
    const extent=height*Math.max(1,this.camera.aspect)*.8;
    const radius=2**(Math.ceil(Math.log2(Math.max(.3,extent))*2)/2);
    const key=this.key, shadow=key.shadow.camera;
    if(radius!==shadow.right || key.target.position.distanceTo(this.target)>radius*.12){
      key.target.position.copy(this.target);
      key.position.set(-.85,1.94,1.16).multiplyScalar(radius).add(this.target);
      Object.assign(shadow,{left:-radius,right:radius,bottom:-radius,top:radius,near:.25*radius,far:5*radius});
      shadow.updateProjectionMatrix();
      this.renderer.shadowMap.needsUpdate=true;
    }
    this.publishCamera();
    this.draw();
  }
  playTools(enabled,reset=false){
    this.toolLines.play(enabled,reset);
    if(this.toolLines.animated&&(enabled||reset))this.draw()
  }
  draw() {
    if(this.pending)return;
    this.pending=requestAnimationFrame(now=>{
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
      if(this.toolLines.tick(now))this.draw();
      this.renderer.render(this.scene,this.camera);
      this.ruler.render();
      this.resizeHandles();
      this.drawForces();
    });
  }
  guides(x,y,z,alignedX,alignedZ){
    const pixels=4*Math.max(this.canvas.clientWidth,this.canvas.clientHeight);
    const range=pixels*2*this.distance*Math.tan(this.camera.fov*RAD*.5)/this.canvas.clientHeight;
    this.guideLayer(x,y,z,alignedX,alignedZ,range,pixels);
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
      if(this.electrical)v.copy(m.position).setY(.04*m.scale.y);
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
    const entering=!this.electrical;
    if(entering){
      if(this.mode==='measure')this.setMode('select');
      this.clearGesture();
      for(const m of this.models.values())release(m);
      this.models.clear();this.parts=[];this.targets=[];this.selectedId=null;
      this.glassTargets=[];this.toolLines?.setGroups([]);
      this.arrow.visible=false;this.setTable(false);this.guideLayer();
      this.electrical=new CircuitArt(this.scene,{mesh,box,disk,skin,material,contact,group,bake,ink,satin,steel,selection,release});
    }
    this.electrical.fault=!!c.fault;
    this.electrical.sync(c,selectedId,pendingTerminal);
    if(entering)this.home();
    this.resetMarkers(selectedId);
    this.renderer.shadowMap.needsUpdate=true;
    this.draw();
  }
  sync(parts,selectedId,settings) {
    const leaveCircuit=!!this.electrical;
    if(leaveCircuit){
      if(this.mode==='measure')this.setMode('select');
      this.clearGesture();
      this.electrical.clear();this.electrical=null;
      this.guideLayer();
    }
    this.parts=parts;
    this.selectedId=selectedId;
    const ids=new Set(parts.map(p=>p.id));
    for(const [id,model] of this.models)if(!ids.has(id)){
      release(model);this.models.delete(id);
    }
    this.targets=[];this.glassTargets=[];
    const groups=toolGroups(parts),valuesById=new Map();
    for(const g of groups){
      const values=displayValues(g);
      for(const p of g.parts)if(p)valuesById.set(p.id,values);
    }
    for (const p of parts) {
      const tool=toolByKind(p.kind),values=tool?(valuesById.get(p.id)||defaults(tool.lab)):null;
      const key=[p.kind,p.length,p.width,p.height,p.mu,p.mass,p.angle,p.a,p.b,p.kind==='Beam'?p.scale:0,values&&JSON.stringify(values)].join('|');
      let model=this.models.get(p.id);
      if(!model || model.userData.key!==key) {
        if(model)release(model);
        model=group(this.scene);
        model.userData={id:p.id,key,wheels:[],shades:[],center:new THREE.Vector3()};
        const kg=+(p.mass || 0).toFixed(2)+' kg';
        if(links.has(p.kind)){
          build[p.kind](model,p,kg);
          bake(model)
        }else{
          const template=parametric.has(p.kind)?p:make(p.kind,p.id);
          const art=group(model);
          art.userData.wheels=model.userData.wheels;
          if(tool)tool.build(art,values,toolArt);
          else build[p.kind](art,template,kg,p);
          bake(art);
          art.scale.set(p.length/template.length,template.height?p.height/template.height:1,p.width/template.width);
          if(tool)fitLabels(art);
          model.userData.belt=art.userData.belt;
          model.userData.water=art.userData.water;
          model.userData.display=art.userData.display;
          model.userData.light=art.userData.light;
          model.userData.optical=art.userData.optical;
        }
        model.traverse(m=>{if(m.userData.contact)model.userData.shades.push(m);});
        model.userData.marker=links.has(p.kind)?linkMarker(model):selection(model,p);
        this.models.set(p.id,model);
      }
      model.userData.marker.visible=p.id===selectedId;
      model.userData.part=p;
      model.traverse(m=>{
        if(!m.isMesh)return;
        if(m.castShadow)this.targets.push(m);
        else if(tool&&m.material.transparent&&!m.material.map&&!m.userData.contact)this.glassTargets.push(m);
        else return;
        m.userData.id=p.id;
      });
    }
    this.resetMarkers(selectedId);
    this.renderer.shadowMap.needsUpdate=true;
    this.frame(parts,settings,groups);
    if(leaveCircuit || !this.ready)this.home();
    this.ready=true;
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
  frame(parts,settings,groups) {
    if(this.electrical)return;
    let changed=false,visualChange=false;
    this.wet=waterPreview(parts,settings);
    if(settings && this.table.visible!==!!settings.rails){
      this.setTable(!!settings.rails);changed=true;
    }
    for(const p of parts) {
      const m=this.models.get(p.id);if(!m || m.userData.link)continue;
      const data=m.userData;
      data.part=p;
      if(data.water?.(p.water||this.wet?.get(p.id)?.water))visualChange=true;
      if(data.display?.(sensorReading(parts,p,this.wet)))visualChange=true;
      data.marker.userData.accent?.set(p.overlap?'#ce3e28':'#0766ff');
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
      // The solver tracks tyre motion relative to its support. A stationary
      // chassis over a moving belt can still have spinning wheels.
      if(data.wheels.length){
        const turn=this.h.editable?.()?0:(p.wheelTurn||0);
        if(data.turn!==turn){
          for(const wheel of data.wheels)wheel.rotation.z=-turn;
          data.turn=turn;changed=true
        }
      }
      if(data.placed && m.position.x===x && m.position.y===y && m.position.z===z &&
         m.scale.x===scale && m.quaternion.equals(q))continue;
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
    if(groups||(changed||visualChange)&&this.toolLines.rigs.length){
      const setups=groups||toolGroups(parts);
      // A released apparatus moves under rigid-body physics. Its idealised
      // ray or wave diagram applies to the static setup only.
      this.toolLines.setGroups(this.h?.editable?.()===false?
        setups.filter(g=>g.id==='faraday'||!g.parts.some(p=>p&&!p.locked)):setups,parts,this.wet);
      for(const model of this.models.values()){
        const {optical,part}=model.userData;
        if(optical&&part)optical(this.toolLines.rays,part)
      }
    }
    if(this.toolLines.sample(this.h?.trialTime?.()))visualChange=true;
    this.velocityArrow();
    if(changed){this.renderer.shadowMap.needsUpdate=true;this.draw();}
    else if(visualChange)this.draw()
  }
  screenRay(x,y) {
    const r=this.canvas.getBoundingClientRect();
    this.ray.setFromCamera({x:2*(x-r.left)/r.width-1,y:1-2*(y-r.top)/r.height},this.camera);
    return this.ray.ray;
  }
  input() {
    const canvas=this.canvas, h=this.h, pointers=new Map();
    let gesture=null, edgeFrame=0;
    const manipulates=g=>g && (g.mode==='drag'||g.mode==='lift');
    const pair=()=>{
      const [a,b]=pointers.values();
      return {dist:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)), x:(a.x+b.x)*.5,y:(a.y+b.y)*.5};
    };
    let space=false,spaceUsed=false;
    const overlay=gestureLayer(canvas);
    const additive=e=>Boolean(e.shiftKey || h.additive?.());
    const hitDevice=(x,y,touch,leads)=>{
      this.screenRay(x,y);
      return this.electrical?.pick(this.camera,this.ray,canvas,x,y,touch,leads);
    };
    const cornerAt=(e,pick)=>{
      if(space||this.mode!=='select'||e.altKey||additive(e)||this.selectionIds.size!==1||
        !h.editable()||pick?.terminal>=0)return null;
      const [id]=this.selectionIds;
      if(!h.canCorner?.(id))return null;
      const model=(this.electrical||this).models.get(id);
      if(!model)return null;
      model.updateWorldMatrix(true,false);
      const bounds=canvas.getBoundingClientRect();
      const electric=!!this.electrical;
      const hit=pickCorner(model,this.camera,bounds,e.clientX,e.clientY,
        e.pointerType!=='mouse',electric,electric&&this.renderer instanceof CanvasRenderer);
      return hit?{...hit,bounds,model}:null
    };
    // Combining coalesced pointer moves into a single preview per frame keeps
    // rebuilt mesh geometry and label textures off the high-rate input path.
    const resize=(g,x,y)=>{
      g.x=x;g.y=y;
      if(g.pending)return;
      g.pending=requestAnimationFrame(()=>{
        g.pending=0;
        if(gesture===g)g.transaction.update(g.propose(g.x,g.y))
      })
    };
    const endCorner=(g,cancel)=>{
      if(g.pending)cancelAnimationFrame(g.pending);
      if(g.moved&&!cancel)g.transaction.update(g.propose(g.x,g.y));
      g.transaction.finish(cancel)
    };
    const clearHover=()=>{
      if(this.electrical?.hoverLead(-1))this.draw();
      overlay.hide();
      canvas.style.cursor=space?'grab':this.mode==='measure'?'crosshair':this.mode==='orbit'?'all-scroll':'grab';
    };
    this.clearGesture=(commitMove=false)=>{
      if(gesture?.mode==='resize'){
        const g=gesture;gesture=null;endCorner(g,true)
      }
      if(gesture?.mode==='box')this.showMarkers(this.selectionIds);
      if(gesture?.mode==='measure')this.ruler.end(false);
      if(commitMove&&manipulates(gesture)&&gesture.moved)h.end();
      if(edgeFrame){cancelAnimationFrame(edgeFrame);edgeFrame=0;}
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
    const move=(g,x,y)=>{
      const hit=this.screenRay(x,y).intersectPlane(this.plane,new THREE.Vector3());
      if(!hit)return;
      if(g.circuit)h.dragDevice(g.id,hit.x+g.offsetX,-(hit.z+g.offsetZ));
      else if(h.editable())h.move(g.id,hit.x+g.offsetX,hit.z+g.offsetZ);
    };
    // A long move or wire can continue across the edge of the visible area
    // without releasing the pointer or creating another undo step.
    const edgePan=(g,time=performance.now())=>{
      if(this.table.visible || edgeFrame || gesture!==g)return;
      const {left,right,top,bottom}=canvas.getBoundingClientRect();
      const step=(a,b)=>clamp((24-a)/24,0,1)-clamp((24-b)/24,0,1);
      const dx=step(g.x-left,right-g.x),dy=step(g.y-top,bottom-g.y);
      if(!(dx||dy))return;
      edgeFrame=requestAnimationFrame(next=>{
        edgeFrame=0;
        if(gesture!==g || this.table.visible)return;
        const speed=clamp(next-time,0,40)*.55;
        this.navigate(g.x,g.y,g.x+dx*speed,g.y+dy*speed);
        if(g.mode==='wire')lead(g,g.x,g.y);else move(g,g.x,g.y);
        edgePan(g,next);
      });
    };
    canvas.style.touchAction='none';
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      if(gesture)return;
      clearHover();this.zoom(Math.exp(-e.deltaY*(e.deltaMode ? .031 : .0016)),e.clientX,e.clientY);
    },{passive:false});
    canvas.addEventListener('pointerleave',()=>{h.hidePlacement?.();if(!gesture)clearHover()});
    window.addEventListener('blur',()=>{
      space=false;
      this.clearGesture(true);
    });
    const typing=e=>document.body.classList.contains('labMode')||e.target.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('dialog[open]');
    window.addEventListener('keydown',e=>{
      if(e.target.closest?.('#ruler'))return;
      if(e.code==='Space'&&!typing(e)&&!e.metaKey&&!e.ctrlKey){
        e.preventDefault();e.stopPropagation();
        if(!space&&!e.repeat){
          space=true;spaceUsed=!!gesture;
          if(!gesture)clearHover();
        }
        return;
      }
      if(gesture?.mode==='resize'&&e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();this.clearGesture();return
      }
      if(e.key==='Escape' && (gesture?.mode==='box'||gesture?.mode==='wire'))this.clearGesture();
      if(e.key==='Shift'&&!gesture)clearHover();
    },true);
    window.addEventListener('keyup',e=>{
      if(e.code!=='Space'||!space)return;
      space=false;
      if(!gesture)clearHover();
      if(!spaceUsed&&!typing(e))h.toggle?.();
    });
    canvas.addEventListener('pointerdown',e=>{
      clearHover();h.hidePlacement?.();
      if(space)spaceUsed=true;
      const x=e.clientX,y=e.clientY;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,{x,y});
      if(pointers.size>1) {
        if(gesture?.mode==='resize')endCorner(gesture,true);
        if(manipulates(gesture) && gesture.moved)h.end();
        if(gesture?.mode==='measure')this.ruler.end(false);
        if(gesture?.mode==='box')this.showMarkers(this.selectionIds);
        this.draggingGroup=false;
        gesture={mode:'pinch',...pair()};return;
      }
      const circuit=this.electrical,touch=e.pointerType==='touch';
      if(!circuit&&!space&&e.button===0&&h.placing?.()){
        gesture={mode:'place',x,y,circuit,touch,moved:false};
        return
      }
      if(this.mode==='measure'&&!space&&e.button===0){
        gesture={mode:'measure',x,y,touch,circuit,moved:false};
        this.ruler.begin(x,y,touch);
        return;
      }
      this.scene.updateMatrixWorld(true);
      const add=additive(e);
      const pick=hitDevice(x,y,touch,!add && !!h.cut);
      const corner=e.button===0?cornerAt(e,pick):null;
      if(corner){
        const transaction=h.beginCorner(corner.id);
        if(transaction){
          e.preventDefault();
          gesture={mode:'resize',circuit,x,y,touch,moved:false,transaction,
            propose:cornerDrag(corner.model,this.camera,corner.bounds,corner,x,y,!!circuit,this.keepProportions)};
          canvas.style.cursor=corner.cursor;
          overlay.corner(corner.bounds,corner.corner);return
        }
      }
      // Prefer an opaque part inside glass, but let the empty rim or pane
      // select its own vessel when there is nothing behind it.
      const id=circuit?pick.id:(this.ray.intersectObjects(this.targets,false)[0]?.object.userData.id ??
        this.ray.intersectObjects(this.glassTargets,false)[0]?.object.userData.id ?? null);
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
      const mode=space || e.button===1 ? 'pan' : e.button===2 ? 'orbit' :
        this.mode!=='select'&&!add ? this.mode :
        box?'box':wire?'wire':pick?.lead?'cut':lift?'lift':drag?'drag':'empty';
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
        if(!space&&h.placing?.()){
          overlay.hide();canvas.style.cursor='crosshair';h.followPlacement(e);return
        }
        if(e.pointerType==='touch')return;
        if(space||this.mode==='measure'||(this.mode!=='select'&&!additive(e))){clearHover();return}
        const hit=this.electrical&&!additive(e)?hitDevice(x,y,false,!!h.cut):null;
        const corner=cornerAt(e,hit);
        if(corner){
          if(this.electrical?.hoverLead(-1))this.draw();
          overlay.corner(corner.bounds,corner.corner);
          canvas.style.cursor=corner.cursor;return
        }
        if(!this.electrical || additive(e)){
          overlay.hide();
          if(this.electrical)clearHover();
          canvas.style.cursor=additive(e)?'crosshair':'grab';
          return;
        }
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
        const next=pair();
        this.navigate(prev.x,prev.y,next.x,next.y,next.dist/prev.dist);
        Object.assign(prev,next);return;
      }
      const dx=x-prev.x,dy=y-prev.y;
      if(!prev.moved && Math.hypot(dx,dy)<(prev.touch?7:4))return;
      if(prev.circuit!==this.electrical)return;
      if(manipulates(prev) && !prev.moved){
        this.draggingGroup=true;
        if(prev.circuit)h.device(prev.id,prev.add,true);else h.select(prev.id,prev.add,true);
      }
      prev.moved=true;prev.x=x;prev.y=y;
      if(prev.mode==='resize'){overlay.hide();resize(prev,x,y)}
      else if(prev.mode==='measure')this.ruler.move(x,y);
      else if(prev.mode==='box')rect(prev,x,y);
      else if(prev.mode==='wire'||prev.mode==='drag'){
        if(prev.mode==='wire')lead(prev,x,y);else move(prev,x,y);
        edgePan(prev);
      }else if(prev.mode==='lift'){
        if(h.editable())h.lift(prev.id,Math.max(0,prev.lift+(prev.startY-y)*prev.liftPerPixel));
      }else if(prev.mode==='orbit'){
        this.autoFit=false;
        this.azimuth-=dx*.008;
        this.elevation=clamp(this.elevation+dy*.008,0,89.99*RAD);
        this.positionCamera();
      }else this.navigate(x-dx,y-dy,x,y);
    });
    const finish=e=>{
      if(!pointers.delete(e.pointerId)||!gesture)return;
      const g=gesture;
      if(g.mode==='pinch'&&pointers.size>0)return;
      if(g.mode==='resize'){
        gesture=null;
        const release=e.type==='pointerup'&&g.circuit===this.electrical;
        if(release){
          if(!g.moved)g.moved=Math.hypot(e.clientX-g.x,e.clientY-g.y)>=(g.touch?7:4);
          g.x=e.clientX;g.y=e.clientY
        }
        endCorner(g,!release);this.clearGesture();return
      }
      if(g.circuit===this.electrical){
        const release=e.type==='pointerup';
        if(g.mode==='measure'){
          if(g.moved&&release)this.ruler.move(e.clientX,e.clientY);
          this.ruler.end(release);
        }
        else if(manipulates(g)&&g.moved)h.end();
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
        }else if(release&&!g.moved && g.mode!=='pinch' && g.mode!=='pan' && g.mode!=='orbit'){
          if(g.mode==='place'){
            if(h.placing?.()&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<(g.touch?7:4))h.place(e)
          }else if(g.mode==='cut')h.cut(g.wire);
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
