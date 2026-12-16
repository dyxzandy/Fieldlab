import {loadedMass} from './liquid-load.js';
// Standalone SVGs. Keep all labels inside their drawing, including when the
// SVG is downloaded and opened in a viewer without the Fieldlab stylesheet.
import {Vec3} from 'cannon-es';
import {center,rotation,launch,DEG,moving} from './catalog.js';
import {rollingFactor} from './cart-traction.js';
import {names,solve,overlap} from './circuit.js';

const ink='#142942',muted='#536984',blue='#205ee5',red='#d53643',teal='#05836d',wire='#244773';
const esc=x=>String(x).replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[t]));
const txt=(x,y,t,size=16,color=ink,weight=500,anchor='start',more='')=>
  '<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'" '+more+'>'+esc(t)+'</text>';
const rect=(x,y,w,h,c,r=0,stroke='none')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'" stroke="'+stroke+'"/>';
const dot=(x,y,r,c,stroke='none',sw=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const line=(d,c=ink,w=3,more='')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="'+w+'" fill="none" '+more+'/>';
const tag=(x,y,t)=>txt(x,y,t,13,blue,700,'start','letter-spacing="1.6"');
const W=1120,H=660;
function sheet(name,title,sub,status,color=teal){
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="Inter, Arial, sans-serif" stroke-linejoin="round" stroke-linecap="round" role="img"><title>'+esc(title+' · '+name)+'</title>'+
    '<defs><pattern id="paper" width="21" height="21" patternUnits="userSpaceOnUse"><path d="M21 0H0V21" fill="none" stroke="#dbe6f2" stroke-width=".9"/></pattern></defs>'+
    rect(0,0,W,H,'#fff')+tag(32,32,'FIELDLAB    /    '+name)+txt(32,70,title,29,ink,700)+
    txt(1088,34,sub,15,muted,500,'end')+txt(1088,67,status,18,color,700,'end');
}
function graph(width){
  return rect(30,93,width,480,'#f9fbfe',14,'#cfdaea')+rect(30,93,width,480,'url(#paper)',14);
}
const chip=(x,y,s,c)=>dot(x,y,7,'white',c,2.3)+line('M'+(x-3)+' '+y+'h6'+(s?'m-3 -3v6':''),c,1.8);
const codes={Battery:'B',Switch:'S',Lamp:'LA',Ammeter:'A',Voltmeter:'V',Resistor:'R',Rheostat:'VR',
  Capacitor:'C',Inductor:'L',Diode:'D',LED:'LED',Fuse:'F',Thermistor:'RT',LDR:'LDR'};
function meter(p,fault){
  const a=p.kind==='Ammeter',v=a?p.current:p.voltage;
  if(fault||!Number.isFinite(v)||!a&&p.floating)return '—';
  return v.toFixed(!a?2:Math.abs(v)>0&&Math.abs(v)<.01?5:3)+(a?' A':' V');
}
function symbol(p,fault){
  let icon='',v='',tint=ink;
  const span=a=>line('M-60 0H-'+a+'M'+a+' 0H60');
  if(p.kind==='Battery'){
    icon=span(8)+line('M-8 -20V20',ink,3)+line('M8 -10V10',ink,6);v=p.value+' V';
  }else if(p.kind==='Switch'){
    icon=span(25)+line('M-25 0L25 '+(p.closed?0:-22))+dot(-25,0,4,'white',ink,2.8)+dot(25,0,4,'white',ink,2.8);
    v=p.closed?'Closed':'Open';tint=p.closed?teal:muted;
  }else if(p.kind==='Resistor'||p.kind==='Rheostat'){
    icon=span(33)+line('M-33 0l6 -11 11 22 11 -22 11 22 11 -22 11 22 5 -11');
    if(p.kind==='Rheostat')icon+=line('M-23 20L23 -20m-11 2 11 -2 -3 11',blue,2.8);
    v=p.value+' Ω';
  }else if(p.kind==='Capacitor'){
    icon=span(6)+line('M-6 -19V19M6 -19V19');
    v=p.value+' µF';
  }else if(p.kind==='Inductor'){
    icon=span(32)+line('M-32 0a8 11 0 0 1 16 0a8 11 0 0 1 16 0a8 11 0 0 1 16 0a8 11 0 0 1 16 0');
    v=p.value+' mH';
  }else if(p.kind==='Diode'||p.kind==='LED'){
    const led=p.kind==='LED',lit=led&&!fault&&p.current>1e-8;
    tint=lit?red:ink;
    icon=span(13)+'<path d="M-13 -15L13 0L-13 15Z" fill="'+tint+'"/>'+line('M13 -15V15');
    if(led)icon+=line('M19 -5l12 -12m-7 0h7v7M30 -5l12 -12m-7 0h7v7',tint,2.3);
    v=led?'2 V':'0.7 V';
  }else if(p.kind==='Fuse'){
    tint=p.tripped?red:ink;
    icon=span(25)+line('M-25 -10H25V10H-25Z',tint,2.6)+
      line(p.tripped?'M-25 0H-12M12 0H25':'M-25 0H25',tint,2.6);
    v=p.tripped?'Open':p.value+' mA';
  }else if(p.kind==='Thermistor'||p.kind==='LDR'){
    const ldr=p.kind==='LDR',r=ldr?24:33;
    icon=span(r)+(ldr?dot(0,0,24,'white',ink,2.4)+line('M-24 0H-17M17 0H24',ink,2.6):'')+
      line(ldr?'M-17 -8H17V8H-17Z':'M-33 -10H33V10H-33Z',ink,2.6);
    icon+=ldr?line('M-47 -21l13 13m0 -6v6h-6M-38 -24l12 12m0 -6v6h-6',blue,2.3):
      line('M-31 18H-19L23 -18',blue,2.7);
    v=p.value+(ldr?' lx':' °C');
  }else if(p.kind==='Lamp'){
    const lit=!fault&&p.power>.00001;
    icon=span(20)+dot(0,0,20,lit?'#ffe5a5':'white',ink,3)+line('M-14 -14L14 14M-14 14L14 -14',ink,2.6);
    v=p.value+' Ω';
  }else{
    tint=p.kind==='Voltmeter'?blue:'#a35406';
    icon=span(21)+dot(0,0,21,p.kind==='Voltmeter'?'#e9f1ff':'#fff2d8',tint,3);
    v=meter(p,fault);
  }
  const id=codes[p.kind]+p.id,vertical=p.yaw%180!==0;
  const meterText=p.kind==='Ammeter'||p.kind==='Voltmeter';
  let out='<title>'+esc(p.kind+' '+p.id+' · '+v)+'</title><g transform="rotate('+Number(p.yaw)+')">'+icon+'</g>';
  const px=Math.round(60*Math.cos(p.yaw*DEG)),py=Math.round(60*Math.sin(p.yaw*DEG));
  out+=chip(-px,-py,true,red)+chip(px,py,false,ink);
  if(meterText)out+=txt(0,7,codes[p.kind],21,tint,700,'middle');
  const caption=txt(0,p.kind==='LDR'?-28:-26,id,15,muted,700,'middle')+txt(0,p.kind==='LDR'?41:38,v,17,tint,700,'middle');
  if(vertical&&p.kind==='Battery'){
    out+=txt(-11,-30,id,15,muted,700,'end')+txt(-9,43,v,16,tint,700,'end');
  } else out+=vertical?'<g transform="rotate(-90)">'+caption+'</g>':caption;
  return out;
}

// Route on a centimetre grid. Each symbol reserves a keep-out area. Wires
// in different nets may cross perpendicularly, never share a segment.
const cols=169,rows=95,N=cols*rows,dx=[1,cols,-1,-cols];
const X=i=>i%cols,Y=i=>Math.floor(i/cols);
function route(from,to,net,blocked,owner,mask){
  const parent=new Int32Array(N*4),cost=new Float64Array(N*4).fill(Infinity);
  const queue=[];
  function push(entry){
    let i=queue.length;
    while(i>0){
      const j=(i-1)>>1;
      if(queue[j][0]<=entry[0])break;
      queue[i]=queue[j];i=j;
    }
    queue[i]=entry;
  }
  function pop(){
    const top=queue[0],last=queue.pop();
    if(queue.length){
      let i=0;
      while(i*2+1<queue.length){
        let j=i*2+1;
        if(j+1<queue.length&&queue[j+1][0]<queue[j][0])j++;
        if(queue[j][0]>=last[0])break;
        queue[i]=queue[j];i=j;
      }
      queue[i]=last;
    }
    return top;
  }
  for(let i=0;i<4;i++){
    const s=4*from+i;cost[s]=0;parent[s]=-1;push([0,s,0]);
  }
  while(queue.length){
    const [,key,d]=pop(),here=key>>2,dir=key%4;
    if(cost[key]!==d)continue;
    if(here===to){
      const path=[];
      for(let k=key;k!==-1;k=parent[k])path.push(k>>2);
      return path.reverse();
    }
    for(let k=0;k<4;k++){
      if(k!==dir&&owner[here]&&owner[here]!==net)continue;
      const t=here+dx[k],next=t*4+k;
      if(X(t)<1||X(t)>=cols-1||Y(t)<1||Y(t)>=rows-1||blocked[t]&&t!==to)continue;
      const crossing=owner[t]&&owner[t]!==net;
      if(crossing&&mask[t]!==((k%2)?5:10))continue;
      const score=d+1+(k===dir?0:7)+(crossing?28:0);
      if(score>=cost[next])continue;
      parent[next]=key;cost[next]=score;
      push([score+Math.abs(X(t)-X(to))+Math.abs(Y(t)-Y(to)),next,score]);
    }
  }
  return null;
}
function sheetLayout(parts){
  if(!parts.length)return [];
  // Map an arbitrarily large scene onto the routing grid. Snap only the
  // symbols to cardinal axes. Pin identities and design poses never change.
  const project=(axis,radius)=>{
    const values=parts.map(p=>p[axis]);
    const min=Math.min(...values),max=Math.max(...values),mid=(min+max)/2;
    const scale=Math.min(1,2*radius/Math.max(.01,max-min));
    return v=>(v-mid)*scale;
  };
  const x=project('x',.71), z=project('z',.34);
  const layout=parts.map(p=>({...p,x:x(p.x),z:z(p.z),yaw:Math.round(p.yaw/90)*90%360}));
  if(!layout.some((p,i)=>layout.slice(i+1).some(q=>overlap(p,q))))return layout;
  // If compressing space brought terminals together, reflow in reading
  // order with a spare routing channel between neighbouring symbols.
  const nx=Math.min(7,Math.ceil(Math.sqrt(parts.length*1.5))),ny=Math.ceil(parts.length/nx);
  layout.sort((a,b)=>b.z-a.z||a.x-b.x);
  const result=[];
  for(let row=0;row<ny;row++){
    const group=layout.slice(row*nx,(row+1)*nx).sort((a,b)=>a.x-b.x);
    group.forEach((p,i)=>result.push({...p,yaw:p.yaw===180?180:0,
      x:1.60*((i+.5)/nx-.5),z:.9*(.5-(row+.5)/ny)}));
  }
  return result;
}
function drawing(c){
  const blocked=new Uint8Array(N),owner=new Int32Array(N),mask=new Uint8Array(N);
  const posts=new Map(),nodes=[],nets=new Map();
  const layout=sheetLayout(c.parts);
  for(const p of layout){
    const x=84+Math.round(100*p.x),y=47-Math.round(100*p.z),rot=((p.yaw/90)%4+4)%4;
    const i=x+cols*y,hx=rot%2?6:9,hy=rot%2?9:6;
    for(let u=-hx;u<=hx;u++)for(let v=-hy;v<=hy;v++)blocked[i+u+v*cols]=1;
    for(let pin=0;pin<2;pin++){
      const key=p.id*2+pin,cell=i+dx[rot]*(pin?10:-10);
      posts.set(key,cell);nets.set(key,key);blocked[cell]=1;
    }
    nodes.push({p,x,y,hx,hy});
  }
  const root=t=>{while(nets.get(t)!==t)t=nets.get(t);return t;};
  const leads=[];
  for(const {a,b} of c.wires){
    if(!posts.has(a)||!posts.has(b)||a===b)continue;
    nets.set(root(a),root(b));
    const u=posts.get(a),v=posts.get(b);
    leads.push({a,b,u,v,d:Math.abs(X(u)-X(v))+Math.abs(Y(u)-Y(v))});
  }
  let out='',symbols='',unrouted=[];
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  function include(x,y){
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  for(const {a,b,u,v} of leads.sort((a,b)=>a.d-b.d)){
    const n=root(a),path=route(u,v,n,blocked,owner,mask);
    if(!path){unrouted.push([a,b]);continue;}
    let d='';
    path.forEach((cell,k)=>{
      const prev=path[k-1],next=path[k+1];
      if(k)mask[cell]|=1<<dx.indexOf(prev-cell);
      if(next)mask[cell]|=1<<dx.indexOf(next-cell);
      owner[cell]=owner[cell]&&owner[cell]!==n?-1:n;
      if(!k||!next||next+prev!==2*cell){
        d+=(k?'L':'M')+X(cell)*6+' '+Y(cell)*6;
        include(X(cell),Y(cell));
      }
    });
    out+='<g data-lead="'+a+'-'+b+'">'+line(d,'white',9)+line(d,wire,3.3)+'</g>';
  }
  for(let i=0;i<N;i++)if(owner[i]>0&&[7,11,13,14,15].includes(mask[i]))out+=dot(X(i)*6,Y(i)*6,5,wire);
  for(const {p,x,y,hx,hy} of nodes){
    include(x-hx-2,y-hy-2);include(x+hx+2,y+hy+2);
    symbols+='<g transform="translate('+x*6+' '+y*6+')" data-device="'+Number(p.id)+'">'+symbol(p,c.fault)+'</g>';
  }
  // If all physical routing channels in a dense custom layout are occupied,
  // use matching net labels at the two terminals instead of obscuring a part.
  const aliases=new Map();
  for(const [a,b] of unrouted){
    const n=root(a);if(!aliases.has(n))aliases.set(n,'N'+(aliases.size+1));
    for(const key of [a,b]){
      const i=posts.get(key),x=X(i)*6,y=Y(i)*6;
      symbols+=rect(x-13,y-24,26,15,'#e5edff',4)+txt(x,y-13,aliases.get(n),11,blue,700,'middle');
    }
  }
  if(!nodes.length)return {content:txt(560,331,'Add a component to start your schematic.',22,muted,500,'middle')};
  const scale=Math.min(1.42,990/(6*(maxX-minX)),410/(6*(maxY-minY)));
  return {content:'<g transform="translate(560 333) scale('+scale+') translate('+(-3*(maxX+minX))+' '+(-3*(maxY+minY))+')">'+out+symbols+'</g>',alias:aliases.size};
}
export function schematic(input){
  const c={...input,parts:input.parts.map(p=>({...p}))};solve(c);
  const {content,alias}=drawing(c);
  const heading=c.lesson===4&&c.parts.length?'Custom circuit':names[c.lesson]||'DC circuit';
  const supply=c.parts.filter(p=>p.kind==='Battery');
  const sub=c.parts.length+' components   ·   '+c.wires.length+' wires';
  let svg=sheet('DC SCHEMATIC',heading,sub,c.status,c.fault?red:teal)+graph(1060)+content;
  svg+=chip(40,604,true,red)+txt(56,610,'Red terminal',15)+chip(183,604,false,ink)+txt(199,610,'Black terminal',15);
  svg+=line('M345 605h28M359 592v25',wire,2.6)+dot(359,605,4.5,wire)+txt(383,610,'Junction',15);
  svg+=line('M501 605h28M515 591v8M515 611v8',wire,2.6)+txt(541,610,'No connection',15);
  if(supply.length===1&&!c.fault){
    const b=supply[0];
    const value=x=>x.toFixed(Math.abs(x)>0&&Math.abs(x)<.01?5:3);
    svg+=txt(1086,610,'Supply   '+value(b.current)+' A    ·    '+value(b.power)+' W',16,ink,700,'end');
  }
  return svg+txt(32,640,alias?'Matching N labels also connect.':'Terminal signs show meter polarity. Lines that cross without a dot are separate wires.',15,muted)+'</svg>';
}

const vec=(x=0,y=0,z=0)=>new Vec3(x,y,z);
const size=(p,name)=>p[name]*p.scale/2;
const id=p=>p.kind+' '+String(p.id).padStart(2,'0');
const velocity=(p,editing)=>!moving(p)||p.locked?vec():editing?launch(p):vec(p.vx,p.vy,p.vz);
const rounded=x=>Math.abs(x)<1e-10?'0':Math.abs(x)<.001?x.toExponential(2):Number(x.toPrecision(3)).toString();
function contactPlane(parts,p,settings){
  // Infer a single support geometrically. The saved support ID may be
  // stale during a trial, especially after a cart clears the ramp.
  const c=center(p),q=rotation(p),surfaces=['Ramp','Platform','Conveyor','Ice','Sand','Mat','Trampoline'];
  const candidates=parts.filter(s=>surfaces.includes(s.kind));
  candidates.push({kind:settings.rails?'Table':'Floor',x:0,y:0,z:0,yaw:0,pitch:0,roll:0,
    length:settings.rails?1.6:Infinity,width:settings.rails?.86:Infinity,height:0,scale:1,mu:settings.friction});
  for(const s of candidates){
    const face=rotation(s),angle=s.kind==='Ramp'?s.angle*DEG:0;
    const n=face.vmult(vec(Math.sin(angle),Math.cos(angle),0));
    if(n.y<.15)continue;
    const o=face.conjugate().vmult(c.vsub(vec(s.x,s.y,s.z)));
    if(Math.abs(o.x)>size(s,'length')+.003||Math.abs(o.z)>size(s,'width')+.003)continue;
    const local=q.conjugate().vmult(n);
    let r=Math.abs(local.x)*size(p,'length')+Math.abs(local.z)*size(p,'width')+Math.abs(local.y)*size(p,'height');
    if(['Ball','Marble'].includes(p.kind))r=size(p,'height');
    if(['Wheel','Hoop'].includes(p.kind))r=Math.hypot(local.x,local.y)*size(p,'height')+Math.abs(local.z)*size(p,'width');
    if(['Puck','Mass','Cylinder'].includes(p.kind))r=Math.hypot(local.x,local.z)*size(p,'length')+Math.abs(local.y)*size(p,'height');
    const gap=o.x*Math.sin(angle)+(o.y-size(s,'height')*(angle?1:2))*Math.cos(angle)-r;
    if(Math.abs(gap)>.003)continue;
    const belt=s.kind==='Conveyor'?face.vmult(vec(s.speed)):vec();
    const tyres=p.kind==='Cart'&&local.y>.99;
    return {s,n,r,belt,tyres,mu:s.mu*(p.kind==='Puck'?.25:1)};
  }
}
function forces(parts,p,g,editing){
  const mass=loadedMass(p),q=rotation(p),v=velocity(p,editing),items=[];
  let total=vec();
  function add(code,label,c,d,estimate=false,always=false){
    if(!always&&d.length()<1e-6)return;
    items.push({code,label,c,d,estimate});total=total.vadd(d);
  }
  add('W','Weight',blue,vec(g.gravityX||0,-g.gravity,g.gravityZ||0).scale(mass*p.gravityScale),false,true);
  const applied=q.vmult(vec(p.force,0,p.sideForce));applied.y+=p.upForce;
  add('F','Applied','#c25207',applied);
  if(p.waterForce)add('H','Water force','#007a9b',p.waterForce,true);
  if(p.fieldForce)add('B',p.kind.startsWith('Charge')?'Electric force':'Magnetic force','#7439b0',p.fieldForce,true);
  add('D','Air drag','#527080',v.scale(-p.drag*mass),true);
  const links=parts.filter(t=>t.a===p.id||t.b===p.id),joints=links.filter(t=>t.kind!=='Spring');
  let spring=vec();
  const other=t=>parts.find(a=>a.id===(t.a===p.id?t.b:t.a));
  for(const t of links.filter(t=>t.kind==='Spring')){
    const b=other(t);if(!b)continue;
    const axis=center(b).vsub(center(p)),length=axis.normalize();
    const rate=velocity(b,editing).vsub(v).dot(axis);
    spring=spring.vadd(axis.scale(t.stiffness*(length-t.length)+t.damping*rate));
  }
  add('S','Spring force','#7853c6',spring,true);
  const contact=contactPlane(parts,p,g),locked=p.locked||(p.locks&7);
  let note='No supporting plane detected. Collision impulses are excluded.',base='Free motion',normal=null;
  if(locked||joints.length){
    note='Constraint reactions and impacts are excluded. Only independently known forces are shown.';
    base=locked?'Motion constrained':'Joint attached';
    if(!locked&&!contact&&joints.length===1&&['Rope','Rod'].includes(joints[0].kind)){
      const t=joints[0],b=other(t);
      if(b&&(b.locked||!moving(b))){
        const axis=center(b).vsub(center(p)),length=axis.normalize();
        if(length>.001&&Math.abs(length-t.length)<.006){
          const value=mass*(v.lengthSquared()-v.dot(axis)**2)/length-total.dot(axis);
          add('T',t.kind==='Rope'?'Tension':'Rod reaction','#037b94',axis.scale(t.kind==='Rope'?Math.max(0,value):value),true);
          note='The joint estimate assumes a taut link with a fixed pivot. Collision impulses are excluded.';
          base=id(t);
        }
      }
    }
  }else if(contact){
    const {s,n,r,belt,mu}=contact;
    base=(s.id?id(s):s.kind)+'   ·   μ = '+rounded(mu);
    const tangent=f=>f.vsub(n.scale(f.dot(n)));
    const N=Math.max(0,-total.dot(n));
    if(Math.abs(v.dot(n))<.07&&N>0){
      normal=n;
      add('N','Normal',teal,n.scale(N),true);
      const spin=editing?q.vmult(vec(p.spinX,p.spinY,p.spinZ).scale(DEG)):vec(p.wx,p.wy,p.wz);
      const slip=tangent(v.vsub(belt).vadd(spin.cross(n.scale(-r))));
      if(contact.tyres){
        const forward=n.cross(q.vmult(vec(0,0,1))).unit(),side=forward.cross(n);
        function oppose(axis,cap){
          const speed=slip.dot(axis);
          return Math.abs(speed)<.006?-Math.max(-cap,Math.min(cap,total.dot(axis))):-Math.sign(speed)*cap
        }
        const roll=oppose(forward,rollingFactor*mu*N);
        const scrub=oppose(side,Math.sqrt(Math.max(0,(mu*N)**2-roll**2)));
        add('f','Friction','#be3674',forward.scale(roll).vadd(side.scale(scrub)),true,true);
        note='Estimated tyre forces. Rolling resistance is limited to '+rounded(100*rollingFactor)+'% of μN. Sideways grip uses the remaining friction budget.';
      }else{
        const atRest=slip.length()<.006;
        const oppose=atRest?tangent(total):slip;
        const ratio=({Ball:2/7,Marble:2/7,Wheel:1/3,Hoop:9/19})[p.kind]??1;
        const mag=atRest?Math.min(oppose.length()*ratio,mu*N):mu*N;
        add('f','Friction','#be3674',oppose.unit().scale(-mag),true,true);
        note='Single-plane estimate with no normal acceleration. Friction is capped at μN. Impacts and other contacts are excluded.';
      }
    }else note='The body is separating or moving into a surface. Collision forces are excluded.';
  }
  return {items,base,note,normal,mass};
}

export function freeBody(parts,selected,settings,plane='XY',editing=true){
  const p=selected?.mount?parts.find(b=>b.id===selected.mount):selected;
  if(!['XY','ZY','XZ'].includes(plane))plane='XY';
  if(!moving(p))return sheet('MECHANICS','Free-body diagram',plane+' projection','Select a body')+graph(1060)+
    txt(560,335,'Choose a moving body to see its forces.',22,muted,500,'middle')+'</svg>';
  const {items,base,note,normal,mass}=forces(parts,p,settings,editing);
  const [ax,ay]=plane.toLowerCase().split('');
  let svg=sheet('FREE-BODY DIAGRAM',id(p)+(p.payload?' + payload':''),editing?'Initial conditions':'Trial snapshot',plane+' projection   ·   '+rounded(mass)+' kg',blue);
  svg+=graph(584)+txt(54,122,base,16,muted,600);
  const x=322,y=338;
  svg+=line('M64 338H580M322 137V537','#a8bdd4',1.6,'stroke-dasharray="7 6"')+
    line('M570 332l10 6-10 6M316 147l6-10 6 10','#7891af',2)+
    txt(580,323,'+'+plane[0],16,muted,700,'end')+txt(338,150,'+'+plane[1],16,muted,700);
  if(normal&&Math.hypot(normal[ax],normal[ay])>.995){
    const angle=Math.atan2(normal[ax],normal[ay])/DEG;
    let marks='';
    for(let k=-104;k<105;k+=13)marks+='M'+k+' 21l-7 8';
    svg+='<g transform="translate(322 338) rotate('+angle+')">'+line('M-116 21H116','#8ba6c1',2.2)+line(marks,'#aec2d6',1.6)+'</g>';
  }
  svg+=tag(650,121,'FORCE')+txt(861,121,plane[0]+'  (N)',14,muted,700,'end')+txt(950,121,plane[1]+'  (N)',14,muted,700,'end')+txt(1082,121,'Size  (N)',14,muted,700,'end')+line('M649 139H1085','#cbd9e9',1.4);
  const labels=[],arrows=[];
  const largest=Math.max(1e-6,...items.map(({d})=>Math.hypot(d[ax],d[ay])));
  for(const [i,{code,label,c,d,estimate}] of items.entries()){
    const row=173+i*Math.min(52,255/Math.max(1,items.length-1));
    svg+=dot(664,row-5,14,c)+txt(664,row,code,15,'white',700,'middle')+txt(690,row,label,16,ink,600)+
      txt(861,row,rounded(d[ax]),16,muted,500,'end')+txt(950,row,rounded(d[ay]),16,muted,500,'end')+
      txt(1082,row,(estimate?'≈ ':'')+rounded(d.length()),17,ink,700,'end')+line('M649 '+(row+21)+'H1085','#dee6ef',1);
    const projected=Math.hypot(d[ax],d[ay]);
    if(projected<1e-6)continue;
    const a=d[ax]/projected,b=-d[ay]/projected;
    const parallel=arrows.filter(v=>v.a*a+v.b*b>.99).length;
    const len=Math.max(36,144*projected/largest),offset=parallel?Math.ceil(parallel/2)*13*(parallel%2===1?1:-1):0;
    const angle=Math.atan2(b,a)/DEG;
    arrows.push({a,b});
    svg+='<g data-force="'+code+'" data-length="'+len+'" transform="translate('+x+' '+y+') rotate('+angle+') translate(0 '+offset+')">'+line('M0 0H'+(len-12),c,4.8)+
      '<path d="M'+len+' 0l-17 -8 4 8 -4 8Z" fill="'+c+'"/></g>';
    let lx=x+170*a-offset*b,ly=y+170*b+offset*a;
    for(let k=0;k<8&&labels.some(l=>Math.hypot(l.x-lx,l.y-ly)<36);k++){
      const off=38*Math.ceil((k+1)/2)*(k%2===0?1:-1);
      lx=x+170*a-off*b;ly=y+170*b+off*a;
    }
    const tx=x+len*a-offset*b,ty=y+len*b+offset*a;
    if(Math.hypot(lx-tx,ly-ty)>38)svg+=line('M'+tx+' '+ty+'L'+lx+' '+ly,c,1.3,'stroke-dasharray="2 5" opacity=".55"');
    labels.push({x:lx,y:ly,code,c});
  }
  svg+=dot(x,y,12,ink,'white',4);
  for(const l of labels)svg+=dot(l.x,l.y,16,l.c,'white',2)+txt(l.x,l.y+5,l.code,16,'white',700,'middle');
  svg+=txt(650,476,'Reading the vectors',18,ink,700)+txt(650,503,'Arrow length scales with the projected force.',16,muted)+
    txt(650,526,'Small arrows use 25% of the longest for visibility.',16,muted)+
    txt(650,549,'Size includes all axes. Zero projections are hidden.',16,muted);
  return svg+txt(32,605,'≈   Estimated from the selected body’s state and the stated model.',16,ink,600)+txt(32,635,note,16,muted)+'</svg>';
}
