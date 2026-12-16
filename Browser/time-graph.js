import {title,transient} from './circuit.js';
import {chart} from './field-sweep.js';
import {axisControl,scanDialog} from './scan.js';

const fields={voltage:['Voltage','V'],current:['Current','A'],power:['Power','W'],energy:['Stored energy','J'],charge:['Charge','C']};
const reactive=p=>['Capacitor','Inductor'].includes(p.kind);
const steps=500;
const csvName='Fieldlab-time-graph.csv';
const formatted=(v,unit)=>Number.isFinite(v)?String(+v.toPrecision(5))+' '+unit:'—';
const value=(p,key)=>p.floating&&key!=='current'?null:p[key];
const defaultMetric=p=>['Inductor','Ammeter','Resistor','Rheostat'].includes(p.kind)?'current':'voltage';
const available=p=>Object.keys(fields).filter(k=>k==='charge'?p.kind==='Capacitor':k==='energy'?reactive(p):true);

function starts(c){
  if(!c.parts.some(reactive))return [['zero','Steady DC']];
  const options=[['zero','Energize from zero']];
  if(c.parts.some(p=>p.holding&&p.charge))options.push(['held','Hold charge']);
  const switches=c.parts.filter(p=>p.kind==='Switch');
  const matched=[5,6].includes(c.lesson)&&switches.some(p=>p.id===5&&p.closed)&&switches.some(p=>p.id===7&&!p.closed);
  if(matched)options.push(['switch:5,7','Discharge through resistor']);
  for(const p of switches)options.push(['switch:'+p.id,(p.closed?'Open ':'Close ')+title(p)]);
  return options
}

// Keep the probe on the same branch while adjusting e.g. the supply or
// resistor. Picking another storage element moves the probe to that element.
export function timeSettings(c,id,previous){
  if(!c.parts.length)return null;
  const selected=c.parts.find(p=>p.id===id),storage=c.parts.find(reactive);
  const state=previous?.lesson===c.lesson&&previous.dynamic===!!storage?previous:null;
  const old=c.parts.find(p=>p.id===state?.device&&p.kind===state.kind);
  const target=selected&&id!==state?.selection&&(reactive(selected)||!storage)?selected:old||storage||selected||c.parts[0];
  const r=c.parts.find(p=>p.kind==='Resistor'||p.kind==='Rheostat')?.value||100;
  const tau=!storage?1:storage.kind==='Capacitor'?storage.value*r/1e6:storage.value/(1000*r);
  const choices=starts(c);
  const held=choices.some(([key])=>key==='held');
  const mode=held&&(!state||state.mode==='zero'&&!state.held)?'held':
    choices.some(([key])=>key===state?.mode)?state.mode:'zero';
  return {lesson:c.lesson,selection:id,dynamic:!!storage,device:target.id,kind:target.kind,
    metric:target===old?state.metric:defaultMetric(target),
    duration:state?.duration??+(5*tau).toPrecision(5),cursor:state?.cursor??(storage?steps/5:0),
    mode,choices,held}
}

// A circuit without reactive elements has no time dependence in this
// model. Reuse the DC solution instead of integrating a constant 501 times.
export function timeSamples(c,state){
  const {duration,mode,dynamic}=state;
  if(!Number.isFinite(duration)||duration<1e-7||duration>10000)
    return {error:'Enter a duration between 0.0000001 and 10,000 seconds.'};
  if(dynamic&&mode!=='held')return transient(c,duration,steps+1,mode);
  if(c.fault)return {error:c.status};
  const parts=c.parts.map(p=>({...p}));
  return {samples:Array.from({length:steps+1},(_,i)=>({t:duration*(i/steps),parts}))}
}

