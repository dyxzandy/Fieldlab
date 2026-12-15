import {labs,sourceName,fieldSetup,newSource,maxSources,fieldLimit} from './field-design.js';
import {fieldAt,BAR_WIDTH} from './magnetism.js';
import {fieldMap} from './field-map.js';
import {openFieldSweep} from './field-sweep.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const limit=v=>clamp(v,-fieldLimit,fieldLimit);
const nearZero=n=>Math.abs(n)<1e-9;
const fmt=n=>nearZero(n)?'0':String(+n.toPrecision(4));
const cm=n=>+(100*n).toFixed(2);
const name=kind=>kind==='magnet'?'Bar magnet':'Wire';
const columns=['reading','probe_x_m','probe_y_m','Bx_uT','By_uT','B_uT','direction_deg','source_id','source_kind','source_x_m','source_y_m','pole_strength_Am','current_A','bar_angle_deg','bar_length_m'];
const inside=(s,p)=>{
  if(s.kind!=='magnet')return false;
  const a=s.angle*Math.PI/180,dx=p.x-s.x,dy=p.y-s.y;
  return Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<s.length/2&&Math.abs(dy*Math.cos(a)-dx*Math.sin(a))<BAR_WIDTH/2
};
const art=kind=>kind==='wire'?'<span class="wireArt"></span>':'<span class="barArt"><b>S</b><b>N</b></span>';

