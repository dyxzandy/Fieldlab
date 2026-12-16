import {solve, title} from './circuit.js';

// Inspector and sweep use the same limits and increments.
export const ranges={
  Battery:['Supply voltage','V',12,.1],
  Resistor:['Resistance','Ω',1000,1],
  Rheostat:['Resistance','Ω',500,1],
  Lamp:['Lamp resistance','Ω',1000,1],
  Capacitor:['Capacitance','µF',10000,1],Inductor:['Inductance','mH',10000,1],
  Thermistor:['Temperature','°C',100,1,0],LDR:['Illuminance','lx',10000,1],
  Fuse:['Current rating','mA',2000,1,10]
};

const metrics={current:['Current','A'],voltage:['Voltage','V'],power:['Power','W']};
const pointLimit=41;
const byId=(c,id)=>c.parts.find(p=>p.id===id);
const probeMetric=p=>p.kind==='Voltmeter'?'voltage':p.kind==='Lamp'?'power':'current';

// The initial range includes the live setting in the common classroom setups.
// Narrow spans stay on the same discrete steps as the component inspector.
export function sweepRange(p){
  if(p.kind==='Battery')return {from:1,to:12,steps:12};
  const end=ranges[p.kind][2],center=Math.round(p.value);
  const half=Math.max(5,Math.round(center/10)*5);
  const from=Math.max(ranges[p.kind][4]??1,center-half),to=Math.min(end,center+half);
  return {from,to,steps:Math.min(11,to-from+1)}
}

export function initialSweep(c,selected){
  const first=k=>c.parts.find(p=>p.kind===k);
  const battery=first('Battery');
  if(!battery)return {error:'Add a battery to your circuit to explore voltage, current and power.'};
  const lamp=first('Lamp');
  const probe=byId(c,selected);
  const input=(['Thermistor','LDR','Fuse'].includes(probe?.kind)&&probe)||(c.lesson===3&&lamp&&first('Rheostat'))||battery;
  const output=(input!==battery&&lamp)||byId(c,selected)||first('Resistor')||first('Ammeter')||lamp||battery;
  const metric=c.lesson===1&&output.kind==='Resistor'?'voltage':probeMetric(output);
  return {input:input.id,output:output.id,metric,...sweepRange(input)}
}

export function sampleCircuit(c,{input,output,metric,from,to,steps}){
  // solve() writes all branch readings. This working copy never enters the
  // view, undo history or notebook. Wires are only read by the DC solver.
  const model={parts:c.parts.map(p=>({...p})),wires:c.wires};
  const source=byId(model,input),probe=byId(model,output);
  if(!source||!ranges[source.kind]||!probe||!Object.hasOwn(metrics,metric))
    return {error:'Choose the setting and the component to measure.'};
  const [,unit,max,step,min=1]=ranges[source.kind],scale=1/step;
  if(![from,to].every(x=>x>=min&&x<=max&&Number.isInteger(x*scale)))
    return {error:'Enter values from '+min+' to '+max+' '+unit+' in steps of '+step+' '+unit+'.'};
  if(from>=to)return {error:'Choose an end value greater than the start value.'};
  const span=Math.round((to-from)*scale),limit=Math.min(pointLimit,span+1);
  if(!Number.isInteger(steps)||steps<2||steps>limit)
    return {error:'Choose 2 to '+limit+' points for this range.'};
  const points=[];
  for(let i=0;i<steps;i++){
    // Each point starts with the same disconnected plates and links.
    // Testing a fuse rating always installs a fresh fuse for that point.
    for(const [j,p] of model.parts.entries()){
      if(p.kind==='Capacitor')p.charge=c.parts[j].charge;
      if(p.kind==='Fuse'){
        p.tripped=p!==source&&c.parts[j].tripped;
        p.tripRating=c.parts[j].tripRating
      }
    }
    const x=(from*scale+Math.round(span*i/(steps-1)))/scale;
    source.value=x;
    solve(model);
    if(model.fault)return {error:model.status+'. Check the wiring and try again.'};
    if((probe.floating&&metric!=='current')||!Number.isFinite(probe[metric]))
      return {error:'The terminals of '+title(probe)+' have no shared voltage reference. Check the wiring or choose another component.'};
    points.push({x,y:probe[metric]});
  }
  return {points,unit,source:title(source),probe:title(probe),metric,status:model.status}
}

