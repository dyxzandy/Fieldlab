import * as dc from './circuit.js';

const shelf=['Battery','Switch','Resistor','Rheostat','Ammeter','Voltmeter','Lamp','Wire'];
const prompts=[
  'How does resistance affect the current at a fixed voltage?',
  'How is voltage shared by two resistors in series?',
  'How do the branch currents add up?',
  'How does the rheostat change the brightness of the lamp?',
  'Add a battery and a load, then tap two terminals to connect them.'
];
const tips={
  Battery:'Set the DC supply voltage. Red is the positive terminal.',
  Resistor:'Change resistance and compare the current and voltage.',
  Rheostat:'A variable resistor. Slide to adjust its resistance.',
  Lamp:'The lamp glows with the power it dissipates.',
  Switch:'Open the switch to break the path for current.',
  Ammeter:'Place in series with a load. Positive current enters red.',
  Voltmeter:'Place across two points. Reads red minus black.'
};
const isMeter=p=>p.kind==='Ammeter'||p.kind==='Voltmeter';
const ranges={Battery:['Supply voltage','V',12,.1],Resistor:['Resistance','Ω',1000,1],Rheostat:['Resistance','Ω',500,1],Lamp:['Lamp resistance','Ω',1000,1]};
const constrain=(v,b)=>Math.min(b,Math.max(-b,v));
const keyName=k=>k%2?'−':'+';
const fixed=(v,n=3)=>!Number.isFinite(v)?'—':(+v.toFixed(n)).toFixed(n);
const name=p=>dc.title(p);
const find=(c,id)=>c.parts.find(p=>p.id===id);

