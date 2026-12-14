// Steady-state DC. Leads share a node, meters are ideal and lamps are
// modelled at constant resistance. Positive battery current is delivered.
import {DEG, WORLD_LIMIT} from './catalog.js';
export const MAX_COMPONENTS=40, MAX_WIRES=240;
import {circuits} from './lessons.js';
export const names=circuits.map(entry=>entry[0]);
export const title=p=>p.kind+' '+String(p.id).padStart(2,'0');
const defaults={Battery:6,Resistor:100,Rheostat:50,Lamp:60,Switch:0,Ammeter:0,Voltmeter:0};
const load=p=>['Resistor','Rheostat','Lamp'].includes(p.kind);
export const standardSize=Object.freeze({scaleX:1,scaleY:1,scaleZ:1});
function device(id,kind,x=0,z=0,yaw=0){
  return {id,kind,x,z,yaw,...standardSize,value:defaults[kind],closed:false,
    voltage:0,current:0,power:0,floating:false};
}

export function preset(i){
  const c={lesson:i,parts:[],wires:[],fault:false,status:''};
  if(i>=0&&i<4){
    const pair=i===1||i===3, parallel=i===2, dimmer=i===3;
    const pos=pair ? .012 : .045,base=parallel ? -.205 : -.115;
    c.parts.push(device(1,'Battery',-.545,base,90),
      device(2,dimmer?'Rheostat':'Resistor',pos,.245),
      device(3,'Ammeter',.50,base-.108,180),
      device(4,'Voltmeter',dimmer ? .35 : pos,parallel ? -.166 : .015),
      device(5,'Switch',-.315,.245));
    c.parts[4].closed=true;
    if(i!==0){
      const extra=device(6,dimmer?'Lamp':'Resistor',parallel ? pos : .35,parallel ? .04 : .245);
      if(!dimmer)extra.value=200;
      c.parts.push(extra);
    }
    // Terminal keys are 2 * ID for the red post and 2 * ID + 1 for black.
    const join=(a,b)=>c.wires.push({a,b});
    join(2,10);join(11,4);
    if(pair)join(5,12);
    if(parallel){join(4,12);join(5,13);}
    join(i===0?5:13,6);join(7,3);
    const measured=dimmer||parallel?12:4;
    join(measured,8);join(measured+1,9);
  }
  solve(c);
  return c;
}

// Each device starts at 27 x 15 cm. Its local X axis points along
// (cos yaw, -sin yaw) on the circuit plane.
export const halfX=p=>.135*(p.scaleX??1),halfZ=p=>.075*(p.scaleZ??1);
export function span(p,yaw=p.yaw){
  const c=Math.abs(Math.cos(yaw*DEG)),s=Math.abs(Math.sin(yaw*DEG));
  const x=halfX(p),z=halfZ(p);
  return [x*c+z*s,x*s+z*c];
}
export function overlap(a,b,gap=0){
  // A separation on either axis of either device is sufficient.
  const dx=b.x-a.x,dz=b.z-a.z;
  for(const p of [a,b]){
    const q=p===a?b:a;
    const [hx,hz]=span(q,q.yaw-p.yaw);
    const c=Math.cos(p.yaw*DEG),s=Math.sin(p.yaw*DEG);
    if(Math.abs(dx*c-dz*s)>=halfX(p)+hx+gap-1e-6 ||
       Math.abs(dx*s+dz*c)>=halfZ(p)+hz+gap-1e-6)return false;
  }
  return true;
}
// Search around the visible point, even after panning away from the origin.
function place(c,p,gap){
  const [hx,hz]=span(p), cx=p.x,cz=p.z;
  const xs=[cx],zs=[cz],blocked=[];
  for(const q of c.parts){
    const [w,d]=span(q),dx=w+hx+gap,dz=d+hz+gap;
    xs.push(q.x-dx,q.x+dx);zs.push(q.z-dz,q.z+dz);
    blocked.push({x:q.x,z:q.z,dx,dz});
  }
  let best=Infinity;
  for(const x of xs)for(const z of zs){
    const score=(x-cx)**2+(z-cz)**2;
    if(Math.abs(x)>WORLD_LIMIT||Math.abs(z)>WORLD_LIMIT||score>=best)continue;
    if(blocked.some(q=>Math.abs(x-q.x)<q.dx-1e-6&&Math.abs(z-q.z)<q.dz-1e-6))continue;
    best=score;p.x=x;p.z=z;
  }
  return best<Infinity;
}

// Preview each slider step from the same starting position. When a device
// outgrows a gap move just that one, keeping the rest of the circuit still.
export function sizedPose(c,id,patch){
  const p=c.parts.find(q=>q.id===id);
  if(!p)return null;
  const size={};
  for(const key of Object.keys(standardSize)){
    const factor=patch[key]??p[key]??1;
    if(!Number.isFinite(factor)||factor<.5||factor>2.5)return null;
    size[key]=factor;
  }
  const candidate={...p,...size},parts=c.parts.filter(q=>q!==p);
  if(parts.some(q=>overlap(candidate,q))&&!place({parts},candidate,.008))return null;
  return {...size,x:candidate.x,z:candidate.z};
}

