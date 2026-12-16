import {sensorIrradiance} from './optical-signal.js';
import {Euler,Vector3} from 'three';
import {guidedRay,rayEmission,SIDE_PORT} from './ray-aim.js';
// Optical apparatus is built around an axis 16 cm above the work surface.
// Lengths in the 3D scene are in metres. Slit widths and fringes are enlarged
// to make them visible. The numerical readouts retain their original units.
const navy='#233849',dark='#142635',steel='#b0c5d4',blue='#2867ce',gold='#f19b28',
  teal='#00999d',violet='#903db4',red='#dd4134',white='#eff6ff';
const {PI,cos,sin,sqrt,abs,hypot,min,max}=Math,rad=PI/180,half=PI/2,axis=.16;
const tone=nm=>nm<440?'#7944de':nm<490?'#236de6':nm<510?'#00c0c3':nm<565?'#16b756':
  nm<590?'#ebbd0e':nm<625?'#f78224':'#ed3531';
function glass(T,color,opacity=.52){
  const m=new T.MeshStandardMaterial({color,transparent:true,opacity,depthWrite:false,
    side:T.DoubleSide,roughness:.24});
  m.userData.local=true;
  return m
}
function foot(g,{box,disk},h,accent=teal,width=.1,length=.064){
  box(g,navy,0,.009,0,length,.018,width,.004);
  box(g,accent,0,.018,0,length*.84,.004,width*.82,.001);
  disk(g,dark,0,.028,0,.015,.016,16);
  disk(g,steel,0,(h+.03)/2,0,.008,h-.03,16)
}
function rim(g,{mesh,THREE},radius,thickness,color,x=0){
  mesh(g,new THREE.TorusGeometry(radius,thickness,8,40),color,x,axis,0,0,half)
}
function tool(kind,name,size,at,keys,build,aliases=''){
  return {kind,name,size,at,keys,build,aliases}
}
function mount(g,v,a){
  const {mesh,THREE,disk}=a,mirror=v.curvature!=null,power=mirror?2*v.curvature:v.power;
  foot(g,a,.073,mirror?gold:teal,.124,.046);
  rim(g,a,.092,.005,navy);rim(g,a,.091,.002,steel,-.004);
  disk(g,navy,0,.069,0,.012,.012,16);
  // A revolved profile shows the sign of both curvature and optical power.
  const profile=[];
  for(const sign of [-1,1])for(let j=0;j<=12;j++){
    const k=sign<0?j/12:1-j/12, sag=.012*(power/20)*(1-k*k);
    const x=mirror?sag+sign*.003:sign*(.004+sag-min(0,.012*power/20));
    profile.push(new THREE.Vector2(.09*k,x))
  }
  mesh(g,new THREE.LatheGeometry(profile,40),mirror?a.material('#93afc6',.21,.48):glass(THREE,'#66d1ee'),
    0,axis,0,0,0,-half)
}
function arrow(g,v,a){
  const h=v.height/100,tip=min(.025,h*.48);
  foot(g,a,axis,blue,.078,.042);
  a.box(g,blue,0,axis+(h-tip)/2,0,.009,h-tip,.009);
  a.mesh(g,new a.THREE.ConeGeometry(min(.016,h*.45),tip,16),blue,0,axis+h-tip/2,0);
  a.disk(g,blue,0,axis-.005,0,.012,.01,16)
}
function bench(g,v,{box}){
  box(g,navy,0,.009,0,1.12,.018,.037,.003);
  box(g,steel,0,.019,0,1.11,.003,.03);
  for(let i=-11;i<=11;i++)box(g,i?navy:red,.05*i,.021,0,.002,.001,i%2?.01:.021);
  box(g,gold,v.position/100,.023,0,.01,.004,.032)
}
function imageKit(mirror){
  return [
    tool(mirror?'CurvedMirror':'GlassLens',mirror?'Mirror':'Lens',[.046,.2,.26],[0,0],
      [mirror?'curvature':'power'],mount,mirror?'concave convex curved reflector':'convex concave converging diverging glass'),
    tool(mirror?'MirrorArrow':'LensArrow',mirror?'Mirror arrow':'Object arrow',[.042,.08,.31],[-.5,0],
      ['distance','height'],arrow,'object source'),
    tool(mirror?'MirrorRule':'OpticalRule',mirror?'Mirror ruler':'Optical ruler',[1.12,.04,.026],[0,.13],
      ['position'],bench,'optical bench rail scale')
  ]
}
function rayBox(g,v,a){
  const {box,disk}=a;
  disk(g,navy,0,.009,0,.054,.018,28);
  disk(g,steel,0,.017,0,.047,.003,28);
  box(g,dark,0,.039,0,.071,.042,.072,.006);
  disk(g,steel,0,.059,0,.031,.004);
  disk(g,red,0,.0645,0,.030,.007,32);
  disk(g,'#fc664a',0,.067,0,.0302,.0012,32);
  disk(g,navy,0,.069,0,.011,.003,24);
  disk(g,steel,0,.0705,0,.008,.001,24);
  disk(g,v.guided?dark:'#ff683b',0,.07125,0,.005,.0005,24);
  if(!v.guided){
    // The end of the visible aperture coincides with the free beam's origin.
    disk(g,'#fff3d5',0,.07175,0,.0028,.0005,16);
    return
  }
  // On the original protractor bench a rotating side port sends light
  // across the scale. Its white index indicates the angle from the normal.
  const angle=v.angle*rad;
  box(g,white,.017*sin(angle),.0685,.017*cos(angle),.003,.001,.008).rotation.y=angle;
  for(const [r,near,far,color] of [[.008,.033,.051,navy],[.007,.051,.052,steel],
    [.0048,.052,SIDE_PORT-.0002,red],[.0024,SIDE_PORT-.0002,SIDE_PORT,white]]){
    const distance=(near+far)/2;
    disk(g,color,distance*sin(angle),.037,distance*cos(angle),r,far-near,18).rotation.set(half,angle,0,'YXZ')
  }
}
function interfaceBlock(g,v,{mesh,THREE,box}){
  for(const [i,n] of [v.n1,v.n2].entries()){
    const mat=glass(THREE,i?'#58bce1':'#8dd9f7',.12+.33*(n-1));
    mesh(g,new THREE.CylinderGeometry(.169,.169,.048,48,1,false,half+i*PI,PI),mat,0,.024,0)
  }
  box(g,navy,0,.004,0,.336,.008,.003);
  box(g,teal,0,.046,0,.336,.002,.002);
  for(const s of [-1,1])box(g,navy,s*.164,.024,0,.008,.048,.016)
}
function protractor(g,v,a){
  const {disk,box}=a;
  disk(g,navy,0,.004,0,.217,.008,64);disk(g,white,0,.009,0,.214,.003,64);
  for(let k=0;k<72;k++){
    const theta=k*5*rad,major=k%6===0;
    box(g,major?navy:steel,.197*sin(theta),.011,.197*cos(theta),major?.004:.002,.001,major?.028:.013).rotation.y=theta
  }
  box(g,blue,0,.011,0,.002,.001,.37)
}
function lamp(g,v,a){
  const {box,disk}=a,color=v.wavelength?tone(v.wavelength):'#ffdb7a';
  foot(g,a,.132,blue);
  box(g,navy,-.01,axis,0,.102,.072,.074,.009);
  box(g,blue,-.017,axis+.026,0,.077,.021,.076,.003);
  for(const side of [-1,1])for(let i=0;i<5;i++)
    box(g,dark,-.044+.012*i,axis-.008,side*.037,.005,.028,.003);
  for(const [x,r,w,c] of [[.045,.03,.014,dark],[.057,.025,.013,steel],[.065,.021,.005,dark],
    [.068,.008+.009*(v.input||0)/500,.004,color]])
    disk(g,c,x,axis,0,r,w,24).rotation.z=half
}
function plate(g,v,a){
  const {box}=a;
  foot(g,a,.099,teal,.11,.046);
  box(g,navy,0,axis,0,.02,.13,.117,.004);
  box(g,dark,.01,axis,0,.003,.104,.098);
  if(v.density){
    const count=Math.round(4+v.density/100);
    for(let i=0;i<count;i++)box(g,steel,.012,axis,(i/(count-1)-.5)*.088,.002,.089,.002)
  }else for(const s of [-1,1])box(g,white,.012,axis,s*(.008+.03*v.separation),.002,.089,.004)
}
function screen(g,v,a){
  const {box}=a;
  foot(g,a,.064,blue,.12,.055);
  box(g,navy,0,axis,0,.014,.2,.344,.005);
  box(g,v.density?white:dark,-.008,axis,0,.003,.18,.32);
  box(g,v.density?white:dark,.008,axis,0,.003,.18,.32);
  for(let i=-7;i<=7;i++)box(g,v.density?navy:steel,.01,axis-.072,i*.02,.002,i%2?.009:.016,.002);
  // Screen marks are made by actual intersections. Keep a small reusable
  // pool outside the rigid bake pass so moving a blocker erases them.
  const spots=a.group(g,0,0,0);
  g.userData.optical=(rays,p)=>{
    let count=0;
    for(const ray of rays){
      if(ray.hitId!==p.id||!ray.screen)continue;
      const {y,z}=ray.screen,isOrder=ray.order!=null;
      const selected=isOrder&&ray.order===p.params.order;
      const w=isOrder?min(.003,max(.00015,ray.spacing*.38)):.006;
      const h=isOrder?min(selected?.104:.073,2*(.09-abs(y-axis))):.006;
      const width=min(w,2*(.172-abs(z)));
      if(h<=0||width<=0)continue;
      // Both faces of a translucent projection screen show the mark.
      for(const side of [-1,1]){
        let spot=spots.children[count++];
        if(!spot){
          const material=new a.THREE.MeshBasicMaterial();
          material.userData.local=true;
          spot=box(spots,material,0,0,0,1,1,1);
          spot.castShadow=false;spot.receiveShadow=false
        }
        spot.visible=true;
        spot.position.set(side*.0106,y,z);
        spot.scale.set(.0007,h,width);spot.material.color.set(ray.color)
      }
    }
    for(let k=count;k<spots.children.length;k++)spots.children[k].visible=false
  }
}
function filter(key){
  return (g,v,a)=>{
    const {disk,box,THREE,group}=a;
    foot(g,a,.089,teal);
    rim(g,a,.075,.006,navy);rim(g,a,.074,.002,steel,.006);
    disk(g,glass(THREE,'#315981',.65),0,axis,0,.071,.006,40).rotation.z=half;
    const wheel=group(g,0,axis,0);wheel.rotation.x=-v[key]*rad;
    for(let i=-4;i<=4;i++)
      box(wheel,i?'#6f95ad':gold,0,.013*i,0,.009,i?.001:.004,i?2*sqrt(.068**2-(i*.013)**2):.144);
    for(const s of [-1,1])box(wheel,gold,0,0,s*.075,.016,.012,.009,.002)
  }
}
function detector(g,v,a){
  const {box,disk}=a;
  foot(g,a,.11,teal);
  box(g,navy,0,axis,0,.066,.101,.114,.009);
  disk(g,dark,-.036,axis,0,.037,.012,32).rotation.z=half;
  disk(g,teal,-.043,axis,0,.028,.003,32).rotation.z=half;
  box(g,dark,0,axis+.05,0,.05,.005,.09);
  const indicators=a.group(g,0,0,0);
  for(let i=0;i<5;i++)box(indicators,'#526474',0,axis+.053,i*.015-.03,.039,.002,.01);
  const on=a.material(teal),off=a.material('#526474');
  g.userData.optical=(rays,p)=>{
    const value=sensorIrradiance(rays,p);
    // One bar for an uncalibrated hit. The calibrated scale reaches
    // five bars at 100 W/m². Live data retains the full reading.
    const bars=value==null?1:Math.ceil(value/20-1e-10);
    indicators.children.forEach((bar,i)=>{bar.material=i<bars?on:off})
  }
}
const lampSize=[.142,.105,.201];
const slitKit=grating=>[
  tool(grating?'GratingSource':'SlitSource',grating?'Grating light':'Slit light',lampSize,[grating ? -.34 : -.84,0],['wavelength'],lamp,'monochromatic laser source'),
  tool(grating?'GratingPlate':'SlitPlate',grating?'Grating':'Double slit',[.046,.12,.227],[grating ? -.16 : -.66,0],
    grating?['density']:['separation'],plate,'diffraction interference'),
  tool(grating?'AngleScreen':'SlitScreen',grating?'Angle scale':'Screen',[.056,.345,.261],
    [grating ? .34 : .84,0],['distance','order'],screen,'observation screen')
];
export const kits={
  lens:imageKit(false),mirror:imageKit(true),
  refraction:[
    tool('RayBox','Ray box',[.11,.11,.072],[-.212,-.212],['angle'],rayBox,'refraction light'),
    tool('OpticalBlock','Optical media',[.34,.34,.048],[0,0,.013],['n1','n2'],interfaceBlock,'glass semicircle index'),
    tool('RayProtractor','Protractor',[.435,.435,.012],[0,0],[],protractor,'angle scale')
  ],
  interference:slitKit(false),grating:slitKit(true),
  polarizers:[
    tool('PolarLamp','Light source',lampSize,[-.4,0],['input'],lamp,'unpolarized light source'),
    ...['first','middle','last'].map((key,i)=>tool('Polarizer'+'ABC'[i],'Polarizer '+'ABC'[i],
      [.065,.164,.243],[(i-1)*.2,0],[key],filter(key),'filter polarization')),
    tool('PolarSensor','Light sensor',[.09,.116,.216],[.4,0],[],detector,'intensity photometer')
  ]
};

