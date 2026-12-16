// Freestanding apparatus for the bench. Each object has its own pick target.
// Keep scales, graduations and dial readings tied to the four lab models.
import {buildWater} from './water-view.js';
import {matter} from './matter.js';
import {toolPoints} from './tool-points.js';

const model=Object.fromEntries(matter.map(m=>[m.id,m]));
const blue='#2359bf',cyan='#168b9c',hot='#d65a33',brass='#cd9138',black='#23394d',
  grey='#7996a8',silver='#b9d1de',white='#f6fbff',cool='#369dda',red='#c9363a';
const pi=Math.PI,half=pi/2;
function glass({THREE},color='#81c1d9',opacity=.21){
  const m=new THREE.MeshStandardMaterial({color,transparent:true,opacity,depthWrite:false,
    side:THREE.DoubleSide,roughness:.24});
  m.userData.local=true;return m
}
function rim(g,api,color,y,r,t=.003){
  api.mesh(g,new api.THREE.TorusGeometry(r,t,6,32),color,0,y,0,half)
}
function tube(g,api,y,h,r,color){
  api.mesh(g,new api.THREE.CylinderGeometry(r,r,h,32,1,true),color,0,y,0)
}
function caption(g,api,x,y,z,w,h,s,color=white){
  if(api.label)api.skin(g,api.label(s,color,w/h),x,y,z,w,h,0)
}
function base(g,{box},w,d,y=.016){
  box(g,black,0,y/2,0,w,y,d,.004);
  box(g,grey,0,y+.001,0,w*.93,.002,d*.91,.001)
}
// Open glass vessel with a rolled lip and front graduations.
function beaker(g,a,r,h,liquid,color,n){
  const {disk,box}=a;
  disk(g,grey,0,.003,0,r,.006);
  tube(g,a,h/2,h-.006,r,glass(a));
  rim(g,a,silver,h-.004,r);
  buildWater(g,{round:true,level:liquid,bottom:.006,halfX:r-.002,halfZ:r-.002,
    rim:h,slopeX:0,slopeZ:0},color);
  for(let i=1;i<=n;i++)box(g,black,0,.006+(h-.022)*i/n,r+.001,
    r*(i%5?.22:.54),.00165,.0015)
}
function readout(g,a,x,y,z,w,h,s,dynamic){
  a.box(g,black,x,y,z,w,h,.008,.002);
  if(!dynamic||!a.label)return caption(g,a,x,y,z+.0042,w*.91,h*.66,s,'#85faf1');
  // Repaint the existing screen texture only when the reading changes.
  const face=a.label(s,'#85faf1',w*.91/(h*.66));
  a.skin(g,face,x,y,z+.0042,w*.91,h*.66,0);
  let last=s;
  g.userData.display=reading=>{
    const text=dynamic(reading);
    if(last===text)return false;
    const canvas=face.map.image,c=canvas.getContext('2d');
    c.clearRect(0,0,canvas.width,canvas.height);
    c.fillText(text,canvas.width/2,canvas.height*.54,canvas.width*.96);
    face.map.needsUpdate=true;
    last=text;return true
  }
}
function dial(g,a,fraction,value,units){
  const {box,disk,group}=a;
  base(g,a,.134,.095);
  disk(g,grey,0,.063,0,.012,.1);
  disk(g,brass,0,.045,0,.018,.031,8);
  disk(g,black,0,.168,0,.082,.035,36,half);
  disk(g,silver,0,.168,.016,.078,.007,36,half);
  disk(g,white,0,.168,.02,.072,.004,36,half);
  const sweep=x=>pi*(.75-1.5*x);
  for(let i=0;i<=20;i++){
    const m=group(g,0,.168,.023);m.rotation.z=sweep(i/20);
    box(m,i>17?red:black,0,.063,0,i%5?.0019:.0037,i%5?.006:.011,.0016)
  }
  const m=group(g,0,.168,.025);
  m.rotation.z=sweep(Math.max(0,Math.min(1,fraction)));
  box(m,red,0,.025,0,.004,.066,.002);
  disk(g,black,0,.168,.027,.007,.004,16,half);
  caption(g,a,0,.139,.023,.061,.013,value+' '+units,black)
}
function thermalProbe(g,a,fraction,value,unit){
  const {box,disk}=a;
  disk(g,grey,0,.055,0,.004,.11);
  box(g,silver,0,.175,0,.029,.154,.015,.005);
  box(g,white,0,.175,.008,.025,.15,.003,.001);
  const h=.011+.12*fraction;
  const column=box(g,hot,-.003,.105+h/2,.01,.0045,h,.002);
  for(let i=0;i<=10;i++)box(g,black,.007,.116+i*.012,.01,i%5?.006:.01,.001,.001);
  readout(g,a,0,.26,.005,.079,.031,value+' '+unit,r=>{
    const ratio=r?(unit==='K'?(r.value-200)/300:r.value/100):unit==='K'?fraction:0;
    const height=.011+.12*Math.min(1,Math.max(0,ratio));
    column.position.y=.105+height/2;column.scale.y=height/h;
    return (r?+r.value.toFixed(2):unit==='K'?value:'—')+' '+unit
  })
}
const leads=(points,color=black,radius=.0035)=>points.slice(1).map((b,i)=>({a:points[i],b,color,radius}));
function hose(a,b,low){
  return leads([a,[a[0],low,a[2]],[b[0],low,b[2]],b],black,.0045)
}
const floor=p=>p.y??p.lift??0;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

