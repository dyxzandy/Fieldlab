import {drawLab,findPin,beginPin,pinLabel,labControls} from './lab-pins.js';
import {categories,labs,defaults,scanLab} from './investigations.js';
import {axisControl,scanDialog} from './scan.js';
import {toolsFor} from './tools.js';

const fmt=v=>Number.isFinite(v)?String(+v.toPrecision(5)):'—';
const label=(name,unit)=>name+(unit?' ('+unit+')':'');
const safe=v=>Number.isFinite(v)?v:'';
const match=(lab,query)=>[lab.title,lab.kit,lab.question,lab.guide,...lab.controls.map(a=>a[1]),
  ...toolsFor(lab.id).flatMap(d=>[d.name,d.aliases])]
  .join(' ').toLowerCase().includes(query.toLowerCase().trim());
const col=text=>text.trim().replaceAll(',',' ');
export function graphLab({$,dialog,icon,download},lab,values){
    const names=lab.measure(values);
    const show=scanDialog({dialog,icon,download},lab.title+' graph',
      '<div class="fieldAxes">'+axisControl('teachX','X axis',lab.controls.map(([key,n,u])=>[key,label(n,u)]),icon)+
      axisControl('teachY','Y axis',names.map(([n,,u],i)=>[i,label(n,u)]),icon)+'</div>','Fieldlab-'+lab.id+'-graph.csv');
    const x=$('#teachX'),y=$('#teachY');
    function update(){
      const {points,index,xunit}=scanLab(lab,values,x.value,+y.value);
      const [,xlabel]=lab.controls.find(([k])=>k===x.value);
      const [name,,unit]=names[+y.value];
      const rows=()=>[[col(label(xlabel,xunit)),...names.map(([l,,u])=>col(label(l,u)))],...points.map(p=>[p.value,...p.readings.map(v=>safe(v[1]))])];
      show({points,index,xlabel,xunit,label:name,unit,rows,note:'Only '+xlabel.toLowerCase()+' varies. Gaps indicate an undefined reading.'})
    }
    x.onchange=y.onchange=update;update()
  }
