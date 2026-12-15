import * as THREE from 'three';
import {halfX,halfZ} from './circuit.js';

// Circuit coordinates follow the Unity table convention. The browser camera
// looks down -Z, so the handedness conversion happens once at the model root.
const RAD=Math.PI/180, HALF=Math.PI/2, TAU=2*Math.PI;
const RED='#ef334e', BLACK='#1b283c', TANGERINE='#fc9327', CYAN='#21b5b0', GOLD='#ffbd39';
const colours=['#255ee7','#e48720','#06a69e','#9154cd'];
const clamp=THREE.MathUtils.clamp;
const vector=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const tidy=x=>String(+Number(x).toFixed(2));
// Keep legends on the device and flip them when they would read upside down.
const legendAngle=yaw=>yaw>90&&yaw<=270?Math.PI:0;
function meterValue(v,amps) {
  if(!Number.isFinite(v))return '—';
  if(Math.abs(v)<1e-10)return amps?'0.000':'0.00';
  if(amps && Math.abs(v)<.01)return Math.abs(v)<.00001?v.toExponential(1):v.toFixed(5);
  return v.toFixed(amps && Math.abs(v)<10 ? 3 : 2);
}

// Canvas textures are updated in place. Only a change to the reading paints
// the LCD, so dragging a complete branch reuses all instrument geometry.
function display(parent,w,h,y,kit,labels) {
  const plate=kit.group(parent,0,y,0);
  labels.push(plate);
  const surface=kit.group(plate);
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=Math.round(512*h/w);
  const ctx=canvas.getContext('2d');
  const map=new THREE.CanvasTexture(canvas);
  map.anisotropy=4;map.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  mat.userData.local=true;
  kit.skin(surface,mat,0,0,0,w,h);
  let prior='';
  return (text,color,turn=0)=>{
    surface.rotation.y=turn;
    const key=text+color;if(key===prior)return;
    prior=key;
    const {width,height}=canvas;
    ctx.clearRect(0,0,width,height);
    ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 '+Math.round(height*.87)+'px Arial,sans-serif';
    ctx.fillText(text,width/2,height*.53,width*.98);
    map.needsUpdate=true;
  };
}
// Meter-like legends share units with the canvas fallback. The red post is
// the anode on both diodes. The metal band identifies the cathode.
export function componentLabel(p){
  switch(p.kind){
    case 'Capacitor':return tidy(p.value)+' µF';
    case 'Inductor':return tidy(p.value)+' mH';
    case 'Diode':return '0.7 V';
    case 'LED':return '2 V';
    case 'Fuse':return p.tripped?'OPEN':tidy(p.value)+' mA';
    case 'LDR':return tidy(p.value)+' lx';
    case 'Thermistor':return tidy(p.value)+' °C'
  }
}
export const ledLevel=(p,fault)=>fault||p.floating?0:Math.min(1,Math.sqrt(Math.max(0,p.current||0)/.02));

