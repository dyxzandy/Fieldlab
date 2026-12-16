// A sensor samples the physical scene, independent of which experiment owns it.
// Keep these readings separate from editable controls and the setup's model.
import {Vec3} from 'cannon-es';
import {center,moving,rotation} from './catalog.js';
import {fixtureParts,fixtureValues} from './fixture-parts.js';
import {allTools,groupOf,hasMeasurements,isTool} from './tools.js';
import {toolPoints} from './tool-points.js';
import {inWater,waterSpec} from './water.js';
import {electricPairForce} from './spatial-fields.js';

const {frame,point}=toolPoints({all:allTools});
const up=new Vec3(0,1,0);
const {abs,hypot}=Math;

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
      const water=vessel.water??preview?.get(vessel.id)?.water??waterSpec(vessel);
      const local=rotation(vessel).conjugate().vmult(new Vec3(
        tip[0]-vessel.x,tip[1]-vessel.y,tip[2]-vessel.z));
      // Match the calibrated graduations in the design preview. During a
      // trial the solver already accounts for all displaced liquid.
      if(!vessel.water&&!preview?.get(vessel.id)?.water&&vessel.kind==='GraduatedBeaker'&&water&&local.y>water.level){
        const block=parts.find(p=>p.station===vessel.station&&p.kind==='ImmersionBlock');
        if(block){
          const displaced=block.params.volume*block.params.submerged/100;
          water.level+=(water.level-water.bottom)*displaced/450
        }
      }
      if(!inWater(water,local.x,local.y,local.z))continue;
      // Unheated water has no temperature control. Assume room temperature.
      temp=vessel.params.hotTemp??vessel.params.coldTemp??20
    }
    const kelvin=probe.kind==='GasThermometer';
    return {label:'Water temperature',value:kelvin?temp+273.15:temp,unit:kelvin?'K':'°C',ids:[vessel.id]}
  }
  return null
}

// Extent below the geometric centre along the pan normal. Round bodies can
// turn freely without a rotating bounding-box corner spoiling the reading.
function depth(p,n,values){
  const {x,y,z}=n,l=p.length*p.scale/2,h=p.height*p.scale/2,w=p.width*p.scale/2;
  switch(p.kind){
    case 'Marble':case 'Ball':return l;
    case 'Puck':case 'Mass':case 'Cylinder':return l*hypot(x,z)+h*abs(y);
    case 'Cone':return Math.max(h*y+l*hypot(x,z),-h*y+.18*l*hypot(x,z));
    case 'Wheel':case 'Hoop':return l*hypot(x,y)+w*abs(z)
  }
  if(!isTool(p))return l*abs(x)+h*abs(y)+w*abs(z);
  // Use the real bases of released instruments, including offset feet.
  let d=-Infinity;
  for(const {type,axes,offset} of fixtureParts(p,values)){
    const a=axes.map(v=>abs(v.dot(n))*.5);
    const axis='xyz'.indexOf(type);
    let radius;
    if(type==='box')radius=a[0]+a[1]+a[2];
    else if(type==='sphere')radius=hypot(...a);
    else radius=a[axis]+hypot(a[(axis+1)%3],a[(axis+2)%3]);
    d=Math.max(d,radius-offset.dot(n))
  }
  return d
}

const contactTolerance=.0015;
const plates=new Set(['Block','Crate','Beam','Plank','Domino','Puck','Cylinder','Mass','Cart']);
function onPlate(top,load){
  if(abs(top.y-load.y-load.height)>contactTolerance)return false;
  const {p,q,c}=load;
  const {x,z}=q.vmult(top.c.vsub(c));
  if(['Puck','Cylinder','Mass'].includes(p.kind))return hypot(x,z)<=p.length*p.scale/2;
  return abs(x)<=p.length*p.scale/2&&abs(z)<=p.width*p.scale/2
}

function speedAlong(p,n){
  return n.x*(p.vx||0)+n.y*(p.vy||0)+n.z*(p.vz||0)
}

function balance(parts,pan){
  const origin=new Vec3(...point(pan,0,.05,-.013));
  const q=rotation(pan),normal=q.vmult(up),inverse=q.conjugate();
  const scale=frame(pan).scale,speed=speedAlong(pan,normal);
  const candidates=[],stack=[],ids=[];
  let mass=0,values;
  for(const p of parts){
    // A pin carries the load. Mounted masses are counted with their host.
    if(p===pan||p.locked||p.mount||!moving(p))continue;
    const c=center(p),pos=inverse.vmult(c.vsub(origin));
    if(pos.y<0||hypot(pos.x/scale.x,pos.z/scale.z)>.096)continue;
    if(abs(speedAlong(p,normal)-speed)>.03)continue;
    const local=rotation(p).conjugate(),n=local.vmult(normal);
    if(isTool(p))values??=fixtureValues(parts);
    const y=pos.y-depth(p,n,values);
    if(y>=-contactTolerance)candidates.push({p,c,y,q:local,level:n.y>.9999,height:p.height*p.scale})
  }
  for(const body of candidates.sort((a,b)=>a.y-b.y)){
    if(body.y>contactTolerance&&!stack.some(s=>onPlate(body,s)))continue;
    const {p}=body;
    ids.push(p.id);
    mass+=p.mass+(p.payload||0);
    if(body.level&&plates.has(p.kind))stack.push(body)
  }
  return {label:'Pan load',value:mass*1000,unit:'g',ids}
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
    case 'LabBalance':return balance(parts,p);
    case 'GasThermometer':case 'ThermalProbe':return thermometer(parts,p,preview);
    default:return null
  }
}