export function circuitLab({$, $$, icon, pic, notify, panel, dialog, close, option, download, controls, guide, view, copy, membership, mark, additive}){
  let c=dc.preset(0), id=c.parts.find(p=>p.kind==='Resistor')?.id, pending=-1, previous, memory;
  const past=[],future=[],records=[],selection=new Set();
  const picked=()=>find(c,id);
  const snap=()=>copy({c,id,group:[...selection]});
  const jack=k=>name(find(c,Math.floor(k/2)))+' '+keyName(k);
  const describe=p=>p.kind==='Switch'?(p.closed?'Closed':'Open'):ranges[p.kind]?p.value+' '+ranges[p.kind][1]:p.kind==='Ammeter'?'Current in series':'Voltage across two points';
  const restore=data=>{
    selection.clear();({c,id}=copy(data));for(const key of data.group||[])if(find(c,key))selection.add(key);pending=-1;previous=null;
    dc.solve(c);render()
  };
  function editButtons(){
    $('#undo').disabled=!past.length;$('#redo').disabled=!future.length
  }
  function remember(state=snap()){
    past.push(state);if(past.length>50)past.shift();
    future.length=0;editButtons()
  }
  function undo(forward=false){
    const [from,to]=forward?[future,past]:[past,future];
    if(!from.length)return;
    to.push(snap());restore(from.pop())
  }
  function commit(fn){
    remember();fn();pending=-1;dc.solve(c);render()
  }
  function pick(next,add=false,drag=false){
    id=membership(selection,id,next,add,drag);
    if(!id||add)pending=-1;previous=null;render();
  }
  function boxSelect(ids){
    for(const next of ids)selection.add(next);
    pick(ids.at(-1),true,true)
  }
  function cut(index){
    if(!c.wires[index])return;
    commit(()=>dc.disconnect(c,index));notify('Wire removed. Undo to restore it.')
  }
  function join(a,b){pending=a;terminal(b)}
  function moveGroup(p,x,z){
    const origin=find(previous.c,p.id),members=previous.c.parts.filter(q=>selection.has(q.id));
    let dx=x-origin.x,dz=z-origin.z;
    for(const q of members){
      const w=q.yaw%180?.715:.655,h=q.yaw%180?.285:.345;
      dx=constrain(q.x+dx,w)-q.x;dz=constrain(q.z+dz,h)-q.z;
    }
    for(const q of members)if(!placement(q,q.x+dx,q.z+dz,q.yaw,true))return;
    for(const q of members){const t=find(c,q.id);t.x=q.x+dx;t.z=q.z+dz}
  }
  function placement(p,x,z,yaw,group=false){
    const hx=yaw%180?.075:.135, hz=yaw%180?.135:.075;
    x=constrain(x,.79-hx);z=constrain(z,.42-hz);
    for(const q of c.parts){
      if(q===p||group&&selection.has(q.id))continue;
      if(Math.abs(q.x-x)<hx+(q.yaw%180?.075:.135)-1e-6 &&
         Math.abs(q.z-z)<hz+(q.yaw%180?.135:.075)-1e-6)return null;
    }
    return {x,z,yaw}
  }
  function drag(i,x,z){
    const p=find(c,i);if(!p)return;
    if(!previous)previous=snap();
    if(selection.size>1)moveGroup(p,x,z);
    else {
    const next=placement(p,x,z,p.yaw)||placement(p,x,p.z,p.yaw)||placement(p,p.x,z,p.yaw);
    if(next)Object.assign(p,next);
    }
    view?.circuit(c,id,pending);view?.multi([...selection]);guide(p,c.parts.filter(q=>!selection.has(q.id)),true)
  }
  function end(){
    if(previous){remember(previous);previous=null}
    guide();render()
  }
  function terminal(k){
    if(k<0||pending===k){pending=-1;render();return}
    id=Math.floor(k/2);selection.clear();
    if(pending<0){pending=k;render();return}
    const before=snap();
    if(!dc.connect(c,pending,k)){
      pending=-1;render();notify('Those terminals are already connected.');return
    }
    remember(before);pending=-1;dc.solve(c);render()
  }
  function add(kind){
    if(kind==='Wire')return wires();
    const before=snap(),p=dc.add(c,kind);
    if(!p)return notify('Make some room on the board first.');
    remember(before);id=p.id;pending=-1;dc.solve(c);panel();render()
  }
  function remove(){
    if(!picked())return;
    commit(()=>{
      for(const key of selection)dc.remove(c,key);
      selection.clear();id=c.parts[0]?.id??null
    });panel()
  }
  function rotate(){
    const p=picked();if(!p)return;
    const next=placement(p,p.x,p.z,(p.yaw+90)%360);
    if(!next)return notify('Move the component to give it room to rotate.');
    commit(()=>Object.assign(p,next))
  }
  function flip(p){if(p)commit(()=>{p.closed=!p.closed})}
  function library(){
    dialog('Circuit equipment','<div class="library kit">'+shelf.map(k=>'<button data-dc="'+k+'">'+pic(k)+k+'</button>').join('')+'</div><button id="chooseDevice" class="soft">'+icon('Layers3')+'Choose a component</button>');
    $$('#contents [data-dc]').forEach(b=>b.onclick=()=>{close();add(b.dataset.dc)});
    $('#chooseDevice').onclick=picker
  }
  function picker(){
    dialog('Choose a component',c.parts.length?'<div class="presets">'+c.parts.map(p=>option(pic(p.kind),name(p),describe(p))).join('')+'</div>':'<p>Add a component to start building.</p>',c.parts.length>6?'wide':'');
    $$('#contents .option').forEach((b,i)=>b.onclick=e=>{close();pick(c.parts[i].id,e.shiftKey||additive());panel('inspect')})
  }
  function lessons(){
    const subjects=['Resistor','Ammeter','Voltmeter','Lamp'];
    dialog('Choose a circuit','<div class="presets">'+dc.names.map((t,i)=>option(subjects[i]?pic(subjects[i]):icon('Plus'),t,prompts[i])).join('')+'</div>');
    $$('#contents .option').forEach((b,i)=>b.onclick=()=>{
      close();remember();selection.clear();c=dc.preset(i);pending=-1;
      id=(c.parts.find(p=>p.kind===(i===3?'Rheostat':'Resistor'))||c.parts[0])?.id??null;
      panel();render();view?.home()
    })
  }
  function wires(){
    // The endpoint list is also a precise alternative to picking small terminals in 3D.
    const keys=c.parts.flatMap(p=>[p.id*2,p.id*2+1]);
    const options=keys.map(k=>'<option value="'+k+'">'+jack(k)+'</option>').join('');
    const entries=c.wires.map((l,i)=>'<div class="row wireRow"><span>'+jack(l.a)+'</span>'+icon('Cable')+'<span>'+jack(l.b)+'</span><button class="small" data-cut="'+i+'" title="Remove wire '+(i+1)+'">'+icon('Trash2')+'</button></div>').join('');
    dialog('Wires · '+c.wires.length,'<p>Tap two terminals on the board or choose the endpoints below. A terminal can hold several wires.</p>'+
      (keys.length>2?'<label class="choice">First terminal<select id="fromJack">'+options+'</select></label><label class="choice">Second terminal<select id="toJack">'+options+'</select></label><button id="joinWire" class="primary">'+icon('Plus')+'Add wire</button><div id="wireNote" role="status" hidden></div>':'<p>Add at least two components to connect a wire.</p>')+
      (entries?'<div class="leads">'+entries+'</div>':''));
    if($('#fromJack')){
      const from=$('#fromJack'),to=$('#toJack');
      from.value=pending>=0?pending:picked()?id*2:keys[0];
      to.value=keys.find(k=>Math.floor(k/2)!==Math.floor(+from.value/2));
      $('#joinWire').onclick=()=>{
        const before=snap();
        if(!dc.connect(c,+from.value,+to.value)){
          $('#wireNote').hidden=false;$('#wireNote').textContent='Choose two different terminals without an existing wire between them.';return
        }
        remember(before);pending=-1;dc.solve(c);render();close()
      }
    }
    $$('[data-cut]').forEach(b=>b.onclick=()=>{
      commit(()=>dc.disconnect(c,+b.dataset.cut));wires()
    })
  }
  function toolbox(){
    const tools=$('#tools');tools.classList.remove('run');
    tools.innerHTML='<div class="toolhead"><strong>Components</strong><button id="list" class="small" title="Choose component">'+icon('Layers3')+c.parts.length+'</button></div>'+
      shelf.map(k=>'<button data-dc="'+k+'" title="'+(k==='Wire'?'Manage wires':'Add '+k.toLowerCase())+'">'+pic(k)+k+'</button>').join('')+
      '<button id="browse" class="alt">'+icon('Plus')+'Blank circuit</button>';
    $('#list').onclick=picker;$('#browse').onclick=()=>{remember();c=dc.preset(4);id=null;pending=-1;render();view?.home()};
    $$('#tools [data-dc]').forEach(b=>b.onclick=()=>add(b.dataset.dc));
  }
  function inspector(){
    const p=picked();
    const head='<div class="row head"><h2>'+icon('SlidersHorizontal')+'Properties</h2><button class="small" id="selectDC" title="Choose component">'+icon('Layers3')+'Parts</button></div>';
    let body='<p class="info">Choose a component on the board or add one from the library.</p>';
    if(p){
      const range=ranges[p.kind];
      body='<div class="product">'+pic(p.kind)+'<div><b>'+name(p)+'</b><span>'+({Lamp:'Resistive load',Battery:'DC source',Resistor:'Fixed resistor',Rheostat:'Variable resistor',Switch:'Single-pole switch',Ammeter:'Ideal ammeter',Voltmeter:'Ideal voltmeter'})[p.kind]+'</span></div></div>';
      if(range)body+=controls(p,[['value',range[0],range[1],1,range[2],range[3]]]);
      if(p.kind==='Switch')body+='<button class="alt" id="flip">'+icon(p.closed?'ToggleRight':'ToggleLeft')+(p.closed?'Closed · tap to open':'Open · tap to close')+'</button>';
      body+='<div class="branch" id="branch"></div><p class="info">'+tips[p.kind]+'</p>';
      body+='<div class="row terminals">'+[0,1].map(a=>'<button class="jack '+(pending===p.id*2+a?'pending':'')+'" data-terminal="'+(p.id*2+a)+'"><i>'+keyName(a)+'</i>'+(a?'Black':'Red')+'</button>').join('')+'</div>'+
        '<div class="row actions"><button id="rotate" class="soft">'+icon('RotateCw')+'Rotate</button><button id="connectDC" class="soft">'+icon('Cable')+'Wires · '+c.wires.length+'</button><button class="delete" id="del" title="Remove component">'+icon('Trash2')+'</button></div>';
    }
    $('#inspect').innerHTML=head+body;
    $('#selectDC').onclick=picker;
    if(!p)return;
    $('#rotate').onclick=rotate;$('#connectDC').onclick=wires;$('#del').onclick=remove;
    $$('[data-terminal]').forEach(b=>b.onclick=()=>terminal(+b.dataset.terminal));
    if($('#flip'))$('#flip').onclick=()=>flip(p);
    const range=$('#s-value'), exact=$('[data-number="value"]');
    if(range){
      let begun=false;
      const sync=()=>{
        exact.value=range.value;
        range.style.setProperty('--value',100*(+range.value-range.min)/(range.max-range.min)+'%')
      };
      range.oninput=()=>{
        if(!begun){remember();begun=true}
        p.value=+range.value;sync();dc.solve(c);readings()
      };
      range.onchange=()=>{begun=false};
      exact.onchange=()=>{
        if(exact.value!==''){range.value=exact.value;range.oninput();begun=false}
        sync()
      };
      exact.onfocus=()=>exact.select();
      exact.onkeydown=e=>{if(e.key==='Enter')exact.blur()};sync()
    }
  }
  function dock(){
    const sw=picked()?.kind==='Switch'?picked():c.parts.find(p=>p.kind==='Switch');
    $('#dcDock').innerHTML=pending<0?
      '<button id="labPresets" class="soft">'+icon('FlaskConical')+'Experiments</button><div class="split"></div>'+
      (sw?'<button id="toggleDC" class="primary">'+icon(sw.closed?'ToggleRight':'ToggleLeft')+(sw.closed?'Open switch':'Close switch')+'</button>':'<button id="dcWire" class="primary">'+icon('Cable')+'Wire parts</button>'):
      '<span class="wiring">'+icon('Cable')+jack(pending)+'</span><button class="alt" id="cancelWire">'+icon('X')+'Cancel</button>';
    if($('#toggleDC'))$('#toggleDC').onclick=()=>flip(sw);
    if($('#labPresets'))$('#labPresets').onclick=lessons;
    if($('#dcWire'))$('#dcWire').onclick=wires;
    if($('#cancelWire'))$('#cancelWire').onclick=()=>terminal(-1)
  }
  function reading(p,key){
    if(c.fault||p.floating&&key!=='current'||!Number.isFinite(p[key]))return '—';
    const v=p[key];
    return fixed(v,key==='voltage'?2:Math.abs(v)>0&&Math.abs(v)<.001?5:3)
  }
  function readings(){
    view?.circuit(c,id,pending);mark(selection);
    const p=picked();
    $('#aim h1').textContent=pending>=0?'Wiring · choose the other terminal':c.fault?'Check wiring':'DC circuit · Live';
    $('#aim').classList.toggle('fault',!!c.fault);
    $('#aim p').textContent=pending>=0?'Tap a second red or black terminal.':c.fault?c.status:prompts[c.lesson];
    if(p)$('#branch').innerHTML=[['voltage','V'],['current','A'],['power','W']].map(([k,u])=>'<span>'+reading(p,k)+' <small>'+u+'</small></span>').join('');
    const meters=c.parts.filter(isMeter).sort((a,b)=>a.kind.localeCompare(b.kind));
    const cards=meters.map(m=>{
      const amp=m.kind==='Ammeter', key=amp?'current':'voltage';
      return '<button data-meter="'+m.id+'" class="meter '+(amp?'amp':'volt')+'"><span class="badge">'+(amp?'A':'V')+'</span><span>'+name(m)+'</span><strong>'+reading(m,key)+' <small>'+(amp?'A':'V')+'</small></strong></button>'
    }).join('');
    const compact=$('#compact');
    compact.innerHTML=meters.slice(0,2).map(m=>{
      const amp=m.kind==='Ammeter';
      return '<span class="'+(amp?'amp':'volt')+'">'+reading(m,amp?'current':'voltage')+(amp?' A':' V')+'</span>'
    }).join('');
    compact.hidden=!meters.length;
    compact.onclick=()=>panel('sensor');
    $('#meters').innerHTML='<div class="row head"><h2>'+icon('Activity')+'Meter readings</h2></div>'+
      '<div class="meterStack">'+(cards||'<p class="info">Add an ammeter in series or a voltmeter across a component.</p>')+'</div>'+
      '<div class="dcStatus '+(c.fault?'fault':'')+'">'+icon(c.fault?'CircleHelp':'CircuitBoard')+'<span></span></div>'+
      '<div class="row measures"><button id="dcRecord" class="alt" '+(!c.parts.length||c.fault?'disabled':'')+'>'+icon('Plus')+'Record</button><button id="dcCsv" class="soft" '+(!c.parts.length||c.fault?'disabled':'')+'>'+icon('FileDown')+'CSV</button></div>';
    $('#meters .dcStatus span').textContent=c.status;
    $$('[data-meter]').forEach(b=>b.onclick=()=>{pick(+b.dataset.meter);panel('inspect')});
    $('#dcRecord').onclick=record;$('#dcCsv').onclick=()=>download([columns,...rows(1)],'Fieldlab-circuit.csv')
  }
  function render(){
    if(!selection.has(id))selection.clear();
    if(id!=null)selection.add(id);
    $('#experiments span').textContent=dc.names[c.lesson];
    $('#tabs button:first-child').innerHTML=icon('Plus')+'Equipment';
    $('#count').hidden=!records.length;$('#count').textContent=records.length;
    toolbox();editButtons();inspector();dock();readings()
  }
  const columns=['reading','id','component','setting','unit','voltage_V','current_A','power_W'];
  const rows=n=>c.parts.map(p=>[n,p.id,p.kind,ranges[p.kind]?p.value:p.kind==='Switch'?(p.closed?'closed':'open'):'',ranges[p.kind]?(p.kind==='Battery'?'V':'ohm'):'',p.floating?'':fixed(p.voltage,7),fixed(p.current,7),p.floating?'':fixed(p.power,7)]);
  function record(){
    records.push(rows(records.length+1));$('#count').hidden=false;$('#count').textContent=records.length;
    notify('Recorded all components in the notebook.')
  }
  function notebook(){
    dialog('Circuit notebook',!records.length?'<p>Choose Record under Meter readings. Each reading stores the state of every component for this session.</p>':
      '<p>Each snapshot includes all components. Download the complete set to compare measurements.</p><div class="dcNotebook"><table><thead><tr><th>#</th><th>Component</th><th>V</th><th>A</th><th>W</th></tr></thead><tbody>'+
      [...records].reverse().flat().map(r=>'<tr><td>'+r[0]+'</td><td>'+r[2]+' '+r[1]+'</td>'+r.slice(5).map(n=>'<td>'+(n!==''?fixed(+n,4):'—')+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></div><button id="notes" class="primary">'+icon('FileDown')+'Download readings</button>');
    if($('#notes'))$('#notes').onclick=()=>download([columns,...records.flat()],'Fieldlab-circuit-notebook.csv')
  }
  function setup(){
    const key='fieldlab.circuit.1';
    let data=memory;
    try{data??=JSON.parse(localStorage.getItem(key))}catch{}
    dialog('My circuit','<p>Save a circuit in this browser. Your mechanics setup is stored separately.</p>'+
      '<button class="primary" id="save">'+icon('Save')+'Save current circuit</button><button class="soft" id="load" '+(data?'':'disabled')+'>'+icon('FolderOpen')+'Open saved circuit</button>'+
      '<button class="soft" id="undoChanges" '+(past.length?'':'disabled')+'>'+icon('Undo2')+'Undo last change</button>');
    $('#save').onclick=()=>{
      memory=snap();close();
      try{localStorage.setItem(key,JSON.stringify(memory));notify('Circuit saved in this browser.')}
      catch{notify('Local storage unavailable. Saved for this session.')}
    };
    $('#load').onclick=()=>{close();remember();restore(data);panel()};
    $('#undoChanges').onclick=()=>{close();undo();panel()}
  }
  function help(){
    dialog('Building a DC circuit',
      '<p><b>Start with Ohm’s law.</b> Select the resistor and increase it from 100 Ω to 200 Ω. Watch the ammeter change. Values update immediately.</p>'+
      '<p><b>Wire a circuit.</b> Drag between terminals or tap them in turn. Click or tap a wire to remove it. Wires can share a terminal. Choose Wires to add or remove a connection by name.</p>'+
      '<p><b>Measure.</b> Put the ammeter in series. Connect the voltmeter across a component. Reverse its leads to reverse the sign. A dash means a reading is undefined.</p>'+
      '<p><b>Arrange.</b> Shift-click to select several parts or hold Shift and drag a box around them. On touch, use the dotted selection icon. Drag to move the group. The crosshair toggles temporary alignment guides. Tap the grid to snap to 1 cm. Drag empty space to orbit.</p>'+
      '<p><b>Record.</b> Save a reading in the notebook or download a CSV. This model uses ideal meters, wires, switches and DC supplies. Lamp resistance is constant.</p>')
  }
  function key(e){
    if(e.ctrlKey||e.metaKey){
      if(e.code==='KeyZ'||e.code==='KeyY'){e.preventDefault();undo(e.shiftKey||e.code==='KeyY')}
      return
    }
    if(e.repeat)return;
    if(e.key==='Escape'){if(pending>=0)terminal(-1);else pick(null);panel()}
    if(e.key==='Delete'||e.key==='Backspace')remove();
    if(e.code==='KeyR')rotate();
    if(e.code==='KeyE')library();
    if(e.code==='KeyW')wires();
    if(e.code==='Space'){e.preventDefault();$('#toggleDC')?.click()}
  }
  return {boxSelect, cut, join, remove, flip, design:()=>c, load(data){remember();restore({c:data,id:data.parts[0]?.id??null});view?.home()}, enter(){dc.solve(c);render()},leave(){pending=-1;previous=null;$('#aim').classList.remove('fault')},pick,drag,terminal,end,undo,key,setup,library,lessons,notebook,help}
}