export function timeSeries(data,state){
  if(data.error)return {error:data.error};
  const index=data.samples[0].parts.findIndex(p=>p.id===state.device);
  const [label,unit]=fields[state.metric];
  const points=data.samples.map(s=>({value:s.t,reading:value(s.parts[index],state.metric)}));
  const note=!state.dynamic?'Steady DC stays constant over time. Add a capacitor or inductor to study a transient.':
    state.mode==='held'?'The isolated plates retain their charge. Choose a switch event to change the current path.':
    state.mode==='zero'?'Starts with no stored energy. The switches stay as drawn.':
    'Starts from steady DC, then switches at zero seconds. The circuit on the canvas stays unchanged.';
  const missing=points.every(p=>p.reading==null);
  return {points,label,unit,xlabel:'Time',xunit:'s',index:0,initial:state.cursor,reset:'Start',missing,
    note:missing?'This branch has no shared voltage reference. Check the wires.':note,
    rows:()=>[['time_s','component','voltage_V','current_A','power_W','stored_energy_J','charge_C'],...data.samples.map(s=>{
      const p=s.parts[index];
      return [s.t,title(p),value(p,'voltage'),value(p,'current'),value(p,'power'),reactive(p)?value(p,'energy'):'',p.kind==='Capacitor'?value(p,'charge'):'']
    })]}
}

export function timePanel(icon){
  const select=(id,label)=>'<span><select aria-label="'+label+'" id="'+id+'"></select>'+icon('ChevronDown')+'</span>';
  return '<section id="dcTime" aria-label="Circuit time graph" hidden>'+
    '<div class="row head"><h2>'+icon('ChartSpline')+'Time graph</h2>'+
    '<button id="dcTraceCsv" class="small" title="Export time graph CSV" aria-label="Export time graph CSV">'+icon('FileDown')+'CSV</button>'+
    '<button id="timeGraph" class="small" title="Expand time graph" aria-label="Expand time graph">'+icon('Maximize2')+'</button></div>'+
    '<div class="timeOptions">'+select('dcTraceDevice','Graph component')+select('dcTraceMetric','Graph reading')+'</div>'+
    '<div class="row timeReadout"><span id="dcTraceTime"></span><strong id="dcTraceValue"></strong></div>'+
    '<div id="dcTracePlot" role="slider" tabindex="0" aria-label="Inspect time" aria-valuemin="0" aria-valuemax="'+steps+'" title="Drag across the graph or use the arrow keys"></div>'+
    '<p id="dcTraceError" role="status" hidden></p>'+
    '<div class="timeOptions timeSetup">'+select('dcTraceStart','Graph start')+
    '<label title="Duration in seconds"><input type="number" aria-label="Graph duration in seconds" id="dcTraceDuration" min="0.0000001" max="10000" step="any">s</label></div></section>'
}

const optionList=pairs=>pairs.map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('');
const controls=($,prefix)=>({device:$('#'+prefix+'Device'),metric:$('#'+prefix+'Metric'),
  mode:$('#'+prefix+'Start'),duration:$('#'+prefix+'Duration')});

