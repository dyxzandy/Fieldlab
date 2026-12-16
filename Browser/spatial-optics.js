// Trace all lamp beams in world space. Belonging to the same saved
// investigation never gives two pieces a private, unobstructed light path.
import {Vector3,Matrix3} from 'three';
import {rotation,center,link,cartGeometry} from './catalog.js';
import {isFixture,fixtureParts,fixtureValues} from './fixture-parts.js';
import {toolPoints} from './tool-points.js';
import {allTools,toolGroups} from './tools.js';
import {opticalVolume,opticalBoundary,refractRay} from './refractive-volume.js';
import {rayEmission} from './ray-aim.js';

const {frame}=toolPoints({all:allTools});
const V=(...a)=>new Vector3(...a);
const {abs,min,max,sqrt}=Math;
const EPS=1e-7;
const lamps=new Set(['SlitSource','GratingSource','PolarLamp','RayBox']);
export const emitsLight=p=>lamps.has(p.kind)&&(p.kind!=='PolarLamp'||p.params.input>0);
function tone(n){
  return n<440?'#7944de':n<490?'#236de6':n<510?'#00c0c3':n<565?'#16b756':
    n<590?'#ebbd0e':n<625?'#f78224':'#ed3531'
}

// Transform each solid once. Rays in these coordinates keep their world
// distance parameter but intersect unit boxes, disks and spheres.
function shapes(p,values,add,wet){
  const q=rotation(p),c=V().copy(center(p)),s=p.scale;
  function primitive(offset,axes,type='box'){
    const [a,b,d]=axes.map(v=>V().copy(v).applyQuaternion(q));
    const matrix=new Matrix3().set(a.x,b.x,d.x,a.y,b.y,d.y,a.z,b.z,d.z).invert();
    const radius=.5*(a.length()+b.length()+d.length());
    add({p,type,matrix,radius,at:V().copy(offset).applyQuaternion(q).add(c)})
  }
  if(isFixture(p)){
    const plate=p.kind==='GratingPlate'||p.kind==='SlitPlate';
    if(plate){
      const f=frame(p);
      add({p,type:'plate',at:V(...f.world(0,.16,0)),normal:V(1,0,0).applyQuaternion(q),
        y:V(0,1,0).applyQuaternion(q),z:V(0,0,1).applyQuaternion(q),scale:f.scale,
        ratio:p.kind==='SlitPlate'?1e-6/p.params.separation:p.params.density*1e-6,
        radius:Math.hypot(.065*f.scale.y,.0585*f.scale.z)})
    }
    if(['GraduatedBeaker','HotBeaker','CoolBeaker','RippleTank','OpticalBlock'].includes(p.kind)){
      const medium=opticalVolume(p,wet);
      if(medium)add(medium);
      // Thin clear walls have negligible path length here. The ripple
      // tank has a solid opaque deck and rim, even when emptied.
      if(p.kind!=='RippleTank')return
    }
    const optic=p.kind==='GlassLens'||p.kind==='CurvedMirror';
    const filter=/^Polarizer[ABC]$/.test(p.kind);
    if(optic||filter){
      const f=frame(p),r=filter?.071:.090;
      add({p,type:'plane',at:V(...f.world(0,.16,0)),normal:V(1,0,0).applyQuaternion(q),
        y:V(0,1/(r*f.scale.y),0).applyQuaternion(q),z:V(0,0,1/(r*f.scale.z)).applyQuaternion(q),
        outer:((filter?.081:.097)/r)**2,radius:.098*max(f.scale.y,f.scale.z),filter})
    }
    for(const {offset,axes,type} of fixtureParts(p,values)){
      // Replace the glass disks with a single principal plane, but keep
      // the mount and foot opaque even for instruments that are rotated.
      if((optic||filter)&&type==='x')continue;
      if(plate&&type==='box'&&offset.y>0)continue;
      primitive(offset,axes,type)
    }
    return
  }
  const l=s*p.length,h=s*p.height,w=s*p.width;
  function part(type,dx=l,dy=h,dz=w,x=0,y=0,z=0){
    primitive(V(x,y,z),[V(dx,0,0),V(0,dy,0),V(0,0,dz)],type)
  }
  switch(p.kind){
    case 'Ball':case 'Marble':return part('sphere');
    case 'Cylinder':case 'Puck':case 'Mass':case 'Post':return part('y');
    case 'Cone':return part('cone');
    case 'Wheel':return part('z');
    case 'Hoop':return part('hoop');
    case 'Ramp':case 'Wedge':return part(p.kind);
    case 'Steps':
      for(let i=0;i<4;i++)part('box',l/4,h*(4-i)/4,w,l*(i-1.5)/4,-h*i/8);
      return;
    case 'Cart':{
      const {radius,deck,bottom,tread,axleX,axleZ,axleRadius}=cartGeometry(p);
      part('box',l,deck*s,w,0,bottom*s/2);
      for(const side of [-1,1]){
        const x=side*axleX*s,y=radius*s-h/2;
        part('z',2*axleRadius*s,2*axleRadius*s,w,x,y);
        for(const z of [-1,1])part('z',2*radius*s,2*radius*s,tread*s,x,y,z*axleZ*s)
      }
      return
    }
    default:part('box')
  }
}