export function sweepCSV({points,unit,source,probe,metric}){
  return [['varied_component',({V:'voltage_V','Ω':'resistance_ohm','°C':'temperature_degC',lx:'illuminance_lx',mA:'rating_mA',mH:'inductance_mH','µF':'capacitance_uF'})[unit],'measured_component',metric+'_'+metrics[metric][1]],
    ...points.map(({x,y})=>[source,x,probe,+y.toPrecision(12)])]
}

function nearest(points,x){
  return points.reduce((best,p,i)=>Math.abs(p.x-x)<Math.abs(points[best].x-x)?i:best,0)
}

// Expand a flat series, include zero if near the measured range and round
// grid ticks relative to their spacing rather than the absolute magnitude.
export function sweepAxis(values){
  let lo=Math.min(...values),hi=Math.max(...values);
  if(hi===0&&lo===0)return {min:-1,max:1,ticks:[-1,-.5,0,.5,1]};
  const width=hi-lo;
  if(width<=1e-9*Math.max(Math.abs(hi),Math.abs(lo))){
    const mid=(hi+lo)/2,pad=.2*Math.abs(mid);
    lo=mid-pad;hi=mid+pad
  }else{
    if(lo>0&&lo<width*.4)lo=0;
    if(hi<0&&-hi<width*.4)hi=0;
  }
  const base=10**Math.floor(Math.log10((hi-lo)/4));
  const step=([1,2,2.5,5].find(v=>v*base>=(hi-lo)/4)??10)*base;
  const a=Math.floor(lo/step+1e-8),b=Math.ceil(hi/step-1e-8);
  const ticks=Array.from({length:b-a+1},(_,i)=>+((a+i)*step).toPrecision(13));
  return {min:ticks[0],max:ticks.at(-1),ticks}
}

// Display the same SI units used by the circuit inspector and CSV. Preserve
// small nonzero readings and negative signs, including reversed probes.
const number=y=>+y.toPrecision(6)+'';
const tickLabel=y=>(''+y).length>7?y.toExponential(1).replace('.0e','e'):y;
const percent=f=>+(100*f).toFixed(5)+'%';
function graphHTML({points,unit,source}){
  const {min,max,ticks}=sweepAxis(points.map(p=>p.y));
  const start=points[0].x,end=points.at(-1).x;
  const xf=x=>(x-start)/(end-start),yf=y=>(max-y)/(max-min);
  const path=points.map(({x,y})=>[xf(x)*1000,yf(y)*1000].join(',')).join(' ');
  const grid=ticks.map(v=>'<div class="sweepH" style="top:'+percent(yf(v))+'"><span>'+tickLabel(v)+'</span></div>').join('');
  const columns=Math.min(4,points.length-1);
  const labels=Array.from({length:columns+1},(_,i)=>{
    const point=points[Math.round(i*(points.length-1)/columns)];
    return '<div class="sweepV" style="left:'+percent(xf(point.x))+'"><span>'+point.x+'</span></div>'
  }).join('');
  const dots=points.map(({x,y})=>'<i style="left:'+percent(xf(x))+';top:'+percent(yf(y))+'"></i>').join('');
  return '<div class="sweepPlot">'+
    '<div id="sweepChart" role="slider" aria-label="Choose a '+source+' setting in '+unit+'" tabindex="0" aria-valuemin="'+start+'" aria-valuemax="'+end+'">'+
    grid+labels+'<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">'+
    '<defs><linearGradient id="sweepFill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".14"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>'+
    '<polygon points="0,1000 '+path+' 1000,1000" fill="url(#sweepFill)"/>'+
    '<polyline points="'+path+'" fill="none" stroke="currentColor" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>'+
    '</svg>'+dots+'<div class="sweepCursor"></div></div>'+
    '<span class="sweepAxis">'+source+' ('+unit+')</span></div>'
}