export function createTimeGraph(api){
  const {$,icon,download}=api;
  let circuit,state,samples,signature,inline;

  function sync(ui){
    const device=circuit.parts.find(p=>p.id===state.device);
    ui.device.innerHTML=optionList(circuit.parts.map(p=>[p.id,title(p)]));
    ui.device.value=state.device;
    ui.metric.innerHTML=optionList(available(device).map(k=>{
      const [label,unit]=fields[k];
      return [k,(ui===inline&&k==='energy'?'Energy':label)+' ('+unit+')']
    }));
    ui.metric.value=state.metric;
    ui.mode.innerHTML=optionList(state.choices.map(([k,label])=>[k,ui===inline&&k==='switch:5,7'?'Discharge':label]));
    ui.mode.disabled=!state.dynamic;ui.mode.value=state.mode;
    ui.mode.title=state.dynamic?state.choices.find(([k])=>k===state.mode)[1]:'Add a capacitor or inductor to see a changing signal.';
    ui.duration.value=state.duration;
  }
  function bind(ui){
    ui.device.onchange=()=>{
      const p=circuit.parts.find(p=>p.id===+ui.device.value);
      state.device=p.id;state.kind=p.kind;
      state.metric=defaultMetric(p);
      draw(ui)
    };
    ui.metric.onchange=()=>{state.metric=ui.metric.value;draw(ui)};
    ui.mode.onchange=()=>{state.mode=ui.mode.value;draw(ui)};
    ui.duration.onkeydown=e=>{if(e.key==='Enter')ui.duration.blur()};
    ui.duration.onfocus=()=>ui.duration.select();
    ui.duration.onchange=()=>{
      if(!ui.duration.checkValidity()||!Number.isFinite(ui.duration.valueAsNumber)){
        ui.duration.value=state.duration;return
      }
      state.duration=ui.duration.valueAsNumber;draw(ui)
    }
  }

  function expand(){
    const dialog=scanDialog(api,'Circuit time graph',
      '<div class="fieldAxes timeAxes">'+axisControl('timeStart','Start',[],icon)+
      axisControl('timeDevice','Component',[],icon)+axisControl('timeMetric','Reading',[],icon)+
      '<label>Duration (s)<input id="timeDuration" type="number" min="0.0000001" max="10000" step="any"></label></div>',csvName);
    const full=controls($,'time');
    full.dialog=dialog;bind(full);draw(full)
  }

  function preview(series){
    const plot=$('#dcTracePlot'),error=$('#dcTraceError'),exportButton=$('#dcTraceCsv');
    const message=series.error||(series.missing?series.note:'');
    error.hidden=!message;error.textContent=message;
    plot.hidden=$('.timeReadout').hidden=!!message;
    exportButton.disabled=!!series.error;
    exportButton.onclick=()=>download(series.rows(),csvName);
    if(message)return;
    const {points,label,unit}=series;
    const axis={min:0,max:state.duration,label:'Time',scale:1,unit:'s'};
    const mark=chart(plot,{axis,points},'reading',inspect,label+' '+unit);
    function inspect(i){
      state.cursor=i;
      const p=points[i],x=formatted(p.value,'s'),y=formatted(p.reading,unit);
      $('#dcTraceTime').textContent=x;$('#dcTraceValue').textContent=y;
      plot.setAttribute('aria-valuenow',i);
      plot.setAttribute('aria-valuetext',x+', '+label+' '+y);
      mark(p)
    }
    plot.onkeydown=e=>{
      const i=state.cursor,n=e.shiftKey?10:1;
      const next={ArrowLeft:i-n,ArrowRight:i+n,ArrowDown:i-n,ArrowUp:i+n,PageDown:i-50,PageUp:i+50,Home:0,End:steps}[e.key];
      if(next==null)return;
      e.preventDefault();e.stopPropagation();inspect(Math.max(0,Math.min(steps,next)))
    };
    inspect(state.cursor);
    return inspect
  }

  // Neither the selection nor a move/resize changes the circuit equations.
  // Use the very same solved samples for the small graph, dialog and CSV.
  function draw(ui){
    const key=JSON.stringify([state.mode,state.duration,
      circuit.parts.map(p=>[p.id,p.kind,p.value,p.closed,p.charge,p.tripped]),circuit.wires]);
    if(signature!==key){
      samples=timeSamples(circuit,state);
      signature=key
    }
    sync(inline);
    const series=timeSeries(samples,state);
    const inspect=preview(series);
    if(ui.dialog){sync(ui);ui.dialog({...series,onInspect:inspect})}
  }

  function update(c,id){
    circuit=c;
    state=timeSettings(c,id,state);
    $('#dcTime').hidden=!state;
    if(!state)return;
    inline=controls($,'dcTrace');bind(inline);
    $('#timeGraph').onclick=expand;
    draw(inline)
  }
  return {update,reset(){state=samples=signature=null}}
}
