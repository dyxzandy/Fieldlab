import {decodeDesign,encodeDesign} from './design-files.js';
import {environment} from './lessons.js';
import {layout,link,WORLD_LIMIT} from './model.js';
import {isTool} from './tools.js';
import {MAX_PARTS} from './capacity.js';

// Selecting a connection brings both endpoints. Selecting a loaded cart
// brings its mass. Never leave a reference back into the original canvas.
export function blueprintSelection(parts,selection){
  const ids=new Set(selection);
  for(const p of parts)if(link(p)&&ids.has(p.id)){
    ids.add(p.a);ids.add(p.b)
  }
  for(const p of parts)if(p.mount&&ids.has(p.mount))ids.add(p.id);
  return parts.filter(p=>link(p)?ids.has(p.a)&&ids.has(p.b):ids.has(p.id)).map(p=>{
    // A rider saved without its support keeps the same pose in open space.
    if((p.mount&&!ids.has(p.mount))||(p.support&&!ids.has(p.support)&&!p.mount)){
      const tilt=((p.pitch+540)%360)-180;
      return {...p,free:true,mount:0,support:0,lift:p.y,tilt}
    }
    return p
  })
}

function stamp(source,parts,{x,z}){
  if(source.length+parts.length>MAX_PARTS)
    throw Error('This blueprint needs '+source.length+' spaces. '+(MAX_PARTS-parts.length)+' remain.');
  const bodies=source.filter(p=>!link(p));
  const middle=key=>{
    const coords=bodies.map(p=>p[key]);
    return (Math.min(...coords)+Math.max(...coords))/2
  };
  const dx=x-middle('x'),dz=z-middle('z');
  if(!Number.isFinite(dx)||!Number.isFinite(dz)||
     bodies.some(p=>Math.max(Math.abs(p.x+dx),Math.abs(p.z+dz))>WORLD_LIMIT))
    throw Error('Place the blueprint farther from the edge of the canvas.');

  const used=new Set(parts.map(p=>p.id)),ids=new Map(),stations=new Map();
  const occupied=new Set(parts.filter(isTool).map(p=>p.station));
  let id=Math.max(0,...used)+1,station=1;
  if(id+source.length-1>1e6)id=1;
  for(const p of source){
    while(used.has(id))id++;
    ids.set(p.id,id++);
    if(isTool(p)&&!stations.has(p.station)){
      while(occupied.has(station))station++;
      stations.set(p.station,station++)
    }
  }
  return layout(source.map(p=>({
    ...p,id:ids.get(p.id),mount:ids.get(p.mount)||0,support:ids.get(p.support)||0,
    a:ids.get(p.a)||0,b:ids.get(p.b)||0,_heldX:null,_heldZ:null,
    x:link(p)?0:p.x+dx,z:link(p)?0:p.z+dz,
    ...(isTool(p)?{station:stations.get(p.station),params:{...p.params}}:{})
  })))
}

const prefix='fieldlab.blueprint.1.';
const clean=s=>s.trim().replace(/\s+/g,' ');
const fold=s=>clean(s).normalize('NFKC').toLowerCase();
const unique=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
const pieces=n=>n+(n===1?' piece':' pieces');

