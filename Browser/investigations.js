import {optics} from './optics.js';
import {waves} from './waves.js';
import {matter} from './matter.js';
import {induction} from './induction.js';

const include=(list,...ids)=>list.filter(l=>ids.includes(l.id));
export const categories=[
  ['Mechanics & fluids',[...include(waves,'pulley'),...include(matter,'buoyancy','hydraulics')]],
  ['Light & optics',optics],
  ['Waves & sound',include(waves,'string','resonance','ripple')],
  ['Heat & gases',include(matter,'calorimetry','idealgas')],
  ['Fields & modern physics',[...include(waves,'charges'),...induction]]
];
export const labs=categories.flatMap(([,group])=>group);
export const defaults=lab=>Object.fromEntries(lab.controls.map(([key,,,,,,start])=>[key,start]));
export function readInvestigation(input){
  const lab=labs.find(l=>l.id===input?.id);
  if(!lab||!input.values)throw Error('Unknown experiment');
  const values={};
  for(const [key,,,min,max,,initial] of lab.controls){
    const optional=lab.optional?.includes(key);
    const v=optional&&!Object.hasOwn(input.values,key)?initial:input.values[key];
    if(!Number.isFinite(v)||v<min||v>max)throw Error('Invalid experiment setting');
    values[key]=v
  }
  return {id:lab.id,values}
}
export function scanLab(lab,values,xKey,yIndex){
  const [,,unit,min,max,step]=lab.controls.find(([key])=>key===xKey);
  const count=Math.max(1,Math.min(240,Math.round((max-min)/step)));
  const xs=new Set([values[xKey],min,max]);
  for(let i=1;i<count;i++){
    const n=min+Math.round(i*(max-min)/step/count)*step;
    xs.add(+n.toPrecision(12))
  }
  const points=[...xs].sort((a,b)=>a-b).map(value=>{
    const readings=lab.measure({...values,[xKey]:value});
    return {value,reading:readings[yIndex][1],readings}
  });
  return {points,index:points.findIndex(p=>p.value===values[xKey]),xunit:unit}
}