// Block with a fixed height and a cross-section proportional to its volume.
// Graduations represent 3750 mL per metre of displayed tank height.
const tankLevel=v=>.006+model.buoyancy.measure(v)[4][1]/3750;
const blockHeight=.097;
const blockBase=v=>tankLevel(v)-blockHeight*v.submerged/100;
const buoyancy=[
  {kind:'GraduatedBeaker',name:'Water beaker',aliases:'graduated cylinder density liquid displacement',
    size:[.184,.184,.19],at:[.08,0],keys:['density'],
    build(g,v,a){beaker(g,a,.085,.19,tankLevel(v),v.density>1100?cyan:cool,14)}},
  {kind:'ImmersionBlock',name:'Test block',aliases:'submerged volume buoyancy mass',
    size:[.108,.108,.114],at:[.08,0,.08375],keys:['submerged','volume','mass'],
    build(g,v,a){
      const s=.105*Math.sqrt(v.volume/160);
      a.box(g,brass,0,blockHeight/2,0,s,blockHeight,s,.004);
      a.box(g,black,0,.049,0,s+.001,.027,s+.001,.002);
      caption(g,a,0,.049,s/2+.001,s*.88,.014,v.mass+' g');
      a.mesh(g,new a.THREE.TorusGeometry(.008,.0018,6,16),black,0,.104,0)
    }},
  {kind:'SpringScale',name:'Spring balance',aliases:'tension force newton meter spring scale',
    size:[.068,.042,.165],at:[.08,0,.282],keys:[],
    build(g,v,a){
      const f=model.buoyancy.measure(v)[0][1];
      a.box(g,blue,0,.082,0,.044,.129,.032,.006);
      a.box(g,white,0,.077,.016,.033,.105,.002);
      for(let i=0;i<=10;i++)a.box(g,black,.009,.121-i*.009,.018,i%5?.008:.011,.0015,.001);
      a.box(g,red,-.004,.121-f*.009,.019,.019,.004,.002);
      for(const y of [.011,.154])a.mesh(g,new a.THREE.TorusGeometry(.008,.002,6,16),grey,0,y,0);
      readout(g,a,0,.136,.015,.062,.022,f.toFixed(2)+' N')
    }},
  {kind:'RetortStand',name:'Retort stand',aliases:'clamp rod laboratory support',
    size:[.29,.16,.49],at:[-.045,-.017],keys:[],
    build(g,v,a){
      a.box(g,black,-.092,.011,0,.103,.022,.15,.005);
      a.disk(g,silver,-.103,.245,0,.008,.49);
      a.box(g,grey,.012,.464,.017,.26,.01,.011,.003);
      a.box(g,blue,-.103,.464,.009,.037,.03,.042,.005);
      a.disk(g,brass,-.103,.464,.039,.013,.016,10,half);
      a.disk(g,black,.125,.457,.017,.005,.017)
    }}
];