// A corner drag is measured from the original device, never the last preview.
// Unlike a slider it keeps the opposite corner pinned, even at a size limit.
export function cornerPose(c,id,{length,width,x,z}){
  const p=c.parts.find(part=>part.id===id);
  if(!p||![length,width,x,z].every(Number.isFinite))return null;
  const cos=Math.cos(p.yaw*DEG),sin=Math.sin(p.yaw*DEG);
  const dx=x-p.x,dz=z-p.z;
  const startX=p.scaleX??1,startZ=p.scaleZ??1;
  const clamp=v=>Math.max(.5,Math.min(2.5,v));
  const endX=clamp(length/.27),endZ=clamp(width/.15);
  // Infer the dragged sides from the proposed local center displacement.
  const sideX=Math.sign(dx*cos-dz*sin)*Math.sign(length-.27*startX);
  const sideZ=Math.sign(dx*sin+dz*cos)*Math.sign(width-.15*startZ);
  function pose(scaleX,scaleZ){
    const u=sideX*.135*(scaleX-startX),v=sideZ*.075*(scaleZ-startZ);
    return {scaleX,scaleZ,x:p.x+u*cos+v*sin,z:p.z-u*sin+v*cos,yaw:p.yaw}
  }
  const free=q=>Math.abs(q.x)<=WORLD_LIMIT&&Math.abs(q.z)<=WORLD_LIMIT&&
    !c.parts.some(other=>other!==p&&overlap(q,other,1e-6));
  // Shrinking first leaves room for an expanding perpendicular edge.
  const target=pose(endX,endZ);
  if(free(target))return target;
  const smaller=pose(Math.min(startX,endX),Math.min(startZ,endZ));
  const base=free(smaller)?smaller:pose(startX,startZ);
  if(!free(base))return null;
  function extend(from,sx,sz){
    const full=pose(sx,sz);
    if(free(full))return full;
    let best=from,lo=0,hi=1;
    for(let i=0;i<20;i++){
      const t=(lo+hi)/2;
      const q=pose(from.scaleX+(sx-from.scaleX)*t,from.scaleZ+(sz-from.scaleZ)*t);
      if(free(q)){lo=t;best=q}else hi=t
    }
    return best
  }
  // At contact, let the free edge continue along the neighbouring device.
  const stop=extend(base,endX,endZ);
  const alongX=extend(stop,endX,stop.scaleZ),alongZ=extend(stop,stop.scaleX,endZ);
  const distance=q=>Math.hypot((endX-q.scaleX)*.27,(endZ-q.scaleZ)*.15);
  return distance(alongX)<distance(alongZ)?alongX:alongZ
}

export function nextId(c){
  const ids=new Set(c.parts.map(q=>q.id));
  const next=1+Math.max(0,...ids);
  if(next<=1e6)return next;
  let spare=1;
  while(ids.has(spare))spare++;
  return spare;
}
export function add(c,kind,{x=0,z=0}={}){
  if(c.parts.length>=MAX_COMPONENTS||!Object.hasOwn(defaults,kind))return null;
  const clip=v=>Math.max(-WORLD_LIMIT,Math.min(v,WORLD_LIMIT));
  const p=device(nextId(c),kind,clip(x),clip(z));
  if(!place(c,p,.035))return null;
  c.parts.push(p);solve(c);return p;
}
export function remove(c,id){
  c.parts=c.parts.filter(p=>p.id!==id);
  c.wires=c.wires.filter(w=>Math.floor(w.a/2)!==id&&Math.floor(w.b/2)!==id);
  solve(c);
}
export function connect(c,a,b){
  if(c.wires.length>=MAX_WIRES)return false;
  const valid=t=>Number.isInteger(t)&&c.parts.some(p=>p.id===Math.floor(t/2));
  if(a===b||!valid(a)||!valid(b)||c.wires.some(w=>(w.a===a&&w.b===b)||(w.a===b&&w.b===a)))return false;
  c.wires.push({a,b});solve(c);return true;
}
export function disconnect(c,index){
  if(Number.isInteger(index)&&index>=0&&index<c.wires.length)c.wires.splice(index,1);
  solve(c);
}

// Separate equivalence relations for copper, conducting islands and ideal
// voltage constraints. No arbitrary ground connection across an open meter.
class Sets {
  constructor(n){this.parent=Array.from({length:n},(_,i)=>i);}
  root(x){
    while(x!==this.parent[x])x=this.parent[x]=this.parent[this.parent[x]];
    return x;
  }
  join(a,b){
    a=this.root(a);b=this.root(b);
    if(a===b)return false;
    this.parent[b]=a;
    return true;
  }
}

