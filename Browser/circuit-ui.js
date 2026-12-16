import {cornerOption} from './size-editor.js';
import {matchesTool,setupShelf} from './shelf.js';
import {circuits} from './lessons.js';
import * as dc from './circuit.js';
import {alignCorner,assistCircuit,clearCircuit} from './circuit-assist.js';
import {createTimeGraph,timePanel} from './time-graph.js';
import {openSweep, ranges} from './sweep.js';
import {DEG, WORLD_LIMIT} from './catalog.js';

const shelf=['Battery','Switch','Resistor','Rheostat','Ammeter','Voltmeter','Lamp','Wire','Capacitor','Inductor','Diode','LED','Fuse','Thermistor','LDR'];
const tips={
  Capacitor:'An isolated capacitor holds its charge. Give it a path through a resistor to discharge.',
  Inductor:'An ideal coil has zero steady voltage. Check the changing current on the time graph.',
  Diode:'Current flows from red to black above 0.7 V.',LED:'Connect a resistor in series. Forward conduction starts at 2 V.',
  Thermistor:'This NTC sensor has 1 kΩ resistance at 25 °C.',LDR:'Brighter light reduces the resistance.',
  Fuse:'Overcurrent opens the fuse. Reduce the load current, then replace the fuse. A new rating installs a fresh fuse.',
  Battery:'Set the DC supply voltage. Red is the positive terminal.',
  Resistor:'Change resistance and compare the current and voltage.',
  Rheostat:'A variable resistor. Slide to adjust its resistance.',
  Lamp:'The lamp glows with the power it dissipates.',
  Switch:'Open the switch to break the path for current.',
  Ammeter:'Place in series with a load. Positive current enters red.',
  Voltmeter:'Place across two points. Reads red minus black.'
};
const isMeter=p=>p.kind==='Ammeter'||p.kind==='Voltmeter';
const sizeFields=['scaleX','scaleZ','scaleY'].map((key,i)=>[key,['Length X','Width Z','Height Y'][i],'%',50,250,1]);
const sections=['Setup','Pose','Size'];
const wrap=v=>(Math.round(v)%360+360)%360;
const keyName=k=>k%2?'−':'+';
const fixed=(v,n=3)=>!Number.isFinite(v)?'—':(+v.toFixed(n)).toFixed(n);
const name=p=>dc.title(p);
const find=(c,id)=>c.parts.find(p=>p.id===id);