function labComponent(root,d,k){
  const {ink,disk,mesh,box,group,satin,material}=k;
  const digits=display(group(root,0,.027,.052),.13,.027,0,k,root.userData.labels);
  const axial=(finish,x,r,w,y=.046)=>disk(root,finish,x,y,0,r,w,32).rotation.z=HALF;
  const coat=props=>{
    const mat=new THREE.MeshStandardMaterial(props);
    mat.userData.local=true;
    return mat
  };
  let refresh;
  for(const sign of [-1,1])axial(satin,sign*.063,.004,.073);
  if(d.kind==='Capacitor'){
    axial(material('#1557b8',.32),0,.030,.109,.057);
    for(const sign of [-1,1]){
      axial(satin,sign*.054,.027,.004,.057);
      axial('#183966',sign*.056,.013,.003,.057);
      axial('#2d74d9',sign*.045,.0306,.004,.057);
      box(root,'#eef8ff',sign*.005,.087,0,.003,.0015,.029)
    }
    for(const sign of [-1,1])box(root,'#eef8ff',sign*.016,.087,0,.019,.0015,.003)
  }else if(d.kind==='Inductor'){
    axial(ink,0,.015,.124,.055);
    const points=[];
    for(let i=0;i<=144;i++){
      const a=i*TAU/16;
      points.push(vector((i/144-.5)*.108,.055+.022*Math.cos(a),.022*Math.sin(a)))
    }
    const winding=new THREE.CatmullRomCurve3(points);
    mesh(root,new THREE.TubeGeometry(winding,144,.0051,8,false),material('#f67b30',.27,.4),0,0,0);
    for(const sign of [-1,1])axial('#223749',sign*.059,.026,.008,.055)
  }else if(d.kind==='Diode'){
    axial(material('#202330',.32),0,.022,.114,.049);
    axial(satin,.037,.0225,.012,.049);
    for(const sign of [-1,1])axial('#343c47',sign*.056,.019,.005,.049)
  }else if(d.kind==='LED'){
    disk(root,'#5e1829',0,.041,0,.040,.019);
    disk(root,'#bf132f',0,.051,0,.037,.008);
    const glass=coat({color:'#af1430',roughness:.2,emissive:'#ff1717'});
    disk(root,glass,0,.063,0,.031,.021);
    mesh(root,new THREE.SphereGeometry(.031,32,16,0,TAU,0,HALF),glass,0,.073,0);
    const halo=coat({color:'#ff3131',transparent:true,depthWrite:false,emissive:'#ff1515'});
    const glow=mesh(root,new THREE.SphereGeometry(.053,24,18),halo,0,.075,0);
    box(root,'#ffdddd',.031,.053,0,.003,.006,.03);
    refresh=(p,fault)=>{
      const lit=ledLevel(p,fault);
      glass.emissiveIntensity=lit*2;
      glass.color.set('#af1430').lerp(new THREE.Color('#ff8173'),lit);
      halo.opacity=.39*lit;glow.visible=lit>0
    }
  }else if(d.kind==='Fuse'){
    for(const sign of [-1,1]){
      axial(material('#a5bace',.24,.6),sign*.054,.022,.026,.05);
      axial(satin,sign*.043,.023,.005,.05);
      axial('#ac5b27',sign*.029,.0025,.025,.05)
    }
    axial(coat({color:'#bedff3',roughness:.15,transparent:true,opacity:.34,depthWrite:false}),0,.020,.087,.05);
    const link=group(root,0,.05,0);
    disk(link,'#a6532d',0,0,0,.0025,.036,12).rotation.z=HALF;
    refresh=p=>{link.visible=!p.tripped}
  }else if(d.kind==='Thermistor'){
    const ceramic=coat({color:'#087f99',roughness:.28});
    disk(root,ceramic,0,.044,0,.038,.028);
    disk(root,ceramic,0,.058,0,.035,.005);
    const name=display(root,.056,.023,.061,k,root.userData.labels);
    refresh=p=>{
      ceramic.color.set('#007f9b').lerp(new THREE.Color('#b83521'),clamp((p.value-30)/70,0,1));
      name('NTC','#fff',legendAngle(p.yaw))
    }
  }else if(d.kind==='LDR'){
    disk(root,'#9f5e2e',0,.042,0,.040,.026);
    disk(root,'#f4da93',0,.056,0,.038,.004);
    for(let i=-2;i<=2;i++){
      box(root,'#a04d2c',i*.011,.0585,0,.004,.001,.04);
      if(i<2)box(root,'#a04d2c',(i+.5)*.011,.0585,i%2?.018:-.018,.012,.001,.004)
    }
    for(const sign of [-1,1])disk(root,satin,sign*.031,.059,0,.004,.003,16);
  }
  return (p,fault)=>{
    refresh?.(p,fault);
    digits(componentLabel(p),p.tripped?'#bc2730':ink,legendAngle(p.yaw))
  }
}