function intersection(type,o,d){
  let enter=0,leave=Infinity;
  // Keep the interval where a + b*t <= 0.
  function clip(a,b){
    if(abs(b)<1e-12){if(a>0)leave=-1}
    else if(b<0)enter=max(enter,-a/b);
    else leave=min(leave,-a/b)
  }
  function slab(a,b){clip(a-.5,b);clip(-a-.5,-b)}
  if(type==='box'||type==='Ramp'||type==='Wedge'){
    slab(o.x,d.x);slab(o.y,d.y);slab(o.z,d.z);
    if(type==='Ramp')clip(o.x+o.y,d.x+d.y);
    if(type==='Wedge')for(const sign of [-2,2])clip(o.y+sign*o.x-.5,d.y+sign*d.x);
  }else if(type==='cone'){
    // The cone's flat top is 18% of its base diameter.
    slab(o.y,d.y);
    if(leave<enter)return Infinity;
    const r=.295-.41*o.y,s=-.41*d.y;
    const a=d.x*d.x+d.z*d.z-s*s,b=d.x*o.x+d.z*o.z-r*s,c=o.x*o.x+o.z*o.z-r*r;
    if(a*enter*enter+2*b*enter+c<=0)return enter;
    const det=b*b-a*c;
    if(det<0)return Infinity;
    const t=abs(a)<1e-12?-c/(2*b):(-b-sqrt(det))/a;
    return t>=enter&&t<=leave?t:Infinity
  }else{
    if(type!=='sphere'){
      const axis=type==='hoop'?'z':type;
      slab(o[axis],d[axis]);o[axis]=d[axis]=0
    }
    const a=d.lengthSq(),b=o.dot(d),c=o.lengthSq();
    if(a<1e-20){
      if(c>.25)return Infinity
    }else{
      const det=b*b-a*(c-.25);
      if(det<0)return Infinity;
      enter=max(enter,(-b-sqrt(det))/a);
      leave=min(leave,(-b+sqrt(det))/a)
    }
    if(type==='hoop'){
      const hole=(.5-.012/.185)**2;
      if(a*enter**2+2*b*enter+c<hole){
        if(a<1e-20)return Infinity;
        enter=(-b+sqrt(max(0,b*b-a*(c-hole))))/a
      }
    }
  }
  return leave>=enter?enter:Infinity
}

// Only the front of a photometer and the two coated screen faces are
// sensitive. A stand, frame or rear housing is an ordinary light stop.
function reception(segment,shape,dir,energy){
  const p=shape.p;
  if(p.kind==='PolarSensor'||p.kind==='SlitScreen'||p.kind==='AngleScreen'){
    const {x,y,z}=frame(p).local(segment.b);
    if(p.kind==='PolarSensor'){
      segment.activeHit=abs(x+.045)<EPS&&Math.hypot(y-.16,z)<=.028;
      if(segment.activeHit&&Number.isFinite(energy))
        segment.irradiance=energy*abs(dir.dot(V(1,0,0).applyQuaternion(rotation(p))))
    }else{
      segment.activeHit=abs(abs(x)-.0095)<EPS&&abs(y-.16)<.09&&abs(z)<.172;
      if(segment.activeHit)segment.screen={x,y,z}
    }
  }else if(['GlassLens','CurvedMirror','PolarizerA','PolarizerB','PolarizerC','SlitPlate','GratingPlate'].includes(p.kind)){
    segment.activeHit=shape.type==='plane'||shape.type==='plate'
  }
}