const pistonRadius=area=>.012*Math.sqrt(area);
function cylinder(input){
  return {kind:input?'PumpCylinder':'LiftCylinder',name:input?'Pump cylinder':'Lift cylinder',
    aliases:'hydraulics pressure fluid area '+(input?'small input':'large output'),
    size:input?[.108,.108,.272]:[.2,.2,.272],at:[input?-.21:.21,0],keys:[input?'inputArea':'outputArea'],
    build(g,v,a){
      const r=pistonRadius(input?v.inputArea:v.outputArea);
      const h=pistonLevel(v,input);
      a.disk(g,black,0,.012,0,r+.014,.024);
      tube(g,a,.144,.24,r+.004,glass(a));
      for(const y of [.032,.262])rim(g,a,grey,y,r+.004,.005);
      a.disk(g,glass(a,cyan,.71),0,(.024+h)/2,0,r,h-.024);
      for(let i=0;i<=10;i++)a.box(g,black,0,.048+.02*i,r+.006,i%5?.009:.017,.002,.002);
      a.disk(g,brass,0,.017,0,.006,2*r+.024,12,half)
    }}
}
function pistonLevel(v,input){
  return input ? .248-v.stroke*.01 : .048+.01*model.hydraulics.measure(v)[3][1]
}
function piston(input){
  return {kind:input?'PumpPiston':'LiftPiston',name:input?'Input piston':'Output piston',
    aliases:'hydraulic lift pressure force plunger',size:input?[.108,.108,.254]:[.2,.2,.254],
    at:[input?-.21:.21,0,input ? .148 : .068],keys:input?['stroke','force']:[],
    build(g,v,a){
      const r=pistonRadius(input?v.inputArea:v.outputArea);
      const force=input?v.force:model.hydraulics.measure(v)[0][1];
      a.disk(g,black,0,.007,0,r,.014);
      a.disk(g,silver,0,.126,0,r*.42,.224);
      a.disk(g,input?hot:blue,0,.244,0,r+.013,.018);
      const size=Math.min(2*r+.012,.08);
      if(a.label)a.skin(g,a.label(force.toFixed(1)+' N',white,4),0,.2533,0,size,size/4)
    }}
}
const hydraulics=[cylinder(true),piston(true),cylinder(false),piston(false),
  {kind:'HydraulicGauge',name:'Oil gauge',aliases:'hydraulic pressure manometer',
    size:[.168,.1,.251],at:[0,.119],keys:[],
    build(g,v,a){
      const p=model.hydraulics.measure(v)[1][1];
      dial(g,a,p/500,+p.toFixed(1),'kPa')
    }}
];