function buildDevice(root,d,k){
  const {ink,box,group,disk,mesh,material,satin,steel,contact,bake}=k;
  const data=root.userData;
  data.labels=[];
  box(root,ink,0,.009,0,.27,.018,.15,.008);
  box(root,'#e3edf6',0,.019,0,.269,.015,.149,.007);
  for(const s of [-1,1]){
    box(root,'#32bfb8',0,.0113,s*.0749,.243,.0026,.0006);
    for(const t of [-1,1]){
      disk(root,'#758fa5',s*.119,.0265,t*.059,.0043,.001,16);
      box(root,ink,s*.119,.02705,t*.059,.0055,.0005,.0012);
    }
  }
  contact(root,.26,.14,.24,.0005);
  data.posts=[];
  for(const s of [-1,1]){
    const t=group(root,s*.108,0,0),paint=s===-1?RED:BLACK;
    disk(t,'#a4b8c9',0,.028,0,.024,.0045,32);
    disk(t,paint,0,.037,0,.021,.016,36);
    disk(t,satin,0,.045,0,.016,.003,32);
    disk(t,paint,0,.047,0,.013,.004,32);
    const symbol=group(t);
    box(symbol,'#ffffff',0,.0493,0,.0155,.0007,.0035);
    if(s===-1)box(symbol,'#ffffff',0,.0494,0,.0035,.0007,.0155);
    bake(t);
    const mark=mesh(t,new THREE.TorusGeometry(.027,.0037,8,40),
      material('#139cff'),0,.044,0,HALF);
    mark.castShadow=mark.receiveShadow=false;mark.visible=false;
    data.posts.push({mount:t,mark,symbol,point:vector(),top:vector(),out:vector()});
  }

  let update=()=>{};
  if(d.kind==='Ammeter'||d.kind==='Voltmeter'){
    const current=d.kind==='Ammeter',shell=current?TANGERINE:'#296beb';
    const panel=group(root);
    box(panel,shell,0,.039,0,.152,.028,.133,.009);
    box(panel,ink,0,.051,0,.139,.009,.085,.004);
    box(panel,'#0d2332',0,.055,0,.13,.003,.075,.0014);
    box(panel,current?'#fac958':'#78b4ff',0,.0528,-.056,.087,.001,.003);
    const digits=display(panel,.124,.044,.0569,k,data.labels);
    const title=display(panel,.108,.018,.0535,k,data.labels);
    // Position the engraved legend on the lower lip of the meter.
    panel.children[panel.children.length-1].position.z=.054;
    title(current?'AMMETER':'VOLTMETER',current?'#4e3012':'#ffffff');
    bake(panel);
    update=(p,fault)=>{
      panel.rotation.y=legendAngle(p.yaw);
      const value=fault||p.floating?'—':meterValue(current?p.current:p.voltage,current);
      digits(value+(current?' A':' V'),fault?'#ff8086':current?'#ffca72':'#80e6ff');
    };
  }else if(d.kind==='Battery'){
    box(root,'#283746',0,.048,0,.158,.043,.096,.006);
    box(root,GOLD,-.059,.048,0,.041,.044,.097,.005);
    box(root,'#f2e0a5',-.039,.048,0,.002,.045,.096,.001);
    box(root,'#2c2f39',-.058,.0701,0,.022,.0008,.005);
    box(root,'#2c2f39',-.058,.0701,0,.005,.0008,.022);
    box(root,'#dde5f2',.066,.0699,0,.014,.0008,.004);
    const plate=group(root,.013,.0701,0);
    const digits=display(plate,.076,.044,0,k,data.labels);
    update=p=>digits(tidy(p.value)+' V','#ffffff',p.yaw*RAD);
  }else if(d.kind==='Resistor'){
    disk(root,satin,0,.049,0,.005,.195,16).rotation.z=HALF;
    disk(root,'#ebce92',0,.049,0,.022,.121,36).rotation.z=HALF;
    for(const s of [-1,1])disk(root,'#eac78b',s*.052,.049,0,.024,.019,32).rotation.z=HALF;
    const stripeColors=['#121921','#834826','#ef4341','#ef7b1c','#f4d54d','#229c62','#1957c8','#8a47a8','#8d9c99','#fffbe6'];
    const bars=[];
    for(const x of [-.040,-.024,-.008,.009,.036]){
      const paint=new THREE.MeshStandardMaterial({color:GOLD});
      paint.userData.local=true;
      bars.push(paint);
      disk(root,paint,x,.049,0,.0226,.009,32).rotation.z=HALF;
    }
    const read=group(root,0,.027,.048);
    const digits=display(read,.104,.029,0,k,data.labels);
    update=p=>{
      const exp=Math.floor(Math.log10(Math.max(p.value,1)))-2;
      const n=String(Math.round(p.value/10**exp)).padStart(3,'0');
      for(let i=0;i<3;i++)bars[i].color.set(stripeColors[+n[i]]);
      bars[3].color.set(exp<0?(exp===-1?'#dfaa29':steel):stripeColors[exp]);
      digits(tidy(p.value)+' Ω',ink,legendAngle(p.yaw));
    };
  }else if(d.kind==='Rheostat'){
    disk(root,'#965729',0,.050,0,.0215,.136,36).rotation.z=HALF;
    for(let i=-11;i<=11;i++)disk(root,'#df8842',i*.0054,.050,0,.022,.003,24).rotation.z=HALF;
    for(const s of [-1,1])box(root,ink,s*.073,.052,0,.009,.056,.063,.003);
    box(root,satin,0,.079,-.023,.152,.007,.009,.002);
    const slider=group(root);
    box(slider,ink,0,.080,0,.018,.011,.068,.003);
    box(slider,RED,0,.088,0,.027,.012,.036,.004);
    box(slider,'#ffffff',0,.094,0,.005,.0008,.024);
    const read=group(root,0,.027,.048);
    const digits=display(read,.106,.029,0,k,data.labels);
    update=p=>{
      slider.position.x=.118*((p.value-1)/499-.5);
      digits(tidy(p.value)+' Ω',ink,legendAngle(p.yaw));
    };
  }else if(d.kind==='Switch'){
    for(const s of [-1,1]){
      box(root,'#9e6621',s*.06,.036,0,.028,.021,.037,.004);
      disk(root,GOLD,s*.06,.046,0,.014,.006,24);
    }
    const pivot=group(root,-.060,.049,0);
    box(pivot,GOLD,.059,0,0,.128,.009,.021,.003);
    box(pivot,ink,.086,.005,0,.043,.022,.037,.005);
    disk(root,satin,-.06,.05,0,.009,.040,18,HALF);
    const caption=group(root,0,.027,.049);
    const digits=display(caption,.092,.027,0,k,data.labels);
    update=p=>{
      pivot.rotation.z=p.closed?0:.74;
      digits(p.closed?'ON':'OFF',p.closed?'#0c756a':'#c83735',legendAngle(p.yaw));
    };
  }else if(d.kind==='Lamp'){
    const ivory='#f5f2e8';
    disk(root,ink,0,.032,0,.052,.012,40);
    disk(root,ivory,0,.040,0,.044,.010,40);
    disk(root,steel,0,.057,0,.024,.026,32);
    for(const y of [.049,.056,.063])disk(root,'#838b93',0,y,0,.0265,.003,36);
    const glass=new THREE.MeshStandardMaterial({color:'#d9e9f6',roughness:.22,emissive:'#fff493'});
    glass.userData.local=true;
    const bulb=mesh(root,new THREE.SphereGeometry(.047,32,22),glass,0,.101,0);
    bulb.scale.y=1.03;
    const aura=new THREE.MeshBasicMaterial({color:'#ffb221',transparent:true,depthWrite:false});
    aura.userData.local=true;
    const halo=mesh(root,new THREE.SphereGeometry(.057,26,16),aura,0,.101,0);
    halo.castShadow=false;
    update=(p,fault)=>{
      const power=fault||p.floating?0:Math.max(0,Number(p.power)||0);
      const strength=clamp(Math.sqrt(power/1.6),0,1);
      glass.color.set('#d4e3f0').lerp(new THREE.Color('#ffbf3d'),Math.min(1,6*strength));
      glass.emissiveIntensity=1.7*strength;
      aura.opacity=.39*strength;
      halo.visible=strength>0;
    };
  }else update=labComponent(root,d,k);
  bake(root);
  data.update=update;
  data.marker=k.selection(root,{length:.27,width:.15});
}

