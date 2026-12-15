import {componentLabel,ledLevel} from './circuit-art.js';
import {Vector3} from 'three';
import {bracketShape} from './corners.js';

// The component dimensions below are in local millimetres. Project through
// the same model matrix as CircuitArt so the existing hit tests still apply.
const pi=Math.PI, tau=pi*2;
const ink='#193148',gold='#ffbb27',blue='#235be6';
const metal=['#f8fcff','#b2c3ce','#e9f4ff','#7891a6'];
const stripe=['#171c21','#87441f','#df3431','#ee791f','#eed343','#139e5c','#1652b4','#7d48a2','#839696','#fffbed'];
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const valid=p=>p&&p.z>=-1&&p.z<=1&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const tidy=x=>String(+Number(x).toFixed(2));
function reading(p,fault,amps){
  const v=amps?p.current:p.voltage;
  if(fault||p.floating||!Number.isFinite(v))return '—';
  if(amps&&Math.abs(v)>=1e-10&&Math.abs(v)<.01)return Math.abs(v)<.00001?v.toExponential(1):v.toFixed(5);
  return (Math.abs(v)<1e-10?0:v).toFixed(amps&&Math.abs(v)<10?3:2);
}
function blend(g,colors){
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}
function shade(c,a,b,colors){
  if(typeof colors==='string')return colors;
  if(dist(a,b)<.001)return colors[0];
  return blend(c.createLinearGradient(a.x,a.y,b.x,b.y),colors);
}
function stroke(c,points,color,width){
  c.beginPath();
  for(const p of points)c.lineTo(p.x,p.y);
  c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function ellipse(c,p,rx,ry,color){
  c.beginPath();c.ellipse(p.x,p.y,rx,ry,0,0,tau);
  c.fillStyle=Array.isArray(color)?shade(c,{x:p.x-rx*.4,y:p.y-ry},{x:p.x+rx*.4,y:p.y+ry},color):color;
  c.fill();
}
function label(c,p,str,size,maxWidth,color,angle=0){
  if(size<5.5||maxWidth<7)return;
  c.save();c.translate(p.x,p.y);c.rotate(angle);
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
  c.font='700 '+size.toFixed(2)+'px Inter, Arial, sans-serif';
  c.fillText(str,0,0,maxWidth);c.restore();
}
function facePath(c,points,radius){
  c.beginPath();
  for(let i=0;i<points.length;i++){
    const p=points[i],a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];
    const r=Math.min(radius,dist(p,a)*.45,dist(p,b)*.45);
    const shift=q=>r/Math.max(.001,dist(p,q));
    c.lineTo(p.x+(a.x-p.x)*shift(a),p.y+(a.y-p.y)*shift(a));
    c.quadraticCurveTo(p.x,p.y,p.x+(b.x-p.x)*shift(b),p.y+(b.y-p.y)*shift(b));
  }
  c.closePath();
}
function hull(points){
  const half=order=>{
    const line=[];
    for(const p of order){
      while(line.length>1){
        const b=line[line.length-1],a=line[line.length-2];
        if((b.x-a.x)*(p.y-a.y)>(b.y-a.y)*(p.x-a.x))break;
        line.pop();
      }
      line.push(p);
    }
    line.pop();return line;
  };
  points.sort((a,b)=>a.x-b.x||a.y-b.y);
  return [...half(points),...half(points.reverse())];
}
function plate(d,x,z,w,h,y,top,r,finish,edge){
  const {c,at,s}=d;
  const points=height=>[at(x-w/2,z-h/2,height),at(x+w/2,z-h/2,height),
    at(x+w/2,z+h/2,height),at(x-w/2,z+h/2,height)];
  const face=points(top);
  if(edge&&top>y){
    facePath(c,hull(face.concat(points(y))),r*s);
    c.fillStyle=shade(c,face[0],face[2],edge);c.fill();
  }
  facePath(c,face,r*s);
  c.fillStyle=shade(c,face[0],face[2],finish);c.fill();
}
const bracketBase=bracketShape(null,true);
function foundation(d){
  const {c,s,at,model}=d;
  c.save();
  c.shadowBlur=clamp(10*s,2,30);
  c.shadowColor='#102f5575';c.shadowOffsetY=clamp(4*s,1,18);
  plate(d,2,4,270,150,0,1,12,'#19314854');
  c.restore();
  plate(d,0,0,270,150,0,13,9,['#41576d',ink],['#344c61','#0e2437']);
  plate(d,0,0,270,150,12,15,9,'#4cd2cb','#19b4ae');
  plate(d,0,0,270,150,15,25,9,'#f5fbff',['#acc1d1','#7996af']);
  plate(d,0,0,266,146,25,27,8,['#f8fbfe','#e2ecf6','#cbdde9']);
  for(const i of [-1,1])for(const j of [-1,1]){
    const a=at(119*i,59*j,27.2);
    ellipse(c,a,4.5*s,4*s,['#7d95a9','#adc0d0']);
    stroke(c,[{x:a.x-2*s,y:a.y+s},{x:a.x+2*s,y:a.y-s}],ink,Math.max(.5,1.5*s));
    if(model.userData.marker.visible){
      const {x,z,y,rx,rz}=bracketBase;
      const bracket=[[x-rx,z],[x,z],[x,z-rz]].map(([a,b])=>at(a*i*1000,b*j*1000,y*1000));
      stroke(c,bracket,'#ffffffef',clamp(s*9,4,10));
      stroke(c,bracket,blue,clamp(s*5,2.2,6));
    }
  }
}
function terminals(d){
  const {c,s,project,model,tilt}=d;
  model.userData.posts.forEach((post,index)=>{
    const p=project(post.top);
    if(!valid(p))return;
    const r=22*s;
    const disk=(height,ratio,color)=>{
      const q=project(post.point.clone().setY(height*model.scale.y));
      ellipse(c,q,r*ratio,r*ratio*tilt,color);
    };
    disk(.028,1.13,metal);
    disk(.034,1,index?'#101e32':'#981126');
    disk(.043,.98,index?['#435469','#1a2d42','#07152b']:['#ff6b77','#ee294e','#b71230']);
    disk(.046,.77,metal);
    disk(.049,.67,index?['#465873','#172638']:['#ff6274','#d91039']);
    const key=r*.36;
    stroke(c,[{x:p.x-key,y:p.y},{x:p.x+key,y:p.y}],'white',Math.max(.8,3.5*s));
    if(!index)stroke(c,[{x:p.x,y:p.y-key},{x:p.x,y:p.y+key}],'white',Math.max(.8,3.5*s));
    if(post.mark.visible){
      c.beginPath();c.arc(p.x,p.y,r*1.38,0,tau);
      c.strokeStyle='#fff';c.lineWidth=clamp(s*10,4,10);c.stroke();
      c.strokeStyle='#087dfd';c.lineWidth=clamp(s*6,2.5,6);c.stroke();
    }
  });
}
function meter(d,readouts){
  const {c,p,s,angle,flip,at,fault,tilt}=d;
  const amp=p.kind==='Ammeter';
  const shell=amp?['#ffc15b','#ff9e25','#ee781a']:['#509aff','#2976f2','#1056c9'];
  plate(d,0,0,154,134,27,51,10,shell,amp?['#de7412','#a13c0a']:['#185dc9','#042878']);
  const mid=at(0,0,56);
  const digits=reading(p,fault,amp)+(amp?' A':' V');
  const text=(center,turn)=>label(c,center,digits,Math.max(s*29,Math.min(10,s*36)),124*s,
    fault?'#ff8d98':amp?'#ffd487':'#86edff',turn);
  const raised=tilt<.58;
  if(!raised){
    plate(d,0,0,139,86,51,55,5,'#0f2031',amp?'#713c17':'#102e64');
    plate(d,0,0,131,77,55,56,4,['#20384b','#0a1e2c','#162e3f']);
    stroke(c,[at(-42,-56*flip,52),at(42,-56*flip,52)],amp?'#ffdf83':'#8fc8ff',Math.max(1,s*3));
    label(c,at(0,54*flip,52),amp?'AMMETER':'VOLTMETER',17*s,115*s,amp?'#5a310b':'white',angle);
    text(mid,angle);
  }else{
    // Lift the face-on display clear of the projected terminals in side views.
    const y=Math.min(mid.y,...d.model.userData.posts.map(post=>d.project(post.top).y));
    readouts.push({mid,x:mid.x,y:y-47*s,s,color:shell[1],text});
  }
}
function raisedReadouts(c,readouts){
  // Stack overlapping meters above the foreground reading in a side view.
  readouts.sort((a,b)=>b.y-a.y);
  for(let i=0;i<readouts.length;i++){
    const r=readouts[i];
    for(let j=0;j<i;j++){
      const other=readouts[j],span=other.s+r.s;
      if(Math.abs(r.x-other.x)<72*span&&Math.abs(r.y-other.y)<27*span)
        r.y=Math.min(r.y,other.y-27*span);
    }
    stroke(c,[r.mid,r],ink,11*r.s);
  }
  for(const r of readouts){
    const {x,y,s}=r;
    c.beginPath();c.roundRect(x-69*s,y-24*s,138*s,48*s,7*s);
    c.fillStyle=r.color;c.fill();
    c.beginPath();c.roundRect(x-65*s,y-20*s,130*s,40*s,5*s);
    c.fillStyle='#102333';c.fill();
    r.text(r,0);
  }
}
function battery(d){
  const {at,c,s,angle}=d;
  plate(d,0,0,157,97,27,70,9,['#475d70','#293b4c','#162536'],['#324456','#142132']);
  plate(d,-58,0,42,97,27,71,5,['#ffde7a','#ffb31b','#ffce45'],['#efa017','#b87411']);
  stroke(c,[at(-38,-46,71),at(-38,46,71)],'#fff3ad',s*1.8);
  if(d.tilt>.57){
    label(c,at(-58,0,72),'+',34*s,26*s,'#3b352d',angle);
    label(c,at(65,0,72),'−',24*s,16*s,'#d1e4f2',angle);
  }
  label(c,at(12,0,d.tilt>.57?72:55),tidy(d.p.value)+' V',29*s,82*s,'white');
}
function bands(value){
  const exp=Math.floor(Math.log10(Math.max(value,1)))-2;
  const n=String(Math.round(value/10**exp)).padStart(3,'0');
  return [stripe[+n[0]],stripe[+n[1]],stripe[+n[2]],exp<0?(exp===-1?'#dba22a':'#92a6bd'):stripe[exp],gold];
}
function resistor(d,rheostat){
  const {at,c,s,angle,p}=d;
  const a=at(-64,0,49),b=at(64,0,49),w=dist(a,b);
  const normal=q=>((q.y-a.y)*(b.x-a.x)-(q.x-a.x)*(b.y-a.y))/Math.max(.001,w);
  const h=Math.max(.01,Math.hypot(normal(at(0,22,49)),normal(at(0,0,71))));
  stroke(c,[at(-100,0,48),at(100,0,48)],'#597289',s*10);
  stroke(c,[at(-100,0,51),at(100,0,51)],'#cedee8',s*5);
  c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
  const gradient=colors=>blend(c.createLinearGradient(0,-h,0,h),colors);
  c.beginPath();c.roundRect(0,-h,w,2*h,h*.49);
  c.fillStyle=gradient(rheostat?['#693e24','#f4af64','#ac5624','#562d17']:['#ba8147','#ffe5ad','#ebc07c','#af7037']);
  c.fill();
  if(rheostat){
    for(let i=1;i<=21;i++)stroke(c,[{x:w*i/22-h*.07,y:-h*.94},{x:w*i/22+h*.07,y:h*.94}],'#80471c',2.8*s);
  }else{
    bands(p.value).forEach((color,i)=>{
      c.fillStyle=color;c.fillRect(w*[.17,.30,.43,.56,.79][i],-h,w*.071,h*2);
    });
    for(const x of [.034,.89]){
      c.beginPath();c.roundRect(w*x,-h*1.06,w*.082,2.12*h,h*.17);
      c.fillStyle=gradient(['#ca8c50','#ffe5b8','#edc87d','#9b562a']);c.fill();
    }
  }
  c.fillStyle=gradient(['#fff0','#ffffff49','#ffeebb00','#38150044']);
  c.fillRect(w*.05,-h,w*.9,2*h);c.restore();
  if(rheostat){
    for(const sign of [-1,1])plate(d,sign*72,0,11,60,28,79,3,'#53687a',ink);
    stroke(c,[at(-73,-23,79),at(73,-23,79)],'#8da5b6',7*s);
    stroke(c,[at(-73,-23,81),at(73,-23,81)],'#e8eff6',3*s);
    const x=118*((p.value-1)/499-.5);
    plate(d,x,0,18,68,76,86,3,ink,'#0e1d28');
    plate(d,x,0,27,36,86,94,4,['#ff5f72','#d1162d'],'#a00f21');
    stroke(c,[at(x,-11,95),at(x,11,95)],'white',4*s);
  }
  label(c,at(0,49,27),tidy(p.value)+' Ω',23*s,120*s,ink,angle);
}
// Project the cross-section of a horizontal cylinder independently of its
// length to preserve proportions when a device is stretched or turned.
function axialPart(d){
  const {at,c,s,p,angle}=d;
  const cap=p.kind==='Capacitor',coil=p.kind==='Inductor',fuse=p.kind==='Fuse';
  const y=cap?57:coil?55:50,r=cap?30:coil?27:22;
  const a=at(-60,0,y),b=at(60,0,y),w=dist(a,b);
  const normal=q=>((q.y-a.y)*(b.x-a.x)-(q.x-a.x)*(b.y-a.y))/Math.max(.001,w);
  const h=Math.max(.01,Math.hypot(normal(at(0,r,y)),normal(at(0,0,y+r))));
  c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
  function tube(start,end,radius,colors){
    c.beginPath();c.roundRect(start*w,-radius*h,(end-start)*w,2*h*radius,Math.min(.3*h,.06*w));
    c.fillStyle=blend(c.createLinearGradient(0,-radius*h,0,radius*h),colors);c.fill()
  }
  if(cap){
    tube(.06,.94,.94,metal);
    tube(.08,.92,1,['#174387','#5facfa','#2466d3','#0c4d9a','#09336b']);
    for(const x of [.15,.83])tube(x,x+.025,1,['#85c4f6','#bbdffb','#4283d8']);
    const penWidth=Math.max(.8,Math.min(w*.028,h*.19));
    for(const sign of [-1,1]){
      const x=w*(.5+sign*.06);
      stroke(c,[{x,y:-h*.53},{x,y:h*.53}],'white',penWidth);
      stroke(c,[{x,y:0},{x:w*(.5+sign*.22),y:0}],'white',penWidth)
    }
  }else if(coil){
    tube(0,1,.94,['#1e354b','#5b697e','#202f41','#132431']);
    for(let i=0;i<9;i++)tube(.065+i*.098,.153+i*.098,1,['#904215','#ffce7f','#ef7b34','#bf4e1d','#7d2a0d'])
  }else if(fuse){
    tube(.1,.9,.84,['#71a5b9','#fff','#bfe3f2','#8cbbcf']);
    const wire=(a,b)=>stroke(c,[{x:a*w,y:0},{x:b*w,y:0}],'#a04b26',5*s);
    if(p.tripped){wire(.25,.4);wire(.6,.75)}else wire(.25,.75);
    tube(0,.27,1,metal);tube(.73,1,1,metal)
  }else{
    tube(.06,.94,1,['#262c39','#5f6978','#293143','#1a1f2c','#080f1d']);
    tube(.73,.83,1,metal)
  }
  c.restore()
}
function labComponent(d){
  const {at,c,p,s,angle,fault}=d;
  const text=componentLabel(p);
  if(!text)return;
  for(const sign of [-1,1]){
    stroke(c,[at(sign*100,0,45),at(sign*25,0,45)],'#546e82',9*s);
    stroke(c,[at(sign*100,0,47),at(sign*25,0,47)],'#dae6ef',5*s)
  }
  const o={x:0,y:0};
  const ring=(y,r,color)=>roundShape(c,at,y,false,()=>ellipse(c,o,r,r,color));
  if(p.kind==='LED'){
    const brightness=ledLevel(p,fault);
    ring(40,40,'#5e1829');ring(50,38,['#fa5254','#bb1524','#80071c']);
    roundShape(c,at,74,true,()=>{
      const glass=blend(c.createRadialGradient(-8,-12,1,0,0,32),['#ffaba3','#f5373d','#b40e2d','#63031a']);
      ellipse(c,o,31,31,glass);
      if(brightness){
        c.save();c.globalAlpha=brightness;
        const aura=blend(c.createRadialGradient(0,0,0,0,0,74),['#fff4c0','#ff7c5c','#ff1b2c77','#ff030400']);
        ellipse(c,o,74,74,aura);c.restore()
      }
      ellipse(c,{x:-10,y:-14},5,7,'#ffffffaf')
    })
  }else if(p.kind==='Thermistor'){
    ring(36,38,'#134d60');
    ring(55,38,p.value<45?['#49c2c6','#15869b','#05485c']:['#dc9765','#be5439','#822c1b']);
    label(c,at(0,0,57),'NTC',20*s,54*s,'#fff',angle)
  }else if(p.kind==='LDR'){
    ring(41,41,'#905223');ring(53,41,'#be5d28');
    ring(55,36,['#ffffd4','#ffe1a6','#e9a443']);
    const trace=[];
    for(let i=-2;i<=2;i++){
      const z=i%2?18:-18;
      trace.push(at(i*11,z,57),at(i*11,-z,57))
    }
    stroke(c,trace,'#984424',5*s)
  }else axialPart(d);
  label(c,at(0,52,27),text,22*s,130*s,p.tripped?'#bc2730':ink,angle)
}

