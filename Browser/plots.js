// The three vectors in each 60 Hz sample are center position, linear velocity
// and angular velocity in the lab's world frame. Mass includes mounted loads.
const quantities = [
  ['speed', 'Speed', 'm/s', 0],
  ['distance', 'Distance', 'm', 1],
  ['energy', 'Kinetic energy', 'J', 2],
  ...['X','Y','Z'].map((axis, i)=>[axis.toLowerCase(), 'Position '+axis, 'm', i+3]),
  ...['X','Y','Z'].map((axis, i)=>['v'+axis.toLowerCase(), 'Velocity '+axis, 'm/s', i+6]),
  ...['X','Y','Z'].map((axis, i)=>['p'+axis.toLowerCase(), 'Momentum '+axis, 'kg·m/s', i+6]),
  ...['X','Y','Z'].map((axis, i)=>['w'+axis.toLowerCase(), 'Spin '+axis, 'rad/s', i+9])
];
const fields = new Map(quantities.map(q=>[q[0],q]));
const caption = q=>q[1]+' ('+q[2]+')';
const number = n=>n==null || !Number.isFinite(n) ? '—' :
  (Math.abs(n)<1e-10?'0':String(+n.toFixed(4)||+n.toPrecision(3)));
const tickLabel = n=>Math.abs(n)<1e-12?'0':String(+n.toPrecision(10));
const seconds = t=>Number(t).toFixed(3)+' s';

export function pinTrial(state, body) {
  // Copy a single object's complete readings so a later reset, change of
  // quantity or edit to the mass cannot change the reference measurements.
  return {
    body:{...body}, runId:state.runId, lesson:state.lesson,
    samples:state.samples.map(({t,data})=>({t,data:{[body.id]:data[body.id]?.slice()}}))
  };
}

