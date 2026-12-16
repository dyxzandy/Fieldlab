// Bench instruments use a bottom-centre origin. Each winding, supply and meter
// can be picked independently. Leads are generated from the actual post poses.
import {Vector3,Euler,Quaternion} from 'three';
import {induction} from './induction.js';

const navy='#203550',steel='#adbfce',rubber='#1a2533',dark='#475f75',gold='#f8b850',
  red='#d83c42',blue='#215dca',sea='#087b7b',copper='#e88130',ivory='#fff8e8';
const pi=Math.PI,tau=2*pi,half=pi/2;
const {sin,cos,sqrt}=Math;
const compact=n=>String(+n.toPrecision(3));
const experiment=Object.fromEntries(induction.map(l=>[l.id,l]));
const light=nm=>nm<420?'#8346ec':nm<465?'#335de8':nm<495?'#21b5e8':nm<550?'#16c45e':
  nm<585?'#dfca22':nm<625?'#f99024':'#ef4033';

function foot(g,api,w,d){
  api.box(g,rubber,0,.004,0,w-.01,.008,d-.01,.003);
  api.box(g,navy,0,.014,0,w,.016,d,.005);
  api.box(g,dark,0,.022,0,w-.008,.004,d-.008,.002)
}
function posts(g,{disk},x,y,z){
  for(const s of [-1,1]){
    disk(g,s<0?red:rubber,s*x,y-.006,z,.009,.012,16);
    disk(g,steel,s*x,y,z,.004,.003,12)
  }
}
function badge(g,{skin,label},value,x,y,z,w,h,color=ivory){
  skin(g,label(value,color,w/h),x,y,z,w,h,0)
}
function horizontalDisk(g,api,c,x,y,z,r,len){
  api.disk(g,c,x,y,z,r,len,28).rotation.z=half
}
function pole(side){
  return (g,v,api)=>{
    const {box}=api;
    foot(g,api,.111,.143);
    box(g,steel,0,.055,0,.058,.072,.071,.004);
    for(const s of [-1,1]){
      const north=s>0;
      box(g,north?red:blue,s*.024,.153,0,.048,.145,.098,.004);
      badge(g,api,north?'N':'S',s*.024,.158,.0493,.036,.039);
      box(g,steel,s*.05,.153,0,.004,.137,.092,.001)
    }
    box(g,navy,0,.096,.0495,.074,.012,.002);
    if(v.field>0){
      const w=.07*v.field/400;
      box(g,gold,side*(w-.07)/2,.096,.051,w,.007,.001)
    }
  }
}
function rotor(g,v,api){
  const {disk,box,material}=api;
  foot(g,api,.18,.204);
  disk(g,material(steel,.32,.3),0,.144,0,.0075,.239,20);
  disk(g,navy,0,.042,0,.029,.037);
  disk(g,steel,0,.058,0,.032,.006);
  for(const y of [.067,.078,.242,.253])disk(g,copper,0,y,0,.016,.008,24);
  disk(g,navy,0,.268,0,.035,.014);
  disk(g,dark,0,.277,0,.029,.006);
  const a=tau*v.rate/5;
  box(g,gold,.024*sin(a),.2805,.024*cos(a),.007,.002,.007);
  posts(g,api,.033,.036,.08);
  badge(g,api,v.turns+' T',0,.014,.1023,.044,.014)
}
function meter(g,api,text,accent){
  const {box,disk}=api;
  foot(g,api,.195,.153);
  box(g,accent,0,.081,-.021,.184,.118,.091,.009);
  box(g,navy,0,.091,.025,.17,.081,.01,.004);
  box(g,ivory,0,.091,.031,.159,.07,.004,.002);
  badge(g,api,text,0,.091,.0335,.14,.042,navy);
  disk(g,gold,-.068,.042,.026,.006,.006,16,half);
  posts(g,api,.057,.04,.056)
}
function galvanometer(g,v,api){
  const {box,disk}=api;
  foot(g,api,.194,.135);
  box(g,sea,0,.091,-.02,.184,.14,.081,.009);
  box(g,navy,0,.098,.021,.169,.109,.009,.004);
  box(g,ivory,0,.098,.027,.155,.098,.004,.002);
  for(let i=-5;i<=5;i++){
    const a=i*.2;
    box(g,navy,.078*sin(a),.061+.078*cos(a),.030,.002,i%5?.009:.014,.001,0,-a)
  }
  badge(g,api,'±1 mA',0,.09,.0305,.049,.016,sea);
  disk(g,navy,0,.061,.032,.007,.003,12,half);
  posts(g,api,.055,.04,.048)
}
function supply(field,ac=false){
  return (g,v,api)=>{
    const {box,disk}=api;
    foot(g,api,.18,.17);
    box(g,ac?blue:dark,0,.074,-.025,.171,.11,.11,.009);
    box(g,rubber,0,.094,.03,.147,.046,.006,.002);
    badge(g,api,v[field]+' V'+(ac?' ~':''),0,.094,.0335,.124,.033,'#80ffd4');
    disk(g,steel,.045,.05,.034,.016,.014,24,half);
    disk(g,navy,.045,.05,.043,.013,.008,24,half);
    const a=-2+4*v[field]/(ac?12:4);
    box(g,ivory,.045+.009*sin(a),.05+.009*cos(a),.048,.003,.007,.001,0,-a);
    for(let i=0;i<5;i++)box(g,navy,-.061+i*.014,.05,.031,.006,.017,.003,.001);
    posts(g,api,.057,.04,.062)
  }
}
function rheostat(key){
  return (g,v,api)=>{
    const {box}=api;
    foot(g,api,.21,.128);
    for(const s of [-1,1])box(g,ivory,s*.08,.062,-.012,.017,.086,.07,.003);
    horizontalDisk(g,api,'#954423',0,.056,-.012,.024,.15);
    for(let i=0;i<16;i++)horizontalDisk(g,api,copper,-.0675+i*.009,.056,-.012,.025,.005);
    horizontalDisk(g,api,steel,0,.098,-.012,.005,.18);
    const x=-.067+.134*(v[key]-50)/450;
    box(g,navy,x,.095,-.012,.02,.034,.022,.003);
    box(g,gold,x,.115,-.012,.022,.009,.027,.003);
    badge(g,api,v[key]+' Ω',0,.014,.0641,.064,.017);
    posts(g,api,.075,.04,.043)
  }
}
function iron(g,v,api){
  const {box}=api;
  foot(g,api,.138,.118);
  for(const y of [.047,.21]){
    box(g,dark,0,y,0,.137,.046,.062,.003);
    for(let i=-2;i<=2;i++)box(g,steel,0,y+i*.008,.031,.133,.002,.001)
  }
  for(const s of [-1,1])box(g,steel,s*.044,.129,0,.011,.124,.026,.003)
}
function winding(key){
  return (g,v,api)=>{
    const {box,disk,mesh,THREE,material}=api;
    foot(g,api,.115,.143);
    box(g,dark,0,.128,0,.046,.21,.046,.002);
    const turns=v[key],n=4+Math.round((turns-50)/45),span=.045+.063*turns/500;
    for(const s of [-1,1])disk(g,navy,0,.129+s*(span/2+.007),0,.049,.012);
    disk(g,'#954423',0,.129,0,.04,span);
    const wire=material(key==='primary'?copper:'#f6a53b',.31,.26);
    for(let i=0;i<n;i++){
      const y=.129+span*((i+.5)/n-.5);
      mesh(g,new THREE.TorusGeometry(.041,span/n*.45,6,28),wire,0,y,0,half);
    }
    badge(g,api,turns+' T',0,.014,.0718,.066,.016);
    posts(g,api,.032,.04,.052)
  }
}
function lamp(g,v,api){
  const {disk,box}=api,c=light(v.wavelength);
  foot(g,api,.165,.117);
  disk(g,steel,0,.085,0,.011,.13,20);
  disk(g,dark,0,.035,0,.022,.022,20);
  horizontalDisk(g,api,navy,-.014,.16,0,.045,.132);
  for(let i=0;i<4;i++)horizontalDisk(g,api,dark,-.065+i*.011,.16,0,.047,.006);
  horizontalDisk(g,api,steel,.06,.16,0,.038,.02);
  horizontalDisk(g,api,c,.074,.16,0,.03,.011);
  for(let i=0;i<4;i++)box(g,i*5<v.photons?c:dark,.013+i*.009,.16,.045,.005,.025,.003);
  badge(g,api,v.wavelength+' nm',0,.014,.0588,.083,.016)
}
function photocell(g,v,api){
  const {box,disk,THREE}=api;
  foot(g,api,.27,.165);
  const glass=new THREE.MeshStandardMaterial({color:'#99d8e7',transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});
  glass.userData.local=true;
  horizontalDisk(g,api,glass,0,.16,0,.067,.239);
  for(const s of [-1,1]){
    disk(g,dark,s*.1,.086,0,.012,.127,18);
    if(s>0)horizontalDisk(g,api,steel,s*.12,.16,0,.068,.009);
    else api.mesh(g,new THREE.TorusGeometry(.062,.006,8,30),steel,-.12,.16,0,0,half);
    if(s>0)horizontalDisk(g,api,navy,s*.126,.16,0,.056,.005);
    horizontalDisk(g,api,s<0?'#c58840':dark,s*.09,.16,0,.043,.008);
    box(g,steel,s*.106,.129,0,.033,.009,.009)
  }
  // The left end retains an optical window to illuminate the cathode.
  badge(g,api,v.work+' eV',0,.014,.0827,.086,.016);
  posts(g,api,.101,.041,.061)
}