function toggle(d){
  const {c,s,p,at,angle}=d;
  for(const sign of [-1,1]){
    plate(d,sign*60,0,29,37,27,45,5,['#ffdd6a','#ef9f10'],'#956025');
    ellipse(c,at(sign*60,0,46),14*s,11*s,['#ffe19b','#c47b18']);
  }
  const arm=p.closed?0:.74;
  const along=u=>at(-60+u*Math.cos(arm),0,49+u*Math.sin(arm));
  const a=along(0),b=along(120);
  stroke(c,[a,b],'#aa6b1d',23*s);
  stroke(c,[a,b],gold,18*s);
  stroke(c,[along(7),along(116)],'#ffde83',6*s);
  stroke(c,[along(73),along(97)],'#162738',36*s);
  stroke(c,[along(73),along(97)],'#3e5565',25*s);
  ellipse(c,a,10*s,10*s,metal);
  ellipse(c,a,4*s,4*s,'#7f93ac');
  label(c,at(0,49,28),p.closed?'ON':'OFF',22*s,83*s,p.closed?'#007667':'#b82d3c',angle);
}
// Local circles and spheres can become ellipses after a nonuniform stretch.
// Project their radii to get the two principal axes on the screen.
function roundShape(c,at,y,sphere,paint){
  const origin=at(0,0,y),axes=[at(1,0,y),at(0,1,y)];
  if(sphere)axes.push(at(0,0,y+1));
  let xx=0,xy=0,yy=0;
  for(const p of axes){
    const x=p.x-origin.x,v=p.y-origin.y;
    xx+=x*x;xy+=x*v;yy+=v*v
  }
  const delta=Math.hypot(xx-yy,2*xy);
  const sx=Math.sqrt((xx+yy+delta)/2),sy=Math.sqrt(Math.max(0,(xx+yy-delta)/2));
  c.save();
  c.translate(origin.x,origin.y);
  c.rotate(.5*Math.atan2(2*xy,xx-yy));
  c.scale(sx,Math.max(sy,sx*.1));
  paint();c.restore()
}
function lamp(d){
  const {at,c,p}=d;
  const power=d.fault||p.floating?0:Math.max(0,p.power||0);
  const brightness=Math.min(1,Math.sqrt(power/1.6));
  const a={x:0,y:0};
  const ring=(y,r,color)=>roundShape(c,at,y,false,()=>ellipse(c,a,r,r,color));
  ring(31,52,ink);
  ring(42,46,['#fff','#efeee7','#c7c9c9']);
  for(let i=0;i<3;i++)ring(50+i*7,27,metal);
  roundShape(c,at,101,true,()=>bulb(c,a,47,brightness));
}
function bulb(c,a,r,brightness){
  if(brightness){
    const glow=blend(c.createRadialGradient(a.x,a.y,0,a.x,a.y,2.35*r),['#ffeb94','#ffbf33a0','#ffa50200']);
    c.save();c.globalAlpha=brightness;ellipse(c,a,2.35*r,2.35*r,glow);c.restore();
  }
  const glass=colors=>blend(c.createRadialGradient(a.x-r*.24,a.y-r*.34,r*.06,a.x,a.y,r),colors);
  ellipse(c,a,r,r,glass(['#fff','#eaf5ff','#bfd7e9','#839dac']));
  if(brightness){
    c.save();c.globalAlpha=Math.min(1,6*brightness);
    ellipse(c,a,r,r,glass(['#fff','#fff7bb','#ffe082','#f2ae29']));
    c.globalAlpha=Math.min(.94,brightness);
    ellipse(c,a,r*.88,r*.88,['#fffff4','#fffccc','#ffef81']);c.restore();
  }
  stroke(c,[-2,-1,0,1,2].map(i=>({x:a.x+i*r*.2,y:a.y+(i%2===0?.13:-.06)*r})),
    brightness>.1?'#fffbf2':'#698aa5',4);
  c.beginPath();c.arc(a.x,a.y,r*.75,3.58,4.48);c.strokeStyle='#ffffffd9';c.lineWidth=6;c.stroke();
}
function cable(c,lead,project,scale,hover){
  const points=lead.userData.samples.map(v=>project(v));
  const width=clamp(scale*10,1.25,60);
  // Skip portions behind the eye so a long lead cannot wrap across the image.
  let path=[];
  const finish=()=>{
    if(path.length<2)return;
    c.save();
    c.translate(1.5*scale,5*scale);
    stroke(c,path,'#112b4222',width*1.38);c.restore();
    if(hover)stroke(c,path,'#f9365b44',width+7);
    stroke(c,path,hover?'#a81335':'#183652ba',width+Math.min(1.4,width*.25));
    stroke(c,path,hover?'#f6274a':lead.userData.color,width*.9);
    c.save();c.translate(-.12*width,-.18*width);
    stroke(c,path,'#ffffff49',width*.2);c.restore();
  };
  for(const p of points){
    if(valid(p))path.push(p);
    else {finish();path=[]}
  }
  finish();
}

