import {measuredMass} from './measurements.js';
import {rotational,translational} from './kinetic.js';
import {instrumentIds,instrumentMetrics} from './instrument-data.js';

// Samples store center position, velocity, spin, interval acceleration and
// instantaneous applied force, in world axes. Mass includes mounted loads.
const scalar=(id,label,unit,read)=>({id,label,unit,read});
function vector(id,prefix,label,unit,offset,scaleByMass=false){
  function component(i,row,body,start){
    const v=row[offset+i], baseline=id==='impulse'?start?.[offset+i]:0;
    if(!Number.isFinite(v)||!Number.isFinite(baseline))return null;
    if(!scaleByMass)return v-baseline;
    return v*measuredMass(row,body.mass)-baseline*measuredMass(start,body.mass);
  }
  const axes=['X','Y','Z'].map((axis,i)=>scalar(prefix+axis.toLowerCase(),
    label+' '+axis,unit,(row,body,start)=>component(i,row,body,start)));
  if(!id)return axes;
  return [scalar(id,label,unit,(row,body,start)=>{
    const values=axes.map(axis=>axis.read(row,body,start));
    return values.every(Number.isFinite)?Math.hypot(...values):null;
  }),...axes];
}
function potential(row,{mass,gravity,gravityX=0,gravityZ=0}){
  mass=measuredMass(row,mass);
  return [row[3],row[4],row[5]].every(Number.isFinite)?
    mass*(gravity*row[4]-gravityX*row[3]-gravityZ*row[5]):null;
}
function appliedPower(row){
  return [6,7,8,15,16,17].every(i=>Number.isFinite(row[i]))?
    row[6]*row[15]+row[7]*row[16]+row[8]*row[17]:null;
}
const groups=[
  ['Motion',[
    scalar('speed','Speed','m/s',row=>row[0]),
    scalar('distance','Distance','m',row=>row[1]),
    scalar('totalMass','Total mass','kg',(row,b)=>measuredMass(row,b.mass)),
    ...vector(null,'','Position','m',3),
    ...vector(null,'v','Velocity','m/s',6),
    ...vector('acceleration','a','Acceleration','m/s²',12)
  ]],
  ['Forces',[
    ...vector('netForce','f','Net force','N',12,true),
    ...vector('appliedForce','appliedF','Applied force','N',15),
    scalar('weight','Weight','N',(row,b)=>measuredMass(row,b.mass)*Math.hypot(b.gravityX??0,b.gravity,b.gravityZ??0))
  ]],
  ['Water and fields',[
    scalar('buoyancy','Buoyant force','N',row=>row[18]),
    scalar('immersed','Immersed volume','%',row=>row[19]),
    scalar('displaced','Displaced water','mL',row=>row[20]),
    ...vector('waterForce','waterF','Water force','N',21),
    ...vector('fieldForce','fieldF','Field force','N',24)
  ]],
  ['Energy and power',[
    scalar('energy','Kinetic energy','J',row=>row[2]),
    scalar('translational','Translational energy','J',(row,b)=>translational(row,measuredMass(row,b.mass))),
    scalar('rotational','Rotational energy','J',(row,b)=>rotational(row,measuredMass(row,b.mass))),
    scalar('potential','Gravitational energy','J',potential),
    scalar('kineticGravity','Kinetic + gravitational','J',(row,b)=>{
      const u=potential(row,b);
      return u==null?null:row[2]+u
    }),
    scalar('power','Applied power','W',appliedPower)
  ]],
  ['Momentum and impulse',[
    ...vector('momentum','p','Momentum','kg·m/s',6,true),
    ...vector('impulse','j','Net impulse','N·s',6,true)
  ]],
  ['Rotation',vector('spin','w','Spin','rad/s',9)]
];
const common=new Map(groups.flatMap(([,items])=>items.map(q=>[q.id,q])));
const fields=new Map([...common,...instrumentMetrics.map(q=>[q.id,q])]);
const caption=q=>q.unit?q.label+' ('+q.unit+')':q.label;
const xLabel=metric=>metric==='time'?'Time (s)':caption(fields.get(metric));
const number = n=>n==null || !Number.isFinite(n) ? '—' :
  (Math.abs(n)<1e-10?'0':String(+n.toFixed(4)||+n.toPrecision(3)));
const tickLabel = n=>Math.abs(n)<1e-12?'0':String(+n.toPrecision(10));
const seconds = t=>Number(t).toFixed(3)+' s';