const meterSize=[.195,.153,.141],supplySize=[.18,.17,.13],loadSize=[.21,.129,.12];
function tool(kind,name,size,at,keys,aliases,build){
  return {kind,name,size,at,keys,aliases,build}
}
export const kits={
  faraday:[
    tool('InductionRotor','Rotating coil',[.18,.205,.282],[0,-.084],['turns','area','rate'],'generator armature winding rotor',rotor),
    tool('LeftMagnet','Left magnet',[.111,.143,.226],[-.17,-.084],['field'],'bar magnet north pole magnetic field',pole(1)),
    tool('RightMagnet','Right magnet',[.111,.143,.226],[.17,-.084],[],'bar magnet south pole magnetic field',pole(-1)),
    tool('Galvanometer','Galvanometer',[.194,.135,.162],[-.14,.12],[],'current meter milliammeter',galvanometer),
    tool('InductionLoad','Rheostat',loadSize,[.14,.12],['resistance'],'variable resistor resistance',rheostat('resistance'))
  ],
  transformer:[
    tool('TransformerCore','Iron core',[.138,.118,.234],[0,0],[],'laminated magnetic yoke',iron),
    tool('PrimaryWinding','Primary coil',[.115,.144,.234],[-.127,0],['primary'],'transformer input winding',winding('primary')),
    tool('SecondaryWinding','Secondary coil',[.115,.144,.234],[.127,0],['secondary'],'transformer output winding',winding('secondary')),
    tool('AcSupply','AC source',supplySize,[-.314,0],['voltage'],'voltage alternating current generator supply',supply('voltage',true)),
    tool('AcMeter','AC voltmeter',meterSize,[.325,-.112],[],'RMS voltage sensor', (g,v,a)=>meter(g,a,v.complete===false?'— V':compact(v.voltage*v.secondary/v.primary)+' V',sea)),
    tool('TransformerLoad','Load resistor',loadSize,[.325,.112],['load'],'variable resistance rheostat',rheostat('load'))
  ],
  photoelectric:[
    tool('PhotonSource','Light source',[.165,.118,.208],[-.252,-.106],['wavelength','photons'],'monochromatic lamp wavelength',lamp),
    tool('VacuumPhotocell','Photocell',[.27,.166,.23],[.036,-.106],['work'],'photoelectric emitter collector cathode',photocell),
    tool('RetardingSupply','Bias supply',supplySize,[-.147,.106],['bias'],'retarding voltage power source',supply('bias')),
    tool('Nanoammeter','Nanoammeter',meterSize,[.129,.106],[],'photocurrent current meter', (g,v,a)=>meter(g,a,v.complete===false?'— nA':compact(experiment.photoelectric.measure(v)[4][1])+' nA',sea))
  ]
};

