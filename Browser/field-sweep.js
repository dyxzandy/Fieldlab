import {fieldAt,magnetPoles,POLE_RADIUS,WIRE_RADIUS} from './magnetism.js';
import {sourceName} from './field-design.js';
import {sweepAxis} from './sweep.js';

const metrics={magnitude:'Field strength |B|',x:'Horizontal field Bₓ',y:'Vertical field Bᵧ'};
const fmt=value=>String(+value.toPrecision(5));
const cm=value=>fmt(100*value)+' cm';
const percent=f=>(100*f).toFixed(5)+'%';
// Avoid autoscaling a symmetry line to floating-point cancellation noise.
const clean=v=>Math.abs(v)<1e-12?0:v;

function scanAxes({sources,probe,bounds,selected}){
  const spatial=['x','y'].map(key=>{
    const horizontal=key==='x',fixed=horizontal?'y':'x';
    const lo=horizontal?bounds.left:bounds.bottom,hi=horizontal?bounds.right:bounds.top;
    return {key,label:'Probe '+key.toUpperCase(),unit:'cm',scale:100,
      at:probe[key],min:Math.min(lo,probe[key]),max:Math.max(hi,probe[key]),steps:400,
      note:fixed.toUpperCase()+' stays at '+cm(probe[fixed])+'.'}
  });
  const inputs=sources.map(s=>{
    const wire=s.kind==='wire';
    return {key:'source:'+s.id,id:s.id,label:sourceName(s)+(wire?' current':' pole strength'),
      unit:wire?'A':'A·m',scale:1,at:s.strength,min:wire?-20:.1,max:20,steps:wire?400:199,
      note:'Probe fixed at ('+cm(probe.x)+', '+cm(probe.y)+').'}
  });
  inputs.sort((a,b)=>(b.id===selected)-(a.id===selected));
  return [...spatial,...inputs]
}

// At a wide zoom, a wire can be narrower than the sampling interval. Include
// the exact wire edges and center, and resolve the softened poles of each bar.
function landmarks({sources,probe},key){
  const fixed=key==='x'?'y':'x',values=[];
  for(const source of sources){
    if(source.kind==='wire'){
      const offset=probe[fixed]-source[fixed];
      const edge=Math.sqrt(Math.max(0,WIRE_RADIUS**2-offset**2));
      values.push(source[key],source[key]-edge,source[key]+edge)
    }else{
      for(const pole of Object.values(magnetPoles(source))){
        const peak=Math.hypot(probe[fixed]-pole[fixed],POLE_RADIUS)/Math.SQRT2;
        values.push(pole[key],pole[key]-peak,pole[key]+peak)
      }
    }
  }
  return values
}

// Keep an exact point for the current setting, including off-grid probe
// coordinates and small circuit currents. Add the origin to signed scans.
function scanValues({min,max,steps,at},extra){
  const values=Array.from({length:steps+1},(_,i)=>+(min+(max-min)*i/steps).toPrecision(13));
  for(const v of [...extra,0,at]){
    if(v<min||v>max)continue;
    const i=values.findIndex(x=>Math.abs(x-v)<1e-12);
    if(i<0)values.push(v);
    else values[i]=v
  }
  return values.sort((a,b)=>a-b)
}

// A scan only changes its own working copy. The chart, readouts and CSV
// all use the same samples, including the fields of the other sources.
export function sampleField(state,key='x'){
  const axis=scanAxes(state).find(a=>a.key===key);
  const sources=state.sources.map(s=>({...s})),probe={...state.probe};
  const source=sources.find(s=>s.id===axis.id);
  const points=scanValues(axis,source?[]:landmarks(state,key)).map(value=>{
    if(source)source.strength=value;
    else probe[key]=value;
    const field=fieldAt(sources,probe.x,probe.y),x=clean(field.x),y=clean(field.y);
    return {value,px:probe.x,py:probe.y,x,y,magnitude:Math.hypot(x,y)}
  });
  return {axis,points,start:points.findIndex(p=>p.value===axis.at)}
}

export function fieldCSV({axis,points}){
  const field=axis.unit==='A'?'current_A':'pole_strength_A_m';
  const extra=axis.id==null?[]:['source_id',field];
  return [['probe_x_m','probe_y_m',...extra,'B_magnitude_uT','Bx_uT','By_uT'],
    ...points.map(p=>[p.px,p.py,...(extra.length?[axis.id,p.value]:[]),p.magnitude,p.x,p.y]
      .map(n=>+n.toPrecision(12)))]
}

