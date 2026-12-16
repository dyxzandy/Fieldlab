import {Vec3,Quaternion,Box,Cylinder,Sphere,ConvexPolyhedron} from 'cannon-es';
import {toolByKind,toolGroups} from './tools.js';
import {gateBoxes} from './gate.js';
import {anchor,platform} from './fixtures.js';
import {solids as matter} from './fixture-matter.js';
import {solids as optics} from './fixture-optics.js';
import {solids as waves} from './fixture-waves.js';
import {solids as induction} from './fixture-induction.js';

export const isFixture=p=>p.kind==='Gate'||p.kind==='Platform'||p.kind==='Anchor'||!!toolByKind(p.kind);
export function fixtureValues(parts){
  const values=new Map();
  for(const g of toolGroups(parts))values.set(g.uid,g.values);
  return values
}
// Transform authored solids exactly like the artwork. Preserve the bores
// of vessels and the gaps in frames, even with independent axis scaling.
export function fixtureParts(p,values){
  const d=toolByKind(p.kind),s=p.scale;
  let raw;
  switch(p.kind){
    case 'Gate':raw=gateBoxes(p).map(b=>[b.x,b.y,b.z,b.length,b.height,b.width]);break;
    case 'Platform':raw=platform(p);break;
    case 'Anchor':raw=anchor(p);break;
    default:{
      const v=values.get(p.station);
      raw=matter(p.kind,v)||optics(p.kind,v)||waves(p.kind,v)||induction(p.kind,v)
    }
  }
  const size=d?new Vec3(s*p.length/d.size[0],s*p.height/d.size[2],s*p.width/d.size[1]):new Vec3(s,s,s);
  return raw.map(([x,y,z,l,h,w,type='box',yaw=0,roll=0,tilt=0])=>{
    const offset=new Vec3(x*size.x,y*size.y-p.height*s/2,z*size.z);
    const q=new Quaternion().setFromEuler(roll,yaw,tilt,'YZX');
    const axes=[new Vec3(l,0,0),new Vec3(0,h,0),new Vec3(0,0,w)].map(a=>q.vmult(a).vmul(size));
    return {offset,q,axes,type}
  })
}
const half=Math.PI/2;
const normal=[new Vec3(1,0,0),new Vec3(0,1,0),new Vec3(0,0,1)];
const orthogonal=axes=>axes.every((a,i)=>Math.abs(a.dot(axes[(i+1)%3]))<1e-12);
function scaledHull(hull,axes){
  const vertices=hull.vertices.map(({x,y,z})=>axes[0].scale(x).vadd(axes[1].scale(y)).vadd(axes[2].scale(z)));
  return new ConvexPolyhedron({vertices,faces:hull.faces})
}
function ellipsoid(a,b,c){
  // Convex latitude bands for an independently stretched charged sphere.
  const vertices=[new Vec3(0,-b,0)],faces=[],n=16;
  for(let j=1;j<8;j++){
    const angle=Math.PI*(j/8-.5);
    for(let i=0;i<n;i++){
      const t=i*2*Math.PI/n;
      vertices.push(new Vec3(a*Math.cos(angle)*Math.cos(t),b*Math.sin(angle),c*Math.cos(angle)*Math.sin(t)))
    }
  }
  const top=vertices.length;vertices.push(new Vec3(0,b,0));
  for(let i=0;i<n;i++){
    const k=i+1,next=(i+1)%n+1;
    faces.push([0,k,next],[top,6*n+next,6*n+k]);
    for(let j=0;j<6*n;j+=n)faces.push([j+k,j+k+n,j+next+n,j+next])
  }
  return new ConvexPolyhedron({vertices,faces})
}
// The visual centre of a stand can be well outside its supporting foot.
// Treat the authored solids as uniform-density pieces, then distribute the
// chosen body mass by volume. Cannon uses diagonal inertia in local axes.
function balance(body,solids){
  const centroid=new Vec3(),variance=new Vec3();
  let volume=0;
  for(const part of solids){
    const {axes:[a,b,c],type,offset}=part;
    const fraction=type==='box'?1:type==='sphere'?Math.PI/6:Math.PI/4;
    part.volume=Math.abs(a.dot(b.cross(c)))*fraction;
    centroid.addScaledVector(part.volume,offset,centroid);
    volume+=part.volume
  }
  centroid.scale(1/volume,centroid);
  body._anchor=centroid.negate();
  body.position.vadd(body.quaternion.vmult(centroid),body.position);
  body.previousPosition.copy(body.position);
  body.interpolatedPosition.copy(body.position);
  for(const part of solids){
    const {axes,type,offset}=part,mass=body.mass*part.volume/volume;
    offset.vsub(centroid,offset);
    // Parallel-axis shift plus the variance along each primitive's axes.
    variance.addScaledVector(mass,offset.vmul(offset),variance);
    axes.forEach((axis,i)=>{
      const divisor=type==='box'||type==='xyz'[i]?12:type==='sphere'?20:16;
      variance.addScaledVector(mass/divisor,axis.vmul(axis),variance)
    })
  }
  const {x,y,z}=variance;
  return new Vec3(y+z,x+z,x+y)
}
export function addFixture(body,p,values){
  const parts=fixtureParts(p,values);
  const inertia=body.mass?balance(body,parts):null;
  for(const {type,q,offset,axes} of parts){
    const [l,h,w]=axes.map(a=>a.length());
    if(type==='box'){
      if(orthogonal(axes))body.addShape(new Box(new Vec3(l/2,h/2,w/2)),offset,q);
      else body.addShape(scaledHull(new Box(new Vec3(.5,.5,.5)).convexPolyhedronRepresentation,axes),offset)
    }else if(type==='sphere'){
      const round=Math.abs(l-h)+Math.abs(l-w)<1e-9;
      body.addShape(round?new Sphere(l/2):ellipsoid(l/2,h/2,w/2),offset,q)
    }else{
      const [a,b,span,rot]=type==='x'?[h,w,l,[0,0,-half]]:type==='z'?[l,h,w,[half,0,0]]:[l,w,h,[0,0,0]];
      const rotation=q.mult(new Quaternion().setFromEuler(...rot));
      const cylinder=new Cylinder(a/2,a/2,span,16);
      body.addShape(Math.abs(a-b)<1e-9?cylinder:scaledHull(cylinder,[normal[0],normal[1],normal[2].scale(b/a)]),offset,rotation)
    }
  }
  if(inertia){
    body.inertia.copy(inertia);
    body.invInertia.set(1/inertia.x,1/inertia.y,1/inertia.z);
    body.updateInertiaWorld(true)
  }
}
