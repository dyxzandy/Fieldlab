import {MAX_PARTS} from './capacity.js';
import {isTool,nextStation} from './tools.js';
// Design-space operations are applied as one edit, including dependent loads
// and internal links. Screen navigation never changes the model.
import {link,layout} from './model.js';
import {WORLD_LIMIT} from './catalog.js';

export function members(parts,ids) {
  const selected=new Set(ids);
  return parts.filter(p=>!link(p)&&(selected.has(p.id)||selected.has(p.support))&&!selected.has(p.mount));
}

export function moveSelection(parts,initial,ids,dx,dz){
  const group=members(initial,ids);
  for(const p of group){
    dx=Math.min(WORLD_LIMIT-p.x,Math.max(-WORLD_LIMIT-p.x,dx));
    dz=Math.min(WORLD_LIMIT-p.z,Math.max(-WORLD_LIMIT-p.z,dz));
  }
  for(const p of group){
    const q=parts.find(q=>q.id===p.id);
    q.x=p.x+dx;q.z=p.z+dz;q.mount=0
  }
  layout(parts);
}

// Rotate around the centre of the group, retaining distances between parts.
// The scene's positive Y rotation takes X towards -Z.
export function turnSelection(parts,ids,angle){
  const group=members(parts,ids).filter(p=>!p.mount);
  if(!group.length)return false;
  const x=group.reduce((n,p)=>n+p.x,0)/group.length;
  const z=group.reduce((n,p)=>n+p.z,0)/group.length;
  const a=angle*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a);
  const targets=group.map(p=>({
    p,x:x+(p.x-x)*cos+(p.z-z)*sin,z:z-(p.x-x)*sin+(p.z-z)*cos
  }));
  if(targets.some(t=>Math.max(Math.abs(t.x),Math.abs(t.z))>WORLD_LIMIT))return false;
  for(const t of targets){
    t.p.x=t.x;t.p.z=t.z;t.p.yaw=(t.p.yaw+angle+360)%360;
  }
  layout(parts);return true;
}

export function duplicateSelection(parts,ids) {
  const group=members(parts,ids);
  if(!group.length)return {error:'Select a piece or both endpoints of a link to copy.'};
  const copyIds=new Set(group.map(p=>p.id));
  for(const p of parts)if(copyIds.has(p.mount))copyIds.add(p.id);
  const originals=parts.filter(p=>copyIds.has(p.id)||(link(p)&&copyIds.has(p.a)&&copyIds.has(p.b)));
  if(parts.length+originals.length>MAX_PARTS)return {error:'This design holds up to '+MAX_PARTS+' pieces.'};
  const next=1+Math.max(...parts.map(p=>p.id));
  const stations=new Map(),occupied=[...parts];
  for(const p of originals)if(isTool(p)&&!stations.has(p.station)){
    const station=nextStation(occupied);
    stations.set(p.station,station);occupied.push({...p,station})
  }
  const map=new Map(originals.map((p,i)=>[p.id,next+i]));
  if(next+originals.length-1>1000000)return {error:'No more IDs available for this design.'};
  const offset=axis=>{
    const radius=p=>(Math.abs(Math.cos(p.yaw*Math.PI/180))*p[axis==='x'?'length':'width']+
      Math.abs(Math.sin(p.yaw*Math.PI/180))*p[axis==='x'?'width':'length'])*p.scale/2;
    const width=Math.max(...group.map(p=>p[axis]+radius(p)))-Math.min(...group.map(p=>p[axis]-radius(p)));
    return Math.ceil(width*100)/100+.04
  };
  const dx=offset('x'),dz=offset('z');
  const dirs=[[0,dz],[dx,0],[0,-dz],[-dx,0]];
  if(dx<dz)dirs.unshift(dirs.splice(1,1)[0]);
  for(let i=1;i<=10;i++)for(const [x,z] of dirs) {
    const clones=originals.map(p=>({...p,...(isTool(p)?{station:stations.get(p.station),params:{...p.params}}:{}),id:map.get(p.id),mount:map.get(p.mount)||0,
      a:map.get(p.a)||0,b:map.get(p.b)||0,support:map.get(p.support)||0,
      x:link(p)?0:p.x+x*i,z:link(p)?0:p.z+z*i,_heldX:null,_heldZ:null,_laid:true}));
    if(clones.some(p=>Math.max(Math.abs(p.x),Math.abs(p.z))>WORLD_LIMIT))continue;
    const candidate=parts.map(p=>({...p})).concat(clones);
    layout(candidate);
    if(clones.some(p=>p.overlap||p.crowded))continue;
    return {parts:candidate,ids:originals.filter(p=>ids.has(p.id)).map(p=>map.get(p.id)),map};
  }
  return {error:'Move the group to an open area before duplicating.'}
}