function appendSamples(trace,samples){
  const q=fields.get(trace.metric), {body, points}=trace;
  const factor=trace.metric.startsWith('p') ? body.mass : 1;
  for(let i=points.length;i<samples.length;i++){
    const {t,data}=samples[i];
    const raw=data[body.id]?.[q[3]];
    const value=Number.isFinite(raw)?raw*factor:null;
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

export function plotRows(traces) {
  const header=traces.map(({runId,body,metric})=>{
    const key=['trial',runId,body.label,metric,fields.get(metric)[2]].join('_');
    return key.toLowerCase().replace(/[^a-z0-9]+/g,'_');
  });
  const data=alignTraces(traces).map(row=>row.map(v=>v==null?'':+v.toPrecision(10)));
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

export function plotBounds(traces, steps) {
  let lo=Infinity,hi=-Infinity,end=0;
  for(const trace of traces){
    lo=Math.min(lo,trace.min); hi=Math.max(hi,trace.max);
    end=Math.max(end,trace.points.at(-1)?.t||0);
  }
  if(!Number.isFinite(lo)||!Number.isFinite(hi)||(hi===0&&lo===0)){
    return {lo:0,hi:1,ticks:[0,.5,1],end};
  }
  // Keep a meaningful scale for a stationary or nearly stationary object.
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
function draw(canvas,traces,expanded=false,selected=null){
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
  const axis=plotBounds(traces,expanded?5:h>90?3:2);
  const end=axis.end;
  const duration=end>0?end:1;
  c.font=(expanded?'12':'10')+'px Inter, Arial, sans-serif';
  const labels=axis.ticks.map(tickLabel);
  const left=Math.ceil(Math.max(...labels.map(s=>c.measureText(s).width)))+9;
  const right=w-(expanded?18:9),top=expanded?14:8,bottom=h-(expanded?28:19);
  const x=t=>left+(right-left)*t/duration;
  const y=v=>bottom-(v-axis.lo)*(bottom-top)/(axis.hi-axis.lo);
  const line=(a,b,u,v,color)=>{
    c.beginPath();c.moveTo(a,b);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=1;c.stroke();
  };
  c.fillStyle='#62758c';
  c.textAlign='right';
  c.textBaseline='middle';
  axis.ticks.forEach((v,i)=>{
    const py=y(v);
    line(left,py,right,py,v===0?'#b8c6da':'#e4eaf2');
    c.fillText(labels[i],left-7,py);
  });
  const n=Math.min(7,Math.max(2,Math.floor((right-left)/(expanded?82:61))));
  const ticks=timeTicks(duration,n);
  for(const t of ticks){
    const px=x(t);
    line(px,top,px,bottom,'#e8edf4');
    c.textAlign=t===duration?'right':t===0?'left':'center';
    const label=t===duration?String(+t.toFixed(3))+' s':tickLabel(t);
    c.fillText(label,px,h-(expanded?10:5));
  }
  if(!traces.some(t=>Number.isFinite(t.min))){
    c.font='500 '+(expanded?14:11)+'px Inter, Arial, sans-serif';
    c.textAlign='center';
    const message=expanded?'Run a trial to see your measurements':'Run a trial to plot data';
    const cx=(left+right)/2,cy=(top+bottom)/2;
    const tw=Math.min(w-6,c.measureText(message).width+16);
    c.fillStyle='#fff';c.fillRect(cx-tw/2,cy-10,tw,20);
    c.fillStyle='#60728a';c.fillText(message,cx,cy,tw-8);
  }
  c.lineJoin='round';c.lineCap='round';
  traces.forEach(({points},i)=>{
    c.beginPath();
    let drawing=false;
    for(const {t,value} of points){
      if(value==null){drawing=false;continue}
      if(drawing)c.lineTo(x(t),y(value));else c.moveTo(x(t),y(value));
      drawing=true;
    }
    c.lineWidth=expanded?2.6:2;
    c.setLineDash(i?[6,5]:[]);
    c.strokeStyle=colors[i];c.stroke();c.setLineDash([]);
    if(!expanded&&points.at(-1)?.value!=null){
      c.beginPath();c.arc(x(points.at(-1).t),y(points.at(-1).value),3,0,2*Math.PI);
      c.fillStyle=colors[i];c.fill();
    }
  });
  if(selected){
    const px=x(selected[0]);
    c.setLineDash([3,4]);line(px,top,px,bottom,'#71849a');c.setLineDash([]);
    selected.slice(1).forEach((value,i)=>{
      if(value==null)return;
      c.beginPath();c.arc(px,y(value),i?4:6,0,2*Math.PI);
      c.lineWidth=1.6;c.strokeStyle='white';c.fillStyle=colors[i];c.fill();c.stroke();
    });
  }
  return {left,right,duration};
}

function populate(select){
  for(const q of quantities)select.add(new Option(caption(q),q[0]));
}
const key=id=>'body:'+id;
const label=trace=>'Trial '+trace.runId+' · '+trace.body.label;

export function createPlots({$,icon,dialog,download}){
  let state,metric='speed',pinned=null,compare='none';
  let traces=[];
  const canvas=$('#chart');
  const header=$('#sensor .chart .row');
  header.classList.add('plotHeader');
  header.innerHTML='<select id="quantity" aria-label="Graph quantity"></select>'+
    '<button id="expandPlot" type="button" class="small" title="Expand graph and compare trials">'+icon('Maximize2')+'Compare</button>';
  const compact=$('#quantity');
  populate(compact);
  const legend=document.createElement('div');
  legend.className='plotKey';
  legend.hidden=true;
  canvas.after(legend);

  const current=()=>state.bodies.find(body=>body.id===state.sensor);
  const samePin=()=>pinned && !state.edit && state.runId===pinned.runId && state.sensor===pinned.body.id;
  const active=()=>!state.edit&&current()&&state.samples.length;
  const reference=()=>state.bodies.find(body=>body.id!==state.sensor&&key(body.id)===compare);

  // Each trial appends to a single sample array until reset. Only process new
  // points during playback and let reset release the old series naturally.
  const cache=new WeakMap();
  function series(source,body){
    if(!cache.has(source.samples))cache.set(source.samples,new Map());
    const byId=cache.get(source.samples);
    const trace=byId.get(body.id);
    if(trace&&trace.metric===metric&&trace.points.length<=source.samples.length)
      return appendSamples(trace,source.samples);
    const next=makeTrace(source,body,metric);
    byId.set(body.id,next);
    return next;
  }

  function update(next){
    // Keep the pin available, but avoid overlaying an unrelated experiment.
    if(state?.samples!==next.samples && pinned)compare=pinned.lesson===next.lesson?'pinned':'none';
    state=next;
    if(compare==='pinned'&&(!pinned||samePin()))compare='none';
    if(compare!=='pinned'&&compare!=='none'&&!reference())compare='none';
    traces=[];
    if(active())traces.push(series(state,current()));
    if(compare==='pinned')traces.push(series(pinned,pinned.body));
    else if(reference()&&active())traces.push(series(state,reference()));
    const summary=traces.length>1?traces.map(label).join(' / '):
      pinned?'Pinned · '+label(pinned):'';
    if(legend.dataset.summary!==summary){
      legend.dataset.summary=summary;
      if(traces.length>1){
        legend.replaceChildren(...traces.map(trace=>{
          const s=document.createElement('span');
          s.textContent=label(trace);
          return s;
        }));
      }else legend.textContent=summary;
    }
    legend.hidden=!summary;
    if(compact.value!==metric)compact.value=metric;
    const description=caption(fields.get(metric))+' against time in seconds'+
      (traces.length?' · '+traces.map(label).join(' and '):'');
    if(canvas.getAttribute('aria-label')!==description)canvas.setAttribute('aria-label',description);
    resize();
  }

  function resize(){draw(canvas,traces)}
  compact.onchange=()=>{metric=compact.value;update(state)};
  $('#expandPlot').onclick=expand;
  canvas.onclick=expand;

  function expand(){
    if(!state)return;
    dialog('Trial graph',
      '<div class="plotControls">'+
        '<label>Quantity<select id="plotQuantity"></select></label>'+
        '<label>Compare with<select id="plotCompare"></select></label>'+
      '</div>'+
      '<div id="plotReadings"></div>'+
      '<canvas id="plotCanvas" role="img"></canvas>'+
      '<div class="plotCursor"><output id="plotStamp" for="plotTime"></output>'+
        '<input type="range" id="plotTime" aria-label="Inspect sample time" min="0" step="1">'+
        '<span>Time (s)</span></div>'+
      '<div class="plotActions">'+
        '<button class="alt" id="pinPlot">'+icon('History')+'<span></span></button>'+
        '<button class="soft" id="unpinPlot" aria-label="Clear pinned trial" title="Clear pinned trial">'+icon('Trash2')+'</button>'+
        '<button class="primary" id="plotCsv">'+icon('FileDown')+'Export CSV</button>'+
      '</div><p id="plotTip"></p>',
      'wide plotDialog');
    const chart=$('#plotCanvas'), slider=$('#plotTime'), stamp=$('#plotStamp');
    const select=$('#plotCompare'), quantity=$('#plotQuantity'), pin=$('#pinPlot');
    const csv=$('#plotCsv'), remove=$('#unpinPlot'), tip=$('#plotTip');
    populate(quantity);
    let rows=[],outputs=[],area;
    function inspect(){
      const index=Number(slider.value);
      const row=rows[index];
      const unit=fields.get(metric)[2];
      slider.style.setProperty('--value',100*index/Math.max(1,rows.length-1)+'%');
      stamp.textContent=row?seconds(row[0]):'—';
      outputs.forEach((el,i)=>{
        const value=row?.[i+1];
        el.textContent=value==null?'—':number(value)+' '+unit;
      });
      slider.setAttribute('aria-valuetext',[stamp.textContent,...outputs.map(e=>e.textContent)].join(', '));
      area=draw(chart,traces,true,row);
    }
    function refresh(){
      const previous=rows[Number(slider.value)]?.[0];
      update(state);
      quantity.value=metric;
      select.replaceChildren(new Option('None','none'));
      if(pinned&&!samePin())select.add(new Option('Pinned · '+label(pinned),'pinned'));
      for(const b of state.bodies){
        if(b.id!==state.sensor)select.add(new Option(b.label+' · '+number(b.mass)+' kg',key(b.id)));
      }
      select.disabled=select.length===1;
      select.value=compare;
      const unchanged=samePin()&&state.samples.length===pinned.samples.length;
      pin.disabled=!active()||!!unchanged;
      pin.querySelector('span').textContent=unchanged?'Trial pinned':pinned?'Replace pin':'Pin trial';
      remove.hidden=!pinned;
      rows=alignTraces(traces);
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
      outputs=traces.map((trace,i)=>{
        const cell=document.createElement('div'), name=document.createElement('b');
        const meta=document.createElement('small'), value=document.createElement('strong');
        name.textContent=label(trace);
        meta.textContent=trace.lesson+' · '+number(trace.body.mass)+'\u00a0kg';
        cell.append(name,meta,value);readings.append(cell);
        return value;
      });
      chart.setAttribute('aria-label',caption(fields.get(metric))+' against time in seconds for '+traces.map(label).join(' and '));
      tip.textContent=pinned?'Pinned '+label(pinned)+' · '+pinned.lesson+'. '+(samePin()?'Reset and run again to compare.':compare==='pinned'?'A dash means that trial has no reading at the selected time.':'Select the pinned trial to compare it with a new run.'):
        'Pin the tracked object before resetting to compare two trials. Move the time slider to read exact samples.';
      if(!active())tip.textContent=current()?'Run the experiment to record the selected quantity.':'Add an unpinned moving object and run an experiment.';
      inspect();
    }
    pin.onclick=()=>{
      if(!active())return;
      pinned=pinTrial(state,current());
      if(compare==='pinned')compare='none';
      refresh();
    };
    remove.onclick=()=>{pinned=null;refresh()};
    quantity.onchange=()=>{metric=quantity.value;refresh()};
    select.onchange=()=>{compare=select.value;refresh()};
    slider.oninput=inspect;
    csv.onclick=()=>download(plotRows(traces),'Fieldlab-'+metric+'-trial-'+traces[0].runId+'.csv');
    function point(event){
      if(!rows.length||!area)return;
      const px=event.clientX-chart.getBoundingClientRect().left;
      const t=area.duration*(px-area.left)/(area.right-area.left);
      let low=0,high=rows.length-1;
      while(low<high){
        const mid=(low+high)>>1;
        if(rows[mid][0]<t)low=mid+1;else high=mid;
      }
      if(low>0&&t-rows[low-1][0]<rows[low][0]-t)low--;
      if(low!==+slider.value){slider.value=low;inspect()}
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