export function circuitLab({$, $$, afterRender, icon, pic, chooseExperiment, notify, panel, dialog, close, option, download, controls, guide, view, copy, membership, mark, additive, assistTolerance=()=>0}){
  let c=dc.preset(0), id=c.parts.find(p=>p.kind==='Resistor')?.id, pending=-1, previous, section='Setup';
  let corner=null,syncSize=null;
  const graph=createTimeGraph({$,dialog,download,icon});
  const past=[],future=[],records=[],selection=new Set();
  const picked=()=>find(c,id);
  const ids=()=>[...selection];
  const focus=()=>view?.focus(ids());
  const reveal=()=>view?.ensureVisible(ids());
  const snap=()=>copy({c,id,group:[...selection]});
  const jack=k=>name(find(c,Math.floor(k/2)))+' '+keyName(k);
  const describe=p=>p.kind==='Switch'?(p.closed?'Closed':'Open'):ranges[p.kind]?p.value+' '+ranges[p.kind][1]:p.kind==='Ammeter'?'Current in series':p.kind==='Voltmeter'?'Voltage across two points':tips[p.kind];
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
    if(corner){corner.finish(true);return}
    const [from,to]=forward?[future,past]:[past,future];
    if(!from.length)return;
    to.push(snap());restore(from.pop());reveal()
  }
  function commit(fn){
    remember();fn();pending=-1;dc.solve(c);render()
  }
  function pick(next,add=false,drag=false){
    if(next!==id&&!drag)section='Setup';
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
  // Validate a rigid transform before changing any component. Internal
  // spacing and terminal identities stay fixed throughout group gestures.
  const members=(source=c)=>source.parts.filter(p=>selection.has(p.id));
  const stationary=()=>c.parts.filter(p=>!selection.has(p.id));
  const inRange=p=>Math.abs(p.x)<=WORLD_LIMIT&&Math.abs(p.z)<=WORLD_LIMIT;
  function fits(parts,duplicate=false){
    return parts.every(p=>inRange(p)&&
      !c.parts.some(q=>(duplicate||!selection.has(q.id))&&dc.overlap(p,q,duplicate ? .025 : 0)))
  }
  function applyPose(parts){
    for(const {id,x,z,yaw} of parts)Object.assign(find(c,id),{x,z,yaw})
  }
  function moved(parts,dx,dz){
    return parts.map(p=>({...p,x:p.x+dx,z:p.z+dz}))
  }
  function turned(parts,delta){
    const cx=parts.reduce((a,p)=>a+p.x,0)/parts.length;
    const cz=parts.reduce((a,p)=>a+p.z,0)/parts.length;
    const co=Math.cos(delta*DEG),si=Math.sin(delta*DEG);
    const next=parts.map(p=>({...p,yaw:wrap(p.yaw+delta),
      x:cx+(p.x-cx)*co+(p.z-cz)*si,z:cz-(p.x-cx)*si+(p.z-cz)*co}));
    return assistTolerance()>0?clearCircuit(next,stationary())??next:next
  }
  function changePose(next){
    if(!next.every(inRange))return notify('Keep positions within ±'+WORLD_LIMIT+' m.');
    if(!fits(next))return notify('Leave space between components.');
    // Keep the fields mounted so that tabbing from X to Z preserves focus.
    if(section==='Pose'&&pending<0){
      remember();applyPose(next);view?.circuit(c,id,pending);mark(selection);
      $('#s-yaw').value=picked().yaw;syncPose(picked())
    }else commit(()=>applyPose(next));
    reveal()
  }
  function nudge(dx,dz){
    if(picked()&&(dx||dz))changePose(moved(members(),dx,dz))
  }
  function canCorner(key){
    return !corner&&!previous&&pending<0&&key===id&&selection.size===1&&selection.has(key)&&!!picked()
  }
  function beginCorner(key){
    if(!canCorner(key))return null;
    const before=snap(),start=find(before.c,key),p=picked();
    const differs=(a,b)=>['x','z','scaleX','scaleZ','scaleY'].some(k=>Math.abs((a[k]??1)-(b[k]??1))>1e-10);
    function show(next){
      if(!differs(p,next))return false;
      for(const k of ['x','z','scaleX','scaleZ','scaleY']){
        if(k in next)p[k]=next[k];else delete p[k]
      }
      view?.circuit(c,id,pending);mark(selection);
      if(section==='Pose')syncPose(p);
      if(section==='Size')syncSize?.();
      return true
    }
    const transaction={
      update(proposal){
        if(corner!==transaction||picked()!==p)return false;
        const request=alignCorner(start,before.c.parts,proposal,assistTolerance());
        const next=dc.cornerPose(before.c,key,request);
        return !!next&&show(differs(start,next)?next:start)
      },
      finish(cancelled=false){
        if(corner!==transaction)return;
        corner=null;
        if(picked()!==p||!differs(start,p))return;
        if(cancelled)show(start);
        else remember(before)
      }
    };
    corner=transaction;
    return transaction
  }
  function drag(i,x,z,grid=false){
    const p=find(c,i);if(!p)return;
    if(!previous)previous=snap();
    const base=members(previous.c),origin=find(previous.c,i),fixed=stationary(),tolerance=assistTolerance();
    let adjusted;
    if(tolerance>0){
      const group=moved(base,x-origin.x,z-origin.z);
      adjusted=assistCircuit(group,fixed,group.find(q=>q.id===i),grid?0:tolerance,p)
    }
    if(adjusted&&fits(adjusted.parts))applyPose(adjusted.parts);
    else for(const [u,v] of [[x,z],[x,p.z],[p.x,z]]){
      const next=moved(base,u-origin.x,v-origin.z);
      if(fits(next)){applyPose(next);break}
    }
    view?.circuit(c,id,pending);view?.multi([...selection]);guide(p,fixed,true,adjusted?.guides)
  }
  function end(){
    if(previous){
      if(members(previous.c).some(q=>q.x!==find(c,q.id)?.x||q.z!==find(c,q.id)?.z))remember(previous);
      previous=null
    }
    guide();render()
  }
  function terminal(k){
    if(k<0||pending===k){pending=-1;render();return}
    if(view?.mode==='measure')view.setMode('select');
    id=Math.floor(k/2);selection.clear();section='Setup';
    if(pending<0){pending=k;render();return}
    const before=snap();
    if(!dc.connect(c,pending,k)){
      pending=-1;render();notify(c.wires.length>=dc.MAX_WIRES?'Wire limit reached.':'Those terminals are already connected.');return
    }
    remember(before);pending=-1;dc.solve(c);render()
  }
  function add(kind){
    if(kind==='Wire')return wires();
    const before=snap(),p=dc.add(c,kind,view?.center());
    if(!p)return notify('Each circuit holds up to '+dc.MAX_COMPONENTS+' components.');
    const tolerance=assistTolerance();
    if(tolerance>0){
      const next=assistCircuit([p],before.c.parts,p,tolerance)?.parts[0];
      if(next&&!before.c.parts.some(q=>dc.overlap(next,q,.035)))applyPose([next])
    }
    remember(before);id=p.id;pending=-1;section='Setup';panel();render();reveal()
  }
  function remove(){
    if(!picked())return;
    commit(()=>{
      for(const key of selection)dc.remove(c,key);
      selection.clear();id=c.parts[0]?.id??null
    });panel()
  }
  function rotate(delta=90){
    if(!picked()||!wrap(delta))return;
    changePose(turned(members(),delta))
  }
  function duplicate(){
    if(!picked())return;
    const group=members(),inside=c.wires.filter(w=>selection.has(w.a>>1)&&selection.has(w.b>>1));
    if(group.length+c.parts.length>dc.MAX_COMPONENTS)return notify('Each circuit holds up to '+dc.MAX_COMPONENTS+' components.');
    if(inside.length+c.wires.length>dc.MAX_WIRES)return notify('There is no room for all the copied wires.');
    // Try nearby slots first. A long branch can usually be copied alongside
    // itself without displacing it by the full width of its bounding box.
    let next;
    search: for(let cm=18;cm<=1300;cm+=4){
      for(const [dx,dz] of [[1,0],[0,-1],[0,1],[-1,0],[1,-1],[1,1],[-1,-1],[-1,1]]){
        const parts=moved(group,dx*cm/100,dz*cm/100);
        if(fits(parts,true)){next=parts;break search}
      }
    }
    if(!next)return notify('Move this selection inward to make room for a copy.');
    commit(()=>{
      const map=new Map();
      for(const p of next){
        const key=dc.nextId(c);
        if(p.kind==='Capacitor')p.charge=0;
        if(p.kind==='Fuse')p.tripped=false;
        map.set(p.id,key);c.parts.push({...p,id:key})
      }
      const terminal=t=>2*map.get(t>>1)+(t&1);
      for(const w of inside)c.wires.push({a:terminal(w.a),b:terminal(w.b)});
      id=map.get(id);selection.clear();for(const key of map.values())selection.add(key)
    });
    reveal()
  }
  function flip(p){if(p)commit(()=>{p.closed=!p.closed})}
  function library(){
    dialog('Circuit equipment',
      '<div class="search">'+icon('Search')+'<input type="search" placeholder="Find a part" aria-label="Find circuit equipment"><span role="status"></span></div>'+
      '<div class="library kit"></div><button id="chooseDevice" class="soft">'+icon('Layers3')+'Choose a component</button>');
    const input=$('.search input');
    function list(){
      const found=shelf.filter(k=>matchesTool(k,k,input.value));
      $('.search span').textContent=found.length+(found.length===1?' item':' items');
      $('.library').innerHTML=found.map(k=>'<button data-dc="'+k+'">'+pic(k)+k+'</button>').join('')||'<p>No matches</p>';
      $$('#contents [data-dc]').forEach(b=>b.onclick=()=>{close();add(b.dataset.dc)})
    }
    input.oninput=list;
    input.onkeydown=e=>{if(e.key==='Enter')$('.library button')?.click()};
    list();
    $('#chooseDevice').onclick=picker
  }
  function picker(){
    dialog('Choose a component',c.parts.length?'<div class="presets">'+c.parts.map(p=>option(pic(p.kind),name(p),describe(p))).join('')+'</div>':'<p>Add a component to start building.</p>',c.parts.length>6?'wide':'');
    $$('#contents .option').forEach((b,i)=>b.onclick=e=>{close();pick(c.parts[i].id,e.shiftKey||additive());panel('inspect');reveal()})
  }
  function loadLesson(i){
    graph.reset();
    view?.setMode('select');remember();selection.clear();c=dc.preset(i);pending=-1;section='Setup';
    id=(i>=5?c.parts[5]:c.parts.find(p=>p.kind===(i===3?'Rheostat':'Resistor'))||c.parts[0])?.id??null;
    panel();render();view?.home()
  }
  function lessons(){chooseExperiment(true,c.lesson,loadLesson)}
  function wires(){
    // The endpoint list is also a precise alternative to picking small terminals in 3D.
    const keys=c.parts.flatMap(p=>[p.id*2,p.id*2+1]);
    const options=keys.map(k=>'<option value="'+k+'">'+jack(k)+'</option>').join('');
    const entries=c.wires.map((l,i)=>'<div class="row wireRow"><span>'+jack(l.a)+'</span>'+icon('Cable')+'<span>'+jack(l.b)+'</span><button class="small" data-cut="'+i+'" title="Remove wire '+(i+1)+'">'+icon('Trash2')+'</button></div>').join('');
    dialog('Wires · '+c.wires.length,'<p>Tap two terminals on the canvas or choose the endpoints below. A terminal can hold several wires.</p>'+
      (keys.length>2?'<label class="choice">First terminal<select id="fromJack">'+options+'</select></label><label class="choice">Second terminal<select id="toJack">'+options+'</select></label><button id="joinWire" class="primary">'+icon('Plus')+'Add wire</button><div id="wireNote" role="status" hidden></div>':'<p>Add at least two components to connect a wire.</p>')+
      (entries?'<div class="leads">'+entries+'</div>':''));
    if($('#fromJack')){
      const from=$('#fromJack'),to=$('#toJack');
      from.value=pending>=0?pending:picked()?id*2:keys[0];
      to.value=keys.find(k=>Math.floor(k/2)!==Math.floor(+from.value/2));
      $('#joinWire').onclick=()=>{
        const before=snap();
        if(!dc.connect(c,+from.value,+to.value)){
          $('#wireNote').hidden=false;$('#wireNote').textContent=c.wires.length>=dc.MAX_WIRES?'Wire limit reached.':'Choose two different terminals without an existing wire between them.';return
        }
        remember(before);pending=-1;dc.solve(c);render();close()
      }
    }
    $$('[data-cut]').forEach(b=>b.onclick=()=>{
      commit(()=>dc.disconnect(c,+b.dataset.cut));wires()
    })
  }
  function toolbox(){
    const groups={'Components':['Battery','Resistor','Rheostat','Lamp','Capacitor','Inductor'],'Connections':['Switch','Wire','Fuse'],'Meters':['Ammeter','Voltmeter'],'Semiconductors':['Diode','LED'],'Sensors':['Thermistor','LDR']};
    const buttons=Object.entries(groups).map(([title,items])=>'<h3 class="shelfTitle">'+title+'</h3>'+
      items.map(k=>'<button data-dc="'+k+'" title="'+(k==='Wire'?'Manage wires':'Add '+k.toLowerCase())+'">'+pic(k)+k+'</button>').join('')).join('');
    setupShelf('circuits','Circuit components',icon('Layers3')+c.parts.length,buttons,
      '<button id="browse" class="alt">'+icon('Plus')+'Blank circuit</button>',picker,()=>loadLesson(4));
    $$('#tools [data-dc]').forEach(b=>b.onclick=()=>add(b.dataset.dc));
  }
  function poseFields(p){
    const field=axis=>'<div class="field"><div class="row"><label for="dc-'+axis+'">Position '+axis.toUpperCase()+'</label>'+
      '<div class="quantity"><input type="number" id="dc-'+axis+'" aria-label="Exact Position '+axis.toUpperCase()+'" data-number="'+axis+'" min="-'+WORLD_LIMIT+'" max="'+WORLD_LIMIT+'" step=".001" value="'+fixed(p[axis])+'">m</div></div></div>';
    return '<div id="circuitPose" '+(section==='Pose'?'':'hidden')+'><div class="fields">'+field('x')+field('z')+
      controls(p,[['yaw','Angle','°',0,359,1]])+'</div>'+
      (selection.size>1?'<p class="info">Move the group by its selected component or rotate it around its center.</p>':'')+'</div>'
  }
  function syncPose(p){
    const angle=$('#s-yaw');
    $('[data-number="yaw"]').value=p.yaw;
    angle.style.setProperty('--value',100*angle.value/359+'%');
    for(const axis of ['x','z'])$('#dc-'+axis).value=fixed(p[axis])
  }
  function bindPose(p){
    const angle=$('#s-yaw'),exact=$('[data-number="yaw"]');
    const number=(input,change)=>{
      input.onfocus=()=>input.select();
      input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
      input.onchange=()=>{
        if(input.value!==''&&Number.isFinite(input.valueAsNumber))change(input.valueAsNumber);
        if(input.isConnected)syncPose(p)
      }
    };
    number(exact,n=>rotate(wrap(n)-p.yaw));
    for(const axis of ['x','z'])number($('#dc-'+axis),v=>{
      nudge(axis==='x'?v-p.x:0,axis==='z'?v-p.z:0)
    });
    // Always transform the initial group instead of integrating increments.
    // This preserves spacing and uses one undo entry for a whole scrub.
    let base,edited;
    angle.oninput=()=>{
      if(!base){base=snap();edited=false}
      const next=turned(members(base.c),+angle.value-find(base.c,id).yaw);
      if(fits(next)){
        if(!edited){remember(base);edited=true}
        applyPose(next);view?.circuit(c,id,pending);mark(selection)
      }
      syncPose(p)
    };
    angle.onchange=()=>{
      if(+angle.value!==p.yaw)notify('Move the selection to give it room to rotate.');
      base=null;angle.value=p.yaw;syncPose(p);reveal()
    };
    syncPose(p)
  }
  function sizeControls(p){
    const percentages=Object.fromEntries(sizeFields.map(([key])=>[key,Math.round((p[key]??1)*100)]));
    return cornerOption(view?.keepProportions)+'<div id="circuitSize">'+controls(percentages,sizeFields)+
      '<div class="row sizeFooter"><span class="sizeHint">'+(selection.size>1?name(p)+' only':'Wires stay connected.')+'</span>'+
      '<button id="resetSizeDC" class="soft">'+icon('RotateCcw')+'Reset size</button></div></div>'
  }
  function bindSize(p){
    $('#keepProportions').onchange=e=>{view.keepProportions=e.target.checked};
    const reset=$('#resetSizeDC');
    const fields=sizeFields.map(([key])=>({key,range:$('#s-'+key),exact:$('[data-number="'+key+'"]')}));
    let base;
    function sync(){
      for(const {key,range,exact} of fields){
        exact.value=range.value=Math.round((p[key]??1)*100);
        range.setAttribute('aria-valuetext',range.value+'%');
        range.style.setProperty('--value',100*(+range.value-range.min)/(range.max-range.min)+'%')
      }
      reset.disabled=fields.every(({key})=>(p[key]??1)===1)
    }
    function resize(patch){
      const next=dc.sizedPose(base?.c??c,id,patch);
      if(next&&Object.keys(next).some(k=>(p[k]??1)!==next[k])){
        if(!base){base=snap();remember(base)}
        Object.assign(p,next);
        view?.circuit(c,id,pending);mark(selection)
      }
      sync()
    }
    function finish(){
      const before=base&&find(base.c,id);
      if(before&&(before.x!==p.x||before.z!==p.z))notify(name(p)+' moved to make room.');
      base=null;sync();reveal()
    }
    for(const {key,range,exact} of fields){
      range.oninput=()=>resize({[key]:+range.value/100});
      range.onchange=finish;
      exact.onfocus=()=>exact.select();
      exact.onkeydown=e=>{if(e.key==='Enter')exact.blur()};
      exact.onchange=()=>{
        if(Number.isFinite(exact.valueAsNumber)){range.value=exact.value;range.oninput()}
        finish()
      }
    }
    reset.onclick=()=>{resize(dc.standardSize);finish()};
    sync();
    return sync
  }
  function inspector(){
    const p=picked();
    const head='<div class="row head"><h2>'+icon('SlidersHorizontal')+'Properties</h2><button class="small" id="selectDC" title="Choose component">'+icon('Layers3')+'Parts</button></div>';
    let body='<p class="info">Select a component or add one from the library.</p>';
    if(p){
      const range=ranges[p.kind];
      body='<div class="product" title="'+tips[p.kind]+'">'+pic(p.kind)+'<div><b>'+name(p)+'</b><span>'+({Capacitor:'Electric energy storage',Inductor:'Magnetic energy storage',Diode:'Rectifier',LED:'Light-emitting diode',Thermistor:'NTC sensor',LDR:'Photoresistor',Fuse:'Overcurrent protection',Lamp:'Resistive load',Battery:'DC source',Resistor:'Fixed resistor',Rheostat:'Variable resistor',Switch:'Single-pole switch',Ammeter:'Ideal ammeter',Voltmeter:'Ideal voltmeter'})[p.kind]+'</span></div></div>';
      body+='<div class="sections">'+sections.map(tab=>'<button id="'+tab.toLowerCase()+'DC" class="'+(section===tab?'active':'')+'" aria-pressed="'+(section===tab)+'">'+tab+'</button>').join('')+'</div>'+
        '<div id="circuitSetup" '+(section==='Setup'?'':'hidden')+'>';
      if(range)body+=controls(p,[['value',range[0],range[1],range[4]??1,range[2],range[3]]]);
      if(p.kind==='Switch')body+='<button class="alt" id="flip">'+icon(p.closed?'ToggleRight':'ToggleLeft')+(p.closed?'Closed · tap to open':'Open · tap to close')+'</button>';
      if(p.kind==='Fuse'||p.kind==='Capacitor')body+='<button class="alt" id="dcRestore" hidden>'+icon('RotateCcw')+(p.kind==='Fuse'?'Replace fuse':'Reset charge')+'</button>';
      body+='<div class="branch" id="branch"></div><div id="dcDetail" hidden></div><p class="info">'+tips[p.kind]+'</p>';
      body+='<div class="row terminals">'+[0,1].map(a=>'<button class="jack '+(pending===p.id*2+a?'pending':'')+'" data-terminal="'+(p.id*2+a)+'"><i>'+keyName(a)+'</i>'+(a?'Black':'Red')+'</button>').join('')+
        '<button id="connectDC" class="small" title="Manage '+c.wires.length+' wires">'+icon('Cable')+'Wires</button></div></div>'+poseFields(p)+(section==='Size'?sizeControls(p):'')+
        '<div class="row actions"><button id="rotate" class="soft" title="Rotate 90° (R)">'+icon('RotateCw')+'Rotate</button><button id="copyDC" class="soft" title="Duplicate selection and internal wires">'+icon('Copy')+'Copy</button><button class="delete" id="del" title="Remove selection">'+icon('Trash2')+'</button></div>';
    }
    $('#inspect').innerHTML=head+body;
    $('#selectDC').onclick=picker;
    syncSize=null;
    if(!p)return;
    for(const tab of sections)$('#'+tab.toLowerCase()+'DC').onclick=()=>{
      if(tab==='Size')view?.setMode('select');
      section=tab;inspector();if(tab==='Setup')readings();else view?.draw()
    };
    if(section==='Size')syncSize=bindSize(p);
    bindPose(p);
    $('#rotate').onclick=()=>rotate();$('#copyDC').onclick=duplicate;$('#connectDC').onclick=wires;$('#del').onclick=remove;
    $$('[data-terminal]').forEach(b=>b.onclick=()=>terminal(+b.dataset.terminal));
    if($('#flip'))$('#flip').onclick=()=>flip(p);
    if($('#dcRestore'))$('#dcRestore').onclick=()=>{
      if(p.kind==='Fuse'){
        commit(()=>{p.tripped=false});
        notify(p.tripped?'The replacement fuse opened. The current still exceeds its rating.':'New fuse installed.')
      }else{
        commit(()=>{p.charge=0});
        notify(p.charge?'Charge redistributed through the connected circuit.':'Stored charge reset.')
      }
    };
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
  const dynamic=()=>c.parts.some(p=>p.kind==='Capacitor'||p.kind==='Inductor');
  function dock(){
    const sw=picked()?.kind==='Switch'?picked():c.parts.find(p=>p.kind==='Switch');
    $('#dcDock').innerHTML=pending<0?
      '<button id="labPresets" class="soft">'+icon('BookOpen')+'Guide</button><div class="split"></div>'+
      (sw?'<button id="toggleDC" class="primary">'+icon(sw.closed?'ToggleRight':'ToggleLeft')+(sw.closed?'Open switch':'Close switch')+'</button>':'<button id="dcWire" class="primary">'+icon('Cable')+'Wire parts</button>'):
      '<span class="wiring">'+icon('Cable')+jack(pending)+'</span><button class="alt" id="cancelWire">'+icon('X')+'Cancel</button>';
    if($('#toggleDC'))$('#toggleDC').onclick=()=>flip(sw);
    if($('#labPresets'))$('#labPresets').onclick=()=>$('#activities').click();
    if($('#dcWire'))$('#dcWire').onclick=wires;
    if($('#cancelWire'))$('#cancelWire').onclick=()=>terminal(-1)
  }
  function reading(p,key){
    if(c.fault||p.floating&&key!=='current'||!Number.isFinite(p[key]))return '—';
    const v=p[key];
    return fixed(v,key==='voltage'?2:Math.abs(v)>0&&Math.abs(v)<.01?5:3)
  }
  function readings(){
    view?.circuit(c,id,pending);mark(selection);
    const p=picked();
    $('#aim h1').textContent=pending>=0?'Wiring':c.fault?'Check wiring':dynamic()?'Steady DC':'Live';
    $('#aim').classList.toggle('wiring',pending>=0);
    $('#aim').classList.toggle('fault',!!c.fault);
    $('#aim p').textContent=pending>=0?'Tap a second red or black terminal.':c.fault?c.status:circuits[c.lesson][1];
    if(p)$('#branch').innerHTML=[['voltage','V'],['current','A'],['power','W']].map(([k,u])=>'<span><em>'+k+'</em><b>'+reading(p,k)+' <small>'+u+'</small></b></span>').join('');
    if(p&&$('#dcDetail')){
      const display=n=>Number.isFinite(n)?+n.toPrecision(4):'—';
      if($('#dcRestore'))$('#dcRestore').hidden=c.fault||!(p.tripped||p.holding&&p.charge);
      const detail=c.fault?'':p.kind==='Fuse'?(p.tripped?'Tripped · circuit open':'Conducting'):
        ['Thermistor','LDR'].includes(p.kind)?display(p.resistance)+' Ω':
        p.kind==='Capacitor'&&!p.floating?(p.holding&&p.charge?'Held · ':'')+display(p.charge*1000)+' mC · '+display(p.energy*1000)+' mJ':
        p.kind==='Inductor'?display(p.energy*1000)+' mJ':
        p.kind==='LED'||p.kind==='Diode'?display(p.current*1000)+' mA':'';
      $('#dcDetail').textContent=detail;$('#dcDetail').hidden=!detail
    }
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
    if(!$('#dcLive'))$('#meters').innerHTML=timePanel(icon)+'<div id="dcLive"></div>';
    graph.update(c,id);
    $('#dcLive').innerHTML='<div class="row head"><h2>'+icon('Activity')+'Meter readings</h2>'+
      '<button class="small" id="dcSweep" title="Plot how a reading changes as you vary one setting">'+icon('ChartSpline')+'Sweep</button></div>'+
      '<div class="meterStack">'+(cards||'<p class="info">Add an ammeter in series or a voltmeter across a component.</p>')+'</div>'+
      '<div class="dcStatus '+(c.fault?'fault':'')+'">'+icon(c.fault?'CircleHelp':'CircuitBoard')+'<span></span></div>'+
      '<div class="row measures"><button id="dcRecord" class="alt" '+(!c.parts.length||c.fault?'disabled':'')+'>'+icon('Plus')+'Record</button><button id="dcCsv" class="soft" '+(!c.parts.length||c.fault?'disabled':'')+'>'+icon('FileDown')+'CSV</button></div>';
    $('#meters .dcStatus span').textContent=c.status;
    $('#dcSweep').onclick=()=>openSweep(c,id,{$,dialog,icon,download,apply(input,value){
      const p=find(c,input);
      close();
      if(!p||value===p.value)return;
      commit(()=>{p.value=value});
      notify(name(p)+' set to '+value+' '+ranges[p.kind][1]+'.')
    }});
    $$('[data-meter]').forEach(b=>b.onclick=()=>{pick(+b.dataset.meter);panel('inspect');reveal()});
    $('#dcRecord').onclick=record;$('#dcCsv').onclick=()=>download([columns,...rows(1)],'Fieldlab-circuit.csv')
  }
  function render(){
    if(!selection.has(id))selection.clear();
    if(id!=null)selection.add(id);
    $('#experimentTitle').textContent=$('#experiments span').textContent=dc.names[c.lesson];
    $('#tabs button:first-child').innerHTML=icon('Plus')+'Equipment';
    $('#count').hidden=!records.length;$('#count').textContent=records.length;
    toolbox();editButtons();inspector();dock();readings();afterRender?.()
  }
  const columns=['reading','id','component','setting','unit','voltage_V','current_A','power_W','charge_C','energy_J','resistance_ohm','tripped'];
  const rows=n=>c.parts.map(p=>[n,p.id,p.kind,ranges[p.kind]?p.value:p.kind==='Switch'?(p.closed?'closed':'open'):'',ranges[p.kind]?ranges[p.kind][1]:'',p.floating?'':fixed(p.voltage,7),fixed(p.current,7),p.floating?'':fixed(p.power,7),p.kind==='Capacitor'&&!p.floating?p.charge:'',['Capacitor','Inductor'].includes(p.kind)&&!p.floating?p.energy:'',p.resistance??'',p.kind==='Fuse'?!!p.tripped:'']);
  function record(){
    records.push(rows(records.length+1));$('#count').hidden=false;$('#count').textContent=records.length;
    notify('Recorded all components in the notebook.')
  }
  function notebook(){
    dialog('Circuit notebook',!records.length?'<p>Choose Record under Meter readings. Each reading stores the state of every component for this session.</p>':
      '<p>Each snapshot includes all components. Download the complete set to compare measurements.</p><div class="dcNotebook"><table><thead><tr><th>#</th><th>Component</th><th>V</th><th>A</th><th>W</th></tr></thead><tbody>'+
      [...records].reverse().flat().map(r=>'<tr><td>'+r[0]+'</td><td>'+r[2]+' '+r[1]+'</td>'+r.slice(5,8).map(n=>'<td>'+(n!==''?fixed(+n,4):'—')+'</td>').join('')+'</tr>').join('')+
      '</tbody></table></div><button id="notes" class="primary">'+icon('FileDown')+'Download readings</button>');
    if($('#notes'))$('#notes').onclick=()=>download([columns,...records.flat()],'Fieldlab-circuit-notebook.csv')
  }
  function help(){
    dialog('Building a DC circuit',
      '<p><b>Start with Ohm’s law.</b> Select the resistor and increase it from 100 Ω to 200 Ω. Watch the ammeter change. Values update immediately.</p>'+
      '<p><b>Wire a circuit.</b> Drag between terminals or tap them in turn. Click or tap a wire to remove it. Wires can share a terminal. Choose Wires to add or remove a connection by name.</p>'+
      '<p><b>Measure.</b> Put the ammeter in series. Connect the voltmeter across a component. Reverse its leads to reverse the sign. A dash means a reading is undefined.</p>'+
      '<p><b>Time graph.</b> Choose a component and reading in the right sidebar or tap Data on a phone. Drag across the graph to inspect a sample. DC traces are flat until you add a capacitor or inductor. Try Discharge through resistor in RC charging. The meters show steady DC.</p>'+
      '<p><b>Sweep.</b> Under Meter readings, choose Sweep to graph a range of voltages or resistances. Pick a point to apply that setting or export all readings as CSV.</p>'+
      '<p><b>Navigate.</b> Drag the canvas to pan or right-drag to orbit. Scroll or pinch to zoom. Use F to focus the selection. New parts appear near the center of the view.</p>'+
      '<p><b>Arrange.</b> Shift-click or Shift-drag a box to select parts. On touch, use multi-select. Drag to line up centers or edges and slide clear of other components. Hold X to bypass alignment or turn it off in Grid and snapping. Enter exact coordinates in Pose or use arrow keys for 1 cm steps. Hold Shift for 10 cm steps. Copy with Ctrl or Cmd + D to keep wires inside the group.</p>'+
      '<p><b>Position.</b> Open Pose for exact X, Z and angle. Press R to turn 90°, [ or ] for 15°, or Shift with [ or ] for 1°.</p>'+
      '<p><b>Size.</b> Drag a blue corner to stretch length and width independently. The opposite corner stays fixed and wires follow their terminals. Press S or open Properties → Size to turn on Keep proportions or set each dimension from 50% to 250%. The sliders can move a component to make room. Readings stay the same. Reset size returns all dimensions to 100%.</p>'+
      '<p><b>Record.</b> Save a reading in the notebook or download a CSV. This model uses ideal meters, wires, switches and DC supplies. Lamp resistance is constant.</p>'+
      '<p><b>Augmented reality.</b> The web app uses a virtual canvas. In a native Unity mobile build, allow camera access, scan a level surface and tap Place lab. To return to AR while editing, tap AR next to View.</p>')
  }
  function key(e){
    if(e.ctrlKey||e.metaKey){
      if(e.code==='KeyZ'||e.code==='KeyY'){e.preventDefault();undo(e.shiftKey||e.code==='KeyY')}
      if(e.code==='KeyD'){e.preventDefault();if(!e.repeat)duplicate()}
      return
    }
    const step=e.shiftKey ? .1 : .01;
    const arrow={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}[e.code];
    if(arrow&&picked()){e.preventDefault();nudge(...arrow);return}
    if(e.code==='BracketLeft'||e.code==='BracketRight'){
      e.preventDefault();rotate((e.shiftKey?1:15)*(e.code==='BracketRight'?1:-1));return
    }
    if(e.repeat)return;
    if(e.key==='Escape'){if(pending>=0)terminal(-1);else pick(null);panel()}
    if(e.key==='Delete'||e.key==='Backspace')remove();
    if(e.code==='KeyR')rotate();
    if(e.code==='KeyE')library();
    if(e.code==='KeyW')wires();
  }
  return {add, picked, boxSelect, cut, join, remove, flip, rotate, duplicate, ids, focus, canCorner, beginCorner, design:()=>c,
    load(data){graph.reset();remember();section='Setup';restore({c:data,id:data.parts[0]?.id??null});view?.home()},
    enter(){dc.solve(c);render()},
    leave(){corner?.finish(true);pending=-1;previous=null;$('#aim').classList.remove('fault','wiring')},
    pick,drag,terminal,end,undo,key,library,lessons,loadLesson,wires,notebook,help}
}