// Each family of compatible instruments remembers its own chosen axes. A
// temperature probe never inherits an incidence graph from a ray box.
function channels(body){
  return body?.kind?instrumentIds(body):[]
}
export function plotDefaults(body){
  if(body?.kind==='RayBox'&&body.freeBeam)return {metric:'beamElevation',xMetric:'time',compare:'none'};
  const ids=channels(body),metric=ids[0]||'speed';
  const showPair=metric==='incidence'&&ids.includes('refraction');
  return {metric,xMetric:'time',compare:showPair?'metric:refraction':'none'}
}
export function compatibleAxes(body,y,x='time'){
  const supported=id=>common.has(id)||channels(body).includes(id);
  return !!body&&supported(y)&&(x==='time'||supported(x))
}

export function pinTrial(state, body) {
  // Copy a single object's complete readings so a later reset, change of
  // quantity or edit to the mass cannot change the reference measurements.
  return {
    body:{...body}, runId:state.runId, lesson:state.lesson,
    samples:state.samples.map(({t,data})=>({t,data:{[body.id]:data[body.id]?.slice()}}))
  };
}

function appendSamples(trace,samples){
  const {read}=fields.get(trace.metric), {body, points}=trace;
  const start=samples[0]?.data[body.id];
  for(let i=points.length;i<samples.length;i++){
    const {t,data}=samples[i];
    const row=data[body.id];
    const raw=row&&read(row,body,start);
    const value=Number.isFinite(raw)?raw:null;
    if(value!=null){trace.min=Math.min(trace.min,value);trace.max=Math.max(trace.max,value)}
    points.push({t,value});
  }
  return trace;
}
export function makeTrace(state,body,metric){
  return appendSamples({body,runId:state.runId,lesson:state.lesson,points:[],min:Infinity,max:-Infinity,metric},state.samples);
}

// Merge on sample times. Never fill a missing interval with zero or carry an
// earlier reading forward after a shorter trial ends.
export function alignTraces(traces) {
  const rows=new Map();
  traces.forEach(({points},i)=>{
    for(const {t,value} of points){
      if(!rows.has(t))rows.set(t,[t,...traces.map(()=>null)]);
      rows.get(t)[i+1]=value;
    }
  });
  return [...rows.values()].sort((a,b)=>a[0]-b[0]);
}

export function plotRows(traces,horizontal=[]) {
  // Two variables on one object share their horizontal measurements. Two
  // objects can have different X coordinates at exactly the same time.
  const columns=[...new Set([...horizontal,...traces])];
  const header=columns.map(({runId,body,metric})=>{
    const key=['trial',runId,body.label,metric,fields.get(metric).unit].join('_');
    return key.toLowerCase().replaceAll('²','2').replaceAll('°','deg')
      .replaceAll('%','percent').replaceAll('µ','u').replaceAll('ω','ohm').replace(/[^a-z0-9]+/g,'_').replace(/_$/,'');
  });
  const data=alignTraces(columns).map(row=>row.map(v=>v==null?'':+v.toPrecision(10)));
  return [['time_s',...header],...data];
}

function niceStep(rough){
  const unit=10**Math.floor(Math.log10(rough));
  return unit*([1,2,2.5,5,10].find(k=>k*unit>=rough)??10);
}

// Use human-readable tick intervals but retain the actual final timestamp.
export function timeTicks(duration,count){
  const step=niceStep(duration/(count+.5));
  const ticks=[0];
  for(let i=1; i*step<duration-.72*step; i++)ticks.push(i*step);
  ticks.push(duration);
  return ticks;
}

export function plotBounds(traces, steps,includeZero=false) {
  let lo=Infinity,hi=-Infinity,end=0;
  for(const trace of traces){
    lo=Math.min(lo,trace.min); hi=Math.max(hi,trace.max);
    end=Math.max(end,trace.points.at(-1)?.t||0);
  }
  if(!Number.isFinite(lo)||!Number.isFinite(hi)||(hi===0&&lo===0)){
    return {lo:0,hi:1,ticks:[0,.5,1],end};
  }
  // A constant force or acceleration is easier to interpret against zero
  // than inside a tiny interval around a nonzero reading.
  if(includeZero||hi-lo<1e-9*Math.max(1,Math.abs(hi))){
    lo=Math.min(lo,0);hi=Math.max(hi,0);
  }
  const span=Math.max(.001,hi-lo,Math.abs(hi)*.000001);
  const pad=span*.065;
  if(lo>=0&&lo<=span)lo=0;
  else lo-=pad;
  if(hi<=0&&-hi<=span&&lo<0)hi=0;
  else hi+=pad;
  const step=niceStep((hi-lo)/steps);
  const bottom=Math.floor(lo/step),top=Math.ceil(hi/step);
  const ticks=Array.from({length:top-bottom+1},(_,i)=>(bottom+i)*step);
  return {lo:ticks[0],hi:ticks.at(-1),ticks,end};
}

