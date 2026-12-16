import {buildWater} from './water-view.js';
import {toolPoints} from './tool-points.js';
// Tool dimensions are metres. The local origin is the centre of the base.
const {PI,cos,sin,hypot,abs}=Math,rad=PI/180,tau=2*PI;
const dark='#20364c',blue='#2965df',slate='#657f98',silver='#c2d6e6',teal='#008e92',
  red='#d84038',gold='#ffa32d',white='#f6fbff';
const tool=(kind,name,size,at,keys,aliases,build)=>({kind,name,size,at,keys,aliases,build});
const both=[-1,1];
const phase=t=>t*tau*.65;
function base(g,{box},length,width,tone=blue){
  box(g,dark,0,.007,0,length,.014,width,.004);
  box(g,tone,0,.017,0,length-.008,.01,width-.008,.003);
  for(const x of both)for(const z of both)
    box(g,silver,x*(length/2-.014),.022,z*(width/2-.014),.007,.002,.007)
}
function stand(g,api,h,tone=blue){
  base(g,api,.102,.09,tone);
  api.disk(g,silver,0,h/2,0,.008,h,16);
  api.disk(g,dark,0,.031,0,.017,.018,20)
}
function dial(g,{box,disk,THREE},value,live=false){
  for(const [z,r,col] of [[0,.044,dark],[.014,.04,silver],[.017,.036,white]])
    disk(g,col,0,.105,z,r,z?.005:.028,32,PI/2);
  for(let i=0;i<=10;i++){
    const a=(i/10-.5)*PI*1.4;
    box(g,i>8?red:slate,.029*sin(a),.105+.029*cos(a),.020,.0019,.006,.002,0,-a)
  }
  // Keep the moving needle out of the rigid frame's merged geometry.
  const needle=new THREE.Group();
  needle.position.set(0,.105,.022);
  needle.rotation.z=-(value-.5)*PI*1.4;
  g.add(needle);
  box(needle,red,0,.014,0,.003,.029,.002);
  if(live)g.userData.display=reading=>{
    const angle=-Math.atan(reading?.value??0)*1.4;
    if(needle.rotation.z===angle)return false;
    needle.rotation.z=angle;
    return true
  };
  disk(g,dark,0,.105,.024,.005,.004,12,PI/2)
}
function transparent(api){
  const m=new api.THREE.MeshStandardMaterial({color:'#88deef',transparent:true,opacity:.22,depthWrite:false,side:api.THREE.DoubleSide});
  m.userData.local=true;return m
}
function dipper(key,tone){
  return (g,v,api)=>{
    const {box,disk}=api;
    disk(g,silver,0,.033,0,.004,.066,12);
    disk(g,dark,0,.005,0,.011,.01,16);
    disk(g,tone,0,.071,0,.021,.032,24);
    disk(g,dark,0,.088,0,.017,.006,16);
    const a=key==='phase'?v.phase*rad:0;
    box(g,white,.008*cos(a),.092,-.008*sin(a),.014,.002,.003).rotation.y=a
  }
}
function sphere(key){
  return (g,v,api)=>{
    const tone=v[key]>0?red:v[key]<0?blue:slate;
    api.disk(g,dark,0,.007,0,.043,.014);
    api.disk(g,tone,0,.016,0,.038,.006);
    api.disk(g,silver,0,.066,0,.005,.1,16);
    api.mesh(g,new api.THREE.SphereGeometry(.038,24,16),api.material(tone,.3,.12),0,.134,0);
    if(v[key]){
      api.box(g,white,0,.134,.037,.036,.006,.003);
      if(v[key]>0)api.box(g,white,0,.134,.037,.006,.036,.003)
    }
  }
}
function weight(key,tone){
  return (g,v,{THREE,mesh,disk})=>{
    const h=.022+.035*v[key]/500;
    disk(g,tone,0,.057-h/2,0,.029,h);
    for(const y of [.056,.059-h])disk(g,silver,0,y,0,.031,.004);
    disk(g,dark,0,.061,0,.013,.008,20);
    mesh(g,new THREE.TorusGeometry(.01,.0025,6,18),slate,0,.073,0)
  }
}