export function magnetLab({$,icon,dialog,close,download,circuit}){
  const root=$('#maglab');
  let data=fieldSetup(),selected=1,active=false,toastTimer,history=[],future=[],records=[];
  const source=()=>data.sources.find(s=>s.id===selected);
  const snapshot=()=>JSON.stringify({data,selected});
  const design=()=>data;
  const pointControls=(key,label)=>'<div class="mgCoords">'+['x','y'].map(a=>
    '<label>'+a.toUpperCase()+'<input type="number" step="any" aria-label="'+label+' '+a.toUpperCase()+' in centimetres" data-coord="'+key+a+'"> cm</label>').join('')+'</div>';
  const toggles=[['lines','Lines','Spline'],['vectors','Vectors','MoveUpRight'],['grid','Grid','Grid3X3']];
  root.innerHTML=`
    <aside id="mgShelf">
      <h2>Equipment</h2>
      <div class="mgKit">${['magnet','wire'].map(k=>'<button data-add="'+k+'">'+art(k)+name(k)+'</button>').join('')}</div>
      <h3>On the canvas</h3><div id="mgSources"></div>
      <p>Drag a source to move it. Tap the grid to place the compass.</p>
    </aside>
    <section id="mgBench">
      <div id="mgToolbar">
        ${toggles.map(([key,label,i])=>'<button data-show="'+key+'" title="Show '+label.toLowerCase()+'">'+icon(i)+label+'</button>').join('')}
        <span></span><button id="mgOut" aria-label="Zoom out">${icon('Minus')}</button>
        <button id="mgFit" title="Fit all (0)">100%</button><button id="mgIn" aria-label="Zoom in">${icon('Plus')}</button>
      </div>
      <button id="mgTitle"><strong></strong><span></span>${icon('BookOpen')}</button>
      <div id="mgStage">
        <canvas id="mgCanvas" aria-label="Magnetic field map. Drag a magnet, wire or compass. Tap the map to move the compass. Use the position fields for precise measurements."></canvas>
        <div id="mgScale"></div><div id="mgToast" role="status" hidden></div>
      </div>
      <div id="mgStatus"><button id="mgReading">${icon('Compass')}<strong></strong><span></span></button>
        <button id="mgRecord" class="alt">${icon('Plus')}Record</button><button id="mgPlot" class="primary">${icon('ChartSpline')}Graph</button>
      </div>
    </section>
    <aside id="mgInspector">
      <section id="mgProperties"><h2>${icon('SlidersHorizontal')}Properties</h2><div id="mgControls"></div></section>
      <section id="mgProbe">
        <h2>${icon('Compass')}Compass probe</h2>
        <div class="mgMetric"><span>Field strength</span><strong id="mgB"></strong></div>
        <div class="mgMetric"><span>Field X</span><b id="mgBx"></b></div>
        <div class="mgMetric"><span>Field Y</span><b id="mgBy"></b></div>
        <div class="mgMetric"><span>Direction from +X</span><b id="mgAngle"></b></div>
        <div class="mgMetric" id="mgDistance"><span>From source center</span><b></b></div>
        <div class="mgCoordsHead">Probe position</div>${pointControls('p','Probe')}
        <p id="mgNote"></p>
        <button class="soft" id="mgCSV">${icon('FileDown')}Export readings</button>
      </section>
    </aside>
    <div id="mgTabs"><button data-sheet="equipment">${icon('Plus')}Equipment</button><button data-sheet="properties">${icon('SlidersHorizontal')}Properties</button><button data-sheet="probe">${icon('Compass')}Probe</button></div>`;
  const canvas=$('#mgCanvas');
  const map=fieldMap(canvas,{design,selected:()=>selected,select,refresh,finish,snapshot,
    scale(len,pixels,zoom){
      const bar=$('#mgScale');bar.style.width=pixels+'px';bar.textContent=cm(len)+' cm';
      $('#mgFit').textContent=Math.round(zoom*100)+'%'
    }});
  function notify(text){
    clearTimeout(toastTimer);$('#mgToast').textContent=text;$('#mgToast').hidden=false;
    toastTimer=setTimeout(()=>$('#mgToast').hidden=true,2800)
  }
  function sheet(name=''){
    root.dataset.sheet=name;
    for(const btn of root.querySelectorAll('[data-sheet]'))btn.setAttribute('aria-pressed',btn.dataset.sheet===name)
  }
  function editButtons(){
    if(!active)return;
    $('#undo').disabled=!history.length;$('#redo').disabled=!future.length;
    $('#count').hidden=!records.length;$('#count').textContent=records.length;
    $('#mgCSV').disabled=!records.length
  }
  function restore(text){
    ({data,selected}=JSON.parse(text));render()
  }
  function finish(before,cancel=false){
    if(cancel)return restore(before);
    if(snapshot()===before)return;
    history.push(before);if(history.length>60)history.shift();future=[];editButtons()
  }
  function undo(redo=false){
    map.cancel();
    const from=redo?future:history,to=redo?history:future;
    if(from.length){to.push(snapshot());restore(from.pop())}
  }
  function change(fn){
    const before=snapshot();fn();finish(before);render()
  }
  function load(target){
    change(()=>{data=target;selected=data.sources[0]?.id??null});sheet();map.fit()
  }
  function select(id){
    if(id===selected)return;
    selected=id;render()
  }
  function add(kind){
    if(data.sources.length>=maxSources)return notify('Up to '+maxSources+' sources fit in one design.');
    const {x,y}=map.center(),area=map.bounds(),dx=Math.min(.22,(area.right-area.left)*.24),dy=Math.min(.13,(area.top-area.bottom)*.23);
    const gap=Math.min(dx,dy)*.75;
    let pos;
    for(const [u,v] of [[0,0],[0,1],[0,-1],[-1,0],[1,0],[-1,1],[1,1],[-1,-1],[1,-1],[.5,.5]]){
      pos={x:limit(x+u*dx),y:limit(y+v*dy)};
      if([...data.sources,data.probe].every(p=>Math.hypot(p.x-pos.x,p.y-pos.y)>gap))break
    }
    change(()=>{
      selected=1;while(data.sources.some(s=>s.id===selected))selected++;
      data.sources.push(newSource(selected,kind,pos.x,pos.y))
    });sheet()
  }
  function remove(){
    if(!source())return;
    change(()=>{
      data.sources=data.sources.filter(s=>s.id!==selected);
      selected=data.sources.at(-1)?.id??null
    })
  }
  function reverse(){
    const s=source();if(!s)return;
    change(()=>{if(s.kind==='magnet')s.angle=(s.angle+180)%360;else s.strength=-s.strength})
  }
  function reading(){
    const p=data.probe,b=fieldAt(data.sources,p.x,p.y);
    const angle=nearZero(b.magnitude)?null:Math.atan2(b.y,b.x)*180/Math.PI;
    return {...b,angle}
  }
  function refresh(rebuild=true){
    const s=source(),p=data.probe,b=reading();
    const mag=fmt(b.magnitude)+' µT',angle=b.angle==null?'—':+b.angle.toFixed(1)+'°';
    $('#mgB').textContent=$('#mgReading strong').textContent=mag;
    $('#mgReading span').textContent=angle;
    $('#mgBx').textContent=fmt(b.x)+' µT';$('#mgBy').textContent=fmt(b.y)+' µT';
    $('#mgAngle').textContent=angle;$('#mgDistance').hidden=!s;
    if(s)$('#mgDistance b').textContent=cm(Math.hypot(s.x-p.x,s.y-p.y))+' cm';
    $('#mgNote').textContent=data.sources.some(q=>inside(q,p))?'Inside a bar, the pole model is only an approximation.':
      b.angle==null?'The field is zero here. The compass has no preferred direction.':'The red tip follows the field. Positive angles turn counterclockwise.';
    for(const el of root.querySelectorAll('[data-coord]')){
      if(el!==document.activeElement)el.value=cm((el.dataset.coord[0]==='s'?s:p)[el.dataset.coord[1]])
    }
    for(const el of root.querySelectorAll('[data-metric]')){
      const k=el.dataset.metric,v=k==='length'?cm(s.length):+s[k].toFixed(6);
      if(el!==document.activeElement)el.value=v;
      if(el.type==='range')el.style.setProperty('--value',clamp(100*(v-el.min)/(el.max-el.min),0,100)+'%')
    }
    if($('#mgSense'))$('#mgSense').textContent=s.strength===0?'No current':s.strength>0?'⊙  Out of the page':'⊗  Into the page';
    map.update(rebuild)
  }
  function control(key,label,min,max,step,unit){
    return '<div class="mgControl"><label>'+label+'<span><input type="number" aria-label="Exact '+label+'" data-metric="'+key+'" min="'+min+'" max="'+max+'" step="any">'+unit+'</span></label>'+
      '<input type="range" aria-label="'+label+'" data-metric="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'"></div>'
  }
  function wirePick(){
    const c=circuit();
    if(c.fault)return '<p>Resolve the fault in Circuits to copy a reading.</p>';
    const meters=c.parts.filter(p=>p.kind==='Ammeter'&&!p.floating&&Math.abs(p.current)<=20);
    if(!meters.length)return '<p>Add an ammeter in Circuits to copy a current up to 20 A.</p>';
    return meters.map(p=>'<button class="mgCurrent" data-meter-id="'+p.id+'" title="Copy current from the Circuits workspace">'+icon('Zap')+'Use ammeter '+String(p.id).padStart(2,'0')+' · '+fmt(p.current)+' A</button>').join('')
  }
  function render(){
    if(!active)return;
    const [title,question]=labs[data.lesson],s=source(),bar=s?.kind==='magnet';
    $('#experiments span').textContent=$('#mgTitle strong').textContent=title;
    $('#mgTitle span').textContent=question;
    $('#mgSources').innerHTML=data.sources.map(p=>
      '<button data-source="'+p.id+'" aria-pressed="'+(p===s)+'">'+icon(p.kind==='magnet'?'Magnet':'CircleDot')+sourceName(p)+'</button>').join('')||'<p>No sources yet</p>';
    for(const btn of root.querySelectorAll('[data-source]'))btn.onclick=()=>{select(+btn.dataset.source);sheet('properties')};
    $('#mgControls').innerHTML=!s?'<p>Choose a bar magnet or wire from Equipment.</p>':
      '<div class="mgProduct">'+art(s.kind)+'<b>'+sourceName(s)+'</b><button id="mgDelete" title="Delete source" aria-label="Delete source">'+icon('Trash2')+'</button></div>'+
      (bar?control('strength','Pole strength',.1,20,.1,'A·m')+control('angle','Angle',0,360,1,'°')+control('length','Length',8,50,.5,'cm'):
       control('strength','Current',-20,20,.01,'A')+'<p id="mgSense"></p>'+wirePick())+
      '<button id="mgReverse" class="soft">'+icon(bar?'FlipHorizontal2':'RotateCcw')+(bar?'Flip poles':'Reverse current')+'</button>'+
      '<div class="mgCoordsHead">Source position</div>'+pointControls('s','Source');
    if(s){
      $('#mgDelete').onclick=remove;$('#mgReverse').onclick=reverse;
      for(const btn of root.querySelectorAll('[data-meter-id]'))btn.onclick=()=>{
        const meter=circuit().parts.find(p=>p.id===+btn.dataset.meterId);
        change(()=>{s.strength=meter.current});notify('Copied '+fmt(meter.current)+' A from Circuits.')
      };
      for(const el of root.querySelectorAll('[data-metric]')){
        let before;
        const key=el.dataset.metric;
        function assign(){
          before??=snapshot();
          if(Number.isFinite(el.valueAsNumber))s[key]=clamp(el.valueAsNumber,+el.min,+el.max)/(key==='length'?100:1);
          refresh()
        }
        if(el.type==='range')el.oninput=assign;
        el.onchange=()=>{
          assign();finish(before);before=null;
          if(el.type==='number')el.value=key==='length'?cm(s.length):s[key]
        }
      }
    }
    for(const el of root.querySelectorAll('[data-coord]'))el.onchange=()=>{
      const before=snapshot(),[which,axis]=el.dataset.coord,item=which==='p'?data.probe:s;
      if(Number.isFinite(el.valueAsNumber))item[axis]=limit(el.valueAsNumber/100);
      el.value=cm(item[axis]);finish(before);refresh();
      const b=map.bounds();if(item.x<b.left||item.x>b.right||item.y<b.bottom||item.y>b.top)map.fit()
    };
    refresh();editButtons()
  }
  function record(){
    const {probe,sources}=JSON.parse(JSON.stringify(data));
    records.push({probe,sources,...reading()});editButtons();notify('Reading '+records.length+' saved to the notebook.')
  }
  function csv(){
    const rows=[columns];
    records.forEach(({probe,x,y,magnitude,angle,sources},i)=>{
      const prefix=[i+1,probe.x,probe.y,x,y,magnitude,angle??''];
      if(!sources.length)rows.push([...prefix,...Array(8).fill('')]);
      for(const s of sources){
        const bar=s.kind==='magnet';
        rows.push([...prefix,s.id,s.kind,s.x,s.y,bar?s.strength:'',bar?'':s.strength,bar?s.angle:'',bar?s.length:''])
      }
    });
    download(rows,'Fieldlab-magnetism.csv')
  }
  function notebook(){
    dialog('Magnetism notebook',records.length?
      '<p>Positions are in cm. The CSV includes the source settings for every reading.</p><table><thead><tr><th>Trial</th><th>X</th><th>Y</th><th>Bx (µT)</th><th>By (µT)</th><th>|B| (µT)</th></tr></thead><tbody>'+
      records.map((v,i)=>'<tr><td>'+(i+1)+'</td><td>'+cm(v.probe.x)+'</td><td>'+cm(v.probe.y)+'</td><td>'+fmt(v.x)+'</td><td>'+fmt(v.y)+'</td><td>'+fmt(v.magnitude)+'</td></tr>').join('')+
      '</tbody></table><button id="mgAll" class="primary">'+icon('FileDown')+'Export CSV</button>':
      '<p>Move the compass, then choose Record. The readings stay here until you close or reload the lab.</p>','wide');
    if($('#mgAll'))$('#mgAll').onclick=csv
  }
  function help(){
    dialog('Mapping magnetic fields',
      '<p><b>Measure.</b> Tap the map or drag the compass. The red end points along the combined field. Read the field in microteslas (µT) and its direction from +X. At zero field there is no preferred direction.</p>'+
      '<p><b>Explore.</b> Drag a magnet or wire. Flip one magnet in a pair and compare the field at the midpoint. Drag the blue corners to change bar length. Choose Lines or Vectors to see the direction. Arrow lengths are compressed for readability.</p>'+
      '<p><b>Current.</b> Select Straight wire. A dot means current comes out of the page, a cross means it goes in. Choose Use ammeter to copy a reading from Circuits once. Reverse it to see the right-hand rule.</p>'+
      '<p><b>Graph.</b> Sweep probe position, current or pole strength. Use Record to keep individual measurements. Open the notebook to export them.</p>'+
      '<p><b>Model.</b> The plane shows the sum of static fields in air. Each bar uses two softened poles for its external field. Wires are long and straight with uniform current over a 1.2 cm radius. Sources stay where you put them. The model omits Earth’s field, motion and induction.</p>'+
      '<p><b>Navigate.</b> Drag empty space to pan, pinch or scroll to zoom, and press 0 to fit everything. Arrow keys move the selected source. Use R to reverse it and Ctrl or Cmd + Z to undo.</p>')
  }
  function presets(){
    dialog('Choose a magnetic setup','<div class="presets setupList">'+labs.slice(0,4).map(([title,question],i)=>
      '<button class="option lessonCard" data-mg-preset="'+i+'" '+(data.lesson===i?'aria-current="true"':'')+'><span class="setupArt">'+art(i===3?'wire':'magnet')+
      '</span><span class="setupText"><b>'+title+'</b><small>'+question+'</small></span>'+(data.lesson===i?icon('Check'):'')+'</button>').join('')+'</div>','wide setupDialog');
    const blank=$('#blankDesign');
    blank.innerHTML=icon('Plus')+'Blank field';blank.onclick=()=>{close();load(fieldSetup(4))};
    for(const btn of document.querySelectorAll('[data-mg-preset]'))btn.onclick=()=>{close();load(fieldSetup(+btn.dataset.mgPreset))}
  }
  function graph(){
    openFieldSweep({sources:data.sources,probe:data.probe,selected,bounds:map.bounds(),dialog,icon,download})
  }
  function key(e){
    if(e.ctrlKey||e.metaKey){
      if(['KeyZ','KeyY'].includes(e.code)){e.preventDefault();undo(e.shiftKey||e.code==='KeyY')}
      return
    }
    const s=source();
    if(e.key==='Escape'){map.cancel();sheet()}
    if(e.key==='?')help();
    if(e.key==='0')map.fit();
    if(e.key==='+'||e.key==='=')map.zoomAt(1.25);
    if(e.key==='-')map.zoomAt(.8);
    if(e.code==='KeyN')notebook();
    if(s&&e.code==='KeyR'&&!e.repeat)reverse();
    if(s&&['Delete','Backspace'].includes(e.key)){e.preventDefault();remove()}
    if(s&&e.key.startsWith('Arrow')){
      e.preventDefault();const step=e.shiftKey?.1:.01;
      change(()=>{s.x=limit(s.x+step*((e.key==='ArrowRight')-(e.key==='ArrowLeft')));
        s.y=limit(s.y+step*((e.key==='ArrowUp')-(e.key==='ArrowDown')))})
    }
  }
  for(const btn of root.querySelectorAll('[data-show]')){
    const k=btn.dataset.show;
    btn.setAttribute('aria-pressed',map.tools[k]);
    btn.onclick=()=>{map.tools[k]=!map.tools[k];btn.setAttribute('aria-pressed',map.tools[k]);map.update()}
  }
  for(const btn of root.querySelectorAll('[data-add]'))btn.onclick=()=>add(btn.dataset.add);
  for(const btn of root.querySelectorAll('[data-sheet]'))btn.onclick=()=>sheet(root.dataset.sheet===btn.dataset.sheet?'':btn.dataset.sheet);
  $('#mgTitle').onclick=help;$('#mgRecord').onclick=record;$('#mgPlot').onclick=graph;
  $('#mgReading').onclick=()=>{sheet('probe');$('#mgProbe').scrollIntoView({block:'nearest'})};
  $('#mgCSV').onclick=csv;$('#mgIn').onclick=()=>map.zoomAt(1.25);$('#mgOut').onclick=()=>map.zoomAt(.8);
  $('#mgFit').onclick=map.fit;
  let initialized=false;
  return {design,load,undo,notify,key,graph,help,presets,notebook,
    enter(){active=true;sheet();render();if(!initialized){map.fit();initialized=true}},
    leave(){if(active)map.cancel();active=false}
  }
}