// Route leads outside instrument faces. Each end can leave through the side
// or over either long edge of the base. Prefer a short, unobstructed route.
function intersects(a,b,rect){
  // Test the segment against a device's local axes at any angle.
  const ax=a.x-rect.x,az=a.z-rect.z,dx=b.x-a.x,dz=b.z-a.z;
  const {co,si}=rect;
  let lo=0,hi=1;
  for(let axis=0;axis<2;axis++){
    const size=axis?rect.hz:rect.hx, pos=axis?az*co-ax*si:ax*co+az*si;
    const diff=axis?dz*co-dx*si:dx*co+dz*si;
    if(Math.abs(diff)<1e-7){if(Math.abs(pos)>=size)return false;continue;}
    const t=(-size-pos)/diff,u=(size-pos)/diff;
    lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
    if(lo>=hi)return false;
  }
  return true;
}
function exits(post) {
  const {point:a,out:d,scale}=post;
  const end=.027*scale.x+.028,side=.075*scale.z+.028;
  return [
    vector(a.x+end*d.x,.037*scale.y,a.z+end*d.z),
    vector(a.x-side*d.z,.035*scale.y,a.z+side*d.x),
    vector(a.x+side*d.z,.035*scale.y,a.z-side*d.x)
  ];
}
function route(a,b,rects) {
  let first,second,mid=null,best=Infinity;
  const score=(x,y)=>{
    let cost=x.distanceTo(y);
    for(const r of rects)if(intersects(x,y,r))cost+=.55;
    return cost;
  };
  const left=exits(a),right=exits(b);
  for(const x of left)for(const y of right){
    const penalty=a.point.distanceTo(x)+b.point.distanceTo(y);
    const test=(pt)=>{
      const n=penalty+(pt?score(x,pt)+score(pt,y)+.012:score(x,y));
      if(n<best){best=n;first=x;second=y;mid=pt;}
    };
    test(null);
    test(vector(x.x,.012,y.z));test(vector(y.x,.012,x.z));
  }
  const path=[a.point.clone(),first];
  if(mid && mid.distanceTo(first)>.05 && mid.distanceTo(second)>.05)path.push(mid);
  else if(first.distanceTo(second)>.12) {
    const pt=first.clone().lerp(second,.5);
    pt.y=.011;
    if(Math.abs(second.x-first.x)>Math.abs(second.z-first.z))pt.z+=pt.z<0?-.017:.017;
    else pt.x+=pt.x<0?-.017:.017;
    path.push(pt);
  }
  if(first.distanceTo(second)>.015)path.push(second);
  path.push(b.point.clone());
  // A short direct bridge between closely adjacent sockets is clearer.
  if(a.mount.parent!==b.mount.parent&&a.point.distanceTo(b.point)<.137){
    const pt=a.point.clone().lerp(b.point,.5);pt.y=.060*Math.max(a.scale.y,b.scale.y);
    return [a.point.clone(),pt,b.point.clone()];
  }
  // Keep bends near their sockets, even for leads spanning several metres.
  const result=[path[0]];
  for(let i=1;i<path.length;i++){
    const from=path[i-1],to=path[i],length=from.distanceTo(to);
    if(length>.75){
      result.push(from.clone().lerp(to,.11/length).setY(.011));
      result.push(to.clone().lerp(from,.11/length).setY(.011));
    }
    result.push(to);
  }
  return result;
}
function lead(parent,k) {
  const n=40,sides=8;
  const path=new THREE.CatmullRomCurve3([vector(),vector(1,0,0)]);
  const geo=new THREE.TubeGeometry(path,n,.005, sides,false);
  const mat=new THREE.MeshStandardMaterial({color:BLACK,roughness:.48});
  mat.userData.local=true;
  const wire=k.mesh(parent,geo,mat,0,0,0);
  const samples=Array.from({length:n+1},()=>vector());
  wire.userData.samples=samples;
  const {normal,position}=geo.attributes;
  normal.setUsage(THREE.DynamicDrawUsage);position.setUsage(THREE.DynamicDrawUsage);
  const pt=vector(),dir=vector(),u=vector(),v=vector(),up=vector(0,1,0);
  wire.userData.adjust=(a,b,rects,color)=>{
    wire.userData.color=color;
    mat.color.set(color);
    path.points=route(a,b,rects);
    // Geometry is local so a small lead keeps its shape far from (0, 0).
    // Picking samples remain in the world frame.
    wire.position.copy(a.point);
    const maxHeight=.064*Math.max(1,a.scale.y,b.scale.y);
    for(let i=0;i<=n;i++){
      path.getPoint(i/n,pt);path.getTangent(i/n,dir);
      u.crossVectors(dir,up).normalize();
      v.crossVectors(dir,u).normalize();
      pt.y=clamp(pt.y,.008,maxHeight);
      samples[i].copy(pt);
      pt.sub(wire.position);
      for(let j=0;j<=sides;j++){
        const c=Math.cos(j*TAU/sides),s=Math.sin(j*TAU/sides),index=i*(sides+1)+j;
        const x=u.x*c+v.x*s,y=u.y*c+v.y*s,z=u.z*c+v.z*s;
        normal.setXYZ(index,x,y,z);
        position.setXYZ(index,pt.x+.005*x,pt.y+.005*y,pt.z+.005*z);
      }
    }
    position.needsUpdate=normal.needsUpdate=true;
    geo.computeBoundingSphere();
  };
  return wire;
}

