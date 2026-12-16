import icons from './icons.json' with {type:'json'};

// What students call an instrument is often different from the catalogue name.
const aliases={
  Mat:'friction surface ice sand rough',Ramp:'incline slope plane', Gate:'photo gate timer speed sensor',
  Mass:'weight load',Ball:'marble sphere',Cart:'trolley dynamics',Block:'box crate',Post:'support pivot',
  Beam:'lever seesaw torque',Spring:'oscillator elastic',Rope:'string tension',Rod:'pendulum rigid',
  Hinge:'joint pivot',Cylinder:'roller',Anchor:'support fixed',Wheel:'disc disk',Puck:'collision',
  Capacitor:'charge discharge energy rc farad',Inductor:'solenoid coil rl magnetic henry',Diode:'rectifier semiconductor',
  LED:'light emitting diode bulb',Thermistor:'ntc sensor heat temperature',LDR:'light dependent resistor photoresistor sensor',
  Fuse:'overload breaker protection',Battery:'cell power supply voltage source',Switch:'open close',Wire:'cable connection lead',
  Resistor:'resistance ohm Ω fixed',Rheostat:'variable resistor resistance ohm Ω',
  Ammeter:'a meter current amps ampere',Voltmeter:'v meter potential difference voltage volts',Lamp:'light bulb'
};
export function matchesTool(kind,name,query){
  const words=(kind+' '+name+' '+(aliases[kind]||'')).toLowerCase().split(/\s+/);
  const terms=query.trim().toLowerCase().split(/[\s-]+/).filter(Boolean);
  return terms.every(term=>words.some(w=>['a','v'].includes(term)&&terms.length>1?w===term:w.includes(term)))
}
// Search the same keywords on the phone picker and desktop shelf. Keep
// headers only when one of their tools is visible, including partial kits.
export function filterShelf(root,query,accept=()=>true){
  let count=0,heading;
  for(const b of root.children){
    if(b.tagName==='H3'){heading=b;heading.hidden=true;continue}
    if(b.tagName!=='BUTTON')continue;
    const {tool,dc,piece,kind}=b.dataset;
    b.hidden=!accept(b)||!matchesTool(tool||dc||piece||kind||'',b.textContent+' '+(kind||''),query);
    if(b.hidden)continue;
    if(heading)heading.hidden=false;
    count++
  }
  return count
}
const positions=new Map(), searches=new Map();
export function setupShelf(key,title,count,tools,footer,showList,showAll){
  const root=document.querySelector('#tools');
  const previous=root.dataset.shelf;
  if(previous)positions.set(previous,root.scrollTop);
  root.dataset.shelf=key;
  const tracking=key==='tracking';
  root.classList.toggle('run',tracking);
  root.setAttribute('aria-label',title);
  // Keep the same scrollport and search field when only the part count changes.
  if(previous!==key||root._items!==tools){
    root._items=tools;
    root.innerHTML='<div class="toolhead"><div class="row"><h2>'+(tracking?'Tracking':'Equipment')+
      '</h2><button type="button" id="list" class="small" title="Select a placed item"></button></div>'+
      '<div class="shelfSearch">'+icons.Search+'<input id="findEquipment" type="search" autocomplete="off" aria-label="Search '+(tracking?'objects':'equipment')+'" placeholder="'+
      (tracking?'Find a body':'Find a tool')+'"><kbd>/</kbd></div></div>'+
      '<div id="shelfItems">'+tools+'</div><p id="noTools" role="status" hidden>No matches</p>'+footer;
    const input=root.querySelector('#findEquipment');
    input.value=searches.get(key)||'';
    const items=root.querySelector('#shelfItems');
    function filter(reset){
      const query=input.value.trim();searches.set(key,query);
      root.querySelector('#noTools').hidden=!!filterShelf(items,query);
      if(reset)root.scrollTop=0
    }
    input.oninput=()=>filter(true);
    input.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();input.value='';filter(true);input.blur()}
      if(e.key==='Enter'){
        e.preventDefault();const item=items.querySelector('button:not([hidden])');
        if(item){input.blur();item.click()}
      }
    };
    filter(false);root.scrollTop=positions.get(key)||0;
  }
  const list=root.querySelector('#list');list.innerHTML=count;
  list.setAttribute('aria-label','Select a placed item, '+list.textContent+' on canvas');
  list.onclick=showList;
  const more=root.querySelector('#browse');if(more)more.onclick=showAll;
  return root;
}