function tableHTML({points,unit,metric}){
  return '<div class="sweepScroll"><table aria-label="Sweep data"><thead><tr><th>Input ('+unit+')</th><th>'+metrics[metric][0]+' ('+metrics[metric][1]+')</th></tr></thead><tbody>'+
    points.map(({x,y},i)=>'<tr data-sample="'+i+'"><td><button aria-pressed="false">'+x+'</button></td><td>'+number(y)+'</td></tr>').join('')+
    '</tbody></table></div>'
}

function controls(c){
  const options=parts=>parts.map(p=>'<option value="'+p.id+'">'+title(p)+'</option>').join('');
  const metricOptions=Object.entries(metrics).map(([key,[label,unit]])=>'<option value="'+key+'">'+label+' ('+unit+')</option>').join('');
  return '<p class="sweepIntro">Preview a range of settings. Your circuit changes only when you apply a point.</p>'+
    '<div class="sweepControls">'+
      '<label class="sweepSource">Vary<select id="sweepInput">'+options(c.parts.filter(p=>ranges[p.kind]))+'</select></label>'+
      '<label class="sweepProbe">Measure on<select id="sweepOutput">'+options(c.parts)+'</select></label>'+
      '<label class="sweepQuantity">Reading<select id="sweepMetric">'+metricOptions+'</select></label>'+
      '<label><span id="sweepFromLabel">Start</span><input id="sweepFrom" type="number" inputmode="decimal" required></label>'+
      '<label><span id="sweepToLabel">End</span><input id="sweepTo" type="number" inputmode="decimal" required></label>'+
      '<label>Points<input id="sweepSteps" type="number" inputmode="numeric" min="2" max="'+pointLimit+'" step="1" required></label>'+
    '</div><p id="sweepError" role="alert" hidden></p>'+
    '<div id="sweepResult"><div class="sweepHead"><strong id="sweepCaption"></strong><output id="sweepReading"></output></div>'+
      '<div id="sweepViews"></div><div class="sweepActions">'+
      '<p id="sweepHint"></p><button id="sweepTableToggle" class="soft">Table</button>'+
      '<button id="sweepCSV" class="soft" title="Download all points as CSV">CSV</button>'+
      '<button id="sweepApply" class="primary">Apply point</button></div></div>'
}