const geometry=new Map(Object.values(kits).flat().map(p=>[p.kind,p.size]));
// Apply the same stretch and bottom-centred Euler transform as the rendered
// part so lifting, rotating and resizing equipment never disconnects a ray.
function point(p,y=axis,x=0,z=0){
  const [l,w,h]=geometry.get(p.kind)||[];
  const d=new Vector3(x*(p.length&&l?p.length/l:1),y*(p.height&&h?p.height/h:1),z*(p.width&&w?p.width/w:1));
  d.multiplyScalar(p.scale??1).applyEuler(new Euler((p.roll||0)*rad,yaw(p),(p.pitch??p.tilt??0)*rad,'YZX'));
  return [p.x+d.x,(p.y??p.lift??0)+d.y,p.z+d.z]
}
const distance=(a,b)=>hypot(b.x-a.x,b.z-a.z);
const yaw=p=>(p.yaw||0)*rad;
const line=(a,b,color,radius=.0017)=>({a,b,color,radius});
const at=(p,dx,dy,dz)=>[p[0]+dx,p[1]+dy,p[2]+dz];
function unit(a,b){
  const length=distance(a,b);
  return length>1e-7?[(b.x-a.x)/length,(b.z-a.z)/length]:[cos(yaw(b)),-sin(yaw(b))]
}
function imagingRig(mirror){
  return {
    place(v){
      const x=v.position/100;
      return [[x,0],[x-v.distance/100,0],[0,.13]]
    },
    infer([optic,obj,rail],v,moved){
      const values={};
      if(optic&&obj&&moved!==2)values.distance=distance(obj,optic)*100;
      if(optic&&rail&&moved!==1)values.position=100*((optic.x-rail.x)*cos(yaw(rail))-(optic.z-rail.z)*sin(yaw(rail)));
      return values
    },
    lines([optic,obj],v){
      if(!optic||!obj)return [];
      const [u,w]=unit(obj,optic),dir=mirror?-1:1,center=point(optic),tip=point(obj,axis+v.height/100);
      const p=v.distance/100,power=mirror?2*v.curvature:v.power,h=tip[1]-center[1];
      // The paraxial transfer across the principal plane gives outgoing
      // slope = incoming slope - P * intercept. Limit long rays at the table.
      const out=[],denom=p*power-1,q=abs(denom)<1e-9?null:p/denom;
      const rayPoint=(range,y)=>at(center,dir*u*range,y,dir*w*range);
      const visible=q!=null&&abs(q)<.86&&abs(h/denom)<.25&&center[1]-h/denom>.01;
      for(const [height,color] of [[0,teal],[Math.sign(h)*min(abs(h),.074*(optic.scale??1)),gold]]){
        const entry=rayPoint(0,height),slope=(height-h)/p-power*height;
        const length=min(.88,slope<0?max(0,entry[1]-.008)/(-slope):.38/max(.001,slope));
        out.push(line(tip,entry,color),line(entry,rayPoint(length,height+slope*length),color));
        if(visible&&q<0)for(let i=0;i<10;i++){
          const a=i*q/10,b=(i+.6)*q/10;
          out.push(line(rayPoint(a,height+slope*a),rayPoint(b,height+slope*b),color,.001))
        }
      }
      if(visible){
        const image=-h/denom,head=rayPoint(q,image),size=min(.018,abs(image)*.5);
        out.push(line(rayPoint(q,0),head,violet,.003));
        for(const s of [-1,1])out.push(line(head,rayPoint(q+s*size*.5,image-Math.sign(image)*size),violet,.0026))
      }
      return out
    }
  }
}
const refraction={
  place(v){
    return [[-.3*sin(v.angle*rad),-.3*cos(v.angle*rad)],[0,0,.013],[0,0]]
  },
  infer([box,block],v,moved){
    if(!box||!block||moved===2||distance(box,block)<1e-7)return {};
    const [x,z]=unit(box,block),y=yaw(block);
    return {angle:Math.atan2(abs(x*cos(y)-z*sin(y)),abs(x*sin(y)+z*cos(y)))/rad}
  },
  lines(parts,v){
    if(!guidedRay(parts))return [];
    const [box,block]=parts;
    const center=point(block,.024),[x,z]=unit(box,block),y=yaw(block);
    const a=v.angle*rad,side=Math.sign(x*cos(y)-z*sin(y))||1,front=Math.sign(x*sin(y)+z*cos(y))||1;
    const end=(u,w)=>at(center,.26*(u*side*cos(y)+w*front*sin(y)),0,.26*(w*front*cos(y)-u*side*sin(y)));
    const ratio=v.n1*sin(a)/v.n2;
    const out=[line(rayEmission(box,parts).origin.toArray(),center,red,.0028)];
    if(v.n1!==v.n2)out.push(line(center,end(sin(a),-cos(a)),red,ratio>=1 ? .0028 : .0014));
    if(ratio<1)out.push(line(center,end(ratio,sqrt(1-ratio*ratio)),red,.0025));
    return out
  }
};
// Slit apparatus uses a magnified screen. Cap display spacing to keep a
// readable pattern even as the fringe width sweeps through several decades.
function fringeStep(v){
  return min(.03,max(.007,18*v.distance*v.wavelength*1e-6/v.separation))
}
function diffractionRig(grating){
  const units=grating?100:1;
  return {
    place(v){
      const L=v.distance/units,x=.09-L/2;
      return [[x-.18,0],[x,0],[x+L,0]]
    },
    infer([,plate,screen],v,moved){
      return moved!==0&&plate&&screen?{distance:distance(plate,screen)*units}:{}
    },
    lines([lamp,plate,screen],v){
      if(!lamp||!plate)return [];
      const shade=tone(v.wavelength),src=point(lamp),p=point(plate),out=[];
      const through=(o,s)=>point(o,axis,0,s);
      if(!grating){
        for(const s of [-1,1]){
          const slit=through(plate,s*(.008+.03*v.separation));
          out.push(line(src,slit,shade));
          if(screen)out.push(line(slit,through(screen,v.order*fringeStep(v)),shade))
        }
      }else{
        out.push(line(src,p,shade,.0026));
        if(!screen)return out;
        const [u,w]=unit(plate,screen),L=distance(plate,screen);
        const ratio=v.wavelength*v.density*1e-6,limit=Math.floor(1/ratio+1e-12);
        for(let i=-limit;i<=limit;i++){
          const a=i*ratio,b=sqrt(max(0,1-a*a));
          const len=min(L/max(1e-10,b),.34/max(1e-10,abs(a)));
          out.push(line(p,at(p,len*(b*u-a*w),0,len*(b*w+a*u)),shade,i===v.order ? .003 : .0014))
        }
      }
      return out
    }
  }
}
const polarizers={
  lines(parts,v){
    if(!parts[0])return [];
    const out=[];
    let source=parts[0],intensity=v.input,prev;
    for(let i=1;i<parts.length;i++){
      const part=parts[i];if(!part)continue;
      if(intensity<1e-12)break;
      out.push(line(point(source),point(part),'#f1b136',.001+.006*sqrt(intensity/500)));
      const angle=[v.first,v.middle,v.last][i-1];
      intensity*=prev==null ? .5 : cos((prev-angle)*rad)**2;
      prev=angle;source=part
    }
    return out
  }
};
export const rigs={
  lens:imagingRig(false),mirror:imagingRig(true),refraction,
  interference:diffractionRig(false),grating:diffractionRig(true),polarizers
};
