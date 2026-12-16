// Coordinates here use the circuit plane (+Z up), prior to the renderer's flip.
import {DEG,WORLD_LIMIT} from './catalog.js';
import {halfX,halfZ,overlap,span} from './circuit.js';

const eps=1e-8;
const translate=(parts,x,z)=>parts.map(p=>({...p,x:p.x+x,z:p.z+z}));

// A translation moves one rectangular footprint into another if its projection
// lies inside every one of these strips. The boundary is exact even for two
// components at unrelated angles. This is the same separating-axis test as
// overlap(), expressed in terms of the pending translation of the whole group.
function obstacle(p,q){
  const dx=q.x-p.x,dz=q.z-p.z,strips=[];
  function axes(a,b){
    const c=Math.cos(a.yaw*DEG),s=Math.sin(a.yaw*DEG),[u,v]=span(b,b.yaw-a.yaw);
    strips.push({x:c,z:-s,center:dx*c-dz*s,radius:halfX(a)+u},
                {x:s,z:c,center:dx*s+dz*c,radius:halfZ(a)+v})
  }
  axes(p,q);
  if((p.yaw-q.yaw)%90)axes(q,p);
  return {strips,bound:Math.max(...strips.map(s=>Math.abs(s.center)-s.radius))}
}

// Clip a line (x,z) + t * (u,v) to a rectangle or convex obstacle.
// For a blocker, running exactly along an edge is allowed.
function interval(strips,x,z,u,v,open){
  let lo=-Infinity,hi=Infinity;
  for(const s of strips){
    const d=s.center-s.x*x-s.z*z,rate=s.x*u+s.z*v;
    if(Math.abs(rate)<1e-12){
      if(Math.abs(d)>s.radius+(open?-eps:eps))return null;
      continue
    }
    const mid=d/rate,width=s.radius/Math.abs(rate);
    lo=Math.max(lo,mid-width);hi=Math.min(hi,mid+width);
    if(lo>hi+eps)return null
  }
  return {lo,hi}
}

// Find the closest point in the free space along an edge. In a crowded gap
// the ideal contact point may itself be inside one or more other components.
function alongEdge(edge,obstacles,x,z,u,v,world){
  const segment=interval(edge.strips,x,z,u,v,false),limit=interval(world,x,z,u,v,false);
  if(!segment||!limit)return [];
  const lo=Math.max(segment.lo,limit.lo),hi=Math.min(segment.hi,limit.hi);
  if(lo>hi+eps)return [];
  const blocked=[];
  for(const other of obstacles)if(other!==edge){
    const range=interval(other.strips,x,z,u,v,true);
    if(range&&range.lo<lo-eps&&range.hi>hi+eps)return [];
    if(range&&range.hi>lo+eps&&range.lo<hi-eps)blocked.push(range)
  }
  let best=Infinity,at=lo;
  for(const r of blocked.sort((a,b)=>a.lo-b.lo)){
    if(at>hi+eps)break;
    if(r.lo>=at-eps){
      const candidate=Math.max(at,Math.min(0,r.lo,hi));
      if(Math.abs(candidate)<Math.abs(best))best=candidate
    }
    at=Math.max(at,r.hi)
  }
  if(at<=hi+eps){
    const candidate=Math.max(at,Math.min(0,hi));
    if(Math.abs(candidate)<Math.abs(best))best=candidate
  }
  return Number.isFinite(best)?[x+u*best,z+v*best]:[]
}

// For an overlapping request, the nearest clear spot lies on the boundary
// of at least one forbidden region. Explore near edges first so even a large
// selection rarely visits more than a handful. Never change other parts.
export function clearCircuit(group,fixed,toward={x:0,z:0}){
  if(!group.length||group.some(p=>!(Math.abs(p.x)<=WORLD_LIMIT&&Math.abs(p.z)<=WORLD_LIMIT)))return null;
  if(!group.some(p=>fixed.some(q=>overlap(p,q))))return group;
  const obstacles=group.flatMap(p=>fixed.map(q=>obstacle(p,q))).sort((a,b)=>a.bound-b.bound);
  const world=['x','z'].map(k=>{
    const coords=group.map(p=>p[k]),lo=Math.min(...coords),hi=Math.max(...coords);
    return {x:+(k==='x'),z:+(k==='z'),center:-(lo+hi)/2,radius:WORLD_LIMIT-(hi-lo)/2}
  });
  let best=Infinity,bias=-Infinity,delta;
  for(const edge of obstacles){
    if(edge.bound>best+eps)break;
    for(const {x,z,center,radius} of edge.strips)for(const d of [center-radius,center+radius]){
      if(Math.abs(d)>best+eps)continue;
      const [dx,dz]=alongEdge(edge,obstacles,x*d,z*d,-z,x,world);
      if(dx==null)continue;
      const distance=Math.hypot(dx,dz),score=dx*toward.x+dz*toward.z;
      if(distance<best-eps||distance<=best+eps&&score>bias){
        best=distance;bias=score;delta=[dx,dz]
      }
    }
  }
  return delta?translate(group,...delta):null
}