const colors=['#235be6','#008274'];
const units=trace=>fields.get(trace.metric).unit;
function reading(trace,value){
  if(value==null)return '—';
  const unit=units(trace);
  if(!unit||unit==='count'||unit==='0/1')return number(value);
  return number(value)+(unit==='°'?'':' ')+unit;
}

// Horizontal coordinates follow the *same* sample order as their matching
// vertical series. A pendulum can pass the same X position in both directions.
export function nearestSample(rows,area,px,py) {
  if(!rows.length)return -1;
  const {x,ys,time}=area;
  if(time){
    let low=0,high=rows.length-1;
    while(low<high){
      const mid=(low+high)>>1;
      if(x(rows[mid][0])<px)low=mid+1;else high=mid;
    }
    if(low>0&&px-x(rows[low-1][0])<x(rows[low][0])-px)low--;
    return low;
  }
  let distance=Infinity,best=-1;
  for(let k=0;k<rows.length;k++){
    const row=rows[k];
    for(let i=0;i<ys.length;i++){
      const value=row[1+i],horizontal=row[1+ys.length+i];
      if(value==null||horizontal==null)continue;
      const d=(x(horizontal)-px)**2+(ys[i](value)-py)**2;
      if(d<distance){distance=d;best=k}
    }
  }
  return best;
}