export function drawCircuit(ctx,view,project){
  const {camera,canvas,electrical}=view;
  const focal=canvas.clientHeight/(2000*Math.tan(camera.fov*pi/360));
  const scale=point=>focal/camera.position.distanceTo(point);
  const tilt=clamp(Math.sin(view.elevation),.55,1);
  const models=[],readouts=[];
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  for(const model of electrical.models.values()){
    if(!model.visible)continue;
    const at=(x,z,height)=>project(new Vector3(x/1000,height/1000,z/1000).applyMatrix4(model.matrix));
    const origin=at(0,0,30);
    if(!valid(origin))continue;
    const unit=scale(model.position);
    if(!Number.isFinite(unit)||unit<=0)continue;
    const s=unit*Math.min(model.scale.x,model.scale.z);
    const radius=240*unit*Math.max(model.scale.x,model.scale.y,model.scale.z);
    if(origin.x < -radius||origin.x>canvas.clientWidth+radius||origin.y < -radius||origin.y>canvas.clientHeight+radius)continue;
    const a=at(-50,0,30),b=at(50,0,30);
    const raw=Math.atan2(b.y-a.y,b.x-a.x);
    const flip=Math.abs(raw)>pi/2?-1:1;
    const angle=flip===1?raw:raw-Math.sign(raw)*pi;
    models.push({c:ctx,at,s,model,p:model.userData.part,tilt,flip,angle,
      project,depth:origin.z,fault:electrical.fault});
  }
  models.sort((a,b)=>b.depth-a.depth);
  for(const d of models)foundation(d);
  // The same routed splines power the hover hit test and the displayed leads.
  electrical.leads.forEach((lead,i)=>{
    if(!lead.visible)return;
    const sample=lead.userData.samples;
    cable(ctx,lead,project,scale(sample[Math.floor(sample.length/2)]),electrical.hoverIndex===i);
  });
  for(const d of models){
    switch(d.p.kind){
      case 'Voltmeter':case 'Ammeter':meter(d,readouts);break;
      case 'Battery':battery(d);break;
      case 'Resistor':resistor(d,false);break;
      case 'Rheostat':resistor(d,true);break;
      case 'Switch':toggle(d);break;
      case 'Lamp':lamp(d);break;
      default:labComponent(d);
    }
    terminals(d);
  }
  raisedReadouts(ctx,readouts);
  ctx.restore();
}