function nearest(tolerance){
  let winner;
  return {
    consider(delta,line,weight=1){
      const score=Math.abs(delta)*weight;
      if(Math.abs(delta)<=tolerance&&(!winner||score<winner.score-eps))winner={delta,line,score}
    },
    get match(){return winner}
  }
}

function align(group,fixed,primary,tolerance,reach){
  const axes=[nearest(tolerance),nearest(tolerance)];
  // Match the center preference of the Mechanics canvas. Do not let an
  // unrelated branch a long pan away pull this selection out of place.
  axes[0].consider(-primary.x,0,1.4);axes[1].consider(-primary.z,0,1.4);
  for(const p of [primary,...group.filter(q=>q!==primary)]){
    const r=span(p);
    for(const q of fixed){
      const s=span(q);
      if(Math.abs(p.x-q.x)>r[0]+s[0]+reach||Math.abs(p.z-q.z)>r[1]+s[1]+reach)continue;
      for(const [i,k] of ['x','z'].entries()){
        axes[i].consider(q[k]-p[k],q[k],.65);
        for(const sign of [-1,1]){
          const line=q[k]+sign*s[i];
          axes[i].consider(line-p[k]-sign*r[i],line);
          axes[i].consider(line-p[k]+sign*r[i],line)
        }
      }
    }
  }
  return axes.map(axis=>axis.match)
}

export function assistCircuit(group,fixed,primary,tolerance,previous){
  if(!primary||!group.length)return null;
  const reach=Math.max(.24,80*tolerance);
  let [x,z]=tolerance>0?align(group,fixed,primary,tolerance,reach):[];
  const dx=x?.delta??0,dz=z?.delta??0;
  const aligned=translate(group,dx,dz);
  const toward=previous&&{x:previous.x-primary.x-dx,z:previous.z-primary.z-dz};
  const parts=clearCircuit(aligned,fixed,toward)??clearCircuit(group,fixed,toward);
  if(!parts)return null;
  if(parts!==aligned){
    [x,z]=align(parts,fixed,parts.find(q=>q.id===primary.id),eps,reach)
  }
  const guides={};
  if(x)guides.x=x.line;
  if(z)guides.z=z.line;
  return {parts,guides}
}

// A freely stretched corner can line up with nearby, parallel edges. Move
// the center by only half of each edge correction to pin the diagonal corner.
// Proportional drags keep their single degree of freedom unchanged.
export function alignCorner(p,parts,proposal,tolerance){
  if(!tolerance||proposal.proportional)return proposal;
  const c=Math.cos(p.yaw*DEG),s=Math.sin(p.yaw*DEG),next={...proposal};
  function adjust(key,ax,az,start,extent){
    const size=proposal[key];
    const side=Math.sign((proposal.x-p.x)*ax+(proposal.z-p.z)*az)*Math.sign(size-start);
    if(!side||Math.abs(size-start)<eps)return;
    const match=nearest(tolerance),edge=side*(size-start/2);
    for(const q of parts){
      if(q.id===p.id||(q.yaw-p.yaw)%90)continue;
      const middle=(q.x-p.x)*ax+(q.z-p.z)*az,r=span(q,q.yaw-p.yaw)[extent];
      const [hx,hz]=span(q);
      if(Math.hypot(q.x-next.x,q.z-next.z)>Math.max(.24,80*tolerance)+Math.hypot(hx,hz)+Math.hypot(next.length,next.width)/2)continue;
      for(const line of [middle-r,middle+r])match.consider(line-edge)
    }
    if(!match.match)return;
    const shift=match.match.delta;
    next[key]+=side*shift;
    next.x+=ax*shift/2;next.z+=az*shift/2
  }
  adjust('length',c,-s,2*halfX(p),0);adjust('width',s,c,2*halfZ(p),1);
  return next
}
