import {gateFrame,gateBoxes} from './gate.js';
import * as THREE from 'three';

// Procedural pieces use a bottom-centre origin and unscaled SI dimensions.
// Each model is rigid apart from moving belts, linked bodies, and the light gate indicator.
export function equipment({mesh,box,disk,skin,label,decal,material,contact,group,bake,ink,satin,steel,graphite,blue,amber,teal}) {
  const HALF=Math.PI/2, TAU=2*Math.PI, ivory='#fff6db', red='#ef5455', yellow='#ffb62e';
  const grape='#805bf2', sea='#19bea8', cyan='#99c8ef', coral='#fd8024';
  const frictionTag=(p)=>'μ '+Number(p.mu ?? 0).toFixed(3).replace(/0$/,'');
  const ring=(g,c,x,y,z,r,tube,rx=0,ry=0,rz=0,arc=TAU)=>
    mesh(g,new THREE.TorusGeometry(r,tube,10,52,arc),c,x,y,z,rx,ry,rz);
  const bevel=(g,c,r,h,y=0)=>{
    const b=Math.min(.0032,h*.12);
    const path=[[0,0],[r-b,0],[r,b],[r,h-b],[r-b,h],[0,h]].map(([x,y])=>new THREE.Vector2(x,y));
    return mesh(g,new THREE.LatheGeometry(path,40),c,0,y,0);
  };
  function ball(g,p){
    const r=p.length/2;
    mesh(g,new THREE.SphereGeometry(r,40,28),material(coral,.32,.01),0,r,0);
    for(const a of [0,HALF])ring(g,ivory,0,r,0,r-.00045,.00165,0,a);
    ring(g,ivory,0,r,0,r-.00045,.00165,HALF);
    ring(g,'#c85419',0,r,0,r-.00045,.0011,0,Math.PI*.25);
    contact(g,r,r,.15,.00036,0,0,.42);
  }
  // A procedural studio reflection for the small chrome sphere, with no external environment map.
  const chrome=new THREE.ShaderMaterial({
    vertexShader:`
      varying vec3 n;
      varying vec3 view;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.0);
        view=normalize(p.xyz);
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 n;
      varying vec3 view;
      void main() {
        vec3 ref=reflect(normalize(view),normalize(n));
        vec3 world=vec3(vec4(ref,0.0)*viewMatrix);
        float y=world.y;
        vec3 ceiling=mix(vec3(0.035,0.095,0.16),vec3(.76,.87,1.),smoothstep(.05,.86,y));
        vec3 bench=mix(vec3(.8,.9,.98),vec3(.023,.06,.12),smoothstep(-.93,.03,y));
        vec3 color=mix(bench,ceiling,smoothstep(-.03,.08,y));
        color+=vec3(.86)*smoothstep(.21,.29,y)*(1.-smoothstep(.38,.47,y));
        color+=vec3(.9)*smoothstep(.935,.95,dot(world,normalize(vec3(-.4,.8,.64))));
        float rim=abs(dot(normalize(n),normalize(view)));
        gl_FragColor=vec4(color*(.37+.63*smoothstep(0.,.7,rim)),1.);
        #include <colorspace_fragment>
      }`
  });
  function marble(g,p){
    const r=p.length/2;
    mesh(g,new THREE.SphereGeometry(r,32,22),chrome,0,r,0);
    ring(g,blue,0,r,0,r-.00013,.0007,.25,.12);
    contact(g,r*1.1,r*1.1,.29,.00028,0,0,.42);
  }
  function cylinder(g,p,kg){
    const r=p.width/2,h=p.height;
    bevel(g,blue,r-.0009,h);
    for(const y of [.012,h-.012])disk(g,satin,0,y,0,r,.006,40);
    disk(g,ink,0,h,0,r-.007,.0008,40);
    skin(g,label(kg),0,h+.0008,0,.052,.019);
    for(const s of [-1,1])box(g,cyan,0,h/2,s*(r-.00094),.008,h-.03,.0005);
    contact(g,r*1.6,r*1.6,.22,.00036,0,0,.32);
  }
  function puck(g,p,kg){
    const r=p.width/2,h=p.height;
    bevel(g,graphite,r,h);
    disk(g,sea,0,h/2,0,r+.0002,h*.24,40);
    disk(g,'#374758',0,h+.0002,0,r*.81,.0005,40);
    ring(g,sea,0,h+.00035,0,r*.76,.00125,HALF);
    skin(g,label(kg),0,h+.00064,0,.057,.021);
    contact(g,r*1.7,r*1.7,.22,.00036,0,0,.32);
  }
  function domino(g,p) {
    const {length:l,width:d,height:h}=p;
    const bevel=Math.min(.004,l*.21,d*.1,h*.08);
    const pitch=Math.min(.022,(d-2*bevel)*.256,(h-4*bevel)*.116);
    const dot=pitch*.355, stripe=Math.min(.002,d*.034);
    box(g,ivory,0,h/2,0,l,h,d,bevel);
    for(const s of [-1,1]){
      const x=s*(l/2+.00008);
      box(g,ink,x,h/2,0,.00025,stripe,d-2*bevel);
      for(const [z,y] of [[0,0],[-1,-1],[1,1],[-1,1],[1,-1]]) {
        disk(g,ink,x,h*.25+y*pitch,z*pitch,dot,.00035,20).rotation.z=HALF;
        if(y===z)disk(g,ink,x,h*.75+y*pitch,z*pitch,dot,.00035,20).rotation.z=HALF;
      }
      box(g,ink,0,h/2,s*d/2,l-2*bevel,stripe,.0003);
    }
    contact(g,l,d,.20);
  }
  // Use a repeatable grain so the same piece still looks the same after a property edit.
  function rng(seed=481) {
    return ()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  }
  function wood(tone,boards=1) {
    return decal(768,288,(c,w,h)=>{
      const r=rng();
      c.fillStyle=tone;c.fillRect(0,0,w,h);
      for(let i=0;i<78;i++){
        const y=r()*h;
        c.beginPath();c.moveTo(0,y);
        c.bezierCurveTo(w*.38,y+15*r(),w*.64,y-14*r(),w,y+4*r());
        c.strokeStyle=i%2?'#a552262a':'#fff3b854';
        c.lineWidth=.9+3*r();c.stroke();
      }
      for(let i=1;i<boards;i++){
        c.fillStyle='#734224'; c.fillRect(0,i*h/boards,w,2);
        c.fillStyle='#ffdc9c'; c.fillRect(0,i*h/boards+2,w,2);
      }
    });
  }
  function plank(g,p,kg) {
    const {length:l,width:d,height:h}=p;
    const edge=Math.min(.0038,h*.18),tag=Math.min(.021,l*.22,d*.28);
    box(g,'#db9754',0,h/2,0,l,h,d,edge);
    skin(g,wood('#efbe78',Math.max(1,Math.round(d/.034))),0,h+.00005,0,l-2*edge,d-2*edge);
    for(const s of [-1,1])for(const t of [-1,1])
      disk(g,ink,(l/2-.014)*s,h+.0002,(d/2-Math.min(.015,d*.18))*t,.003,.0005,12);
    skin(g,label(kg,'#734b34'),0,h+.0003,0,3*tag,tag);
    contact(g,l,d,.2);
  }
  function crate(g,p){
    const {length:l,width:d,height:h}=p;
    const frame='#df9d55', shadow='#925122', texture=wood('#be7542',5);
    const rail=Math.min(.016,Math.min(l,h,d)*.135);
    const dx=l-2.2*rail,dy=h-2.2*rail,dz=d-2.2*rail;
    box(g,shadow,0,h/2,0,l-.012,h-.012,d-.012,.005);
    for(const s of [-1,1]){
      skin(g,texture,0,h/2,s*(d/2-.0058),l-.015,h-.015,0,s===1?0:Math.PI);
      skin(g,texture,s*(l/2-.0058),h/2,0,d-.015,h-.015,0,HALF*s);
      skin(g,texture,0,h/2+s*(h/2-.0058),0,l-.015,d-.015,-HALF*s);
      for(const t of [-1,1]){
        box(g,frame,(l-rail)*s/2,h/2,(d-rail)*t/2,rail,h,rail,.002);
        box(g,frame,0,h/2+s*(h-rail)/2,(d-rail)*t/2,l-1.75*rail,rail,rail,.002);
        box(g,frame,(l-rail)*t/2,h/2+s*(h-rail)/2,0,rail,rail,d-1.75*rail,.002);
        box(g,'#ebb46d',0,h/2,s*(d/2-.003)+t*.0004,Math.hypot(dx,dy),rail*.83,.004,.001,t*Math.atan2(dy,dx));
        box(g,'#ebb46d',s*(l/2-.003)+t*.0004,h/2,0,.004,rail*.83,Math.hypot(dz,dy),.001).rotation.x=t*Math.atan2(dy,dz);
        for(const u of [-1,1])disk(g,ink,(l-rail)*s/2,h/2+t*(h-rail)/2,u*d/2,.00265,.0005,10,HALF);
      }
      box(g,frame,0,h/2+s*(h/2-.003),0,Math.hypot(dx,dz),.004,rail*.86,.001).rotation.y=Math.atan2(dz,dx);
    }
    contact(g,l,d,.23);
  }
  function wheel(g,p){
    const r=p.length/2,d=p.width;
    const path=[[r*.65,-d*.44],[r*.9,-d*.46],[r-.003,-d*.36],[r-.003,d*.36],[r*.9,d*.46],[r*.65,d*.44],[r*.65,-d*.44]].map(([x,y])=>new THREE.Vector2(x,y));
    mesh(g,new THREE.LatheGeometry(path,48),graphite,0,r,0,HALF);
    for(let i=0;i<32;i++){
      const a=i*TAU/32;
      box(g,'#293c52',Math.cos(a)*(r-.003),r+Math.sin(a)*(r-.003),0,.005,.009,d*.82,.0015,a);
    }
    for(let i=0;i<3;i++)box(g,amber,0,r,0,.105,.013,.023,.003,i*Math.PI/3);
    for(const s of [-1,1]){
      ring(g,amber,0,r,s*d*.31,r*.665,.0055);
      ring(g,'#506176',0,r,s*d*.458,r*.8,.00125);
    }
    disk(g,amber,0,r,0,.023,d*.85,28,HALF);
    disk(g,ink,0,r,0,.014,d*.94,24,HALF);
    disk(g,satin,0,r,0,.009,d,6,HALF);
    contact(g,r*.5,d,.22,.00035,0,0,.41);
  }
  function cone(g,p) {
    const r=p.length/2,h=p.height;
    for(const [a,b,c] of [[0,.32,coral],[.32,.46,ivory],[.46,.65,coral],[.65,.75,ivory],[.75,1,coral]]){
      const radius=t=>r*(1-t)+.009*t;
      mesh(g,new THREE.CylinderGeometry(radius(b),radius(a),(b-a)*h,36,1,false),c,0,(a+b)*h/2,0);
    }
    disk(g,'#c9541b',0,.006,0,r,.012,36);
    contact(g,r*1.62,r*1.62,.23,.00035,0,0,.3);
  }
  function hoop(g,p){
    const r=p.length/2,t=p.width/2;
    const path=[[r-.012,-t+.002],[r-.01,-t],[r-.002,-t],[r,-t+.002],[r,t-.002],
      [r-.002,t],[r-.01,t],[r-.012,t-.002],[r-.012,-t+.002]].map(([x,y])=>new THREE.Vector2(x,y));
    mesh(g,new THREE.LatheGeometry(path,64),sea,0,r,0,HALF);
    for(const s of [-1,1]) {
      box(g,ink,s*(r-.006),r,0,.0126,.024,p.width+.0006,.002);
      box(g,satin,s*(r-.006),r,0,.013,.005,p.width+.0012,.001);
    }
    contact(g,t*2.3,t*1.46,.23,.00035,0,0,.43);
  }
  function beam(g,p) {
    const {length:l,width:d,height:h}=p;
    const axle=Math.min(h*.28,.011);
    box(g,grape,0,h/2,0,l,h,d,.004);
    // Print centimetres from the pivot. Let the number of ticks change with
    // the real span, keeping a constant aspect ratio for all the numerals.
    const span=l-.008,depth=d-.008,scale=p.scale||1;
    const density=Math.min(3200,2496/span);
    const ruler=decal(Math.round(span*density),Math.round(depth*density),(c,w,h)=>{
      const step=.01*w/(scale*span);
      const limit=Math.floor(w/2/step);
      const every=step<13?10:5;
      const size=Math.floor(Math.min(h*.36,every*step*.42,density*.014));
      c.fillStyle=grape;c.fillRect(0,0,w,h);
      c.fillStyle='#ffffff';c.textAlign='center';c.textBaseline='middle';
      c.font='bold '+size+'px Arial';
      for(let i=-limit;i<=limit;i++){
        const x=w/2+i*step,len=Math.min(h*.23,density*.019)*(i%5===0?1:.5);
        const stroke=Math.max(1,Math.min(step*.21,density*.00155));
        c.fillRect(x-stroke/2,0,stroke,len); c.fillRect(x-stroke/2,h-len,stroke,len);
        if(i%every===0&&Math.abs(x-w/2)+size<w/2)c.fillText(Math.abs(i),x,h/2);
      }
      const center=density*.003,notch=Math.min(h*.28,density*.024);
      c.fillStyle='#ffcb58';c.fillRect((w-center)/2,0,center,notch);
      c.fillRect((w-center)/2,h-notch,center,notch);
    });
    skin(g,ruler,0,h+.00008,0,span,depth);
    for(const s of [-1,1]){
      box(g,'#b2a4fc',0,h*.7,s*d/2,l-.008,Math.min(.004,h*.106),.0004);
      disk(g,ink,0,h*.5,s*d/2,axle,.001,24,HALF);
      disk(g,satin,0,h*.5,s*(d/2+.0007),axle*.54,.0008,16,HALF);
    }
    contact(g,l,d,.2);
  }
  function platform(g,p) {
    const {length:l,width:d,height:h}=p;
    const slab=Math.min(.026,h*.46),leg=h-slab,foot=Math.min(.008,h*.19);
    box(g,'#547696',0,leg+slab*.33,0,l-.004,slab*.66,d-.004,.003);
    box(g,cyan,0,h-slab*.22,0,l,slab*.44,d,.003);
    for(const s of [-1,1])for(const t of [-1,1]){
      const x=s*(l/2-.024),z=t*(d/2-.023);
      disk(g,satin,x,leg/2,z,.012,leg,20);
      disk(g,ink,x,foot/2,z,.016,foot,20);
      disk(g,'#5e7d9c',x,leg-.0017,z,.014,.0035,20);
      disk(g,'#587fa4',x,h+.00012,z,.005,.0004,6);
      contact(g,.032,.032,.23,.00035,z,x,.37);
    }
  }
  function wall(g,p) {
    const {length:l,width:d,height:h}=p;
    const stripe=Math.min(.014,h*.1),bolt=Math.min(.0045,h*.04);
    box(g,ink,0,h/2,0,l,h,d,.005);
    for(const s of [-1,1]){
      box(g,cyan,0,h*.73,s*d/2,l-.012,stripe,.0005);
      box(g,teal,0,h*.73-stripe*1.1,s*d/2,l-.012,stripe*.28,.0005);
      for(const t of [-1,1])for(const y of [bolt*3.4,h-bolt*3.4])
        disk(g,satin,t*(l/2-.015),y,s*d/2,bolt,.001,6,HALF);
    }
    contact(g,l,d,.23);
  }
  function bumper(g,p) {
    const {length:l,width:d,height:h}=p;
    const border=Math.min(.01,h*.16,d*.23);
    box(g,red,0,h/2,0,l,h,d,border);
    for(const s of [-1,1]){
      const n=Math.round(l/.028);
      for(let i=1;i<n;i++){
        box(g,'#bc3343',(i/n-.5)*l,h/2,s*d/2,.004,h-2.6*border,.00075);
      }
      box(g,'#fee8cb',s*(l/2-.025),h-.0002,0,.009,.0008,d-2*border);
    }
    contact(g,l,d,.2);
  }
  function post(g,p){
    const r=p.width/2,h=p.height;
    bevel(g,yellow,r-.003,h);
    for(const y of [.012,h-.012])disk(g,ink,0,y,0,r,.017,32);
    disk(g,satin,0,h,0,.019,.001,24);
    disk(g,ink,0,h+.0006,0,.008,.0006,6);
    contact(g,r*1.75,r*1.75,.2,.0004,0,0,.31);
  }
  function steps(g,p){
    const {length:l,width:d,height:h}=p;
    const tread=Math.min(.006,h*.055),stripe=Math.min(.009,l*.036);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*l*.25,top=h*(4-i)/4;
      box(g,'#49647f',x,(top-tread*.75)/2,0,l*.25,top-tread*.75,d-.0005,.002);
      box(g,'#94afc5',x,top-tread/2,0,l*.25,tread,d,.0015);
      box(g,amber,x+l*.125-stripe,top+.00015,0,stripe,.0003,d-.012);
      for(const s of [-1,1])box(g,'#6a8395',x,top-tread*2.4,s*d/2,l*.25-.016,tread*.65,.00035);
    }
    contact(g,l,d,.2);
  }
  function wedge(g,p) {
    const {length:l,width:d,height:h}=p;
    const path=new THREE.Shape();
    path.moveTo(-l/2,0);path.lineTo(l/2,0);path.lineTo(0,h);path.closePath();
    mesh(g,new THREE.ExtrudeGeometry(path,{depth:d,bevelEnabled:false}),yellow,0,0,-d/2);
    const bar=Math.min(.012,h*.102),axle=Math.min(.0125,h*.145);
    for(const s of [-1,1]){
      box(g,ink,0,bar*1.1,s*d/2,l*.7,bar,.0008);
      for(const t of [-1,1])disk(g,satin,t*l*.30,bar*1.1,s*(d/2+.0004),bar*.28,.0008,12,HALF);
      disk(g,ink,0,h*.52,s*d/2,axle,.0009,28,HALF);
      disk(g,satin,0,h*.52,s*(d/2+.0006),axle*.56,.0008,6,HALF);
    }
    contact(g,l,d,.19);
  }
  function trampoline(g,p){
    const {length:l,width:d,height:h}=p;
    const padding=Math.min(.012,h*.4),zone=Math.min(.046,(d-.045)*.47,(l-.045)*.47);
    box(g,'#165746',0,(h-padding*.55)/2,0,l,h-padding*.55,d,.006);
    box(g,'#43c976',0,h-padding/2,0,l,padding,d,.004);
    box(g,'#237650',0,h-.0004,0,l-.036,.0012,d-.036,.00055);
    for(const r of [zone*.67,zone])ring(g,'#a6ee8f',0,h+.00045,0,r,.0011,HALF);
    const n=Math.round((l-.046)/.030);
    for(const s of [-1,1]){
      for(let i=0;i<=n;i++)box(g,'#94e6a0',(i/n-.5)*(l-.046),h+.00025,s*(d/2-.011),.004,.0005,.009);
    }
    contact(g,l,d,.20);
  }
  function conveyor(g,p) {
    const {length:l,width:d,height:h}=p;
    const run=l-h,span=d-.024,axle=Math.min(.009,h*.28);
    box(g,ink,0,h/2,0,run,h-.001,span);
    // Texture repeats every 21 cm. Match its pixel density across the
    // belt so the chevrons keep their intended angle as the width changes.
    const texture=decal(384,Math.round(384*span/.21),(c,w,h)=>{
      c.fillStyle='#253952';c.fillRect(0,0,w,h);
      c.lineWidth=2;c.strokeStyle='#41536c';
      for(let x=12;x<w;x+=24){
        c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();
      }
      c.strokeStyle='#1ecec6';c.strokeRect(-3,9,w+6,h-18);
      c.strokeStyle='#49dfc9';c.lineWidth=11;c.lineCap='round';c.lineJoin='round';
      for(const x of [149,197]){
        c.beginPath();c.moveTo(x,h/2-57);c.lineTo(x+38,h/2);c.lineTo(x,h/2+57);c.stroke();
      }
    });
    texture.map.wrapS=THREE.RepeatWrapping;
    texture.map.repeat.x=run/.21;
    skin(g,texture,0,h,0,run,span);
    g.userData.belt=texture.map;
    for(const s of [-1,1]){
      box(g,teal,0,h/2,s*(d/2-.006),run,h-.004,.012,.002);
      disk(g,yellow,s*run/2,h/2,0,h/2,d,28,HALF);
      for(const t of [-1,1]){
        disk(g,ink,s*run/2,h/2,t*d/2,axle,.001,18,HALF);
        disk(g,satin,s*run/2,h/2,t*(d/2+.0006),axle*.47,.001,6,HALF);
      }
    }
    contact(g,l,d,.2);
  }
  function patch(g,p) {
    const {length:l,width:d,height:h}=p,ice=p.kind==='Ice';
    const edge=ice?'#489acb':'#c68a42';
    box(g,edge,0,h/2,0,l,h,d,Math.min(.0018,h*.4));
    const density=Math.min(2100,1800/l);
    const texture=decal(Math.round((l-.003)*density),Math.round((d-.003)*density),(c,w,h)=>{
      const r=rng();
      c.fillStyle=ice?'#a7e8ff':'#e9b862';c.fillRect(0,0,w,h);
      const count=Math.min(36000,w*h*(ice?.00014:.04));
      for(let i=0;i<count;i++){
        const x=r()*w,y=r()*h;
        c.fillStyle=i%2?'#fff5cc69':'#9e5a2153';
        if(!ice)c.fillRect(x,y,r()*4+1,r()*3+1);
        else {
          c.strokeStyle=i%2?'#e4fcff9c':'#82cce676';
          c.lineWidth=2+r()*8;c.beginPath();c.moveTo(x,y);
          c.lineTo(x+130*r(),y-120*r());c.stroke();
        }
      }
      const text=Math.round(.017*density);
      c.fillStyle=ice?'#28779f':'#8e6028';c.fillRect(0,h-1.8*text,5.25*text,1.8*text);
      c.fillStyle='#fff';c.font='bold '+text+'px Arial';c.fillText(frictionTag(p),.5*text,h-.52*text,4.25*text);
    },{roughness:ice ? .12 : .95});
    skin(g,texture,0,h+.00013,0,l-.003,d-.003);
    contact(g,l,d,.14,.00035,0,0,.065);
  }
  function anchor(g,p) {
    const {length:l,width:d,height:h}=p;
    const base=Math.min(.026,h*.36),radius=Math.min(l/2,(h-base)*.54);
    const tube=radius*.19,stem=h-2*radius+tube-base;
    const bolt=Math.min(.004,l*.057),inset=bolt*2.75;
    box(g,blue,0,base/2,0,l,base,d,Math.min(.005,base*.18));
    box(g,ink,0,base*.15,0,l,base*.3,d,.002);
    disk(g,satin,0,base+stem/2,0,tube*1.35,stem,24);
    ring(g,satin,0,h-radius,0,radius-tube,tube);
    for(const s of [-1,1])for(const t of [-1,1])
      disk(g,satin,(l/2-inset)*s,base,(d/2-inset)*t,bolt,.001,6);
    contact(g,l,d,.22);
  }
  function gate(g,p){
    const {length:l,height:h,width:w}=p;
    const {trim:u,foot,post,top,axis,beams}=gateFrame(p);
    const light=new THREE.MeshBasicMaterial({color:'#ff3454'});
    const beam=new THREE.MeshBasicMaterial({color:'#ff294a',transparent:true,opacity:.4,depthWrite:false});
    light.userData.local=beam.userData.local=true;
    g.userData.light=light;
    // Model and contact solver share the bridge, upright and foot footprints.
    for(const b of gateBoxes(p)){
      const column=b.width===post;
      box(g,column?'#58789c':ink,b.x,b.y,b.z,b.length,b.height,b.width,(column?.0012:.002)*u)
    }
    for(const sign of [-1,1]){
      const z=sign*axis,inside=sign*(axis-post/2);
      box(g,graphite,0,(h-top+foot)/2,inside,.19*l,h-top-foot,.0006*u);
      for(const y of beams){
        disk(g,graphite,0,y,inside,.0041*u,.0011*u,16,HALF);
        disk(g,light,0,y,inside-sign*.0007*u,.0021*u,.0006*u,16,HALF)
      }
      for(const end of [-1,1]){
        disk(g,satin,end*l*.406,foot-.0003*u,z,.002*u,.0008*u,8);
        disk(g,satin,end*l*.35,h-.0004*u,z,.0021*u,.0009*u,8)
      }
      contact(g,l,foot,.26,.0003*u,z)
    }
    for(const y of beams)disk(g,beam,0,y,0,.00085*u,2*axis-post,10,HALF);
    // Recessed status windows remain readable from the top and either side.
    box(g,light,0,h-.0005*u,0,.48*l,.0012*u,.023*u,.00055*u);
    for(const sign of [-1,1]){
      box(g,light,sign*(l/2-.00045*u),h-top/2,0,.0011*u,.004*u,.023*u,.0005*u);
      box(g,graphite,0,h-.00045*u,sign*w*.29,.58*l,.001*u,.12*w,.00045*u)
    }
  }
  return {
    Ball:ball, Marble:marble, Cylinder:cylinder, Puck:puck, Domino:domino,
    Plank:plank, Crate:crate, Wheel:wheel, Cone:cone, Hoop:hoop, Beam:beam,
    Platform:platform, Wall:wall, Bumper:bumper, Post:post, Steps:steps, Wedge:wedge,
    Trampoline:trampoline, Conveyor:conveyor, Ice:patch, Sand:patch, Anchor:anchor, Gate:gate
  };
}