// Independent keys keep large kits out of unrelated edits. Reuse a checked
// design while its serialized value stays the same, including repeated stamps.
export function blueprintStore(storage){
  const memory=new Map(),cache=new Map();
  function read(id){
    const key=prefix+id,session=memory.has(key);
    const raw=session?memory.get(key):storage?.getItem(key);
    if(!raw)throw Error('This blueprint is no longer available.');
    if(cache.get(id)?.raw===raw)return cache.get(id);
    const {title,text,updated}=JSON.parse(raw);
    const {electric,data}=decodeDesign(text);
    if(typeof title!=='string'||!clean(title)||title.length>64||!Number.isFinite(updated)||
       electric||!data.parts.length||data.labItems||data.labLinks)throw Error('Invalid blueprint.');
    const entry={id,raw,session,title,text,updated,count:data.parts.length,parts:data.parts};
    cache.set(id,entry);
    return entry
  }
  function scan(){
    let unavailable=!storage,damaged=false;
    const entries=[];
    if(storage)try{
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);
        if(key?.startsWith(prefix)){
          try{entries.push(read(key.slice(prefix.length)))}catch{damaged=true}
        }
      }
    }catch{unavailable=true}
    for(const key of memory.keys())entries.push(read(key.slice(prefix.length)));
    return {entries:entries.sort((a,b)=>b.updated-a.updated),unavailable,damaged}
  }
  function check(entry){
    if(read(entry.id).raw!==entry.raw)throw Error('This blueprint changed in another tab. Reopen My blueprints.')
  }
  function write(title,text,previous){
    title=clean(title);
    if(!title||title.length>64)throw Error('Enter a name of up to 64 characters.');
    if(scan().entries.some(e=>e.id!==previous?.id&&fold(e.title)===fold(title)))
      throw Error('That name is taken. Choose another name.');
    if(previous)check(previous);
    const id=previous?.id??unique(),key=prefix+id;
    const raw=JSON.stringify({title,text,updated:Date.now()});
    if(storage&&!previous?.session){
      try{storage.setItem(key,raw)}
      catch{
        if(previous)throw Error('Could not rename this blueprint. Check browser storage.');
        memory.set(key,raw)
      }
    }else memory.set(key,raw);
    return read(id)
  }
  function save(title,parts){
    if(!parts.length)throw Error('Add a piece to the canvas first.');
    const text=encodeDesign({parts,lesson:4,settings:environment(4)},false);
    decodeDesign(text);
    return write(title,JSON.stringify(JSON.parse(text)))
  }
  function remove(entry){
    check(entry);
    if(entry.session)memory.delete(prefix+entry.id);
    else storage.removeItem(prefix+entry.id);
    cache.delete(entry.id)
  }
  return {scan,save,remove,rename:(entry,title)=>write(title,entry.text,entry),
    make:(id,parts,center)=>stamp(read(id).parts,parts,center)}
}