function mixingBeaker(warm){
  const mass=warm?'hotMass':'coldMass',temp=warm?'hotTemp':'coldTemp';
  return {kind:warm?'HotBeaker':'CoolBeaker',name:warm?'Hot beaker':'Cool beaker',
    aliases:'water calorimetry glass graduated volume temperature',size:[.158,.158,.162],
    at:[warm ? .27 : -.27,.01],keys:[mass,temp],
    build(g,v,a){
      beaker(g,a,.072,.162,.006+v[mass]*.00046,warm?hot:cool,12);
      readout(g,a,0,.113,.073,.074,.029,v[temp]+' °C',r=>r?+r.value.toFixed(1)+' °C':'—')
    }}
}
const calorimetry=[mixingBeaker(false),mixingBeaker(true),
  {kind:'MixingCup',name:'Calorimeter',aliases:'insulated mixing cup heat transfer',
    size:[.191,.191,.175],at:[0,-.013,.05],keys:['capacity'],
    build(g,v,a){
      const {disk}=a;
      disk(g,black,0,.008,0,.086,.016);
      tube(g,a,.086,.148,.086,blue);
      tube(g,a,.087,.147,.079-.00006*v.capacity,silver);
      if(v.capacity>0)tube(g,a,.019+v.capacity*.00009,.004+v.capacity*.00018,.087,brass);
      rim(g,a,silver,.161,.082,.008);
      disk(g,white,0,.168,0,.089,.009);
      disk(g,black,0,.173,0,.015,.003);
      readout(g,a,0,.085,.086,.113,.035,+model.calorimetry.measure(v)[0][1].toFixed(2)+' °C')
    }},
  {kind:'ThermalProbe',name:'Thermometer',aliases:'calorimetry sensor heat degrees Celsius',
    size:[.08,.031,.277],at:[0,-.013,.133],keys:[],
    build(g,v,a){
      const value=model.calorimetry.measure(v)[0][1];
      thermalProbe(g,a,value/100,value.toFixed(1),'°C')
    }},
  {kind:'LabBalance',name:'Balance',aliases:'scale digital mass grams calorimetry',
    size:[.255,.24,.05],at:[0,0],keys:[],
    build(g,v,a){
      base(g,a,.25,.235,.034);
      a.disk(g,silver,0,.043,-.013,.096,.014);
      readout(g,a,0,.019,.115,.108,.026,'0 g',r=>+(r?.value||0).toFixed(1)+' g')
    }}
];

// Syringe is calibrated along local +X at 1.2 mm per displayed millilitre.
const gasLength=v=>v.volume*.0012;
const idealgas=[
  {kind:'GasSyringe',name:'Gas syringe',aliases:'argon gas barrel amount mole',
    size:[.404,.158,.165],at:[-.115,0],keys:['amount'],
    build(g,v,a){
      const {disk,box,group}=a;
      for(const x of [-.124,.127]){
        box(g,black,x,.012,0,.046,.024,.15,.005);
        box(g,grey,x,.049,0,.028,.057,.063,.004)
      }
      const horizontal=group(g,0,.095,0);horizontal.rotation.z=-half;
      tube(horizontal,a,0,.328,.052,glass(a));
      disk(horizontal,blue,0,-.158,0,.059,.016);
      disk(horizontal,brass,0,-.184,0,.011,.036);
      rim(horizontal,a,grey,.164,.061,.008);
      const L=gasLength(v);
      disk(horizontal,glass(a,cool,.25),0,-.15+L/2,0,.05,L);
      for(let i=0;i<Math.round(v.amount*3);i++){
        const phi=i*2.4,r=.037*Math.sqrt((i%8+1)/8);
        a.mesh(horizontal,new a.THREE.SphereGeometry(.0037,8,6),blue,r*Math.sin(phi),-.15+L*((i*.617+.22)%1),r*Math.cos(phi))
      }
      for(let i=0;i<=25;i++)box(g,black,-.15+i*.012,.148,0,.002,.002,i%5?.016:.034)
    }},
  {kind:'GasPlunger',name:'Gas plunger',aliases:'compression gas volume piston syringe',
    size:[.35,.127,.127],at:[.03,0,.032],keys:['volume'],
    build(g,v,a){
      const horizontal=a.group(g,0,.063,0);horizontal.rotation.z=-half;
      a.disk(horizontal,black,0,-.166,0,.05,.018);
      a.disk(horizontal,silver,0,0,0,.021,.32);
      a.disk(horizontal,cyan,0,.167,0,.063,.016);
      for(const y of [-.171,-.161])a.disk(horizontal,grey,0,y,0,.0505,.002)
    }},
  {kind:'GasGauge',name:'Pressure gauge',aliases:'ideal gas manometer pressure kPa',
    size:[.168,.1,.251],at:[-.455,0],keys:[],
    build(g,v,a){
      const p=model.idealgas.measure(v)[0][1];
      dial(g,a,p/1000,+p.toFixed(1),'kPa')
    }},
  {kind:'GasThermometer',name:'Gas sensor',aliases:'temperature thermometer ideal gas Kelvin',
    size:[.08,.032,.277],at:[-.333,-.075],keys:['temperature'],
    build(g,v,a){thermalProbe(g,a,(v.temperature-200)/300,v.temperature,'K')}}
];