function eliminate(matrix){
  const n=matrix.length;
  for(let col=0;col<n;col++){
    let k=col;
    for(let j=col+1;j<n;j++)if(Math.abs(matrix[j][col])>Math.abs(matrix[k][col]))k=j;
    if(Math.abs(matrix[k][col])<1e-12)return null;
    [matrix[k],matrix[col]]=[matrix[col],matrix[k]];
    const row=matrix[col];
    for(let j=col+1;j<n;j++){
      const factor=matrix[j][col]/row[col];
      if(factor)for(let x=col+1;x<=n;x++)matrix[j][x]-=factor*row[x];
    }
  }
  const result=new Float64Array(n);
  for(let i=n-1;i>=0;i--){
    let v=matrix[i][n];
    for(let j=i+1;j<n;j++)v-=result[j]*matrix[i][j];
    result[i]=v/matrix[i][i];
    if(!Number.isFinite(result[i]))return null;
  }
  return result;
}

const clean=x=>Math.abs(x)<1e-10?0:x;
export function solve(c){
  const parts=c.parts,n=parts.length*2, terminals=new Map();
  c.fault=false;c.status='';
  const fail=message=>{c.fault=true;c.status=message;};
  for(const p of parts){p.voltage=p.current=p.power=0;p.floating=false;}
  for(let i=0;i<parts.length;i++){
    const p=parts[i];
    if(!Number.isInteger(p.id)||p.id<1||terminals.has(2*p.id)||!Object.hasOwn(defaults,p.kind))
      return fail('Check components');
    if((load(p)||p.kind==='Battery')&&(!Number.isFinite(p.value)||p.value<=0))
      return fail('Check component values');
    terminals.set(2*p.id,2*i);terminals.set(2*p.id+1,2*i+1);
  }
  const copper=new Sets(n),islands=new Sets(n),ideal=new Sets(n);
  for(const w of c.wires){
    if(!terminals.has(w.a)||!terminals.has(w.b))return fail('Check connections');
    copper.join(terminals.get(w.a),terminals.get(w.b));
  }
  const branches=parts.map((p,i)=>({p,a:copper.root(i*2),b:copper.root(i*2+1),row:-1}));
  for(const {p,a,b} of branches)if(load(p))islands.join(a,b);
  const sources=[];
  // Closed switches and ammeters enforce zero voltage. A redundant ideal
  // switch has no effect. A bypassed meter has no unique current reading.
  for(const kind of ['Switch','Ammeter'])for(const d of branches){
    const {p,a,b}=d;
    if(p.kind!==kind||(kind==='Switch'&&!p.closed))continue;
    if(!ideal.join(a,b)){
      if(kind==='Ammeter')return fail('Ammeter bypassed');
      continue;
    }
    islands.join(a,b);sources.push(d);
  }
  if(branches.some(d=>d.p.kind==='Battery'&&ideal.root(d.a)===ideal.root(d.b)))return fail('Short circuit');
  for(const d of branches)if(d.p.kind==='Battery'){
    if(!ideal.join(d.a,d.b))return fail('Ideal source loop');
    islands.join(d.a,d.b);sources.push(d);
  }

  // Modified nodal analysis. One voltage reference per connected island,
  // one additional branch current for each independent ideal source.
  const node=new Map(),grounds=new Set();
  let size=0;
  for(const {a,b} of branches)for(const t of [a,b])if(!node.has(t)){
    const group=islands.root(t);
    node.set(t,grounds.has(group)?size++:-1);grounds.add(group);
  }
  for(const d of sources)d.row=size++;
  const matrix=Array.from({length:size},()=>new Float64Array(size+1));
  const stamp=(i,j,value)=>{if(i>=0&&j>=0)matrix[i][j]+=value;};
  for(const {p,a,b,row} of branches){
    const i=node.get(a),j=node.get(b);
    if(load(p)){
      const g=1/p.value;
      stamp(i,i,g);stamp(j,j,g);stamp(i,j,-g);stamp(j,i,-g);
    } else if(row>=0){
      stamp(i,row,1);stamp(row,i,1);stamp(j,row,-1);stamp(row,j,-1);
      if(p.kind==='Battery')matrix[row][size]=p.value;
    }
  }
  const values=eliminate(matrix);
  if(!values)return fail('Check circuit');
  const volts=t=>values[node.get(t)]??0;
  for(const {p,a,b,row} of branches){
    p.floating=islands.root(a)!==islands.root(b);
    p.voltage=p.floating?0:clean(volts(a)-volts(b));
    const amps=row>=0?values[row]:load(p)?p.voltage/p.value:0;
    p.current=clean(p.kind==='Battery'?-amps:amps);
    p.power=clean(p.voltage*p.current);
  }
  c.status=!parts.length?'Add a component':!parts.some(p=>p.kind==='Battery')?'Add a battery':
    parts.some(p=>p.kind==='Voltmeter'&&p.floating)?'Meter disconnected':
    parts.some(p=>p.current!==0)?'Current flowing':'Open circuit';
}
