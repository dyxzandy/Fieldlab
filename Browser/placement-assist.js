// Alignment is a read-only suggestion while dragging. Clearance runs once
// on release and validates proposed translations against the actual layout.
import {Vec3} from 'cannon-es';
import {arrange,rotation,center,link,moving,WORLD_LIMIT} from './catalog.js';
import {layout} from './model.js';
import {isTool} from './tools.js';
import {waterSpec} from './water.js';
import {isFixture,fixtureValues} from './fixture-parts.js';
import {fixtureOverlap,solidBody} from './colliders.js';

const X=new Vec3(1,0,0),Y=new Vec3(0,1,0),Z=new Vec3(0,0,1);
const axes={x:X,y:Y,z:Z},epsilon=1e-8;
const horizontal=['x','z'],vertical=['y'];
const round=new Set(['Cylinder','Puck','Post','Mass']);
const still=p=>p.locked||!moving(p);
const thermometer=p=>p.kind==='ThermalProbe'||p.kind==='GasThermometer';

// Riders and mounted loads travel with the selected equipment. Internal
// references must neither attract the selection nor split it on release.
function carried(parts,ids,primary){
  const group=new Set(typeof ids==='number'?[ids]:ids);
  if(primary!=null)group.add(primary);
  for(const p of parts)if(group.has(p.support))group.add(p.id);
  for(const p of parts)if(group.has(p.mount))group.add(p.id);
  return group
}
function span({p,q},axis){
  const l=p.length*p.scale/2;
  if(p.kind==='Ball'||p.kind==='Marble')return l;
  const n=q.conjugate().vmult(axis),h=p.height*p.scale/2,w=p.width*p.scale/2;
  if(round.has(p.kind))return l*Math.hypot(n.x,n.z)+h*Math.abs(n.y);
  if(p.kind==='Wheel'||p.kind==='Hoop')return l*Math.hypot(n.x,n.y)+w*Math.abs(n.z);
  return l*Math.abs(n.x)+h*Math.abs(n.y)+w*Math.abs(n.z)
}
function bounds(p){
  const b={p,q:rotation(p),c:center(p),lo:new Vec3(),hi:new Vec3()};
  for(const k in axes){
    const d=span(b,axes[k]);
    b.lo[k]=b.c[k]-d;b.hi[k]=b.c[k]+d
  }
  return b
}
function pan(b){
  return b.c.vadd(b.q.vmult(new Vec3(0,0,-.013*b.p.scale*b.p.width/.24)))
}

// Inputs use the same world coordinates as the pointer. With a group the
// primary object provides a centre reference and the outer faces line up.
export function alignPlacement(parts,id,{x,z,lift,ids,tolerance=.012,drop=false}={}){
  const p=parts.find(p=>p.id===id),guides={},result={x,z,lift,guides};
  if(!p||link(p)||!(tolerance>0))return result;
  const tol=Math.min(tolerance,.035),up=Number.isFinite(lift);
  const active=up?vertical:horizontal,delta=up?{y:lift-p.lift}:{x:x-p.x,z:z-p.z};
  const group=carried(parts,up?id:ids,id);
  const a=bounds(p),best={};
  if(!up&&group.size>1)for(const part of parts){
    if(!group.has(part.id)||part===p||link(part))continue;
    const b=bounds(part);
    for(const k of active){
      a.lo[k]=Math.min(a.lo[k],b.lo[k]);a.hi[k]=Math.max(a.hi[k],b.hi[k])
    }
  }
  function offer(k,source,target,weight=1){
    const n=target-(source+delta[k]);
    const score=Math.abs(n)*weight;
    if(Math.abs(n)<=tol&&(!best[k]||score<best[k].score))
      best[k]={n,target,score}
  }
  if(up)offer('y',a.lo.y,0);else for(const k of active)offer(k,a.c[k],0,1.4);
  for(const part of parts){
    if(link(part)||group.has(part.id))continue;
    const b=bounds(part);
    // Keep off-centre drop locations for experiments with wave sources.
    if(drop&&!up&&group.size===1&&moving(p)&&overOpening(new Vec3(x,a.c.y,z),b,waterSpec(part)))
      return result;
    const reach=Math.max(.24,80*tol);
    if(horizontal.some(k=>a.lo[k]+(delta[k]||0)>b.hi[k]+reach||
        a.hi[k]+(delta[k]||0)<b.lo[k]-reach))continue;
    const target=part.kind==='LabBalance'&&!up?pan(b):b.c;
    if(!up&&part.kind==='LabBalance'&&moving(p)&&Math.hypot(x-target.x,z-target.z)<tol)
      return {x:target.x,z:target.z,guides:{x:target.x,z:target.z}};
    for(const k of active){
      offer(k,a.c[k],target[k],.65);
      offer(k,a.lo[k],b.lo[k]);offer(k,a.hi[k],b.hi[k]);
      offer(k,a.lo[k],b.hi[k]);offer(k,a.hi[k],b.lo[k])
    }
  }
  for(const k of active)if(best[k]){
    const field=up?'lift':k,value=result[field]+best[k].n;
    if(up?value<0||value>20:Math.abs(value)>WORLD_LIMIT)continue;
    result[field]=value;guides[k]=best[k].target
  }
  return result
}

