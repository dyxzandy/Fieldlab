import {MAX_PARTS} from './capacity.js';
// Instruments are ordinary selectable entries in the mechanics scene. A station
// associates the controls on separate pieces with one investigation model.
import {labs,defaults} from './investigations.js';
import * as optics from './tools-optics.js';
import * as waves from './tools-waves.js';
import * as matter from './tools-matter.js';
import * as induction from './tools-induction.js';

const modules=[optics,waves,matter,induction];
const definitions=Object.assign({},...modules.map(m=>m.kits));
const rigs=Object.assign({},...modules.map(m=>m.rigs));
const kits=new Map(labs.map(lab=>[lab.id,(definitions[lab.id]||[]).map((d,index)=>({...d,index,lab,id:lab.id}))]));
export const toolsFor=id=>kits.get(id)||[];
export const allTools=labs.flatMap(lab=>toolsFor(lab.id));
const catalog=new Map(allTools.map(d=>[d.kind,d]));
export const toolByKind=kind=>catalog.get(kind);
export const isTool=p=>!!p&&catalog.has(p.kind);
export const readingId=station=>1e6+station;
export function toolParams(d,values=defaults(d.lab)){
  return Object.fromEntries(d.keys.map(k=>[k,values[k]]))
}
export function nextStation(parts){
  const used=new Set(parts.filter(isTool).map(p=>p.station));
  let n=1;while(used.has(n))n++;
  return n
}
export function toolGroups(parts){
  const groups=new Map();
  for(const p of parts){
    const d=toolByKind(p.kind);
    if(!d)continue;
    let g=groups.get(p.station);
    if(!g){
      const kit=toolsFor(d.id);
      g={id:d.id,lab:d.lab,uid:p.station,kit,rig:rigs[d.id]||{},parts:kit.map(()=>null),values:defaults(d.lab)};
      groups.set(p.station,g)
    }
    Object.assign(g.values,p.params);g.parts[d.index]=p
  }
  return [...groups.values()]
}
export const groupOf=(parts,p)=>isTool(p)?toolGroups(parts).find(g=>g.uid===p.station):null;
export const placement=(id,values)=>rigs[id]?.place?.(values)??toolsFor(id).map(d=>d.at);
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const shift=(x,z,yaw)=>{
  const a=yaw*Math.PI/180;
  return [x*Math.cos(a)+z*Math.sin(a),z*Math.cos(a)-x*Math.sin(a)]
};
function anchor(group){
  const {parts,kit}=group;
  const master=parts.find((p,i)=>p&&/bench|base|ruler|tank|stand|rail/i.test(kit[i].name));
  return master||parts.find(Boolean)
}
export function alignGroup(g,placed=placement(g.id,g.values)){
  const master=anchor(g),[x,z]=placed[g.parts.indexOf(master)];
  const [dx,dz]=shift(x,z,master.yaw);
  const lift=master.lift-(placed[g.parts.indexOf(master)][2]||0);
  return {x:master.x-dx,z:master.z-dz,yaw:master.yaw,lift}
}
// These accessories display a reading or provide a reference. Their absence
// does not change the numerical solution, including the bench translation.
const accessories=new Set(['OpticalRule','MirrorRule','RayProtractor','RetortStand',
  'HydraulicGauge','ThermalProbe','LabBalance','GasGauge','PolarSensor']);