export const kits={buoyancy,hydraulics,calorimetry,idealgas};
const {point:world}=toolPoints(kits);
const initial=kit=>kit.map(p=>p.at.slice());
export const rigs={
  buoyancy:{
    place(v){
      const points=initial(buoyancy);points[1][2]=blockBase(v);return points
    },
    infer([tank,block],v,moved){
      if(!tank||!block||moved>1)return {};
      if(Math.hypot(tank.x-block.x,tank.z-block.z)>.085*(tank.scale||1))return {submerged:0};
      const h=(floor(block)-floor(tank))/(tank.scale||1);
      return {submerged:clamp(100*(.126-h)/(blockHeight-v.volume/3750),0,100)}
    },
    lines([,block,meter,stand]){
      if(!meter)return [];
      const lines=[];
      if(stand)lines.push(...leads([world(stand,.125,.45,.017),world(meter,0,.154)]));
      if(block)lines.push(...leads([world(meter,0,.011),world(block,0,.11)],black,.0017));
      return lines
    }
  },
  hydraulics:{
    place(v){
      const points=initial(hydraulics);
      points[1][2]=pistonLevel(v,true);points[3][2]=pistonLevel(v,false);
      return points
    },
    infer(parts,v,moved){
      const input=moved===0||moved===1;
      const [c,p]=input?parts:parts.slice(2);
      if(moved>3||!c||!p)return {};
      const level=(floor(p)-floor(c))/(c.scale||1);
      return {stroke:clamp(input?100*(.248-level):100*(level-.048)*v.outputArea/v.inputArea,0,20)}
    },
    lines([input,,output,,gauge],v){
      const lines=[];
      const port=c=>world(c,0,.017,pistonRadius(c===input?v.inputArea:v.outputArea)+.012);
      for(const c of [input,output])if(c&&gauge){
        const a=port(c),b=world(gauge,0,.041);
        lines.push(...hose(a,b,Math.min(a[1],b[1])))
      }
      if(input&&output&&!gauge)lines.push(...leads([port(input),port(output)],black,.0045));
      return lines
    }
  },
  calorimetry:{place:()=>initial(calorimetry)},
  idealgas:{
    place(v){
      const points=initial(idealgas);
      points[1][0]=points[0][0]+.025+gasLength(v);
      return points
    },
    infer([syringe,plunger],v,moved){
      if(!syringe||!plunger||moved>1)return {};
      const u=(syringe.yaw||0)*pi/180;
      const x=((plunger.x-syringe.x)*Math.cos(u)-(plunger.z-syringe.z)*Math.sin(u))/(syringe.scale||1);
      return {volume:clamp((x-.025)/.0012,50,250)}
    },
    lines([syringe,,gauge,sensor]){
      if(!syringe)return [];
      const a=world(syringe,-.2,.095),lines=[];
      if(gauge)lines.push(...hose(a,world(gauge,0,.04),floor(syringe)+.035));
      if(sensor)lines.push(...leads([world(sensor,0,.005),world(syringe,-.158,.095,-.059)],hot,.002));
      return lines
    }
  }
};
