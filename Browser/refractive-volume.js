// Optical surfaces are defined in stretched metres, measured from the base
// of the vessel. Rotate the ray into that frame without changing its length.
import {Quaternion,Vector3} from 'three';
import {rotation} from './catalog.js';
import {waterSpec} from './water.js';

const EPS=1e-7;
const WATER=1.333; // visible light, room temperature, air approximated as 1
const {abs,min,max,hypot,sqrt,acos,PI}=Math;
const degrees=180/PI;

export function opticalVolume(p,wet){
  const block=p.kind==='OpticalBlock';
  const w=block?{
    halfX:.169*p.scale*p.length/.34,halfZ:.169*p.scale*p.width/.34,
    bottom:0,rim:p.height*p.scale,level:p.height*p.scale,slopeX:0,slopeZ:0,round:true
  }:p.water??wet?.get(p.id)?.water??waterSpec(p);
  if(!w||w.volume===0)return null;
  const q=new Quaternion().copy(rotation(p));
  return {type:'volume',p,w,q,block,inverse:q.clone().conjugate(),at:new Vector3(p.x,p.y??p.lift??0,p.z),
    radius:hypot(w.halfX,w.halfZ,w.rim)}
}

// Clip the line to the occupied volume. Each traversal can encounter an
// entrance, the seam between two semicircular media, or an exit. The first
// index change in front of the aperture wins. The ray can also start inside.
export function opticalBoundary(shape,relative,direction,limit){
  const {p,w,q,block,inverse}=shape;
  const o=relative.clone().applyQuaternion(inverse);
  const d=direction.clone().applyQuaternion(inverse);
  const {halfX:a,halfZ:b,slopeX,slopeZ}=w;
  let lo=-Infinity,hi=Infinity,near,far;
  function clip(offset,rate,face){
    if(abs(rate)<1e-12){
      if(offset>0)hi=-Infinity;
      return
    }
    const t=-offset/rate;
    if(rate<0){
      if(t>lo){lo=t;near=face}
    }else if(t<hi){hi=t;far=face}
  }
  clip(w.bottom-o.y,-d.y,'bottom');
  clip(o.y-w.level-o.x*slopeX-o.z*slopeZ,d.y-d.x*slopeX-d.z*slopeZ,block?'top':'water');
  if(!block)clip(o.y-w.rim,d.y,'rim');
  if(w.round){
    const x=o.x/a,z=o.z/b,dx=d.x/a,dz=d.z/b;
    const A=dx*dx+dz*dz,B=x*dx+z*dz,C=x*x+z*z-1;
    if(A<1e-20){if(C>0)return null}
    else{
      const disc=B*B-A*C;
      if(disc<=0)return null;
      const r=sqrt(disc),t0=(-B-r)/A,t1=(-B+r)/A;
      if(t0>lo){lo=t0;near='side'}
      if(t1<hi){hi=t1;far='side'}
    }
  }else{
    clip(o.x-a,d.x,'x');clip(-o.x-a,-d.x,'x');
    clip(o.z-b,d.z,'z');clip(-o.z-b,-d.z,'z')
  }
  if(hi-lo<=EPS||hi<=EPS||lo>=limit)return null;
  function index(t){
    if(!block)return WATER;
    return o.z+t*d.z<0?p.params.n1:p.params.n2
  }
  function hit(t,face,from,to){
    const n=new Vector3();
    switch(face){
      case 'side':n.set((o.x+t*d.x)/(a*a),0,(o.z+t*d.z)/(b*b));break;
      case 'x':n.x=1;break;
      case 'z':case 'media':n.z=1;break;
      case 'water':n.set(-slopeX,1,-slopeZ);break;
      default:n.y=1
    }
    if(d.dot(n)>0)n.negate();
    n.normalize().applyQuaternion(q);
    const surface=face==='x'||face==='z'?'side':face==='rim'?'water':face;
    return {type:'boundary',p,distance:t,from,to,normal:n,surface}
  }
  if(lo>EPS&&index(lo)!==1)return hit(lo,near,1,index(lo));
  if(block&&abs(d.z)>1e-12){
    const seam=-o.z/d.z;
    if(seam>max(EPS,lo+EPS)&&seam<min(limit,hi-EPS)){
      const {n1,n2}=p.params;
      return d.z>0?hit(seam,'media',n1,n2):hit(seam,'media',n2,n1)
    }
  }
  if(hi<limit&&index(hi)!==1)return hit(hi,far,index(hi),1);
  return null
}

// Vector Snell law and Fresnel reflectance at a smooth lossless boundary.
// The normal points toward the incident material on both entry and exit.
export function refractRay(direction,hit){
  const {normal:n,from,to,surface,p}=hit;
  const ratio=from/to,ci=min(1,max(0,-n.dot(direction)));
  const k=1-ratio*ratio*(1-ci*ci);
  const reflected=k< -1e-12,ct=sqrt(max(0,k));
  const bounce=direction.clone().reflect(n).normalize();
  const out=reflected?bounce:direction.clone().multiplyScalar(ratio).addScaledVector(n,ratio*ci-ct).normalize();
  let power=0;
  if(from!==to){
    const rs=(from*ci-to*ct)/(from*ci+to*ct);
    const rp=(from*ct-to*ci)/(from*ct+to*ci);
    power=min(1,(rs*rs+rp*rp)/2)
  }
  return {out,bounce,reading:{id:p.id,from,to,surface,incident:degrees*acos(ci),
    transmitted:reflected?null:degrees*acos(ct),reflected,power}}
}