export function chart(root,{axis,points},metric,inspect,label=metrics[metric]+" in µT"){
  const y=metric==='magnitude'&&points.every(p=>!p.magnitude)?
    {min:0,max:1,ticks:[0,.25,.5,.75,1]}:sweepAxis(points.map(p=>p[metric]).filter(Number.isFinite).concat(points.some(p=>Number.isFinite(p[metric]))?[]:[0]));
  const xf=v=>(v-axis.min)/(axis.max-axis.min),yf=v=>(y.max-v)/(y.max-y.min);
  const first=axis.min*axis.scale,last=axis.max*axis.scale;
  const xticks=sweepAxis([first,last]).ticks.filter(v=>v>=first&&v<=last);
  if(axis.unit==='A·m')xticks.unshift(first);
  let pen=false;
  const path=points.map(p=>{
    if(!Number.isFinite(p[metric])){pen=false;return ''}
    const point=(pen?'L':'M')+xf(p.value)*1000+','+yf(p[metric])*1000;pen=true;return point
  }).join(' ');
  const rule=(v,pos,h)=>'<div class="sweep'+(h?'H':'V')+(v===0?' zero':'')+'" style="'+
    (h?'top':'left')+':'+percent(pos)+'"><span>'+fmt(v)+'</span></div>';
  root.innerHTML=y.ticks.map(v=>rule(v,yf(v),true)).join('')+
    xticks.map(v=>rule(v,xf(v/axis.scale),false)).join('')+
    '<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">'+
    '<path d="'+path+'" fill="none" stroke="currentColor" stroke-width="2.4" vector-effect="non-scaling-stroke"/>'+
    '</svg><div class="sweepCursor"></div><i></i>';
  root.setAttribute('aria-label',label+' against '+axis.label+' in '+axis.unit);
  const cursor=root.querySelector('.sweepCursor'),dot=root.querySelector('i');
  function pick(event){
    const box=root.getBoundingClientRect();
    const v=axis.min+(event.clientX-box.left)/box.width*(axis.max-axis.min);
    const nearest=points.reduce((best,p,i)=>Math.abs(p.value-v)<Math.abs(points[best].value-v)?i:best,0);
    inspect(nearest)
  }
  root.onpointerdown=e=>{
    if(e.button!==0)return;
    root.setPointerCapture(e.pointerId);
    pick(e)
  };
  root.onpointermove=e=>{if(e.pointerType==='mouse'||root.hasPointerCapture(e.pointerId))pick(e)};
  return p=>{
    cursor.style.left=dot.style.left=percent(xf(p.value));
    dot.hidden=!Number.isFinite(p[metric]);
    if(!dot.hidden)dot.style.top=percent(yf(p[metric]))
  }
}

export function openFieldSweep({sources,probe,selected,bounds,dialog,icon,download}){
  const state={sources,probe,selected,bounds};
  const selector=id=>'<span><select id="'+id+'"></select>'+icon('ChevronDown')+'</span>';
  dialog('Magnetic field graph',
    '<div class="fieldAxes"><label>X axis'+selector('fieldSweepX')+'</label>'+
      '<label>Y axis'+selector('fieldSweepY')+'</label></div>'+
    '<div id="fieldScanValues"><div><span id="fieldScanLabel"></span><strong id="fieldScanInput"></strong></div>'+
      '<div><span id="fieldMetric"></span><strong id="fieldScanOutput"></strong></div></div>'+
    '<div class="sweepPlot"><div id="fieldScanGraph" role="img"></div><span class="sweepAxis"></span></div>'+
    '<div class="fieldScanCursor"><input type="range" id="fieldScanPoint" min="0" step="1">'+
      '<button class="soft" id="fieldScanReset" title="Show the original sample">'+icon('LocateFixed')+'Original</button></div>'+
    '<div class="fieldScanActions"><p id="fieldScanNote"></p>'+
      '<button class="primary" id="fieldScanCSV">'+icon('FileDown')+'Export CSV</button></div>',
    'sweepDialog fieldSweep');
  const $=s=>document.querySelector('.fieldSweep '+s);
  const x=$('#fieldSweepX'),y=$('#fieldSweepY'),slider=$('#fieldScanPoint'),reset=$('#fieldScanReset');
  for(const a of scanAxes(state))x.add(new Option(a.label+' ('+a.unit+')',a.key));
  for(const [key,label] of Object.entries(metrics))y.add(new Option(label+' (µT)',key));
  let data,mark;
  function inspect(index){
    const p=data.points[index],{scale,unit}=data.axis;
    const setting=fmt(p.value*scale)+' '+unit,reading=fmt(p[y.value])+' µT';
    $('#fieldScanInput').textContent=setting;
    $('#fieldScanOutput').textContent=reading;
    slider.value=index;
    reset.disabled=index===data.start;
    slider.style.setProperty('--value',percent(index/(data.points.length-1)));
    slider.setAttribute('aria-valuetext',setting+', '+metrics[y.value]+' '+reading);
    mark(p)
  }
  function draw(){
    $('#fieldMetric').textContent=metrics[y.value];
    mark=chart($('#fieldScanGraph'),data,y.value,inspect);
    inspect(+slider.value)
  }
  function scan(){
    data=sampleField(state,x.value);
    const {axis}=data;
    $('#fieldScanLabel').textContent=axis.label;
    $('.sweepAxis').textContent=axis.label+' ('+axis.unit+')';
    $('#fieldScanNote').textContent=axis.note+' Drag across the graph to inspect samples.';
    slider.setAttribute('aria-label','Inspect '+axis.label);
    slider.max=data.points.length-1;
    slider.value=data.start;
    draw()
  }
  x.onchange=scan;
  y.onchange=draw;
  slider.oninput=()=>inspect(+slider.value);
  reset.onclick=()=>inspect(data.start);
  $('#fieldScanCSV').onclick=()=>download(fieldCSV(data),'Fieldlab-magnetic-field.csv');
  scan()
}
