// Steady-state and time-domain modified nodal analysis. Leads share a node, meters are ideal and lamps are
// modelled at constant resistance. Positive battery current is delivered.
import {DEG, WORLD_LIMIT} from './catalog.js';
export const MAX_COMPONENTS=40, MAX_WIRES=240;
import {buildCircuit} from './circuit-setups.js';
import {circuits} from './lessons.js';
export const names=circuits.map(entry=>entry[0]);
export const title=p=>p.kind+' '+String(p.id).padStart(2,'0');
const defaults={Battery:6,Resistor:100,Rheostat:50,Lamp:60,Switch:0,Ammeter:0,Voltmeter:0,
  Capacitor:1000,Inductor:500,Diode:0,LED:0,Fuse:250,Thermistor:25,LDR:100};
const load=p=>['Resistor','Rheostat','Lamp','Thermistor','LDR'].includes(p.kind);
export const standardSize=Object.freeze({scaleX:1,scaleY:1,scaleZ:1});
function device(id,kind,x=0,z=0,yaw=0){
  return {id,kind,x,z,yaw,...standardSize,value:defaults[kind],closed:false,
    voltage:0,current:0,power:0,floating:false};
}

export function preset(i){
  const c={lesson:i,parts:[],wires:[],fault:false,status:''};
  if(i>=5&&i<names.length)buildCircuit(c,i,device);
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
export function cornerPose(c,id,{length,width,x,z,proportional=false}){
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
    return {scaleX,scaleZ,...(proportional?{scaleY:clamp((p.scaleY??1)*scaleX/startX)}:p.scaleY==null?{}:{scaleY:p.scaleY}),x:p.x+u*cos+v*sin,z:p.z-u*sin+v*cos,yaw:p.yaw}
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
  if(proportional)return stop;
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

// Factor once for a fixed topology, diode state and integration step. New
// right-hand sides then cost only a forward and backward substitution.
function factor(matrix){
  const n=matrix.length, order=Array.from({length:n},(_,i)=>i);
  for(let col=0;col<n;col++){
    let k=col;
    for(let j=col+1;j<n;j++)if(Math.abs(matrix[j][col])>Math.abs(matrix[k][col]))k=j;
    if(Math.abs(matrix[k][col])<1e-16)throw Error('Check circuit connections');
    [matrix[k],matrix[col]]=[matrix[col],matrix[k]];
    [order[k],order[col]]=[order[col],order[k]];
    const row=matrix[col];
    for(let j=col+1;j<n;j++){
      const lower=matrix[j], m=lower[col]/row[col];
      if(!m)continue;
      lower[col]=m;
      for(let x=col+1;x<n;x++)lower[x]-=m*row[x];
    }
  }
  const result=new Float64Array(n);
  return rhs=>{
    for(let i=0;i<n;i++){
      let v=rhs[order[i]];
      const row=matrix[i];
      for(let j=0;j<i;j++)v-=result[j]*row[j];
      result[i]=v;
    }
    for(let i=n-1;i>=0;i--){
      let v=result[i];
      const row=matrix[i];
      for(let j=i+1;j<n;j++)v-=result[j]*row[j];
      result[i]=v/row[i];
      if(!Number.isFinite(result[i]))throw Error('Check circuit connections');
    }
    return result;
  };
}

const clean=x=>Math.abs(x)<1e-10?0:x;
const isDiode=p=>p.kind==='Diode'||p.kind==='LED';
const reactive=p=>p.kind==='Capacitor'||p.kind==='Inductor';
const knee=p=>p.kind==='LED'?2:.7;
const C=p=>p.value*1e-6,L=p=>p.value*1e-3;
function resistance(p){
  if(p.kind==='Thermistor')return 1000*Math.exp(3950*(1/(p.value+273.15)-1/298.15));
  if(p.kind==='LDR')return 1000*(100/p.value)**.7;
  return p.value;
}

function clear(c,fromZero=false){
  c.fault=false;c.status='';
  for(const p of c.parts){
    p.voltage=p.current=p.power=0;p.floating=false;
    // A different rating installs a new fuse. Moving equipment, toggling a
    // switch or changing the load cannot mend a melted link.
    if(p.kind==='Fuse'){
      p.tripped=p.tripped===true&&p.tripRating===p.value;
      if(!p.tripped)delete p.tripRating
    }
    if(reactive(p)){
      p.energy=0;
      if(fromZero||!Number.isFinite(p.charge))p.charge=0;
      if(p.kind==='Capacitor')p.holding=false
    }
    if(load(p))p.resistance=resistance(p);
  }
}

// At DC a capacitor carries no current, but it may determine the potential
// of an otherwise isolated conductor. The ordinary nodal solve above gives
// each conducting island its own zero. Solve for offsets to those zeros
// using the total charge on the capacitor plates belonging to each island.
// This retains charge on opening a circuit and shares it on reconnection.
function balancePlates(c,branches,islands){
  const caps=branches.filter(d=>d.p.kind==='Capacitor'&&d.p.floating);
  if(!caps.length)return;
  const wired=new Set();
  for(const {a,b} of c.wires){wired.add(a>>1);wired.add(b>>1)}
  const linked=new Sets(2*branches.length);
  const left=d=>islands.root(d.a),right=d=>islands.root(d.b);
  const edges=caps.filter(d=>d.p.charge!==0||wired.has(d.p.id));
  for(const d of edges)linked.join(left(d),right(d));
  const index=new Map();
  for(const d of edges)for(const key of [left(d),right(d)]){
    if(key!==linked.root(key)&&!index.has(key))index.set(key,index.size)
  }
  const matrix=Array.from({length:index.size},()=>new Float64Array(index.size));
  const rhs=new Float64Array(index.size);
  const net=new Float64Array(2*branches.length);
  for(const d of edges){
    const cap=C(d.p),delta=d.p.charge-cap*d.local;
    const i=index.get(left(d)),j=index.get(right(d));
    net[left(d)]+=d.p.charge;net[right(d)]-=d.p.charge;
    if(i!=null){matrix[i][i]+=cap;rhs[i]+=delta}
    if(j!=null){matrix[j][j]+=cap;rhs[j]-=delta}
    if(i!=null&&j!=null){matrix[i][j]-=cap;matrix[j][i]-=cap}
  }
  const offsets=factor(matrix)(rhs);
  const shift=key=>offsets[index.get(key)]??0;
  for(const d of branches){
    if(!d.p.floating||linked.root(left(d))!==linked.root(right(d)))continue;
    d.p.voltage=clean(d.local+shift(left(d))-shift(right(d)));
    d.p.floating=false;
    // A series divider with neutral internal nodes has a DC voltage but
    // no trapped charge. Its default graph should still show charging.
    if(d.p.kind==='Capacitor')d.p.holding=Math.max(Math.abs(net[left(d)]),Math.abs(net[right(d)]))>1e-14
  }
}

// A positive step h replaces storage elements by implicit companion
// branches. h=0 is a DC operating point, with open C and shorted L.
function network(c,h){
  const parts=c.parts,n=parts.length*2, terminals=new Map();
  const copper=new Sets(n),islands=new Sets(n),ideal=new Sets(n);
  for(let i=0;i<parts.length;i++){
    const p=parts[i];
    if(!Number.isInteger(p.id)||p.id<1||terminals.has(2*p.id)||!Object.hasOwn(defaults,p.kind))
      throw Error('Check components');
    if((load(p)||reactive(p)||p.kind==='Battery'||p.kind==='Fuse')&&
       (!Number.isFinite(p.value)||(p.kind==='Thermistor'?p.value<0:p.value<=0)))
      throw Error('Check component values');
    terminals.set(2*p.id,2*i);terminals.set(2*p.id+1,2*i+1);
  }
  for(const w of c.wires){
    if(!terminals.has(w.a)||!terminals.has(w.b))throw Error('Check connections');
    copper.join(terminals.get(w.a),terminals.get(w.b));
  }
  const branches=parts.map((p,i)=>({p,a:copper.root(i*2),b:copper.root(i*2+1),row:-1,g:0,on:false}));
  const diodes=branches.filter(d=>isDiode(d.p)),sources=[];
  for(const d of branches){
    const {p,a,b}=d;
    if(load(p))d.g=1/p.resistance;
    if(h&&p.kind==='Inductor')d.g=h/L(p);
    if(d.g||isDiode(p)||(h&&p.kind==='Capacitor'))islands.join(a,b);
  }
  for(const kind of ['Switch','Ammeter','Inductor','Battery','Fuse'])for(const d of branches){
    const {p,a,b}=d;
    if(p.kind!==kind||(kind==='Switch'&&!p.closed)||(kind==='Inductor'&&h)||p.tripped)continue;
    if(!ideal.join(a,b)){
      if(kind==='Ammeter')throw Error('Ammeter bypassed');
      if(kind==='Inductor')throw Error('Inductor bypassed or in an ideal loop');
      if(kind==='Battery')throw Error(sources.some(s=>s.p.kind==='Battery')?'Ideal source loop':'Short circuit');
      // A bypassed switch is redundant. A fuse bypassing a supply
      // trips below if there is any voltage across its open terminals.
      continue;
    }
    islands.join(a,b);sources.push(d);
  }
  if(h)for(const d of branches)if(d.p.kind==='Capacitor')sources.push(d);

  // One reference per conducting island so an unconnected meter cannot
  // accidentally create a ground path. Source rows carry branch currents.
  const node=new Map(),grounds=new Set();
  let size=0;
  for(const {a,b} of branches)for(const t of [a,b])if(!node.has(t)){
    const group=islands.root(t);
    node.set(t,grounds.has(group)?size++:-1);grounds.add(group);
  }
  for(const d of sources)d.row=size++;
  for(const d of branches){
    d.i=node.get(d.a);d.j=node.get(d.b);
    d.p.floating=islands.root(d.a)!==islands.root(d.b);
  }
  function compile(){
    const matrix=Array.from({length:size},()=>new Float64Array(size));
    const stamp=(i,j,value)=>{if(i>=0&&j>=0)matrix[i][j]+=value};
    for(const d of branches){
      const {p,i,j,row}=d;
      // Reverse resistance of 1 TΩ prevents an otherwise undetermined
      // node between two reverse-biased junctions.
      if(isDiode(p))d.g=d.on?(p.kind==='LED'?.1:1):1e-12;
      if(d.g){
        stamp(i,i,d.g);stamp(j,j,d.g);stamp(i,j,-d.g);stamp(j,i,-d.g);
      }else if(row>=0){
        stamp(i,row,1);stamp(row,i,1);stamp(j,row,-1);stamp(row,j,-1);
        // Vnext − h/C Inext = Vhistory. Use a branch current here to
        // avoid losing precision to subtraction at very small steps.
        if(p.kind==='Capacitor')stamp(row,row,-h/C(p));
      }
    }
    return factor(matrix);
  }
  const rhs=new Float64Array(size);
  let evaluate;
  return ()=>{
    for(let iteration=0;iteration<48;iteration++){
      evaluate??=compile();
      rhs.fill(0);
      for(const {p,i,j,row,g,on} of branches){
        if(row>=0)rhs[row]=p.kind==='Battery'?p.value:p.kind==='Capacitor'?p.voltage:0;
        // Inext = Ihistory + h/L Vnext. A conducting junction has a
        // constant voltage offset in series with its slope resistance.
        const bias=h&&p.kind==='Inductor'?p.current:on?-knee(p)*g:0;
        if(i>=0)rhs[i]-=bias;
        if(j>=0)rhs[j]+=bias;
      }
      const solution=evaluate(rhs);
      const volts=d=>(solution[d.i]??0)-(solution[d.j]??0);
      let worst=null,mismatch=1e-10;
      for(const d of diodes){
        const err=(volts(d)-knee(d.p))*(d.on?-1:1);
        if(err<=1e-10)continue;
        if(iteration<8)d.on=!d.on;
        if(err>mismatch){worst=d;mismatch=err}
      }
      if(worst){
        if(iteration>=8)worst.on=!worst.on;
        evaluate=null;continue
      }
      let trip=null,overload=1+1e-8;
      for(const d of branches){
        const {p,row}=d;
        if(p.kind!=='Fuse'||p.tripped)continue;
        const ratio=row<0?(Math.abs(volts(d))>1e-9?Infinity:0):Math.abs(solution[row])*1000/p.value;
        if(ratio>overload){trip=p;overload=ratio}
      }
      if(trip){trip.tripped=true;trip.tripRating=trip.value;return false}
      for(const d of branches){
        const {p,row,g,on}=d;
        d.local=volts(d);
        const v=p.floating?0:d.local;
        let amps=row>=0?solution[row]:g*(v-(on?knee(p):0));
        if(h&&p.kind==='Inductor')amps+=p.current;
        p.voltage=clean(v);p.current=clean(p.kind==='Battery'?-amps:amps);
        p.power=clean(p.voltage*p.current);
      }
      if(!h)balancePlates(c,branches,islands);
      return true;
    }
    throw Error('Check diode connections or add a series resistor');
  };
}

function solver(c,h=0){
  let evaluate=network(c,h);
  return ()=>{while(!evaluate())evaluate=network(c,h)};
}

function stored(p){
  if(p.kind==='Capacitor'){
    p.charge=C(p)*p.voltage;p.energy=.5*p.charge*p.voltage;
  }else if(p.kind==='Inductor')p.energy=.5*L(p)*p.current*p.current;
}

export function solve(c){
  clear(c);
  try{solver(c)()}catch(error){
    clear(c);c.fault=true;c.status=error.message;return
  }
  const {parts}=c;
  parts.forEach(stored);
  c.status=!parts.length?'Add a component':parts.some(p=>p.tripped)?'Fuse tripped':
    parts.some(p=>p.holding&&p.energy>0)&&!parts.some(p=>p.current!==0)?'Charge held':
    !parts.some(p=>p.kind==='Battery')?'Add a battery':
    parts.some(p=>p.kind==='Voltmeter'&&p.floating)?'Meter disconnected':
    parts.some(p=>p.current!==0)?'Current flowing':
    parts.some(p=>p.kind==='Capacitor'&&p.energy>0)?'Capacitor charged':'Open circuit';
}

// The two implicit stages of this L-stable second-order Runge–Kutta
// method use the same matrix. Small internal steps resolve the knee of
// an RC/RL curve without forcing the graph to store thousands of points.
export function transient(c,duration,count,initial='zero'){
  const samples=[];
  try{
    if(!Number.isFinite(duration)||duration<1e-7||duration>1e4||!Number.isInteger(count)||count<2||count>5001)
      throw Error('Choose a positive time span and 2–5001 samples');
    const model={parts:c.parts.map(p=>({...p})),wires:c.wires},parts=model.parts;
    clear(model,initial==='zero');
    if(initial!=='zero'){
      if(!/^switch:\d+(,\d+)*$/.test(initial))throw Error('Choose a switch in this circuit');
      const ids=new Set(initial.slice(7).split(',').map(Number));
      const controls=parts.filter(p=>p.kind==='Switch'&&ids.has(p.id));
      if(controls.length!==ids.size)throw Error('Choose a switch in this circuit');
      solve(model);if(model.fault)throw Error(model.status);
      for(const sw of controls)sw.closed=!sw.closed;
    }
    const storage=parts.filter(reactive);
    const stateKey=p=>p.kind==='Capacitor'?'voltage':'current';
    const initialState=storage.map(p=>p[stateKey(p)]);
    // Solve just to the right of the switch event. A vanishingly short
    // companion step also handles parallel capacitors and series coils.
    solver(model,1e-11)();
    for(let i=0;i<storage.length;i++){
      const p=storage[i],key=stateKey(p);
      if(Math.abs(p[key]-initialState[i])>1e-3||Math.abs(p.voltage)>1e6||Math.abs(p.current)>1e6){
        throw Error(p.kind==='Capacitor'?'Add series resistance to limit the capacitor inrush':
          'Give the inductor a discharge path before opening the switch');
      }
      p[key]=initialState[i];
    }
    function save(t){
      samples.push({t,parts:parts.map(p=>{
        stored(p);
        return {id:p.id,kind:p.kind,current:p.current,voltage:p.voltage,floating:p.floating,
          power:clean(p.voltage*p.current),charge:p.charge??0,energy:p.energy??0,tripped:!!p.tripped}
      })});
    }
    save(0);
    const interval=duration/(count-1);
    const substeps=clampSteps(Math.ceil(1000/(count-1)));
    const h=interval/substeps,gamma=1-1/Math.sqrt(2);
    const start=new Float64Array(storage.length);
    let previous=0,step;
    function advance(dt,time){
      // A long graph can hide a short time constant inside its very first
      // sample. Refine only near the switching event to avoid false RC/RL
      // overshoot when the requested sample spacing is much larger than τ.
      if(dt>1e-8&&time<dt*16){
        for(let j=0;j<16;j++)advance(dt/16,time+j*dt/16);
        return;
      }
      if(dt!==previous){step=solver(model,dt*gamma);previous=dt}
      for(let i=0;i<storage.length;i++)start[i]=storage[i][stateKey(storage[i])];
      step();
      for(let i=0;i<storage.length;i++){
        const p=storage[i],key=stateKey(p);
        p[key]=start[i]+(p[key]-start[i])*(1-gamma)/gamma;
      }
      step();
    }
    for(let index=1;index<count;index++){
      for(let j=0;j<substeps;j++)advance(h,((index-1)*substeps+j)*h);
      save(index===count-1?duration:index*interval);
    }
    return {samples};
  }catch(error){return {samples:[],error:error.message}}
}
const clampSteps=n=>Math.min(100,Math.max(1,n));