export function teachingLab({$,dialog,icon,pic,close,download,place}){
  const root=$('#teaching');
  const cache=new Map(),book=new Map();
  let lab=labs[0],active=false,t=0,prev=0,frame=0,paused=false,history=[],future=[],timer;
  function values(){if(!cache.has(lab.id))cache.set(lab.id,defaults(lab));return cache.get(lab.id)}
  const design=()=>({id:lab.id,values:{...values()}});
  const records=()=>book.get(lab.id)||[];
  root.innerHTML=`
    <aside id="teachShelf"><div class="teachHead"><h2>Experiments</h2></div>
      <label class="teachSearch">${icon('Search')}<input type="search" id="teachSearch" aria-label="Find a lab or tool" placeholder="Find a lab or tool"></label>
      <div id="teachList"></div>
    </aside>
    <section id="teachScene">
      <button id="teachTitle"><strong></strong>${icon('BookOpen')}<span></span></button>
      <div id="teachStage"><canvas id="teachCanvas"></canvas><span id="pinNote" class="pinNote" hidden></span><div id="teachToast" role="status" hidden></div></div>
      <div id="teachDock"><button id="teachReset" class="soft" title="Reset settings" aria-label="Reset settings">${icon('RotateCcw')}</button>
      <button id="teachPlay" class="soft"></button><span></span>
      <button class="soft" id="teachRecord" title="Record a reading" aria-label="Record a reading">${icon('Plus')}<span>Record</span></button>
      <button class="soft" id="teachGraph" title="Graph readings" aria-label="Graph readings">${icon('ChartSpline')}<span>Graph</span></button>
      <button class="alt" id="teachTool" aria-haspopup="dialog" title="Choose one tool for the Mechanics canvas">Add tool${icon('ChevronDown')}</button>
      <button class="primary" id="teachPlace" title="Add the full setup to the Mechanics canvas">${icon('Plus')}<span>Add setup</span></button></div>
    </section>
    <aside id="teachPanel">
      <section id="teachSettings"><h2>${icon('SlidersHorizontal')}Settings</h2><div id="teachControls"></div></section>
      <section id="teachOutput"><h2>${icon('Gauge')}Measurements</h2><div id="teachValues"></div>
        <button id="teachExport" class="soft">${icon('FileDown')}Export readings</button></section>
      <section id="teachKit"><h2>${icon('FlaskConical')}Add to canvas</h2><div class="teachTools"></div></section>
    </aside>
    <div id="teachTabs"><button id="teachPick">${icon('FlaskConical')}Experiments</button>
      <button data-teach-tab="settings">${icon('SlidersHorizontal')}Settings</button>
      <button data-teach-tab="data">${icon('Gauge')}Data</button></div>`;
  const canvas=$('#teachCanvas'),ctx=canvas.getContext('2d'),note=$('#pinNote');
  let pins=[],drag,refresh,hover='';
  const local=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
  function highlight(pin,pt){
    hover=pin?.key||'';canvas.style.cursor=drag?'grabbing':pin?'grab':'default';
    note.hidden=!pin;
    if(pin){
      note.textContent=drag?pinLabel(lab,values(),pin):pin.hint;
      note.style.left=Math.max(6,Math.min(canvas.clientWidth-note.offsetWidth-6,pt.x-note.offsetWidth/2))+'px';
      note.style.top=(pt.y>62?pt.y-note.offsetHeight-19:pt.y+22)+'px'
    }
    request()
  }
  canvas.onpointerdown=e=>{
    if(e.button||drag)return;
    const pt=local(e),pin=findPin(pins,pt);
    sheet();if(!pin)return;
    e.preventDefault();canvas.setPointerCapture(e.pointerId);
    drag={pointer:e.pointerId,pin,before:design(),move:beginPin(pin,pt,lab,values())};
    highlight(pin,pt)
  };
  canvas.onpointermove=e=>{
    const pt=local(e);
    if(!drag)return highlight(findPin(pins,pt),pt);
    if(e.pointerId!==drag.pointer)return;
    drag.move(pt);refresh();measure();highlight(drag.pin,pt)
  };
  function endDrag(e){
    if(!drag||drag.pointer!==e.pointerId)return;
    const before=drag.before;drag=null;highlight(null);
    if(e.type==='pointercancel'){Object.assign(values(),before.values);refresh();measure()}
    else remember(before)
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=endDrag;
  canvas.onpointerleave=()=>{if(!drag)highlight(null)};
  $('#teachPlace').onclick=()=>place(design());
  function toolChoices(target,picker=false){
    target.innerHTML=toolsFor(lab.id).map(d=>
      '<button data-lab-tool="'+d.kind+'" aria-label="Add '+d.name+' to canvas">'+
      pic(d.kind)+'<span>'+d.name+'</span>'+icon('Plus')+'</button>').join('');
    for(const button of target.querySelectorAll('[data-lab-tool]'))button.onclick=()=>{
      if(picker)close();
      place({...design(),kind:button.dataset.labTool})
    }
  }
  $('#teachTool').onclick=()=>{
    sheet();
    dialog('Add tool','<p>Choose one item from <b>'+lab.title+'</b> to place on the Mechanics canvas with its current settings.</p>'+
      '<div class="teachTools" id="teachToolChoices"></div>');
    toolChoices($('#teachToolChoices'),true)
  };
  function notify(text){
    clearTimeout(timer);$('#teachToast').textContent=text;$('#teachToast').hidden=false;
    timer=setTimeout(()=>$('#teachToast').hidden=true,2400)
  }
  function sheet(name=''){
    root.dataset.sheet=name;
    for(const b of root.querySelectorAll('[data-teach-tab]'))b.setAttribute('aria-pressed',b.dataset.teachTab===name)
  }
  function draw(now){
    frame=0;
    if(!active||!canvas.clientWidth||!canvas.clientHeight)return;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    }
    const running=lab.animated&&!drag&&!paused&&!$('dialog').open;
    if(running&&prev)t+=Math.min(.08,(now-prev)/1000);
    prev=running?now:0;
    ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#f9fbfd';ctx.fillRect(0,0,w,h);ctx.beginPath();
    pins=drawLab(ctx,w,h,lab,values(),t,true,hover);
    ctx.restore();
    if(running)request()
  }
  function request(){if(active&&!frame)frame=requestAnimationFrame(draw)}
  new ResizeObserver(request).observe(canvas);
  $('dialog').addEventListener('close',request);
  function status(){
    if(!active)return;
    $('#undo').disabled=!history.length;$('#redo').disabled=!future.length;
    $('#count').hidden=!records().length;$('#count').textContent=records().length;
    $('#teachExport').disabled=!records().length;
    $('#teachPlay').hidden=!lab.animated;
    const command=paused?'Play':'Pause';
    $('#teachPlay').setAttribute('aria-label',command);
    $('#teachPlay').title=command;
    $('#teachPlay').innerHTML=icon(command)+'<span>'+command+'</span>'
  }
  function remember(before){
    if(JSON.stringify(before)===JSON.stringify(design()))return;
    history.push(before);if(history.length>50)history.shift();
    future=[];status()
  }
  function restore(d){
    lab=labs.find(l=>l.id===d.id);cache.set(d.id,{...d.values});t=prev=0;sheet();render()
  }
  function load(d){const before=design();restore(d);remember(before)}
  function undo(redo=false){
    const from=redo?future:history,to=redo?history:future;
    if(from.length){to.push(design());restore(from.pop())}
  }
  function pick(id){
    const next=labs.find(l=>l.id===id);
    if(next===lab){sheet();return}
    const before=design();lab=next;t=prev=0;paused=false;sheet();remember(before);render()
  }
  function list(target,filter,details=false){
    target.innerHTML=categories.map(([name,group])=>{
      const found=group.filter(l=>match(l,filter));
      if(!found.length)return '';
      return '<section><h3>'+name+'</h3>'+found.map(l=>
        '<button data-experiment="'+l.id+'" aria-pressed="'+(l===lab)+'"><span>'+l.title+'</span>'+
        (details?'<small>'+l.kit+'</small>':'')+'</button>').join('')+'</section>'
    }).join('')||'<p>No matching experiments</p>';
    for(const b of target.querySelectorAll('button'))b.onclick=()=>{if(details)close();pick(b.dataset.experiment)}
  }
  function search(input,target,details){
    const show=()=>list(target,input.value,details);
    input.oninput=show;input.onkeydown=e=>{if(e.key==='Enter')target.querySelector('button')?.click()};show()
  }
  function presets(){
    dialog('More labs','<label class="teachSearch">'+icon('Search')+
      '<input id="labQuery" type="search" placeholder="Find an experiment or piece of equipment" aria-label="Search experiments and equipment"></label><div id="teachChoices"></div>','wide teachDialog');
    search($('#labQuery'),$('#teachChoices'),true)
  }
  function measure(){
    const metrics=lab.measure(values());
    $('#teachValues').innerHTML=metrics.map(([k,n,u])=>
      '<div class="mgMetric"><span>'+k+'</span><b>'+fmt(n)+(Number.isFinite(n)?' '+u:'')+'</b></div>').join('');
    request()
  }
  function render(){
    if(!active)return;
    $('#experiments span').textContent=$('#teachTitle strong').textContent=lab.title;
    $('#teachTitle span').textContent=lab.question;
    toolChoices($('#teachKit .teachTools'));
    canvas.setAttribute('aria-label',lab.title+'. '+lab.kit+'. '+lab.question);
    list($('#teachList'),$('#teachSearch').value);
    drag=null;hover='';pins=[];note.hidden=true;
    refresh=labControls($('#teachControls'),lab,values(),{begin:design,update:()=>{t=0;measure()},finish:remember});
    status();measure()
  }
  function graph(){graphLab({$,dialog,icon,download},lab,values())}
  function record(){
    if(!book.has(lab.id))book.set(lab.id,[]);
    const r=records(),v=values();
    r.push([r.length+1,...lab.controls.map(c=>v[c[0]]),...lab.measure(v).map(q=>safe(q[1]))]);
    status();notify('Reading '+r.length+' saved for '+lab.title+'.')
  }
  function columns(){
    return ['Trial',...lab.controls.map(([,k,u])=>label(k,u)),...lab.measure(values()).map(([k,,u])=>label(k,u))].map(col)
  }
  function csv(){download([columns(),...records()],'Fieldlab-'+lab.id+'.csv')}
  function notebook(){
    const r=records();
    dialog(lab.title+' notebook',r.length?'<div class="teachTable"><table><thead><tr>'+columns().map(s=>'<th>'+s+'</th>').join('')+
      '</tr></thead><tbody>'+r.map(row=>'<tr>'+row.map(n=>'<td>'+fmt(n)+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></div><button class="primary" id="teachCSV">'+icon('FileDown')+'Export CSV</button>':
      '<p>Press Record to keep the settings and readings for this experiment. Download a CSV before leaving this session.</p>','wide');
    if($('#teachCSV'))$('#teachCSV').onclick=csv
  }
  function help(){
    dialog(lab.title,'<p><b>'+lab.question+'</b></p><p>'+lab.guide+'</p><p><b>Equipment</b><br>'+lab.kit+'</p>'+
      '<p>Drag blue points on the apparatus or enter exact values. Choose <b>Add tool</b> for one piece or <b>Add setup</b> for the full experiment. Both use your current settings and place the equipment on the Mechanics canvas, where you can move each piece separately.</p>'+
      '<p>Graph a reading against any setting, or record individual trials in the notebook. Save your settings under Designs.</p>')
  }
  function key(e){
    if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){e.preventDefault();undo(e.shiftKey||e.code==='KeyY')}
    if(e.key==='?')help();
    if(e.key==='/'){e.preventDefault();presets();$('#labQuery').focus()}
    if(e.code==='KeyN')notebook();
    if(e.key==='Escape')sheet()
  }
  for(const b of root.querySelectorAll('[data-teach-tab]'))b.onclick=()=>sheet(root.dataset.sheet===b.dataset.teachTab?'':b.dataset.teachTab);
  $('#teachGraph').onclick=graph;$('#teachRecord').onclick=record;$('#teachExport').onclick=csv;
  $('#teachTitle').onclick=help;$('#teachPick').onclick=presets;
  $('#teachPlay').onclick=()=>{paused=!paused;prev=0;status();request()};
  $('#teachReset').onclick=()=>{load({id:lab.id,values:defaults(lab)});paused=false;status()};
  search($('#teachSearch'),$('#teachList'),false);
  return {design,load,undo,key,help,presets,graph,notebook,notify,
    enter(){active=true;sheet();render()},
    leave(){drag=null;active=false;prev=0;cancelAnimationFrame(frame);frame=0}
  }
}
