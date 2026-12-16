// A connector has no independent mass. Query its visible span against solid
// bodies and pass the reaction back to the supports at the two joints.
import {Body,Cylinder,Narrowphase,Sphere,Vec3} from 'cannon-es';

const up=new Vec3(0,1,0),clamp=x=>Math.max(0,Math.min(1,x));
const probes=new WeakMap();
function probe(world,radius,length,center,axis){
  let cache=probes.get(world);
  if(!cache){
    cache={query:new Narrowphase(world),byRadius:new Map(),contacts:[],pool:[]};
    probes.set(world,cache)
  }
  let body=cache.byRadius.get(radius);
  if(!body){
    // The proxy is used for geometry only. It never enters the solver.
    body=new Body({mass:1,shape:new Cylinder(radius,radius,1,12)});
    cache.byRadius.set(radius,body)
  }
  const cyl=body.shapes[0];
  if(cyl.height!==length){
    // Extending a circular cylinder keeps all face and edge directions.
    for(const pt of cyl.vertices)pt.y=Math.sign(pt.y)*length/2;
    cyl.height=length;cyl.boundingSphereRadius=Math.hypot(radius,length/2);
    cyl.worldVerticesNeedsUpdate=true
  }
  body.position.copy(center);body.quaternion.setFromVectors(up,axis);
  cache.body=body;
  return cache
}
function contact(cache,other){
  const {query,body,pool,contacts}=cache;
  pool.push(...contacts);contacts.length=0;
  query.getContacts([body],[other],other.world,contacts,pool,[],[]);
  let best;
  for(const e of contacts){
    const normal=e.bi===body?e.ni:e.ni.negate();
    const point=other.position.vadd(e.bi===body?e.rj:e.ri);
    const skin=body.position.vadd(e.bi===body?e.ri:e.rj);
    const depth=normal.dot(skin.vsub(point));
    if(depth<0)continue;
    // Use the centre of a flat contact patch to avoid spurious torque from
    // whichever of the cylinder's coplanar vertices appeared first.
    if(best&&Math.abs(depth-best.depth)<1e-5&&normal.dot(best.normal)>.999){
      best.point.lerp(point,1/++best.count,best.point)
    }else if(!best||depth>best.depth)best={normal:normal.clone(),point,depth,count:1}
  }
  return best
}

// Normal velocity and inverse effective mass at a contact. The same lever
// arms and weights are used for gathering velocities and returning impulses.
function respond({point,normal,depth,f},C,A,B,a,b,kind,h){
  const members=kind==='Hinge'&&!B.mass?[[C,point,1],[B,point,-1]]:
    [[C,point,1],[A,a,f-1],[B,b,-f]];
  let separating=0,k=0;
  const response=[];
  for(const [body,p,weight] of members){
    if(!body.invMass||!weight)continue;
    const n=normal.scale(weight),r=p.vsub(body.position);
    const torque=r.cross(n).vmul(body.angularFactor);
    const spin=body.invInertiaWorld.vmult(torque).vmul(body.angularFactor);
    const dv=n.vmul(body.linearFactor).scale(body.invMass);
    k+=n.dot(dv)+torque.dot(spin);
    separating+=n.dot(body.velocity)+torque.dot(body.angularVelocity);
    response.push({body,dv,spin})
  }
  if(!(k>1e-9))return;
  const bounce=kind==='Rope'?0:Math.min(.85,C._bounce??.2);
  const cap=.35*Math.min(1,Math.sqrt(k/(A.invMass+B.invMass+C.invMass)));
  const target=separating<-.12?-bounce*separating:Math.min(cap,.15*Math.max(0,depth-.0001)/h);
  if(separating>=target)return;
  const impulse=(target-separating)/k;
  for(const {body,dv,spin} of response){
    body.wakeUp();
    body.velocity.addScaledVector(impulse,dv,body.velocity);
    body.angularVelocity.addScaledVector(impulse,spin,body.angularVelocity)
  }
}