// A transmission grating adds mλ/d to the tangential direction cosine.
// Double-slit maxima obey the same relation. Trace a finite number of
// visible maxima, without aiming them at a particular screen position.
function orders(plate,dir,nm){
  const u=dir.dot(plate.y),v=dir.dot(plate.z),ratio=plate.ratio*nm;
  const sign=Math.sign(dir.dot(plate.normal)),result=[];
  const n=plate.p.kind==='SlitPlate'?12:Math.ceil(2/ratio);
  for(let m=-n;m<=n;m++){
    const z=v+m*ratio,sq=1-u*u-z*z;
    if(sq<=EPS)continue;
    result.push({m,dir:plate.normal.clone().multiplyScalar(sign*sqrt(sq))
      .addScaledVector(plate.y,u).addScaledVector(plate.z,z)})
  }
  return result
}

function trace(out,scene,source,origin,dir,color,radius,energy,options={}){
  let {branch=false,left=3,previous=branch?null:source,polarization,order,spacing}=options;
  let reflection,split=false;
  const rel=V(),v=V();
  for(let pass=0;pass<=8&&left>EPS;pass++){
    let distance=dir.y<0?min(left,-origin.y/dir.y):left;
    if(distance<=EPS)break;
    let redirect=null,hitId=null,target;
    for(const shape of scene){
      if(shape.p===previous)continue;
      rel.subVectors(origin,shape.at);
      const t=-rel.dot(dir),r=shape.radius;
      if(t< -r||t>distance+r||rel.lengthSq()-t*t>r*r)continue;
      if(shape.type==='volume'){
        const hit=opticalBoundary(shape,rel,dir,distance);
        if(hit){
          distance=hit.distance;hitId=shape.p.id;target=shape;
          redirect=shape.p.kind==='RippleTank'&&hit.surface!=='water'?null:hit
        }
      }else if(shape.type==='plane'||shape.type==='plate'){
        const cos=dir.dot(shape.normal);
        if(abs(cos)<EPS)continue;
        const range=-rel.dot(shape.normal)/cos;
        if(range<=EPS||range>=distance)continue;
        rel.addScaledVector(dir,range);
        if(shape.type==='plate'){
          const y=abs(rel.dot(shape.y)/shape.scale.y),z=abs(rel.dot(shape.z)/shape.scale.z);
          if(y>.065||z>.0585)continue;
          distance=range;hitId=shape.p.id;target=shape;
          redirect=y<.0445&&z<.045?shape:null;
          continue
        }
        const position=rel.dot(shape.y)**2+rel.dot(shape.z)**2;
        if(position>shape.outer)continue;
        distance=range;hitId=shape.p.id;target=shape;redirect=position<=1?shape:null
      }else{
        const hit=intersection(shape.type,rel.applyMatrix3(shape.matrix),v.copy(dir).applyMatrix3(shape.matrix));
        if(hit<distance){distance=hit;hitId=shape.p.id;target=shape;redirect=null}
      }
    }
    if(distance<=EPS)break;
    const end=origin.clone().addScaledVector(dir,distance);
    const segment={a:origin.toArray(),b:end.toArray(),sourceId:source.id,hitId,branch,color,radius};
    if(order!=null){segment.order=order;segment.spacing=spacing*distance}
    if(target){
      reception(segment,target,dir,energy);
      if(!redirect&&(target.type==='plane'||target.type==='plate'))segment.activeHit=false
    }
    out.push(segment);
    if(!redirect)break;
    const {p,normal}=redirect;
    if(redirect.type==='plate'){
      // Subsequent plates pass the central order only. This bounds the
      // number of paths even on a crowded canvas full of gratings.
      if(order==null){
        const nm=source.params.wavelength??(source.kind==='RayBox'?650:580);
        const transmitted=orders(redirect,dir,nm);
        for(const ray of transmitted){
          const size=ray.m===0?radius:Math.min(radius,.00075);
          trace(out,scene,source,end,ray.dir,color,size,energy/transmitted.length,{
            previous:p,left:max(3.1,left-distance),order:ray.m,branch,polarization,spacing:redirect.ratio*nm})
        }
        split=true;break
      }
    }else if(redirect.type==='boundary'){
      const {out:transmitted,bounce,reading:r}=refractRay(dir,redirect);
      segment.refraction=r;
      // Draw at most one secondary reflection per ray. Total internal
      // reflection remains part of the primary path with full intensity.
      if(!branch&&!reflection&&!r.reflected&&r.power>.001&&r.incident>.01)
        reflection={origin:end,dir:bounce,left:left-distance,radius:radius*max(.33,sqrt(r.power)),
          energy:energy*r.power,polarization};
      if(!r.reflected){radius*=sqrt(1-r.power);energy*=1-r.power}
      dir=transmitted
    }else if(redirect.filter){
      const angle=(p.params.first??p.params.middle??p.params.last)*Math.PI/180;
      const axis=redirect.z.clone().normalize().multiplyScalar(Math.cos(angle))
        .addScaledVector(redirect.y.clone().normalize(),Math.sin(angle));
      axis.addScaledVector(dir,-dir.dot(axis)).normalize();
      const transmission=polarization?abs(axis.dot(polarization)):Math.SQRT1_2;
      radius*=transmission;energy*=transmission**2;
      polarization=axis
    }else{
      // Paraxial thin-element law in both transverse directions. A mirror
      // changes propagation side. A plane mirror reflects specularly.
      const cos=normal.dot(dir),mirror=p.kind==='CurvedMirror';
      const power=mirror?2*p.params.curvature*Math.sign(cos):p.params.power;
      if(mirror)dir.addScaledVector(normal,-2*cos);
      dir.addScaledVector(rel.subVectors(end,redirect.at),-abs(cos)*power).normalize()
    }
    if(radius<1e-9)break;
    left-=distance;origin=end;previous=redirect.type==='boundary'?null:p
  }
  if(reflection)trace(out,scene,source,reflection.origin,reflection.dir,color,reflection.radius,
    reflection.energy,{...reflection,branch:true,order,spacing});
  return split
}