export function createBlueprints({$,icon,pic,name,dialog,close,state,insert}){
  let storage;
  try{storage=window.localStorage}catch{/* Storage may be disabled for local files. */}
  const store=blueprintStore(storage);
  function open(){
    const {parts,selection}=state();
    const selected=blueprintSelection(parts,selection);
    dialog('My blueprints',
      '<p>Save an assembly once and place independent copies in any 3D design.</p>'+
      (parts.length?'<form id="bpSave"><div class="bpLine">'+
        '<label for="bpTitle">New blueprint</label><select id="bpScope" aria-label="Pieces to save">'+
        (selected.length?'<option value="selection">Selection · '+pieces(selected.length)+'</option>':'')+
        '<option value="all">Whole canvas · '+pieces(parts.length)+'</option></select></div>'+
        '<div class="bpLine"><input id="bpTitle" type="text" autocomplete="off" required maxlength="64" placeholder="Blueprint name">'+
        '<button class="primary" type="submit">'+icon('Save')+'Save</button></div></form>':'')+
      '<div class="bpLine"><h3>Saved <span id="bpCount"></span></h3>'+
        '<input id="bpSearch" type="search" aria-label="Search blueprints" placeholder="Search by name or tool"></div>'+
      '<div id="bpList"></div><p role="status" id="bpStatus"></p><p role="alert" id="bpError"></p>'+
      '<p id="bpNote"></p>','bpDialog');
    const title=$('#bpTitle'),scope=$('#bpScope'),search=$('#bpSearch'),list=$('#bpList');
    const status=$('#bpStatus'),issue=$('#bpError');
    const current=()=>scope.value==='selection'?selected:parts;
    function suggested(){
      const base=name(current().find(p=>!link(p)).kind)+(current().length===1?'':' assembly');
      const taken=new Set(store.scan().entries.map(e=>fold(e.title)));
      let text=base;
      for(let i=2;taken.has(fold(text));i++)text=base+' '+i;
      title.value=text
    }
    function attempt(action){
      status.textContent=issue.textContent='';
      try{action()}catch(e){
        issue.textContent=e.name==='Error'?e.message:'Browser storage unavailable.';
        issue.scrollIntoView({block:'nearest'})
      }
    }
    function edit(entry,row,remove){
      render();
      const line=Array.from(list.children)[row];
      line.innerHTML='<form class="bpLine">'+(remove?'<p></p>':
        '<input type="text" required maxlength="64" aria-label="New blueprint name">')+
        '<button type="button" class="soft">Cancel</button><button type="submit" class="primary">'+(remove?'Delete':'Rename')+'</button></form>';
      const cancel=line.querySelector('button'),input=line.querySelector('input');
      cancel.onclick=()=>{render();list.children[row]?.querySelector('button')?.focus()};
      if(remove){
        line.querySelector('p').textContent='Delete “'+entry.title+'”?';
        line.querySelector('button[type=submit]').classList.add('bpDanger');
        cancel.focus()
      }else{input.value=entry.title;input.select();input.focus()}
      line.querySelector('form').onsubmit=e=>{
        e.preventDefault();
        attempt(()=>{
          if(remove)store.remove(entry);else store.rename(entry,input.value);
          search.value='';render();
          status.textContent=remove?'Blueprint deleted.':'Blueprint renamed.';
          search.focus()
        })
      }
    }
    function render(){
      const {entries,unavailable,damaged}=store.scan();
      const query=fold(search.value);
      $('#bpCount').textContent=entries.length;
      search.hidden=!entries.length&&!query;
      $('#bpNote').textContent=(unavailable?'New saves last only in this tab. ':'Saved in this browser. ')+
        'Includes mounted loads and internal connectors. Reading links and older flat lab panels stay on the original canvas.'+
        (damaged?' Some blueprints could not be read.':'');
      list.replaceChildren();
      for(const entry of entries){
        const kinds=[...new Set(entry.parts.map(p=>p.kind))];
        const tools=kinds.map(name).join(', ');
        if(!fold(entry.title+' '+tools).includes(query))continue;
        const row=document.createElement('div');
        const index=list.children.length;
        row.innerHTML='<button data-bp-place>'+pic(entry.parts.find(p=>!link(p)).kind)+
          '<span><b></b><small></small></span><strong>Place</strong></button>'+
          '<button data-bp-rename>Rename</button><button data-bp-remove>'+icon('Trash2')+'</button>';
        const [place,rename,remove]=row.querySelectorAll('button');
        place.dataset.bpPlace=entry.id;place.title='Place '+entry.title;
        row.querySelector('b').textContent=entry.title;
        row.querySelector('small').textContent=(entry.session?'This tab only · ':'')+pieces(entry.count)+' · '+tools;
        rename.setAttribute('aria-label','Rename '+entry.title);
        remove.setAttribute('aria-label','Delete '+entry.title);
        place.onclick=()=>{close();insert(entry.id)};
        rename.onclick=()=>edit(entry,index,false);
        remove.onclick=()=>edit(entry,index,true);
        list.append(row)
      }
      if(!list.children.length){
        const empty=document.createElement('p');
        empty.textContent=entries.length?'No matching blueprints.':parts.length?'Your blueprints will appear here.':'Add equipment to the canvas to save your first blueprint.';
        list.append(empty)
      }
    }
    search.oninput=()=>{status.textContent=issue.textContent='';render()};
    if(title){
      suggested();scope.onchange=suggested;
      title.onfocus=()=>title.select();
      $('#bpSave').onsubmit=e=>{
        e.preventDefault();
        attempt(()=>{
          const saved=store.save(title.value,current());
          search.value='';render();list.scrollTop=0;suggested();
          status.textContent='Saved “'+saved.title+'”'+(saved.session?' in this tab only.':'.')
        })
      }
    }
    render()
  }
  return {open,insert,make:store.make,list:()=>store.scan().entries.map(({id,title,count})=>({id,title,count}))}
}