function draw(canvas,{traces,horizontal,xMetric,zero,scatter},expanded=false,selected=null){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w || !h)return;
  const scale=Math.min(devicePixelRatio||1,2);
  const width=Math.round(w*scale),height=Math.round(h*scale);
  if(canvas.width!==width||canvas.height!==height){
    canvas.width=width;canvas.height=height;
  }
  const c=canvas.getContext('2d');
  c.setTransform(width/w,0,0,height/h,0,0);
  c.clearRect(0,0,w,h);
  c.font=(expanded?'12':'10')+'px Inter, Arial, sans-serif';
  const time=xMetric==='time';
  const split=traces.length===2&&units(traces[0])!==units(traces[1]);
  const steps=expanded?Math.max(2,Math.min(5,Math.floor(h/48))):h>90?3:2;
  const axes=(split?traces.map(t=>[t]):[traces]).map(list=>plotBounds(list,steps,zero));
  const labelWidth=axis=>Math.min(w*(expanded?.22:.18),
    Math.ceil(Math.max(...axis.ticks.map(v=>c.measureText(tickLabel(v)).width))));
  const left=labelWidth(axes[0])+9,right=w-(split?labelWidth(axes[1])+9:expanded?18:9);
  const top=expanded?(split?31:14):8;
  const bottom=h-(expanded?(time?28:45):19);
  const duration=axes[0].end||1;
  const n=Math.min(7,Math.max(2,Math.floor((right-left)/(expanded?82:61))));
  const xa=time?{lo:0,hi:duration,ticks:timeTicks(duration,n)}:plotBounds(horizontal,n,zero);
  const x=v=>left+(right-left)*(v-xa.lo)/(xa.hi-xa.lo);
  const scales=axes.map(a=>v=>bottom-(v-a.lo)*(bottom-top)/(a.hi-a.lo));
  const ys=traces.map((_,i)=>scales[split?i:0]);
  const line=(a,b,u,v,color)=>{
    c.beginPath();c.moveTo(a,b);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=1;c.stroke();
  };
  const muted='#596e83';
  c.textBaseline='middle';
  axes.forEach((axis,i)=>{
    const maxWidth=labelWidth(axis);
    c.fillStyle=split?colors[i]:muted;
    c.textAlign=i?'left':'right';
    for(const v of axis.ticks){
      const py=scales[i](v);
      if(i)line(right,py,right+4,py,colors[i]);
      else line(left,py,right,py,v===0?'#b8c6da':'#e4eaf2');
      c.fillText(tickLabel(v),i?right+7:left-7,py,maxWidth);
    }
    if(expanded&&split){
      c.textAlign=i?'right':'left';
      c.fillText(caption(fields.get(traces[i].metric)),i?w:0,9,w*.48);
    }
  });
  c.fillStyle=muted;
  const lastTick=time?String(+duration.toFixed(3))+' s':tickLabel(xa.hi);
  const lastWidth=c.measureText(lastTick).width;
  let nextLabel=left;
  for(const v of xa.ticks){
    const px=x(v);
    line(px,top,px,bottom,v===0?'#cdd8e4':'#e8edf4');
    const first=v===xa.lo,last=v===xa.hi;
    const label=last?lastTick:tickLabel(v);
    const tw=c.measureText(label).width;
    if(!first&&!last&&(px-tw/2<nextLabel||px+tw/2+7>right-lastWidth))continue;
    nextLabel=px+(first?tw:tw/2)+7;
    c.textAlign=last?'right':first?'left':'center';
    c.fillText(label,px,bottom+(expanded?16:13),(right-left)/2-3);
  }
  if(expanded&&!time){
    c.textAlign='center';
    c.fillText(xLabel(xMetric),(left+right)/2,h-8,right-left);
  }
  const waiting=traces.length&&!traces.some((trace,i)=>Number.isFinite(trace.min)&&
    (time||Number.isFinite(horizontal[i].min)));
  if(!traces.length||waiting){
    c.font='500 '+(expanded?14:11)+'px Inter, Arial, sans-serif';
    c.textAlign='center';
    const message=waiting?missingReading(traces,xMetric):expanded?'Press Run to start recording':'Run to plot data';
    const cx=(left+right)/2,cy=(top+bottom)/2;
    const tw=Math.min(w-6,c.measureText(message).width+16);
    c.fillStyle='#fff';c.fillRect(cx-tw/2,cy-10,tw,20);
    c.fillStyle=muted;c.fillText(message,cx,cy,tw-8);
  }
  c.lineJoin='round';c.lineCap='round';
  traces.forEach(({points},i)=>{
    const y=ys[i],dots=expanded?2.3:1.35;
    c.beginPath();
    let drawing=false,lastX,lastY,onePoint=false;
    const isolated=[];
    for(let k=0;k<points.length;k++){
      const {t,value}=points[k],hValue=time?t:horizontal[i].points[k].value;
      if(value==null||hValue==null){
        if(drawing&&onePoint&&!scatter)isolated.push([lastX,lastY]);
        drawing=false;continue
      }
      const px=x(hValue),py=y(value);
      if(scatter){
        if(drawing&&Math.abs(px-lastX)+Math.abs(py-lastY)<1)continue;
        c.moveTo(px+dots,py);c.arc(px,py,dots,0,2*Math.PI);
      }else if(drawing)c.lineTo(px,py);else c.moveTo(px,py);
      onePoint=!drawing||onePoint&&px===lastX&&py===lastY;
      lastX=px;lastY=py;drawing=true;
    }
    c.fillStyle=c.strokeStyle=colors[i];
    if(scatter)c.fill();
    else{
      c.lineWidth=expanded?2.6:2;
      c.setLineDash(i?[6,5]:[]);c.stroke();c.setLineDash([]);
    }
    // Brief contact can produce just one reading between two gaps.
    if(drawing)isolated.push([lastX,lastY]);
    for(const [px,py] of isolated){
      c.beginPath();c.arc(px,py,3,0,2*Math.PI);c.fill();
    }
  });
  if(selected){
    if(time){
      const px=x(selected[0]);
      c.setLineDash([3,4]);line(px,top,px,bottom,'#71849a');c.setLineDash([]);
    }
    ys.forEach((y,i)=>{
      const value=selected[i+1],hv=time?selected[0]:selected[traces.length+i+1];
      if(value==null||hv==null)return;
      c.beginPath();c.arc(x(hv),y(value),i?4:6,0,2*Math.PI);
      c.lineWidth=1.6;c.strokeStyle='white';c.fillStyle=colors[i];c.fill();c.stroke();
    });
  }
  return {x,ys,time};
}