export function spatialLight(parts,activeGroups,wet){
  const sources=parts.filter(emitsLight);
  if(!sources.length)return [];
  const scene=[],out=[],values=fixtureValues(parts);
  const rayBoxes=new Map();
  if(sources.some(p=>p.kind==='RayBox')){
    for(const g of toolGroups(parts))if(g.id==='refraction')rayBoxes.set(g.uid,g.parts)
  }
  for(const p of parts)if(!link(p))shapes(p,values,s=>scene.push(s),wet);
  for(const p of sources){
    if(p.kind==='RayBox'){
      const {origin,dir}=rayEmission(p,rayBoxes.get(p.station));
      trace(out,scene,p,origin,dir,'#e32e3e',.0025);
      continue
    }
    const f=frame(p),d=V(1,0,0).applyQuaternion(rotation(p));
    const polar=p.kind==='PolarLamp',color=polar?'#f1b136':tone(p.params.wavelength);
    const strength=polar?sqrt(p.params.input/500):1;
    for(const side of [0,-1,1]){
      const origin=V(...f.world(.070,.16+.0055*side,-.0045*side));
      const hitPlate=trace(out,scene,p,origin,d.clone(),color,(side?.0012:.0017)*(.5+.5*strength),p.params.input/3);
      if(hitPlate&&!side){
        // The orders already represent the whole incident pencil.
        for(let i=out.length-1;i>=0&&out[i].sourceId===p.id;i--)
          if(out[i].irradiance!=null)out[i].irradiance*=3;
        break
      }
    }
  }
  return out
}

export {sensorIrradiance} from './optical-signal.js';
