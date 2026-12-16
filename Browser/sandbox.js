// The placement preview and the real piece share an origin and a yaw.
import {DEG,link,moving,rotation,center,WORLD_LIMIT} from './catalog.js';

export function footprint(pieces){
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const p of pieces){
    if(link(p))continue;
    const r=rotation(p),c=center(p),m=r.toArray();
    const [x,y,z,w]=m;
    const half=(a,b,d)=>.5*p.scale*(Math.abs(a)*p.length+Math.abs(b)*p.height+Math.abs(d)*p.width);
    const u=half(1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w));
    const v=half(2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y));
    x0=Math.min(x0,c.x-u);x1=Math.max(x1,c.x+u);
    z0=Math.min(z0,c.z-v);z1=Math.max(z1,c.z+v)
  }
  if(!Number.isFinite(x0))throw Error('Select at least one physical piece.');
  return {length:x1-x0,width:z1-z0,offsetX:(x0+x1)/2,offsetZ:(z0+z1)/2}
}

export function turnPlaced(pieces,at,angle){
  const a=angle*DEG,c=Math.cos(a),s=Math.sin(a);
  for(const p of pieces){
    if(link(p))continue;
    const dx=p.x-at.x,dz=p.z-at.z;
    p.x=at.x+dx*c+dz*s;p.z=at.z-dx*s+dz*c;
    if(!(Math.max(Math.abs(p.x),Math.abs(p.z))<=WORLD_LIMIT))throw Error('Place the whole build within 10 km of the origin.');
    p.yaw=((p.yaw+angle)%360+360)%360;
    p._heldX=p._heldZ=null
  }
  return pieces
}

// Both the Run button and Pip diagnose the same design, including the exact
// pair that needs attention. The guide must never alter the design on read.
export function runBlocker(parts,settings,title){
  const get=id=>parts.find(p=>p.id===id);
  const live=p=>moving(p)&&!p.locked&&!p.mount;
  const a=parts.find(p=>p.crowded||p.overlap);
  if(a){
    const b=get(a.obstacle);
    return {message:'Separate '+title(a)+(b?' and '+title(b):' from nearby pieces')+' before running.',
      ids:b?[a.id,b.id]:[a.id],hint:'Drag a piece aside, or use Pose → Move to raise it.'}
  }
  const pair=parts.find(p=>link(p)&&!live(get(p.a))&&!live(get(p.b)));
  if(pair)return {message:'Unpin one endpoint of '+title(pair)+'.',ids:[pair.a,pair.b],
    hint:'Select a moving body and open Body → Locks. A connector needs at least one movable end.'};
  const buried=parts.find(p=>!link(p)&&p.kind!=='Gate'&&p.buried);
  if(buried)return {message:'Raise '+title(buried)+' above the table.',ids:[buried.id],
    hint:'Use Pose → Move or hold Alt and drag up.'};
  const outside=settings.rails&&parts.find(p=>!link(p)&&p.beyondRails);
  if(outside)return {message:'Move or resize '+title(outside)+' to fit inside the rails.',ids:[outside.id],
    hint:'You can also select Environment and turn off Table rails.'};
  return null
}
