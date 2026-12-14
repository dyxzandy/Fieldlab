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
    box(g,ivory,0,h/2,0,l,h,d,.004);
    for(const s of [-1,1]){
      const x=s*(l/2+.00008);
      box(g,ink,x,h/2,0,.00025,.002,d-.01);
      for(const [z,y] of [[0,0],[-1,-1],[1,1],[-1,1],[1,-1]]) {
        disk(g,ink,x,.033+y*.014,z*.014,.005,.00045,12).rotation.z=HALF;
        if(y===z)disk(g,ink,x,h-.033+y*.014,z*.014,.005,.00045,12).rotation.z=HALF;
      }
      box(g,ink,0,h/2,s*d/2,.021,.002,.00035);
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
    box(g,'#db9754',0,h/2,0,l,h,d,.0038);
    skin(g,wood('#efbe78',3),0,h+.00005,0,l-.0065,d-.0065);
    for(const s of [-1,1])for(const t of [-1,1])
      disk(g,ink,(l/2-.014)*s,h+.0002,(d/2-.015)*t,.003,.0005,12);
    skin(g,label(kg,'#734b34'),0,h+.0003,0,.058,.022);
    contact(g,l,d,.2);
  }
  function crate(g,p){
    const {length:l,width:d,height:h}=p;
    const frame='#df9d55', shadow='#925122', texture=wood('#be7542',5);
    box(g,shadow,0,h/2,0,l-.012,h-.012,d-.012,.005);
    for(const s of [-1,1]){
      skin(g,texture,0,h/2,s*(d/2-.0058),l-.015,h-.015,0,s===1?0:Math.PI);
      skin(g,texture,s*(l/2-.0058),h/2,0,d-.015,h-.015,0,HALF*s);
      skin(g,texture,0,h/2+s*(h/2-.0058),0,l-.015,d-.015,-HALF*s);
      for(const t of [-1,1]){
        box(g,frame,(l/2-.008)*s,h/2,(d/2-.008)*t,.016,h,.016,.002);
        box(g,frame,0,h/2+s*(h/2-.008),(d/2-.008)*t,l-.026,.016,.016,.002);
        box(g,frame,(l/2-.008)*t,h/2+s*(h/2-.008),0,.016,.016,d-.026,.002);
        box(g,'#ebb46d',0,h/2,s*(d/2-.003)+t*.0004,(l-.037)*1.414,.014,.004,.001,t*Math.PI/4);
        box(g,'#ebb46d',s*(l/2-.003)+t*.0004,h/2,0,.004,.014,(d-.037)*1.414,.001).rotation.x=t*Math.PI/4;
        for(const u of [-1,1])disk(g,ink,(l/2-.008)*s,h/2+t*(h/2-.008),u*d/2,.00265,.0005,10,HALF);
      }
      box(g,frame,0,h/2+s*(h/2-.003),0,(l-.037)*1.414,.004,.015,.001).rotation.y=Math.PI/4;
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
    box(g,grape,0,h/2,0,l,h,d,.004);
    const ruler=decal(1200,196,(c,w,h)=>{
      c.fillStyle='#805bf2';c.fillRect(0,0,w,h);
      c.fillStyle='#ffffff';c.textAlign='center';c.font='bold 30px Arial';
      for(let i=-24;i<=24;i++){
        const x=w/2+i*24,len=i%5===0?43:24;
        c.fillRect(x-2,0,4,len); c.fillRect(x-2,h-len,4,len);
        if(i%5===0)c.fillText(Math.abs(i),x,h/2+11);
      }
      c.fillStyle='#ffcb58'; c.fillRect(w/2-4,0,8,55);c.fillRect(w/2-4,h-55,8,55);
    });
    skin(g,ruler,0,h+.00008,0,l,d-.008);
    for(const s of [-1,1]){
      box(g,'#b2a4fc',0,h*.7,s*d/2,l-.008,.004,.0004);
      disk(g,ink,0,h*.5,s*d/2,.011,.001,24,HALF);
      disk(g,satin,0,h*.5,s*(d/2+.0007),.006,.0008,16,HALF);
    }
    contact(g,l,d,.2);
  }
  function platform(g,p) {
    const {length:l,width:d,height:h}=p;
    box(g,'#547696',0,h-.016,0,l-.004,.02,d-.004,.005);
    box(g,cyan,0,h-.006,0,l,.012,d,.004);
    for(const s of [-1,1])for(const t of [-1,1]){
      const x=s*(l/2-.024),z=t*(d/2-.023);
      disk(g,satin,x,h*.36,z,.012,h*.72,20);
      disk(g,ink,x,.004,z,.016,.008,20);
      disk(g,'#587fa4',x,h+.00012,z,.005,.0004,6);
      contact(g,.032,.032,.23,.00035,z,x,.37);
    }
  }
  function wall(g,p) {
    const {length:l,width:d,height:h}=p;
    box(g,ink,0,h/2,0,l,h,d,.005);
    for(const s of [-1,1]){
      box(g,cyan,0,h*.73,s*d/2,l-.012,.014,.0005);
      box(g,teal,0,h*.63,s*d/2,l-.012,.004,.0005);
      for(const t of [-1,1])for(const y of [.016,h-.016])
        disk(g,satin,t*(l/2-.015),y,s*d/2,.0045,.001,6,HALF);
    }
    contact(g,l,d,.23);
  }
  function bumper(g,p) {
    const {length:l,width:d,height:h}=p;
    box(g,red,0,h/2,0,l,h,d,.01);
    for(const s of [-1,1]){
      const n=Math.floor(l/.028);
      for(let i=1;i<n;i++){
        box(g,'#bc3343',(i/n-.5)*l,h/2,s*d/2,.004,h-.026,.00075);
      }
      box(g,'#fee8cb',s*(l/2-.025),h-.0002,0,.009,.0008,d-.017);
    }
    contact(g,l,d,.23);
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
    for(let i=0;i<4;i++){
      const x=(i-1.5)*l*.25, top=h*(4-i)/4;
      box(g,'#49647f',x,(top-.004)/2,0,l*.25,top-.004,d-.0005,.002);
      box(g,'#94afc5',x,top-.003,0,l*.25,.006,d,.0015);
      box(g,amber,x+l*.125-.009,top+.00025,0,.009,.0005,d-.012);
      for(const s of [-1,1])box(g,'#6a8395',x,top-.015,s*d/2,l*.25-.016,.004,.00035);
    }
    contact(g,l,d,.2);
  }
  function wedge(g,p) {
    const {length:l,width:d,height:h}=p;
    const path=new THREE.Shape();
    path.moveTo(-l/2,0);path.lineTo(l/2,0);path.lineTo(0,h);path.closePath();
    mesh(g,new THREE.ExtrudeGeometry(path,{depth:d,bevelEnabled:false}),yellow,0,0,-d/2);
    for(const s of [-1,1]){
      box(g,ink,0,.013,s*d/2,l*.7,.012,.0008);
      for(const t of [-1,1])disk(g,satin,t*l*.30,.013,s*(d/2+.0004),.0035,.0008,12,HALF);
      disk(g,ink,0,h*.52,s*d/2,.0125,.0009,28,HALF);
      disk(g,satin,0,h*.52,s*(d/2+.0006),.007,.0008,6,HALF);
    }
    contact(g,l,d,.19);
  }
  function trampoline(g,p){
    const {length:l,width:d,height:h}=p;
    const grass='#43c976';
    box(g,'#165746',0,h*.46,0,l,h*.92,d,.008);
    box(g,grass,0,h-.006,0,l,.012,d,.005);
    box(g,'#237650',0,h-.0004,0,l-.036,.0012,d-.036,.00055);
    for(const r of [.030,.045])ring(g,'#a6ee8f',0,h+.00045,0,r,.0014,HALF);
    for(const s of [-1,1]){
      for(let i=0;i<9;i++) box(g,'#94e6a0',(i/8-.5)*(l-.046),h+.00025,s*(d/2-.011),.004,.0005,.009);
    }
    contact(g,l,d,.20);
  }
  function conveyor(g,p) {
    const {length:l,width:d,height:h}=p;
    const run=l-h, span=d-.024;
    box(g,ink,0,h/2,0,run,h-.001,span);
    const texture=decal(512,464,(c,w,h)=>{
      c.fillStyle='#253952';c.fillRect(0,0,w,h);
      c.lineWidth=3;c.strokeStyle='#41536c';
      for(let x=0;x<w;x+=32){
        c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();
      }
      c.lineWidth=3;c.strokeStyle='#1ecec6';
      c.strokeRect(-3,12,w+6,h-24);
      c.strokeStyle='#49dfc9';c.lineWidth=16;c.lineCap='round';c.lineJoin='round';
      for(let x=192;x<320;x+=64){
        c.beginPath();c.moveTo(x,150);c.lineTo(x+51,h/2);c.lineTo(x,h-150);c.stroke();
      }
    });
    texture.map.wrapS=THREE.RepeatWrapping;
    texture.map.repeat.x=run/.21;
    skin(g,texture,0,h,0,run,span);
    g.userData.belt=texture.map;
    for(const s of [-1,1]){
      box(g,teal,0,h/2,s*(d/2-.006),run,h-.004,.012,.002);
      disk(g,yellow,s*run/2,h/2,0,h/2,d,28,HALF);
      for (const t of [-1,1]){
        disk(g,ink,s*run/2,h/2,t*d/2,.009,.001,18,HALF);
        disk(g,satin,s*run/2,h/2,t*(d/2+.0006),.004,.001,6,HALF);
      }
    }
    contact(g,l,d,.2);
  }
  function patch(g,p) {
    const {length:l,width:d,height:h}=p,ice=p.kind==='Ice';
    const edge=ice?'#489acb':'#c68a42';
    box(g,edge,0,h*.47,0,l,h*.94,d,.0018);
    const texture=decal(1024,420,(c,w,h)=>{
      const r=rng();
      c.fillStyle=ice?'#a7e8ff':'#e9b862';c.fillRect(0,0,w,h);
      for(let i=0;i<(ice?60:17000);i++){
        const x=r()*w,y=r()*h;
        c.fillStyle=i%2?'#fff5cc69':'#9e5a2153';
        if(!ice)c.fillRect(x,y,r()*4+1,r()*3+1);
        else {
          c.strokeStyle=i%2?'#e4fcff9c':'#82cce676';
          c.lineWidth=2+r()*8;c.beginPath();c.moveTo(x,y);
          c.lineTo(x+130*r(),y-120*r());c.stroke();
        }
      }
      c.fillStyle=ice?'#28779f':'#8e6028'; c.fillRect(0,h-63,204,64);
      c.fillStyle='#fff';c.font='bold 38px Arial';c.fillText(frictionTag(p),19,h-18,171);
    },{roughness:ice ? .12 : .95});
    skin(g,texture,0,h+.00013,0,l-.003,d-.003);
    contact(g,l,d,.14,.00035,0,0,.065);
  }
  function anchor(g,p) {
    const {length:l,width:d,height:h}=p;
    box(g,blue,0,.013,0,l,.026,d,.005);
    box(g,ink,0,.004,0,l,.008,d,.003);
    ring(g,satin,0,h-.036,0,.029,.007);
    for(const s of [-1,1])for(const t of [-1,1])disk(g,satin,.024*s,.026,.024*t,.004,.001,6);
    contact(g,l,d,.22);
  }
  function gate(g,p){
    const {length:l,width:d,height:h}=p;
    const light=new THREE.MeshBasicMaterial({color:'#ff3454'});
    light.userData.local=true;
    g.userData.light=light;
    for(const s of [-1,1]){
      const z=s*(d/2-.009);
      box(g,'#58789c',0,(h-.015)/2,z,l-.022,h-.015,.017,.003);
      box(g,ink,0,.008,z,l,.016,.021,.003);
      box(g,ink,0,.066,z,l-.014,.029,.023,.003);
      disk(g,light,0,.066,z-s*.012,.007,.002,16,HALF);
    }
    box(g,ink,0,h-.013,0,l,.026,d,.004);
    box(g,light,0,h,0,l-.016,.002,.046,.0008);
    const beam=new THREE.MeshBasicMaterial({color:'#ff2847',transparent:true,opacity:.91,depthWrite:false});
    beam.userData.local=true;
    box(g,beam,0,.066,0,.0038,.0038,d-.034);
    for(const s of [-1,1])contact(g,l,.026,.21,.00036,s*(d/2-.011));
  }
  return {
    Ball:ball, Marble:marble, Cylinder:cylinder, Puck:puck, Domino:domino,
    Plank:plank, Crate:crate, Wheel:wheel, Cone:cone, Hoop:hoop, Beam:beam,
    Platform:platform, Wall:wall, Bumper:bumper, Post:post, Steps:steps, Wedge:wedge,
    Trampoline:trampoline, Conveyor:conveyor, Ice:patch, Sand:patch, Anchor:anchor, Gate:gate
  };
}
