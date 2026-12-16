// A round rim on a flat track stays a constant distance above the track.
// A polygon collider would instead climb each vertex and repeatedly fall
// onto the next face, converting rolling motion to small, lossy impacts.
// Retain the original solids at edges, on the sides, and inside a hoop.
import {Narrowphase,Plane,Vec3} from 'cannon-es';

const tracks=new Set(['Ramp','Mat','Ice','Sand','Platform','Conveyor','Trampoline']);
const vec=(x=0,y=0,z=0)=>new Vec3(x,y,z);
const X=vec(1),Y=vec(0,1),Z=vec(0,0,1);

export function enableRolling(world,mobile){
  let enabled=false;
  for(const b of mobile){
    const p=b._p;
    if(p.kind!=='Wheel'&&p.kind!=='Hoop')continue;
    b._rim={radius:p.length*p.scale/2,half:p.width*p.scale/2};
    enabled=true
  }
  if(!enabled)return;
  for(const b of world.bodies){
    const p=b._p;
    if(!p){
      // Infinite plane or the tabletop inside finite rails.
      if(b.shapes[0] instanceof Plane||b.position.y<0){
        const half=b.shapes[0].halfExtents;
        b._track={x:X,n:Y,z:Z,origin:vec(),length:half?.x??Infinity,width:half?.z??Infinity}
      }
    }else if(!b.mass&&tracks.has(p.kind)){
      const q=b.quaternion,angle=p.kind==='Ramp'?p.angle*Math.PI/180:0;
      const s=Math.sin(angle),c=Math.cos(angle);
      const origin=vec(p.x,p.y,p.z).vadd(q.vmult(vec(0,p.height*p.scale*(angle?.5:1))));
      b._track={x:q.vmult(vec(c,-s)),n:q.vmult(vec(s,c)),z:q.vmult(Z),origin,
        length:p.length*p.scale/(2*c),width:p.width*p.scale/2}
    }
  }
  world.narrowphase=new RollingContacts(world)
}

class RollingContacts extends Narrowphase {
  // Solve the centre of the contact line first for a symmetric response,
  // then both ends to support tipping. A leaning wheel can touch on only
  // one edge. When it falls flat use the original full contact manifold.
  circular(wheel,support,contacts){
    const {x,n,z,origin,length,width}=support._track;
    const {radius,half}=wheel._rim,axis=wheel.quaternion.vmult(Z);
    const tilt=axis.dot(n);
    if(Math.abs(tilt)>.98)return false;
    const radial=axis.scale(tilt).vsub(n);
    radial.scale(radius/radial.length(),radial);
    const base=wheel.position.vsub(origin).vadd(radial);
    if(Math.abs(base.dot(x))+half*Math.abs(axis.dot(x))>length||
       Math.abs(base.dot(z))+half*Math.abs(axis.dot(z))>width)return false;
    const gap=base.dot(n);
    if(gap-half*Math.abs(tilt)<-radius*.75)return false;
    for(const t of [0,-half,half]){
      const distance=gap+t*tilt;
      if(distance>1e-8)continue;
      const e=this.createContactEquation(support,wheel,support.shapes[0],wheel.shapes[0]);
      e.ni.copy(n);
      radial.addScaledVector(t,axis,e.rj);
      wheel.position.vsub(support.position,e.ri);
      e.ri.vadd(e.rj,e.ri);e.ri.addScaledVector(-distance,n,e.ri);
      contacts.push(e)
    }
    return true
  }
  getContacts(a,b,world,result,pool,friction,frictionPool){
    this.contactPointPool=pool;
    this.currentContactMaterial=world.defaultContactMaterial;
    const left=[],right=[];
    for(let i=0;i<a.length;i++){
      if(a[i]._rim&&b[i]._track&&this.circular(a[i],b[i],result))continue;
      if(b[i]._rim&&a[i]._track&&this.circular(b[i],a[i],result))continue;
      left.push(a[i]);right.push(b[i])
    }
    super.getContacts(left,right,world,result,pool,friction,frictionPool)
  }
}
