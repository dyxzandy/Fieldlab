import {Vector3} from 'three';
import {labs,readInvestigation,defaults} from './investigations.js';
import {WORLD_LIMIT} from './catalog.js';

export const W=640,H=420,limit=32;
export const labById=id=>labs.find(l=>l.id===id);
export const labTitle=p=>labById(p.id).title+' '+String(p.uid>1e6?p.uid-1e6:p.uid).padStart(2,'0');
export const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
export const bound=n=>clamp(n,-WORLD_LIMIT,WORLD_LIMIT);
export function readLabItems(data){
  if(!Array.isArray(data)||data.length>limit)throw Error('Invalid canvas');
  const used=new Set();
  return data.map(p=>{
    const lab=readInvestigation(p);
    const {uid,x,y,z,width,angle,paused}=p;
    if(!Number.isInteger(uid)||uid<1||uid>1e6||used.has(uid)||typeof paused!=='boolean'||
       ![x,y,z].every(n=>Number.isFinite(n)&&bound(n)===n)||
       !Number.isFinite(width)||width<.12||width>6||
       !Number.isFinite(angle)||Math.abs(angle)>360)throw Error('Invalid apparatus');
    used.add(uid);
    return {...lab,uid,x,y,z,width,angle,paused}
  })
}
export function newLabItem(source,items,center){
  const {id,values}=source;
  let uid=1;
  while(items.some(p=>p.uid===uid))uid++;
  return {id,values:values?{...values}:defaults(labById(id)),uid,
    x:bound(center.x),y:bound(center.y),z:bound(center.z),
    width:source.width??.78,angle:source.angle??0,paused:source.paused??false}
}
// Instruments face the viewer. Their anchor is in metres and survives camera
// changes. The drawn size never alters the physical settings of an experiment.
export function cameraAxes(azimuth,elevation){
  const ca=Math.cos(azimuth),sa=Math.sin(azimuth),ce=Math.cos(elevation),se=Math.sin(elevation);
  return {right:new Vector3(ca,0,-sa),up:new Vector3(-sa*se,ce,-ca*se)}
}
export function offset(p,axes,dx,dy){
  const v=new Vector3(p.x,p.y,p.z).addScaledVector(axes.right,dx).addScaledVector(axes.up,-dy);
  return new Vector3(bound(v.x),bound(v.y),bound(v.z))
}
export function rotateXY(x,y,angle){
  const r=angle*Math.PI/180;
  return {x:x*Math.cos(r)-y*Math.sin(r),y:x*Math.sin(r)+y*Math.cos(r)}
}
export function labCorners(items,azimuth,elevation,chosen){
  const axes=cameraAxes(azimuth,elevation),out=[];
  for(const p of items){
    if(chosen&&!chosen.has(-p.uid))continue;
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const d=rotateXY(sx*p.width/2,sy*p.width*H/(2*W),p.angle);
      out.push(offset(p,axes,d.x,d.y))
    }
  }
  return out
}
export function project(p,view){
  const w=view.canvas.clientWidth,h=view.canvas.clientHeight;
  const v=new Vector3(p.x,p.y,p.z).project(view.camera);
  const depth=new Vector3(p.x,p.y,p.z).applyMatrix4(view.camera.matrixWorldInverse).z;
  const ppm=h/(-2*depth*Math.tan(view.camera.fov*Math.PI/360));
  if(!Number.isFinite(ppm)||ppm<=0||Math.abs(v.z)>1)return null;
  return {cx:(1+v.x)*w/2,cy:(1-v.y)*h/2,ppm,size:ppm*p.width}
}
// Project motion onto the diagonal and preserve the opposite corner in space.
export function resizeLab(p,axes,sx,sy,dx,dy){
  const a=rotateXY(sx,sy*H/W,p.angle);
  const width=clamp(p.width+(dx*a.x+dy*a.y)/(1+(H/W)**2),.12,6);
  const d=(width-p.width)/2;
  const {x,y,z}=offset(p,axes,d*a.x,d*a.y);
  return {x,y,z,width}
}