// In addition to the editor's ordinary overlap flags, check the real
// solids of two pinned instruments. The editor deliberately allows fixed
// parts to intersect when assembling an instrument with assist switched off.
function collision(parts,group,values){
  for(const p of parts)if(group.has(p.id)&&!link(p)){
    if(p.overlap||p.crowded)return [p,parts.find(q=>q.id===p.obstacle)];
    if(!still(p))continue;
    let a;
    for(const q of parts){
      if(group.has(q.id)||link(q)||!still(q)||(!isTool(p)&&!isTool(q)))continue;
      if(p.support===q.id||q.support===p.id||p.mount===q.id||q.mount===p.id)continue;
      a??=bounds(p);
      const b=bounds(q);
      if(['x','y','z'].some(k=>a.lo[k]>=b.hi[k]||a.hi[k]<=b.lo[k]))continue;
      if(parts.some(h=>h.kind==='Hinge'&&
          (h.a===p.id&&h.b===q.id||h.b===p.id&&h.a===q.id)))continue;
      if(fixtureOverlap(a,b,values))return [p,q]
    }
  }
}

// Open vessels and the balance have usable interior surfaces. Do not
// eject a small load sideways when a few millimetres of lift will seat it.
function overOpening(c,b,seat){
  if(!seat||b.q.vmult(Y).y<.999999)return false;
  const local=b.q.conjugate().vmult(c.vsub(b.p.kind==='LabBalance'?pan(b):b.c));
  const x=local.x/seat.halfX,z=local.z/seat.halfZ;
  return (seat.round?Math.hypot(x,z):Math.max(Math.abs(x),Math.abs(z)))<=1
}
function landing(p,q,values,drop){
  if(!moving(p)||p.mount)return;
  const balance=q.kind==='LabBalance';
  const seat=balance?{round:true,halfX:.096*q.scale*q.length/.255,halfZ:.096*q.scale*q.width/.24,
    bottom:q.height*q.scale}:waterSpec(q);
  if(!seat)return;
  const a=bounds(p),b=bounds(q);
  if(!overOpening(a.c,b,seat))return;
  const body=solidBody(a,values);body.updateAABB();
  const bottom=body.aabb.lowerBound.y,dy=q.y+seat.bottom-bottom;
  if(!balance&&drop&&thermometer(p))return {dy:dy+Math.min(.01,.5*(seat.level-seat.bottom)),probe:true};
  if(dy<=epsilon)return;
  return {dy,balance,above:drop&&!balance&&!p.locked?q.y+seat.rim+.12-bottom:0}
}

// Local face normals give short exits for rotated pieces. A radial exit
// is useful for round pieces. Also offer individual faces of a frame so a
// ball clipping a post can move into the opening instead of past the gate.
function exits(a,b,values,lift,offer){
  const directions=lift?[Y]:[X,Z,a.q.vmult(X),a.q.vmult(Z),b.q.vmult(X),b.q.vmult(Z),a.c.vsub(b.c)];
  for(const n of directions){
    if(!lift)n.y=0;
    if(n.normalize()<epsilon)continue;
    const d=b.c.vsub(a.c).dot(n),r=span(a,n)+span(b,n);
    for(const t of [d-r,d+r])offer(n.x*t,n.y*t,n.z*t)
  }
  if(!isFixture(b.p)||a.p.kind===b.p.kind)return;
  const body=solidBody(b,values);
  const lo=new Vec3(),hi=new Vec3(),directionsToCheck=lift?vertical:horizontal;
  const candidates=new Map(directionsToCheck.map(k=>[k,[]]));
  body.shapes.forEach((shape,i)=>{
    shape.calculateWorldAABB(body.pointToWorldFrame(body.shapeOffsets[i]),
      body.quaternion.mult(body.shapeOrientations[i]),lo,hi);
    if(['x','y','z'].some(k=>a.lo[k]>=hi[k]||a.hi[k]<=lo[k]))return;
    for(const k of directionsToCheck)candidates.get(k).push(lo[k]-a.hi[k],hi[k]-a.lo[k])
  });
  // A tube may have dozens of wall segments. Keep the closest and
  // farthest exits per direction so a deep overlap cannot exhaust the
  // search trying individual seams before the outer faces.
  for(const [k,delta] of candidates)for(const sign of [1,-1]){
    const side=delta.filter(t=>sign*t>0),n=axes[k];
    if(side.length)for(const t of [Math.min(...side),Math.max(...side)])offer(n.x*t,n.y*t,n.z*t)
  }
}