export function hasMeasurements(g){
  return g.kit.every((d,i)=>g.parts[i]||accessories.has(d.kind))
}
export function realign(g){
  const coords=placement(g.id,g.values),base=alignGroup(g,coords);
  g.parts.forEach((p,i)=>{
    if(!p)return;
    const [x,z,y=0]=coords[i],[dx,dz]=shift(x,z,base.yaw);
    p.x=clamp(base.x+dx,-10000,10000);p.z=clamp(base.z+dz,-10000,10000);
    p.y=p.lift=clamp(y+base.lift,0,20);
    p.yaw=base.yaw;p.roll=p.tilt=p.pitch=0
  })
}
export function setRigValues(g,patch,reposition=true){
  const old=reposition&&placement(g.id,g.values);
  const changed=[];
  for(const [key,,,lo,hi,step] of g.lab.controls){
    if(!Number.isFinite(patch?.[key]))continue;
    const value=+clamp(lo+step*Math.round((patch[key]-lo)/step),lo,hi).toPrecision(12);
    if(value===g.values[key])continue;
    const p=g.parts.find(p=>p&&Object.hasOwn(p.params,key));
    if(!p)continue;
    p.params[key]=g.values[key]=value;
    changed.push(key)
  }
  if(changed.length&&reposition){
    const yaw=anchor(g).yaw,now=placement(g.id,g.values);
    g.parts.forEach((p,i)=>{
      if(!p)return;
      const [dx,dz]=shift(now[i][0]-old[i][0],now[i][1]-old[i][1],yaw);
      p.x=clamp(p.x+dx,-10000,10000);p.z=clamp(p.z+dz,-10000,10000);
      p.lift=clamp(p.lift+(now[i][2]||0)-(old[i][2]||0),0,20);
      p.y=p.lift
    })
  }
  return changed
}
export function inferMoved(parts,p){
  const g=groupOf(parts,p);
  if(!g?.rig.infer)return [];
  const index=g.parts.indexOf(p);
  const opposite=g.id==='hydraulics'?(index<2?3:1):-1;
  const paired=g.parts[opposite];
  const start=paired&&placement(g.id,g.values)[opposite][2];
  const changed=setRigValues(g,g.rig.infer(g.parts,g.values,index),false);
  if(paired&&changed.includes('stroke')){
    const delta=placement(g.id,g.values)[opposite][2]-start;
    paired.y=paired.lift=clamp(paired.lift+delta,0,20)
  }
  return changed
}
export function readingTools(parts){
  return toolGroups(parts).filter(g=>g.parts.every(Boolean)).map(g=>{
    const values={};
    for(const [key] of g.lab.controls)Object.defineProperty(values,key,{
      enumerable:true,get:()=>g.values[key],set:v=>setRigValues(g,{[key]:v})
    });
    return {id:g.id,uid:readingId(g.uid),values}
  })
}
export function findStation(parts,d,preferred,point){
  const available=toolGroups(parts).filter(g=>g.id===d.id&&!g.parts[d.index]);
  const dist=g=>point?Math.min(...g.parts.filter(Boolean).map(p=>Math.hypot(p.x-point.x,p.z-point.z))):0;
  return available.find(g=>g.uid===preferred)||available.reverse().sort((a,b)=>dist(a)-dist(b))[0]
}
// Plan insertions first so a full setup is one undoable operation.
export function toolPlan(parts,{id,kind,values,station,drop,center},make){
  const d=toolByKind(kind),kit=toolsFor(d?.id||id);
  if(!kit.length)throw Error('Unknown equipment');
  const group=station?toolGroups(parts).find(g=>g.uid===station&&g.id===kit[0].id):null;
  const targets=kit.filter(t=>(!d||d===t)&&!group?.parts[t.index]);
  if(!targets.length)throw Error('The selected setup already has these tools.');
  const firstId=Math.max(0,...parts.map(p=>p.id))+1;
  if(parts.length+targets.length>MAX_PARTS||firstId+targets.length>1000001)throw Error('Make space on the table before adding this setup.');
  const uid=group?.uid??nextStation(parts);
  const v=Object.assign(defaults(kit[0].lab),values,...(group?.parts||[]).map(p=>p?.params));
  const coords=placement(kit[0].id,v),origin=group?alignGroup(group,coords):center;
  const yaw=origin?.yaw||0;
  return targets.map((tool,i)=>{
    const [lx,lz,y=0]=coords[tool.index],[dx,dz]=shift(lx,lz,yaw);
    const lift=clamp(y+(origin.lift||0),0,20);
    const x=d&&drop?drop.x:origin.x+dx,z=d&&drop?drop.z:origin.z+dz;
    return {...make(tool.kind,firstId+i,clamp(x,-10000,10000),clamp(z,-10000,10000)),
      station:uid,params:toolParams(tool,v),free:true,lift,y:lift,yaw,_laid:true}
  })
}