export const kits={
  string:[
    tool('WaveDriver','Vibrator',[.12,.11,.18],[-.6,0],['mode'],'string oscillator driver harmonic',(g,v,api)=>{
      const {disk,box}=api;
      stand(g,api,.131);
      box(g,blue,0,.127,0,.105,.082,.085,.009);
      for(const [x,r,col] of [[.047,.036,dark],[.054,.025,silver]])
        disk(g,col,x,.128,0,r,.012,24).rotation.z=PI/2;
      for(let i=0;i<7;i++)
        box(g,i<v.mode?gold:dark,(i-3)*.011,.127,.043,.006,.018,.004)
    }),
    tool('WaveString','String clamp',[.105,.09,.175],[.6,0],['density','length'],'vibrating string spool',(g,v,api)=>{
      stand(g,api,.165,teal);
      api.disk(g,dark,0,.13,0,.024,.057,20);
      for(const y of [.105,.155])api.disk(g,teal,0,y,0,.034,.006);
      api.disk(g,gold,0,.13,0,.024+.0007*v.density,.032)
    }),
    tool('WaveTension','Tension gauge',[.104,.09,.15],[.75,0],['tension'],'string force meter',(g,v,api)=>{
      stand(g,api,.103);dial(g,api,(v.tension-5)/75)
    })
  ],
  resonance:[
    tool('TuningFork','Tuning fork',[.104,.09,.205],[-.6,0],['mode'],'resonance frequency',(g,v,api)=>{
      stand(g,api,.082);
      api.box(g,slate,0,.081,0,.054,.013,.014,.005);
      const h=.119-.008*(v.mode-1);
      for(const s of both)api.box(g,silver,.021*s,.081+h/2,0,.012,h,.014,.004)
    }),
    tool('AirColumn','Resonance tube',[1,.11,.16],[0,0],['temp'],'air column sound pipe',(g,v,api)=>{
      const {mesh,THREE,disk,box}=api;
      mesh(g,new THREE.CylinderGeometry(.05,.05,1,32,1,true),transparent(api),0,.105,0,0,0,PI/2);
      for(const x of [-.47,.47]){
        box(g,dark,x,.01,0,.042,.02,.108,.003);
        box(g,slate,x,.041,0,.024,.052,.025);
        mesh(g,new THREE.TorusGeometry(.05,.005,8,32),teal,x,.105,0,0,PI/2)
      }
      box(g,silver,0,.046,0,1,.008,.013);
      for(let i=-9;i<=9;i++)box(g,dark,i*.05,.05,0,.002,.002,i%2?.007:.012);
      box(g,red,-.44+v.temp*.003,.045,.007,.009,.011,.003)
    }),
    tool('TubePiston','Tube piston',[.108,.09,.09],[.046,0,.06],['length'],'resonance tube air column plunger',(g,v,{disk})=>{
      for(const [x,r,h,c] of [[-.046,.044,.015,dark],[0,.006,.088,silver],[.047,.02,.013,blue]])
        disk(g,c,x,.045,0,r,h).rotation.z=PI/2
    })
  ],
  ripple:[
    tool('RippleTank','Ripple tank',[.55,.33,.058],[0,0],['lambda'],'water waves tray',(g,v,{box})=>{
      box(g,dark,0,.008,0,.55,.016,.33,.005);
      buildWater(g,{round:false,level:.032,bottom:.016,halfX:.264,halfZ:.1545,
        rim:.057,slopeX:0,slopeZ:0},'#50c6e1');
      for(const s of both){
        box(g,slate,.269*s,.032,0,.012,.05,.329,.003);
        box(g,slate,0,.032,.159*s,.535,.05,.012,.003)
      }
      for(let i=-12;i<=12;i++)box(g,white,i*.02,.057,.159,.002,.001,i%5?.006:.01)
    }),
    tool('DipperA','Dipper A',[.045,.045,.094],[-.105,-.08,.029],['spacing'],'ripple source',dipper('spacing',blue)),
    tool('DipperB','Dipper B',[.045,.045,.094],[.105,-.08,.029],['phase'],'ripple source',dipper('phase',teal)),
    tool('RippleProbe','Wave probe',[.045,.045,.094],[.04,.07,.029],['x','y'],'ripple amplitude detector',dipper('probe',gold))
  ],
  charges:[
    tool('ChargeA','Charge A',[.09,.09,.175],[-.125,0],['first'],'charged sphere positive negative',sphere('first')),
    tool('ChargeB','Charge B',[.09,.09,.175],[.125,0],['second','distance','angle'],'charged sphere separation',sphere('second')),
    tool('ElectricProbe','Field probe',[.05,.05,.16],[0,0],['x','y'],'electric potential field meter',(g,v,{disk,box})=>{
      disk(g,dark,0,.007,0,.024,.014);
      disk(g,silver,0,.069,0,.004,.122,16);
      box(g,teal,0,.134,0,.039,.04,.039,.007);
      for(const a of [0,PI/2])box(g,white,0,.134,.02,.027,.004,.002,0,a)
    }),
    tool('CoulombGauge','Force gauge',[.104,.09,.15],[0,.34],['epsilon'],'charges permittivity',(g,v,api)=>{
      stand(g,api,.102,teal);dial(g,api,.5,true)
    })
  ],
  pulley:[
    tool('AtwoodPulley','Pulley',[.17,.2,.46],[0,0],['gravity'],'Atwood rope wheel stand',(g,v,api)=>{
      const {disk,box}=api;
      box(g,dark,0,.01,-.045,.16,.02,.105,.005);
      disk(g,silver,0,.192,-.067,.009,.371,16);
      disk(g,slate,0,.38,-.037,.013,.098,20,PI/2);
      for(const z of [-.012,.012])disk(g,blue,0,.38,z,.075,.007,32,PI/2);
      disk(g,gold,0,.38,0,.069,.018,32,PI/2);
      disk(g,silver,0,.38,.018,.064,.006,32,PI/2);
      for(let i=0;i<6;i++)disk(g,dark,.039*cos(i*PI/3),.38+.039*sin(i*PI/3),.022,.012,.004,16,PI/2);
      disk(g,gold,0,.38,.027,.014,.015,24,PI/2)
    }),
    tool('HangingLeft','Mass A',[.064,.064,.086],[-.072,0,.146],['left'],'pulley hanging mass weight',weight('left',blue)),
    tool('HangingRight','Mass B',[.064,.064,.086],[.072,0,.146],['right'],'pulley hanging mass weight',weight('right',teal)),
    tool('TravelRuler','Travel ruler',[.06,.064,.355],[.18,0],['drop'],'Atwood stop distance',(g,v,{box})=>{
      box(g,dark,0,.007,0,.06,.014,.064,.003);
      box(g,silver,0,.18,0,.037,.345,.009,.002);
      for(let i=0;i<=20;i++)box(g,dark,-.01,.03+i*.015,.005,i%5?.008:.017,.002,.002);
      box(g,gold,0,.03+.003*v.drop,0,.046,.011,.016,.002)
    })
  ]
};

