// A sensor samples the physical scene, independent of which experiment owns it.
// Keep these readings separate from editable controls and the setup's model.
import {Vec3} from 'cannon-es';
import {liveBalance} from './balance-load.js';
import {rotation} from './catalog.js';
import {waterPreview} from './water-drop.js';
import {allTools,groupOf,hasMeasurements} from './tools.js';
import {toolPoints} from './tool-points.js';
import {inWater,waterSpec} from './water.js';
import {electricPairForce} from './spatial-fields.js';

const {frame,point}=toolPoints({all:allTools});
const {hypot}=Math;

export function waterTemperature(vessel,water){
  if(!water||water.volume<=0)return null;
  return water.temperature??vessel.params.hotTemp??vessel.params.coldTemp??20
}

function thermometer(parts,probe,preview){
  // The sensitive end sits 4 mm up the 110 mm stem before resizing.
  const tip=point(probe,0,.004);
  for(const vessel of parts){
    let temp;
    if(vessel.kind==='MixingCup'){
      const {x,y,z}=frame(vessel).local(tip);
      if(hypot(x,z)>.076||y<.016||y>.16)continue;
      const g=groupOf(parts,vessel);
      if(!hasMeasurements(g))continue;
      temp=g.lab.measure(g.values)[0][1]
    }else{
      if(!['GraduatedBeaker','RippleTank','HotBeaker','CoolBeaker'].includes(vessel.kind))continue;
      if(!vessel.water)preview??=waterPreview(parts);
      const water=vessel.water??preview?.get(vessel.id)?.water??waterSpec(vessel);
      const local=rotation(vessel).conjugate().vmult(new Vec3(
        tip[0]-vessel.x,tip[1]-vessel.y,tip[2]-vessel.z));
      if(!inWater(water,local.x,local.y,local.z))continue;
      temp=waterTemperature(vessel,water)
    }
    const kelvin=probe.kind==='GasThermometer';
    return {label:'Water temperature',value:kelvin?temp+273.15:temp,unit:kelvin?'K':'°C',ids:[vessel.id]}
  }
  return null
}

// A gauge isolates the signed interaction of the nearest pair. The arrows
// on the charges themselves continue to sum every source on the canvas.
function gaugeReading(parts,p){
  const face=new Vec3(...point(p,0,.105));
  let a,b,first=Infinity,second=Infinity;
  for(const q of parts){
    if(!q.electricSource)continue;
    const d=q.fieldCenter.distanceSquared(face);
    if(d<first){
      b=a;second=first;
      a=q;first=d
    }else if(d<second){b=q;second=d}
  }
  if(!b)return null;
  return {label:'Nearest pair',value:electricPairForce(a,b)*1e6,unit:'µN',ids:[a.id,b.id]}
}

export function sensorReading(parts,p,preview){
  switch(p?.kind){
    case 'CoulombGauge':return gaugeReading(parts,p);
    case 'LabBalance':return liveBalance(parts,p,preview);
    case 'HotBeaker':case 'CoolBeaker':{
      const water=p.water??preview?.get(p.id)?.water??waterSpec(p);
      const value=waterTemperature(p,water);
      return value==null?null:{label:'Water temperature',value,unit:'°C',ids:[p.id]}
    }
    case 'GasThermometer':case 'ThermalProbe':return thermometer(parts,p,preview);
    default:return null
  }
}