function optionGroup(select,label,options){
  if(!options.length)return;
  const group=document.createElement('optgroup');
  group.label=label;group.append(...options);select.append(group);
}
function populate(select,body,except=null){
  const ids=channels(body);
  const add=(group,items)=>{
    const options=items.filter(q=>q.id!==except).map(q=>new Option(caption(q),except?'metric:'+q.id:q.id));
    optionGroup(select,except?'Second quantity · '+group:group,options);
  };
  if(ids.length)add('Instrument',ids.map(id=>fields.get(id)));
  for(const [group,items] of groups){
    add(group,items.filter(q=>!ids.includes(q.id)));
  }
}
const key=id=>'body:'+id;
const label=trace=>'Trial '+trace.runId+' · '+trace.body.label;
const bodyInfo=body=>body.locked||body.kind==='Gate'?'Fixed':number(body.mass)+' kg';
const isProbe=body=>body?.kind==='ThermalProbe'||body?.kind==='GasThermometer';
const signalHints={
  pressure:'Gas pressure depends on the gas syringe, gas plunger and gas sensor.',
  addedPressure:'The oil gauge reads pressure from the pump cylinder and input piston.',
  rmsOutput:'The AC voltmeter measures output from the AC source, iron core and both coils.',
  ratio:'The turns ratio compares the secondary and primary coils on the iron core.',
  rippleAmplitude:'Immerse a dipper and the probe in the same water. One source has unit amplitude. Add a second to measure interference.',
  dipperGap:'The graph measures spacing between the two dipper tips in the same water.',
  pathA:'Path A is the distance from dipper A to the probe in the same water.',
  pathB:'Path B is the distance from dipper B to the probe in the same water.',
  peakCurrent:'Connect the coil, galvanometer and rheostat. Rotate the coil or move a magnet nearby to change magnetic flux.',
  inducedCurrent:'Use a coil with the galvanometer and rheostat. Move a magnet past the coil or spin it in a magnetic field.',
  photoCurrent:'The nanoammeter reads current from the light source, photocell and bias supply.'
};

function missingReading(traces,xMetric){
  const ids=new Set([xMetric,...traces.map(t=>t.metric)]);
  if(ids.has('refraction')&&!ids.has('incidence'))return 'No transmitted ray';
  if(ids.has('incidence')||ids.has('reflectance'))return 'Aim the beam at an interface';
  if(ids.has('beamDistance'))return 'Aim at an optical surface';
  if(ids.has('probeTemperature')||ids.has('probeKelvin'))
    return traces.some(t=>isProbe(t.body))?'Lower the probe into water':'Add water to the vessel';
  if(ids.has('pairForce'))return 'Bring two charges nearby';
  if(ids.has('rippleAmplitude'))return 'Immerse the probe and a dipper';
  if(ids.has('dipperGap'))return 'Immerse both dippers';
  if(ids.has('springLoad'))return 'Attach a spring';
  if(ids.has('gateSpeed')||ids.has('gateTime'))return 'Waiting for a crossing';
  return 'Waiting for a reading'
}

function graphTip(measures,body){
  if(measures.includes('incidence')||measures.includes('refraction')||measures.includes('reflectance'))
    return 'Aim at water or an optical interface. Both angles are measured from the normal. Total reflection leaves the transmitted angle blank.'+
      (body?.kind==='RayBox'?' Choose Beam elevation to measure the source alone.':'');
  if(isProbe(body)&&(measures.includes('probeTemperature')||measures.includes('probeKelvin')))
    return 'Immerse the probe tip to measure water temperature. Gaps show when the tip is out of the water.';
  if(measures.includes('springLoad'))
    return 'Attach a spring to measure the force at its end. A dash means there is no spring attached.';
  if(measures.includes('crossings')||measures.includes('gateTime')||measures.includes('gateSpeed'))
    return 'The gate counts crossings. Speed and time appear when an object passes through the beam.';
  if(measures.includes('pairForce'))
    return 'The gauge measures the nearest pair of charges. A negative force means attraction.';
  const hint=measures.find(id=>signalHints[id]);
  if(hint)return signalHints[hint];
  const labels=measures.map(id=>fields.get(id)?.label||'');
  const has=word=>labels.some(label=>label.startsWith(word));
  if(has('Net force')||has('Acceleration')){
    return 'Acceleration averages the velocity change over each 1/60 s interval. Net force is mass × acceleration. Both start after the first interval.';
  }
  if(has('Applied force'))return 'Applied force is the input set in Motion, resolved along the world axes. Net force includes gravity and contact with other objects.';
  if(has('Potential energy'))return 'Potential energy is zero at the world origin and accounts for gravity along all three axes.';
  if(measures.includes('kineticGravity'))return 'Kinetic energy includes rotation. Gravitational energy is relative to the world origin. Springs, fields and other bodies can exchange energy with this object.';
  if(measures.some(id=>['energy','translational','rotational'].includes(id)))return 'Kinetic energy adds motion of the center of mass and spin about that center. A spinning body stores energy even at zero speed.';
  if(has('Applied power'))return 'Applied power is the dot product of the applied force and the center velocity. A negative value means the force removes energy.';
  if(has('Net impulse'))return 'Net impulse is the change in momentum since the start of the trial.';
  if(measures.includes('totalMass'))return 'Total mass includes a mounted load and any liquid currently in the vessel.';
  if(has('Weight'))return 'Weight is the magnitude of the gravitational force, including any mounted mass and the body’s gravity scale.';
  return '';
}