export function clearPlacement(parts,ids,{lift=false,drop=false}={}){
  const group=carried(parts,ids),values=fixtureValues(parts);
  const zero={moved:false,blocked:false,dx:0,dy:0,dz:0};
  const issue=collision(parts,group,values);
  const single=group.size===1&&parts.find(p=>group.has(p.id)&&!link(p));
  const floor=parts.filter(p=>group.has(p.id)&&p.buried);
  if(!issue&&!floor.length&&!(drop&&single&&moving(single)))return zero;

  // Probe copies first. Failed attempts cannot leave behind ramp seating,
  // altered orientations, or new mounts on an unrelated cart.
  function translate(list,dx,dy,dz){
    for(const p of list)if(group.has(p.id)&&!link(p)&&!p.mount){
      p.x+=dx;p.z+=dz;
      if(!group.has(p.support))p.lift+=dy;
      if(Math.max(Math.abs(p.x),Math.abs(p.z))>WORLD_LIMIT||p.lift<0||p.lift>20)return false
    }
    if(list===parts)layout(list);else arrange(list);
    return true
  }
  function attempt(dx,dy,dz){
    const trial=parts.map(p=>({...p}));
    if(!translate(trial,dx,dy,dz))return false;
    for(let i=0;i<trial.length;i++){
      const a=parts[i],b=trial[i];
      if(link(a))continue;
      const member=group.has(a.id);
      if(a.mount!==b.mount||!member&&a.support!==b.support||member&&b.buried)return false;
      if(!a.mount&&(Math.abs(b.x-a.x-(member?dx:0))>epsilon||
        Math.abs(b.z-a.z-(member?dz:0))>epsilon))return false
    }
    return collision(trial,group,values)||true
  }
  function apply(dx,dy,dz){
    translate(parts,dx,dy,dz);
    return {moved:true,blocked:false,dx,dy,dz}
  }
  if(single&&!lift)for(const q of parts){
    if(q===single)continue;
    const target=landing(single,q,values,drop);
    if(!target)continue;
    const {dy,above,balance,probe}=target;
    let dx=0,dz=0;
    if(attempt(dx,dy,dz)!==true){
      if(!drop||balance)continue;
      dx=q.x-single.x;dz=q.z-single.z;
      if(attempt(dx,dy,dz)!==true)continue
    }
    if(above)for(let i=0;i<4;i++){
      const y=above+i*(single.height*single.scale+.02);
      if(attempt(dx,y,dz)===true)return {...apply(dx,y,dz),waterDrop:true}
    }
    return {...apply(dx,dy,dz),balance,probe}
  }
  if(floor.length){
    const dy=Math.max(...floor.map(p=>-bounds(p).lo.y));
    if(attempt(0,dy,0)===true)return apply(0,dy,0);
    return {...zero,blocked:true}
  }
  if(!issue)return zero;
  const queue=[],seen=new Set(['0,0,0']);
  function alternatives(pair,x,y,z){
    const [a,b]=pair;
    if(!b||group.has(b.id))return;
    exits(bounds(a),bounds(b),values,lift,(u,v,w)=>{
      const dx=x+u,dy=y+v,dz=z+w;
      const key=[dx,dy,dz].map(n=>Math.round(n*1e6)).join(',');
      if(seen.has(key))return;
      seen.add(key);queue.push({dx,dy,dz,from:a.id,against:b.id,cost:dx*dx+dy*dy+dz*dz})
    })
  }
  alternatives(issue,0,0,0);
  // Chain short corrections around neighbouring obstacles, bounding work
  // on dense scenes and leaving the input untouched if no exit is found.
  for(let i=0;i<32&&queue.length;i++){
    queue.sort((a,b)=>a.cost-b.cost);
    const {dx,dy,dz,from,against}=queue.shift(),check=attempt(dx,dy,dz);
    if(check===true)return apply(dx,dy,dz);
    if(check&&(check[0].id!==from||check[1]?.id!==against))alternatives(check,dx,dy,dz)
  }
  // Repeated taps can fill the whole neighbourhood. For a single piece
  // merge the blocked spans along each row to find the next open slot.
  if(queue.length&&single&&!lift){
    const a=bounds(single),others=parts.filter(p=>p!==single&&!link(p)).map(bounds),sides=[];
    for(const k of horizontal){
      const along=k==='x'?'z':'x';
      const ranges=others.filter(b=>b.lo[along]<a.hi[along]-epsilon&&b.hi[along]>a.lo[along]+epsilon&&
        b.lo.y<a.hi.y-epsilon&&b.hi.y>a.lo.y+epsilon).map(b=>[b.lo[k]-a.hi[k],b.hi[k]-a.lo[k]]);
      for(const sign of [1,-1]){
        let d=0;
        const spans=ranges.map(([l,r])=>sign>0?[l,r]:[-r,-l]).sort((a,b)=>a[0]-b[0]);
        for(const [l,r] of spans){
          if(l>d-epsilon)break;
          d=Math.max(d,r)
        }
        if(d>epsilon)sides.push(axes[k].scale(sign*d))
      }
    }
    for(const v of sides.sort((a,b)=>a.lengthSquared()-b.lengthSquared()))
      if(attempt(v.x,0,v.z)===true)return apply(v.x,0,v.z)
  }
  return {...zero,blocked:true}
}