// Apply the same transform as the solid mesh so moving, rotating or stretching
// a device keeps the leads on the metal posts.
function frames(name,parts){
  return kits[name].map(({size:[l,w,h]},i)=>{
    const p=parts[i];if(!p)return null;
    const r=p.quat?new Quaternion().fromArray(p.quat):new Quaternion().setFromEuler(
      new Euler((p.roll||0)*pi/180,(p.yaw||0)*pi/180,(p.pitch||0)*pi/180,'YZX'));
    const scale=p.scale??1,base=new Vector3(p.x,p.y??p.lift??0,p.z);
    return (x,y,z)=>new Vector3(x*(p.length??l)/l,y*(p.height??h)/h,z*(p.width??w)/w)
      .multiplyScalar(scale).applyQuaternion(r).add(base).toArray()
  })
}
function segment(a,b,color,radius=.0025){return {a,b,color,radius}}
function lerp(a,b,u){return a.map((n,i)=>n+(b[i]-n)*u)}
function lead(out,a,b,color){
  if(!a||!b)return;
  let prev=a;
  for(let i=1;i<=5;i++){
    const u=i/5,p=lerp(a,b,u);p[1]+=.027*sin(pi*u);
    out.push(segment(prev,p,color));prev=p
  }
}
// The uniform-field schematic only represents a coil sitting between
// opposite poles. Elsewhere the canvas shows the spatial force vectors.
function facesCoil(L,R,rotor){
  if(!rotor)return false;
  const mid=new Vector3().fromArray(rotor(0,.158,0));
  return [[L,1],[R,-1]].every(([frame,sign])=>{
    const center=new Vector3().fromArray(frame(0,.153,0));
    const end=new Vector3().fromArray(frame(sign*.052,.153,0));
    const toCoil=mid.clone().sub(center),axis=end.sub(center);
    return toCoil.length()<6*axis.length()&&toCoil.dot(axis)>.98*toCoil.length()*axis.length()
  })
}
function inductionLines(parts,v,t=0){
  const [rotor,L,R,meter,resistor]=frames('faraday',parts),out=[];
  const signal=parts[0]?.coilSignal;
  // Slow demonstration while editing, physical time in a trial (including
  // slow motion, single steps and pauses). The meter uses the same phase.
  const angle=signal?.angle??tau*v.rate*t/4;
  if(rotor){
    // The wire loop is square with area given in square centimetres.
    const h=sqrt(v.area)/200;
    const loop=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,w])=>
      rotor(u*h*sin(angle),.158+w*h,u*h*cos(angle)));
    for(let i=0;i<4;i++)out.push(segment(loop[i],loop[(i+1)%4],i<2?copper:'#bb5926',.002+.000021*v.turns));
  }
  if(L&&R&&v.field>0&&(facesCoil(L,R,rotor)||facesCoil(R,L,rotor))){
    const [north,south]=facesCoil(L,R,rotor)?[L,R]:[R,L];
    for(const y of [.116,.158,.2]){
      const a=north(.052,y,0),b=south(-.052,y,0),tip=lerp(a,b,.8);
      out.push(segment(a,b,'#008e94',.0008+.000003*v.field));
      for(const sign of [-1,1])out.push(segment(tip,lerp(north(.052,y+.009*sign,0),south(-.052,y+.009*sign,0),.73),sea,.0018))
    }
  }
  if(meter){
    // The analog needle meets the stops at ±1 mA. Live data retains the
    // unsaturated reading even when the current goes beyond the dial.
    const current=resistor&&signal?1000*signal.emf(angle)/v.resistance:0;
    const angleNeedle=Math.max(-1,Math.min(1,current));
    out.push(segment(meter(0,.061,.034),meter(.072*sin(angleNeedle),.061+.072*cos(angleNeedle),.034),red,.002))
  }
  lead(out,rotor?.(-.033,.036,.08),meter?.(-.055,.04,.048),red);
  lead(out,meter?.(.055,.04,.048),resistor?.(-.075,.04,.043),navy);
  lead(out,resistor?.(.075,.04,.043),rotor?.(.033,.036,.08),navy);
  return out
}
function transformerLines(parts,v,t=0){
  const [core,P,S,source,meter,load]=frames('transformer',parts),out=[];
  for(const side of [-1,1]){
    const color=side<0?red:navy;
    lead(out,source?.(side*.057,.04,.062),P?.(side*.032,.04,.052),color);
    lead(out,S?.(side*.032,.04,.052),meter?.(side*.057,.04,.056),color);
    lead(out,S?.(side*.032,.04,.052),load?.(side*.075,.04,.043),color);
    if(!core)continue;
    const winding=side<0?P:S;
    if(!winding)continue;
    for(const h of [.047,.21]){
      out.push(segment(core(side*.066,h,0),winding(0,h,0),dark,.022));
      if(source&&P&&S){
        const a=core(side*.066,h,.024),b=winding(0,h,.024);
        const pos=.5+.32*side*(h>.1?1:-1)*sin(tau*.55*t);
        out.push(segment(lerp(a,b,pos-.15),lerp(a,b,pos+.15),'#91faff',.003))
      }
    }
  }
  return out
}
function photocellLines(parts,v,t=0){
  const [lamp,tube,supply,meter]=frames('photoelectric',parts),out=[];
  if(lamp&&tube){
    const hue=light(v.wavelength);
    for(let i=-1;i<=1;i++){
      const a=lamp(.08,.16+i*.009,0),b=tube(-.094,.16+i*.02,0);
      out.push(segment(a,b,hue,.001+v.photons*.0001))
    }
    const energy=1239.841984/v.wavelength-v.work;
    if(energy>0&&supply&&meter)for(let i=0;i<2+v.photons;i++){
      // Same kinetic-energy distribution and stopping condition as the guided lab.
      const ratio=v.bias/(energy*(1-(i*7%19)/19)),f=(.76*t+i*.382)%1;
      const k=ratio>=1?4*f*(1-f)/ratio:(2*f-(1-sqrt(1-ratio))*f*f)/(1+sqrt(1-ratio));
      const x=(k-.5)*.16,y=.16+.027*sin(i*2.4),z=.025*cos(i*2.4);
      out.push(segment(tube(x-.003,y,z),tube(x+.003,y,z),blue,.003))
    }
  }
  lead(out,tube?.(-.101,.041,.061),supply?.(-.057,.04,.062),red);
  lead(out,tube?.(.101,.041,.061),meter?.(.057,.04,.056),navy);
  lead(out,supply?.(.057,.04,.062),meter?.(-.057,.04,.056),navy);
  return out
}
export const rigs={
  faraday:{animated:true,lines:inductionLines},
  transformer:{animated:true,lines:transformerLines},
  photoelectric:{animated:true,lines:photocellLines}
};