const {point,frame}=toolPoints(kits);
const lerp=(a,b,u)=>a.map((n,i)=>n+(b[i]-n)*u);
const distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const segment=(a,b,color=dark,radius=.002)=>({a,b,color,radius});
function trace(out,count,fn,color,radius){
  let a=fn(0);
  for(let i=1;i<=count;i++){
    const b=fn(i/count);
    if(a&&b&&distance(a,b)>1e-7)out.push(segment(a,b,color,radius));
    a=b
  }
}
function arrow(out,base,dx,dz,color,size){
  const n=hypot(dx,dz);
  if(n<1e-10)return;
  const x=dx/n,z=dz/n;
  const at=(u,v)=>[base[0]+size*(u*x-v*z),base[1],base[2]+size*(u*z+v*x)];
  out.push(segment(base,at(1,0),color,.0023));
  for(const s of both)out.push(segment(at(1,0),at(.73,s*.14),color,.0023))
}
const string={
  animated:true,
  place:v=>[[-v.length/2,0],[v.length/2,0],[v.length/2+.15,0]],
  infer([driver,clamp],v,i){
    return driver&&clamp&&i!==2?{length:distance(point(driver,0,.128),point(clamp,0,.128))}:{}
  },
  lines([driver,clamp,gauge],v,t=0){
    const out=[];
    if(driver&&clamp){
      const a=point(driver,0,.128),b=point(clamp,0,.128);
      const amplitude=Math.min(.076,.085*distance(a,b))*cos(phase(t));
      trace(out,8*v.mode,u=>{
        const pos=lerp(a,b,u);pos[1]+=amplitude*sin(PI*v.mode*u);return pos
      },blue,.0015+v.density*.00045)
    }
    if(clamp&&gauge)out.push(segment(point(clamp,0,.128),point(gauge,0,.105)));
    return out
  }
};
const resonance={
  animated:true,
  place:v=>[[-.6,0],[0,0],[v.length/100-.454,0,.06]],
  infer([,tube,plug],v,i){
    if(!tube||!plug||i===0)return {};
    const a=point(tube,-.5,.105),b=point(tube,.5,.105),c=point(plug,-.046,.045);
    return {length:100*a.reduce((sum,x,k)=>sum+(c[k]-x)*(b[k]-x),0)/distance(a,b)}
  },
  lines([fork,tube,plug],v,t=0){
    const out=[];
    if(tube&&plug){
      const a=point(tube,-.5,.105),b=point(plug,-.046,.045);
      const transverse=point(tube,-.5,.138).map((x,i)=>x-a[i]);
      trace(out,40,u=>{
        const wave=cos(phase(t))*cos((2*v.mode-1)*PI*u*.5);
        return lerp(a,b,u).map((x,i)=>x+transverse[i]*wave)
      },teal,.0021);
      if(fork)out.push(segment(point(fork,.021,.129),a,blue,.0013))
    }
    return out
  }
};
const ripple={
  animated:true,
  place:v=>[[0,0],[-v.spacing/200,-.08,.029],[v.spacing/200,-.08,.029],[v.x/100,v.y/100-.08,.029]],
  infer([,a,b,p],v,i){
    if(!a||!b||i===0)return {};
    const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz);
    if(!d)return {};
    const values={spacing:d*100};
    if(p){
      const px=p.x-(a.x+b.x)/2,pz=p.z-(a.z+b.z)/2;
      values.x=(px*dx+pz*dz)*100/d;
      values.y=(pz*dx-px*dz)*100/d
    }
    return values
  },
  lines([tank,a,b,p],v,t=0){
    const out=[],tray=tank&&frame(tank);
    for(const source of [a,b]){
      if(!source)continue;
      const origin=point(source,0,.005);
      if(p)out.push(segment(origin,point(p,0,.005),dark,.0013));
      if(!tank)continue;
      const sourcePoint=tray.local(origin);
      const ph=t*.65-(source===b?v.phase/360:0);
      for(let k=0;k<2;k++){
        const r=(k+ph-Math.floor(ph))*v.lambda*.01;
        trace(out,18,u=>{
          // Wavelength stays in world centimetres even after a non-uniform resize.
          const x=sourcePoint.x+r*cos(tau*u)/tray.scale.x,z=sourcePoint.z+r*sin(tau*u)/tray.scale.z;
          if(abs(x)>.262||abs(z)>.152)return null;
          return tray.world(x,.034,z)
        },source===b?'#ddfaff':'#ecfffe',.0018)
      }
    }
    return out
  }
};
// X is table X, the second electric coordinate points away from the viewer.
const charges={
  place(v){
    const x=v.distance*cos(v.angle*rad)/200,z=-v.distance*sin(v.angle*rad)/200;
    return [[-x,-z],[x,z],[v.x/100,-v.y/100],[0,.34]]
  },
  infer([a,b,p],v,i){
    if(!a||!b||i===3)return {};
    const dx=b.x-a.x,dz=b.z-a.z;
    const values={distance:100*hypot(dx,dz),angle:Math.atan2(-dz,dx)/rad};
    if(p){values.x=(p.x-(a.x+b.x)/2)*100;values.y=((a.z+b.z)/2-p.z)*100}
    return values
  },
  lines([a,b,p],v){
    const out=[];
    // The Mechanics force layer includes all charges on the canvas in 3D.
    // Keep the standalone illustration only for unplaced previews.
    if(a?.fieldForce||b?.fieldForce||p?.electricField)return out;
    if(a&&b){
      const A=point(a,0,.134),B=point(b,0,.134),direction=Math.sign(v.first*v.second);
      const d=hypot(B[0]-A[0],B[2]-A[2]);
      const size=direction<0?Math.min(.105,d*.44):.105;
      for(const [x,y] of [[A,B],[B,A]])
        arrow(out,x,direction*(x[0]-y[0]),direction*(x[2]-y[2]),gold,size)
    }
    if(p&&(a||b)){
      let x=0,z=0;
      for(const [source,q] of [[a,v.first],[b,v.second]]){
        if(!source||!q)continue;
        const dx=p.x-source.x,dz=p.z-source.z,d=hypot(dx,dz);
        if(d<1e-9)return out;
        x+=q*dx/d**3;z+=q*dz/d**3
      }
      arrow(out,point(p,0,.134),x,z,teal,.094)
    }
    return out
  }
};
const pulley={
  lines([wheel,left,right]){
    const out=[];
    if(!wheel)return out;
    if(left||right)trace(out,18,u=>point(wheel,-.072*cos(u*PI),.38+.072*sin(PI*u)),dark,.0022);
    if(left)out.push(segment(point(wheel,-.072,.38),point(left,0,.083),dark,.0022));
    if(right)out.push(segment(point(wheel,.072,.38),point(right,0,.083),dark,.0022));
    return out
  }
};
export const rigs={string,resonance,ripple,charges,pulley};