export class CircuitArt {
  constructor(scene,kit){
    this.kit=kit;
    this.root=kit.group(scene);
    this.models=new Map();this.leads=[];this.targets=[];
    this.hoverIndex=-1;
  }
  clear(){this.kit.release(this.root);}
  sync(c,selected,pending) {
    this.hoverLead(-1);
    const k=this.kit,ids=new Set(c.parts.map(p=>p.id));
    const posts=new Map(), rects=[];
    let reroute=false;
    for(const [id,g] of this.models)if(!ids.has(id)){
      k.release(g);this.models.delete(id);reroute=true;
    }
    this.targets=[];
    for(const d of c.parts){
      let g=this.models.get(d.id);
      if(!g || g.userData.kind!==d.kind){
        if(g)k.release(g);
        g=k.group(this.root);
        this.models.set(d.id,g);
        g.userData.kind=d.kind;
        buildDevice(g,d,k);
        reroute=true;
      }
      const m=g.userData;
      m.part=d;m.update(d,c.fault);
      m.marker.visible=selected===d.id;
      const sx=d.scaleX??1,sy=d.scaleY??1,sz=d.scaleZ??1,face=Math.min(sx,sz);
      if(g.position.x!==d.x || g.position.z!==-d.z || g.rotation.y!==-d.yaw*RAD ||
         g.scale.x!==sx || g.scale.y!==sy || g.scale.z!==sz)reroute=true;
      g.position.set(d.x,0,-d.z);g.rotation.y=-d.yaw*RAD;
      g.scale.set(sx,sy,sz);
      g.updateMatrix();
      rects.push({x:d.x,z:-d.z,co:Math.cos(d.yaw*RAD),si:Math.sin(d.yaw*RAD),hx:halfX(d)+.009,hz:halfZ(d)+.009});
      // Keep sockets round and lettering legible even on long, narrow devices.
      for(const label of m.labels)label.scale.set(face/sx,1,face/sz);
      for(let i=0;i<2;i++){
        const key=2*d.id+i,t=m.posts[i],sign=i?1:-1;
        t.scale=g.scale;
        t.mount.scale.set(face/sx,1,face/sz);
        t.point.set(sign*.108,.041,0).applyMatrix4(g.matrix);
        t.top.set(sign*.108,.049,0).applyMatrix4(g.matrix);
        t.out.set(sign,0,0).applyQuaternion(g.quaternion);
        t.mark.visible=key===pending;
        t.symbol.rotation.y=d.yaw*RAD;
        posts.set(key,t);
      }
      g.traverse(o=>{
        if(!o.isMesh || !o.castShadow)return;
        o.userData.id=d.id;this.targets.push(o);
      });
    }
    this.posts=posts;
    while(this.leads.length>c.wires.length)k.release(this.leads.pop());
    c.wires.forEach(({a,b},i)=>{
      const wire=this.leads[i]||(this.leads[i]=lead(this.root,k));
      const pa=posts.get(a),pb=posts.get(b);
      wire.visible=!!(pa&&pb);
      if(!wire.visible || (!reroute && wire.userData.id===a+':'+b))return;
      const source=[a,b].find(t=>this.models.get(t>>1)?.userData.kind==='Battery');
      const colour=source===undefined?colours[i%colours.length]:source%2?BLACK:RED;
      wire.userData.adjust(pa,pb,rects,colour);
      wire.userData.id=a+':'+b;
    });
  }
  hoverLead(index){
    if(index===this.hoverIndex)return false;
    const old=this.leads[this.hoverIndex];
    if(old){
      old.material.color.set(old.userData.color);
      old.material.emissive.set(0);
    }
    this.hoverIndex=index;
    const wire=this.leads[index];
    if(wire){
      wire.material.color.set('#ec2245');
      wire.material.emissive.set('#992037');
    }
    return true;
  }
  socket(key,camera,bounds){
    const post=this.posts.get(key);
    if(!post)return null;
    const v=post.top.clone().project(camera);
    return {x:(v.x+1)*.5*bounds.width+bounds.left,y:(1-v.y)*.5*bounds.height+bounds.top};
  }
  // Screen-space tolerance makes even thin leads tappable at low zoom.
  // The displayed sockets retain priority over wires near their endpoints.
  leadAt(camera,bounds,x,y,touch,body){
    const a=vector(),b=vector(),start=vector(),end=vector(),cameraHit=vector();
    let best=null;
    const focal=bounds.height/(2*Math.tan(camera.fov*RAD*.5));
    for(let wire=0;wire<this.leads.length;wire++){
      const line=this.leads[wire];
      if(!line.visible)continue;
      const samples=line.userData.samples;
      end.copy(samples[0]).applyMatrix4(camera.matrixWorldInverse);
      for(let i=1;i<samples.length;i++){
        start.copy(end);
        end.copy(samples[i]).applyMatrix4(camera.matrixWorldInverse);
        // A long segment may cross the viewport while its endpoints are
        // behind the eye or beyond the far plane. Clip it before projection.
        const d0=-start.z,d1=-end.z,dd=d1-d0;
        if(Math.max(d0,d1)<camera.near||Math.min(d0,d1)>camera.far)continue;
        const low=dd?clamp(((dd>0?camera.near:camera.far)-d0)/dd,0,1):0;
        const high=dd?clamp(((dd>0?camera.far:camera.near)-d0)/dd,0,1):1;
        a.lerpVectors(start,end,low).applyMatrix4(camera.projectionMatrix);
        b.lerpVectors(start,end,high).applyMatrix4(camera.projectionMatrix);
        a.x=(1+a.x)*.5*bounds.width+bounds.left;
        a.y=(1-a.y)*.5*bounds.height+bounds.top;
        b.x=(1+b.x)*.5*bounds.width+bounds.left;
        b.y=(1-b.y)*.5*bounds.height+bounds.top;
        const dx=b.x-a.x,dy=b.y-a.y;
        const t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
        const u=a.x+dx*t,v=a.y+dy*t,d=Math.hypot(u-x,v-y);
        if(best&&d>=best.d)continue;
        const left=d0+dd*low,right=d0+dd*high;
        const fraction=t*left/((1-t)*right+t*left);
        const distance=cameraHit.lerpVectors(start,end,low+(high-low)*fraction).length();
        // Keep thin wires easy to tap on the canvas, but require a hit on
        // their visible stroke when they pass over a draggable instrument.
        const stroke=.006*focal/distance;
        const tolerance=body?stroke:Math.max(touch?10:6,stroke);
        if(d<tolerance && (!body||body.distance>distance-.011)){
          best={wire,d,x:u,y:v};
        }
      }
    }
    return best;
  }
  pick(camera,ray,canvas,x,y,touch,includeLeads=true) {
    const bounds=canvas.getBoundingClientRect();
    const body=ray.intersectObjects(this.targets,false)[0];
    let target=null;
    const v=vector(),w=vector();
    for(const [key,post] of this.posts){
      v.copy(post.top);
      const dist=v.distanceTo(camera.position);
      if(body && body.object.userData.id!==(key>>1) && body.distance<dist-.024)continue;
      w.copy(v).project(camera);if(w.z>=1||w.z<=-1)continue;
      const dx=(w.x+1)*.5*bounds.width+bounds.left-x;
      const dy=(1-w.y)*.5*bounds.height+bounds.top-y;
      const d=Math.hypot(dx,dy);
      const physical=.026*Math.min(post.scale.x,post.scale.z)*bounds.height/(2*dist*Math.tan(camera.fov*RAD*.5));
      let radius=Math.max(touch?13:8,physical);
      if(d<=radius&&body&&physical<radius){
        // At low zoom keep a draggable area between the two terminals.
        const mate=this.socket(key^1,camera,bounds);
        if(mate)radius=Math.min(radius,Math.max(physical,.34*Math.hypot(mate.x-x-dx,mate.y-y-dy)))
      }
      if(d<=radius && (!target || d<target.d))target={d,id:key>>1,terminal:key};
    }
    if(target)return target;
    const lead=includeLeads?this.leadAt(camera,bounds,x,y,touch,body):null;
    return {id:body?.object.userData.id??null,terminal:-1,lead};
  }
}