export function openSweep(c,selected,{$,dialog,icon,download,apply}){
  const plan=initialSweep(c,selected);
  if(plan.error)return dialog('Circuit sweep','<p>'+plan.error+'</p>');
  dialog('Circuit sweep',controls(c),'sweepDialog');
  const input=$('#sweepInput'),output=$('#sweepOutput'),metric=$('#sweepMetric');
  const from=$('#sweepFrom'),to=$('#sweepTo'),steps=$('#sweepSteps');
  const result=$('#sweepResult'),error=$('#sweepError'),views=$('#sweepViews');
  const commit=$('#sweepApply'),toggle=$('#sweepTableToggle');
  input.value=plan.input;output.value=plan.output;metric.value=plan.metric;
  $('#sweepCSV').innerHTML=icon('FileDown')+'CSV';
  let chosen;

  function refresh(){
    const source=byId(c,+input.value);
    const data=sampleCircuit(c,{input:source.id,output:+output.value,metric:metric.value,
      from:from.valueAsNumber,to:to.valueAsNumber,steps:steps.valueAsNumber});
    result.hidden=!!data.error;
    error.hidden=!data.error;
    error.textContent=data.error||'';
    if(data.error){commit.disabled=true;return}
    const {points,unit}=data,[label,readingUnit]=metrics[data.metric];
    const hint=data.status==='Open circuit'?'The circuit is open.':
      points.every(p=>number(p.y)===number(points[0].y))?'This reading stays constant.':'Select a point or row to try a setting.';
    $('#sweepHint').textContent=hint;
    $('#sweepCaption').textContent=label+' ('+readingUnit+')';
    views.innerHTML=graphHTML(data)+tableHTML(data);
    $('#sweepCSV').onclick=()=>download(sweepCSV(data),'Fieldlab-sweep.csv');

    const chart=$('#sweepChart'),rows=views.querySelectorAll('tr[data-sample]'),dots=chart.querySelectorAll('i');
    const cursor=chart.querySelector('.sweepCursor'),scroll=views.querySelector('.sweepScroll');
    let index=-1;
    function revealRow(){
      if(!scroll.clientHeight)return;
      const row=rows[index],above=row.offsetTop-scroll.querySelector('thead').offsetHeight;
      const below=row.offsetTop+row.offsetHeight-scroll.clientHeight;
      if(above<scroll.scrollTop)scroll.scrollTop=above;
      else if(below>scroll.scrollTop)scroll.scrollTop=below;
    }
    toggle.onclick=()=>{
      toggle.textContent=views.classList.toggle('showTable')?'Graph':'Table';
      revealRow()
    };
    function select(i){
      i=Math.min(points.length-1,Math.max(0,i));
      if(i===index)return;
      if(index>=0){
        dots[index].classList.remove('active');
        rows[index].querySelector('button').setAttribute('aria-pressed','false')
      }
      index=i;
      const {x,y}=points[i],text=x+' '+unit+' → '+number(y)+' '+readingUnit;
      chosen=x;
      $('#sweepReading').textContent=text;
      chart.setAttribute('aria-valuenow',x);
      chart.setAttribute('aria-valuetext',text);
      cursor.style.left=dots[i].style.left;
      dots[i].classList.add('active');
      rows[i].querySelector('button').setAttribute('aria-pressed','true');
      revealRow();
      commit.textContent='Apply '+x+' '+unit;
      commit.disabled=source.value===x;
      commit.title=commit.disabled?'Already set to this value':'Set '+data.source+' to '+x+' '+unit;
      commit.onclick=()=>apply(source.id,x)
    }
    rows.forEach((row,i)=>row.onclick=()=>select(i));
    chart.onkeydown=e=>{
      const next={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:points.length-1}[e.key];
      if(next!==undefined){e.preventDefault();select(next)}
    };
    const pick=e=>{
      const rect=chart.getBoundingClientRect(),u=(e.clientX-rect.left)/rect.width;
      select(nearest(points,points[0].x+u*(points.at(-1).x-points[0].x)))
    };
    chart.onpointerdown=e=>{if(e.button===0){chart.setPointerCapture(e.pointerId);pick(e)}};
    chart.onpointermove=e=>{if(chart.hasPointerCapture(e.pointerId))pick(e)};
    select(nearest(points,chosen??source.value));
  }

  function setRange(){
    const source=byId(c,+input.value),defaults=sweepRange(source);
    const [,unit,max,step,min=1]=ranges[source.kind];
    for(const n of [from,to]){n.min=min;n.max=max;n.step=step}
    $('#sweepFromLabel').textContent='Start ('+unit+')';
    $('#sweepToLabel').textContent='End ('+unit+')';
    from.value=defaults.from;to.value=defaults.to;steps.value=defaults.steps;
    chosen=source.value;
    refresh()
  }
  input.onchange=setRange;
  output.onchange=()=>{metric.value=probeMetric(byId(c,+output.value));refresh()};
  metric.onchange=refresh;
  for(const n of [from,to,steps])n.oninput=refresh;
  setRange()
}