export function createPlots({$,icon,dialog,close,download}){
  let state,metric='speed',pinned=null,compare='none';
  let profile,customized=false;
  const preferences=new Map();
  const graph={traces:[],horizontal:[],xMetric:'time',scatter:false,zero:false};
  const canvas=$('#chart');
  const header=$('#sensor .chart .row');
  header.classList.add('plotHeader');
  header.innerHTML='<select id="quantity" aria-label="Graph quantity"></select>'+
    '<button id="expandPlot" type="button" class="small" title="Customize axes and compare trials">'+icon('Maximize2')+'Customize</button>';
  const compact=$('#quantity');
  const legend=document.createElement('div');
  legend.className='plotKey';
  legend.hidden=true;
  canvas.after(legend);

  const current=()=>state.bodies.find(body=>body.id===state.sensor);
  const samePin=()=>pinned && !state.edit && state.runId===pinned.runId && state.sensor===pinned.body.id;
  const active=()=>!state.edit&&current()&&state.samples.length;
  const reference=()=>state.bodies.find(body=>body.id!==state.sensor&&key(body.id)===compare);
  const second=()=>compare.startsWith('metric:')?compare.slice(7):null;
  const traceName=trace=>second()?caption(fields.get(trace.metric)):label(trace);
  const canCompare=body=>compatibleAxes(body,metric,graph.xMetric);
  function chooseAxes(y,x){
    // Drop the automatic refraction overlay once a different plot is chosen.
    if(!customized&&second())compare='none';
    customized=true;metric=y;graph.xMetric=x;
  }

  // Only append new samples during playback. Each body keeps at most three
  // cached quantities (X, Y, optional comparison) for its current trial.
  const cache=new WeakMap();
  function series(source,body,id){
    if(!cache.has(source.samples))cache.set(source.samples,new Map());
    const byId=cache.get(source.samples);
    if(!byId.has(body.id))byId.set(body.id,new Map());
    const saved=byId.get(body.id);
    if(saved.has(id))return appendSamples(saved.get(id),source.samples);
    for(const previous of saved.keys()){
      if(previous!==metric&&previous!==graph.xMetric&&previous!==second())saved.delete(previous);
    }
    const next=makeTrace(source,body,id);
    saved.set(id,next);
    return next;
  }

  function update(next){
    const changedTrial=state?.samples!==next.samples;
    state=next;
    const body=current(),nextProfile=channels(body).join('|');
    if(profile!==nextProfile){
      const previous={metric,xMetric:graph.xMetric,compare:second()?compare:'none',customized};
      if(profile!=null&&customized)preferences.set(profile,previous);
      profile=nextProfile;
      const reuse=customized&&canCompare(body)&&(!second()||compatibleAxes(body,second()));
      const choice=preferences.get(profile)??(reuse?previous:plotDefaults(body));
      customized=!!choice.customized;
      metric=choice.metric;graph.xMetric=choice.xMetric;compare=choice.compare;
      compact.replaceChildren();
      populate(compact,body);
    }
    // Follow the beam until the user chooses an axis. A source facing
    // empty space has a measurable elevation but no incidence angle.
    if(!customized&&body?.kind==='RayBox'&&state.edit){
      const suggested=plotDefaults(body);
      metric=suggested.metric;compare=suggested.compare
    }
    if(changedTrial&&pinned&&!second())compare=pinned.lesson===state.lesson?'pinned':'none';
    if(compare==='pinned'&&(!pinned||samePin()||!canCompare(pinned.body)))compare='none';
    if(compare.startsWith('body:')&&!canCompare(reference()))compare='none';
    if(second()===metric)compare='none';
    const {xMetric}=graph;
    const traces=graph.traces=[], horizontal=graph.horizontal=[];
    function add(source,body,id){
      traces.push(series(source,body,id));
      if(xMetric!=='time')horizontal.push(series(source,body,xMetric));
    }
    if(active())add(state,current(),metric);
    if(compare==='pinned')add(pinned,pinned.body,metric);
    else if(second()&&active())add(state,current(),second());
    else if(reference()&&active())add(state,reference(),metric);
    const xTitle=xMetric==='time'?'':'X axis · '+xLabel(xMetric);
    const lines=traces.length>1?traces.map(traceName):[];
    const pinNote=!lines.length&&pinned?'Pinned · '+label(pinned):'';
    const summary=[xTitle,...lines,pinNote].filter(Boolean).join(' / ');
    if(legend.dataset.summary!==summary){
      legend.dataset.summary=summary;
      legend.textContent=pinNote;
      for(const line of lines){
        const s=document.createElement('span');
        s.textContent=line;
        legend.append(s);
      }
      if(xTitle){
        const title=document.createElement('div');
        title.textContent=xTitle;
        legend.append(title);
      }
    }
    legend.hidden=!summary;
    if(compact.value!==metric)compact.value=metric;
    const description=[metric,second()].filter(Boolean).map(id=>caption(fields.get(id))).join(' and ')+
      ' against '+xLabel(xMetric)+(traces.length?' · '+traces.map(label).join(' and '):'');
    if(canvas.getAttribute('aria-label')!==description)canvas.setAttribute('aria-label',description);
    resize();
  }

  function resize(){draw(canvas,graph)}
  compact.onchange=()=>{chooseAxes(compact.value,graph.xMetric);update(state)};
  $('#expandPlot').onclick=expand;
  canvas.onclick=expand;

  function expand(){
    if(!state)return;
    dialog('Trial graph',
      '<div class="plotControls">'+
        '<label>Y axis<select id="plotQuantity"></select></label>'+
        '<label>X axis<select id="plotX"></select></label>'+
        '<label>Compare with<select id="plotCompare"></select></label>'+
      '</div>'+
      '<div id="plotReadings"></div>'+
      '<canvas id="plotCanvas" role="img"></canvas>'+
      '<div class="plotCursor"><output id="plotStamp" for="plotTime"></output>'+
        '<input type="range" id="plotTime" aria-label="Inspect sample time" min="0" step="1">'+
        '<label><input type="checkbox" id="plotZero">Include zero</label>'+
        '<label><input type="checkbox" id="plotPoints">Points</label></div>'+
      '<div class="plotActions">'+
        '<button class="primary" id="plotRun">'+icon('Play')+'Run</button>'+
        '<button class="alt" id="pinPlot">'+icon('History')+'<span></span></button>'+
        '<button class="soft" id="unpinPlot" aria-label="Clear pinned trial" title="Clear pinned trial">'+icon('Trash2')+'</button>'+
        '<button class="primary" id="plotCsv">'+icon('FileDown')+'Export CSV</button>'+
      '</div><p id="plotTip"></p>',
      'wide plotDialog');
    const chart=$('#plotCanvas'), slider=$('#plotTime'), stamp=$('#plotStamp');
    const select=$('#plotCompare'), quantity=$('#plotQuantity'), pin=$('#pinPlot');
    const csv=$('#plotCsv'), remove=$('#unpinPlot'), tip=$('#plotTip');
    const xSelect=$('#plotX'),zero=$('#plotZero'),points=$('#plotPoints');
    const run=$('#plotRun');
    run.onclick=()=>{close();$('#run').click()};
    populate(quantity,current());
    xSelect.add(new Option('Time (s)','time'));
    populate(xSelect,current());
    let rows=[],outputs=[],area;
    function inspect(){
      const index=Number(slider.value);
      const row=rows[index];
      const count=graph.traces.length;
      slider.style.setProperty('--value',100*index/Math.max(1,rows.length-1)+'%');
      stamp.textContent=row?seconds(row[0]):'—';
      const spoken=[stamp.textContent];
      outputs.forEach(({y,x},i)=>{
        const value=row?.[i+1],hv=row?.[i+count+1];
        y.textContent=reading(graph.traces[i],value);
        spoken.push(y.textContent);
        if(x){
          x.textContent='X · '+reading(graph.horizontal[i],hv);
          spoken.push(x.textContent);
        }
      });
      slider.setAttribute('aria-valuetext',spoken.join(', '));
      area=draw(chart,graph,true,row);
    }
    function refresh(){
      const previous=rows[Number(slider.value)]?.[0];
      update(state);
      const {traces,horizontal,xMetric}=graph;
      quantity.value=metric;xSelect.value=xMetric;
      points.checked=graph.scatter;zero.checked=graph.zero;
      select.replaceChildren(new Option('None','none'));
      if(pinned&&!samePin()&&canCompare(pinned.body))select.add(new Option('Pinned · '+label(pinned),'pinned'));
      optionGroup(select,'Another object',state.bodies.filter(b=>b.id!==state.sensor&&canCompare(b))
        .map(b=>new Option(b.label+' · '+bodyInfo(b),key(b.id))));
      populate(select,current(),metric);
      select.value=compare;
      const unchanged=samePin()&&state.samples.length===pinned.samples.length;
      run.hidden=!(state.edit&&current());
      pin.hidden=!run.hidden;
      pin.disabled=!active()||!!unchanged;
      pin.querySelector('span').textContent=unchanged?'Trial pinned':pinned?'Replace pin':'Pin trial';
      remove.hidden=!pinned;
      rows=alignTraces([...traces,...horizontal]);
      csv.disabled=!rows.length;
      slider.disabled=rows.length<2;
      slider.max=String(Math.max(0,rows.length-1));
      const index=rows.findIndex(r=>r[0]===previous);
      // Start where both trials still have data, then allow scrubbing over
      // the complete range of either trial.
      const latestShared=rows.findLastIndex(r=>r.slice(1).every(v=>v!=null));
      slider.value=index>=0?String(index):latestShared>=0?String(latestShared):slider.max;
      const readings=$('#plotReadings');
      readings.replaceChildren();
      outputs=traces.map(trace=>{
        const cell=document.createElement('div'), name=document.createElement('b');
        const meta=document.createElement('small'), value=document.createElement('strong');
        const y=document.createElement('span'),x=xMetric==='time'?null:document.createElement('small');
        name.textContent=traceName(trace);
        meta.textContent=(second()?label(trace):trace.lesson)+' · '+bodyInfo(trace.body);
        value.append(y);if(x)value.append(x);
        cell.append(name,meta,value);readings.append(cell);
        return {y,x};
      });
      chart.setAttribute('aria-label',canvas.getAttribute('aria-label'));
      const help=graphTip([metric,xMetric,second()],current());
      if(!active())tip.textContent=!current()?'Choose an instrument or object to record.':
        'Press Run, then open Live data to inspect the graph.'+(current().locked?' A pinned instrument can record in place.':'');
      else if(samePin())tip.textContent='Pinned '+label(pinned)+'. Reset and run again to compare.';
      else if(help)tip.textContent=help;
      else if(current()?.locked)tip.textContent='Pinned instruments record in place. Zero is a valid reading. A dash means no reading was available.';
      else if(compare==='pinned')tip.textContent='A dash means that trial has no reading at the selected time.';
      else if(xMetric!=='time')tip.textContent='Select a point or drag the time slider. The curve follows the order of the samples.';
      else tip.textContent='Compare with another quantity or object, or pin a trial before resetting. Move the time slider to inspect a sample.';
      inspect();
    }
    pin.onclick=()=>{
      if(!active())return;
      pinned=pinTrial(state,current());
      compare='none';
      refresh();
    };
    remove.onclick=()=>{pinned=null;refresh()};
    quantity.onchange=()=>{chooseAxes(quantity.value,graph.xMetric);refresh()};
    xSelect.onchange=()=>{chooseAxes(metric,xSelect.value);refresh()};
    select.onchange=()=>{customized=true;compare=select.value;refresh()};
    points.onchange=()=>{graph.scatter=points.checked;resize();inspect()};
    zero.onchange=()=>{graph.zero=zero.checked;resize();inspect()};
    slider.oninput=inspect;
    csv.onclick=()=>download(plotRows(graph.traces,graph.horizontal),
      'Fieldlab-'+metric+'-vs-'+graph.xMetric+'-trial-'+graph.traces[0].runId+'.csv');
    function point(event){
      if(!rows.length||!area)return;
      const box=chart.getBoundingClientRect();
      const next=nearestSample(rows,area,event.clientX-box.left,event.clientY-box.top);
      if(next>=0&&next!==+slider.value){slider.value=next;inspect()}
    }
    chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);point(e)};
    chart.onpointermove=e=>{if(e.pointerType==='mouse'||chart.hasPointerCapture(e.pointerId))point(e)};
    const observer=new ResizeObserver(inspect);
    observer.observe(chart);
    $('dialog').addEventListener('close',()=>observer.disconnect(),{once:true});
    refresh();
  }
  return {update,resize,expand};
}