function geometry(p,A,B,a,b,span){
  const dir=b.vsub(a),len=dir.length();
  if(p.kind==='Hinge'){
    const width=body=>body._p.width*body._p.scale;
    const half=Math.max(width(A),width(B))/2+.007;
    const axis=A.quaternion.vmult(new Vec3(0,0,1));
    span(a,b,.006);
    span(a.addScaledVector(-half,axis),a.addScaledVector(half,axis),.01,0,0);
    for(const d of [-half,half])span(a.addScaledVector(d-.005,axis),a.addScaledVector(d+.005,axis),.022,0,0)
  }else if(p.kind==='Rope'&&p.length>len){
    // Same parabola and floor limit as the drawn cable, including sideways
    // bow when the table leaves no room for a vertical sag.
    const sag=.5*Math.sqrt(p.length*p.length-len*len);
    const down=Math.max(0,Math.min(sag,(a.y+b.y)/2-.004));
    const bend=new Vec3(-dir.z,0,dir.x);
    if(bend.lengthSquared()<1e-9)bend.set(1,0,0);
    bend.normalize();bend.scale(Math.sqrt(Math.max(0,sag*sag-down*down)),bend);
    bend.y=-down;
    let last=a;
    for(let i=1;i<=32;i++){
      const u=i/32,next=a.addScaledVector(u,dir);
      next.addScaledVector(4*u*(1-u),bend,next);next.y=Math.max(.004,next.y);
      span(last,next,.004,(i-1)/32,u);last=next
    }
  }else if(p.kind==='Rod'){
    const left=a.addScaledVector(.35,dir),right=a.addScaledVector(.65,dir);
    span(a,left,.0105,0,.35);span(left,right,.007,.35,.65);span(right,b,.0105,.65,1)
  }else span(a,b,p.kind==='Spring'?.019:.004)
}

export function resolveLinkContacts(links,all,h){
  if(all.size<3)return;
  for(const p of links){
    const A=all.get(p.a),B=all.get(p.b);
    if(!A||!B)continue;
    const anchor=body=>body.pointToWorldFrame(body._anchor||new Vec3(0,-(body._offset||0),0));
    const a=anchor(A),b=anchor(B),hits=new Map();
    geometry(p,A,B,a,b,(start,end,radius,lo=0,hi=1)=>{
      const axis=end.vsub(start),length=axis.normalize();
      if(length<1e-7)return;
      let cache;
      for(const C of all.values()){
        if(C===A||C===B)continue;
        const reach=C.boundingRadius+radius;
        const dx=C.position.x-start.x,dy=C.position.y-start.y,dz=C.position.z-start.z;
        const t=Math.max(0,Math.min(length,axis.x*dx+axis.y*dy+axis.z*dz));
        if((dx-t*axis.x)**2+(dy-t*axis.y)**2+(dz-t*axis.z)**2>reach*reach)continue;
        let hit;
        if(C.shapes.length===1&&C.shapes[0] instanceof Sphere&&C.shapeOffsets[0].isZero()){
          // An exact sphere contact avoids facet kicks off a thin cable.
          const normal=C.position.vsub(start.addScaledVector(t,axis));
          const gap=normal.normalize();
          if(gap<1e-9)continue;
          hit={normal,depth:reach-gap,point:C.position.addScaledVector(-C.shapes[0].radius,normal)}
        }else{
          // Cull distant faces of long supports before invoking narrowphase.
          if(C.aabbNeedsUpdate)C.updateAABB();
          const {lowerBound:l,upperBound:u}=C.aabb;
          if(Math.max(start.x,end.x)+radius<l.x||Math.min(start.x,end.x)-radius>u.x||
             Math.max(start.y,end.y)+radius<l.y||Math.min(start.y,end.y)-radius>u.y||
             Math.max(start.z,end.z)+radius<l.z||Math.min(start.z,end.z)-radius>u.z)continue;
          cache??=probe(C.world,radius,length,start.addScaledVector(length/2,axis),axis);
          hit=contact(cache,C)
        }
        // A bent cable or a collar can touch the same body on adjacent
        // segments. Apply a single reaction at the deepest contact.
        if(!hit)continue;
        hit.f=lo+(hi-lo)*clamp(hit.point.vsub(start).dot(axis)/length);
        const prior=hits.get(C);
        if(prior&&Math.abs(prior.depth-hit.depth)<1e-5&&prior.normal.dot(hit.normal)>.999){
          const t=1/++prior.segments;
          prior.f+=t*(hit.f-prior.f);
          prior.point.lerp(hit.point,t,prior.point)
        }else if(!prior||hit.depth>prior.depth){
          hit.segments=1;hits.set(C,hit)
        }
      }
    });
    for(const [C,hit] of hits)respond(hit,C,A,B,a,b,p.kind,h)
  }
}
