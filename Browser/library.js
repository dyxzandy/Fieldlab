import {decodeDesign,encodeDesign} from './design-files.js';
import {mechanics,circuits,environment} from './lessons.js';
import {normalize} from './model.js';

const prefix='fieldlab.library.1.';
const legacy=['fieldlab.design','fieldlab.circuit.1'];
const clean=name=>name.trim().replace(/\s+/g,' ');
const fold=name=>clean(name).normalize('NFKC').toLowerCase();
const workspaceLabel=key=>key==='labs'?'More labs':key==='magnetism'?'Magnetism':key?'Circuits':'Mechanics';
const keyFor=(name,electric)=>prefix+(electric==='labs'?'labs.':electric==='magnetism'?'magnetism.':electric?'circuit.':'mechanics.')+fold(name);
const temporary=new Map();

export function suggestName(title,list,electric){
  const used=new Set(list.filter(d=>d.electric===electric).map(d=>fold(d.name)));
  const base=clean(title)||'Untitled';
  let name=base;
  for(let i=2;used.has(fold(name));++i)name=base+' '+i;
  return name;
}

// Previous versions kept full browser snapshots in two separate slots. Offer
// these as read-only imports until the user explicitly removes the old save.
function unpack(key,raw,session=false){
  let entry=JSON.parse(raw);
  const old=legacy.includes(key);
  if(old){
    const electric=key===legacy[1];
    const data=electric?entry.c:entry;
    if(!electric){
      data.settings={...environment(data.lesson),...data.settings};
      normalize(data.parts);
    }
    const text=encodeDesign(data,electric);
    decodeDesign(text);
    entry={text,name:electric?'Previous circuit':'Previous setup',updated:0};
  }
  const {text,name,updated}=entry;
  const file=JSON.parse(text);
  if(['magnetism','labs'].includes(file.workspace)){
    const {electric}=decodeDesign(text);
    if(key!==keyFor(name,electric)||!Number.isFinite(updated)||!Number.isFinite(new Date(updated).valueOf()))throw Error('Unreadable design');
    return {key,raw,old,text,name,updated,electric,session}
  }
  const electric=file.workspace==='circuits';
  const meta=electric?file.circuit:file.mechanics;
  const info=(electric?circuits:mechanics)[meta.lesson];
  if((!old&&key!==keyFor(name,electric))||!Array.isArray(info)||!Array.isArray(meta.parts)||
    !Number.isFinite(updated)||!Number.isFinite(new Date(updated).valueOf()))throw Error('Unreadable design');
  return {key,raw,old,text,name,updated,electric,session,art:info[2]};
}

// One key per design keeps independent edits from different tabs separate.
// Never replace an existing persistent save with a session-only version.
export function createLibrary(storage,memory=new Map()){
  function list(){
    const designs=[];
    let unavailable=!storage,damaged=0;
    const add=(key,raw,session)=>{
      try{designs.push(unpack(key,raw,session))}catch{damaged++}
    };
    if(storage)try{
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);
        if(key?.startsWith(prefix)||legacy.includes(key))add(key,storage.getItem(key),false);
      }
    }catch{unavailable=true}
    for(const [key,raw] of memory)add(key,raw,true);
    designs.sort((a,b)=>b.updated-a.updated);
    return {designs,unavailable,damaged};
  }

  function check(entry){
    const latest=entry.session?memory.get(entry.key):storage.getItem(entry.key);
    if(latest!==entry.raw)throw Error('This save changed in another tab. Reopen My designs to refresh.');
  }

  function save(name,text,replace){
    name=clean(name);
    if(!name||name.length>64)throw Error('Enter a name of up to 64 characters.');
    const {electric}=decodeDesign(text);
    const key=keyFor(name,electric);
    if(replace){
      if(replace.key!==key||replace.old)throw Error('Choose a new name for this design.');
      check(replace);
    }
    const raw=JSON.stringify({name,updated:Date.now(),text:JSON.stringify(JSON.parse(text))});
    let blocked=!storage,exists=false;
    if(storage)try{exists=storage.getItem(key)!==null}catch{blocked=true}
    if((exists&&(!replace||replace.session))||(!replace&&memory.has(key)))
      throw Error('That name is already saved. Choose a new name or use Update.');
    if(!blocked)try{
      storage.setItem(key,raw);
      memory.delete(key);
      return unpack(key,raw);
    }catch{/* New designs can still be held in this tab. */}
    if(replace&&!replace.session)throw Error('Could not update this save. Export a copy or free browser storage.');
    memory.set(key,raw);
    return unpack(key,raw,true);
  }

  function remove(entry){
    check(entry);
    if(entry.session)memory.delete(entry.key);
    else storage.removeItem(entry.key);
  }
  return {list,save,remove};
}

export function openLibrary({icon,pic,dialog,close,notify,currentDesign,readFileText,fileControls,electric,title}){
  let storage;
  try{storage=window.localStorage}catch{/* Some browsers disable storage on local files. */}
  const library=createLibrary(storage,temporary);
  const initial=library.list();
  dialog('My designs',
    '<form id="librarySave">'+
      '<label for="designName">Design name</label>'+
      '<div><input type="text" id="designName" maxlength="64" autocomplete="off" required>'+
      '<button type="submit" id="save" class="primary">'+icon('Save')+'Save</button></div>'+
    '</form>'+
    '<div class="savedHeader"><h3>Saved designs <span id="designCount"></span></h3>'+
      '<input type="search" id="findDesigns" aria-label="Search saved designs" placeholder="Search designs" hidden></div>'+
    '<div id="designList"></div>'+
    '<div id="confirmSave" hidden><p></p><div><button id="cancelDesign" class="soft">Cancel</button>'+
      '<button id="confirmDesign" class="primary"></button></div></div>'+
    '<p id="libraryError" role="alert"></p><p id="libraryNote"></p>','libraryDialog');
  fileControls();
  const $=selector=>document.querySelector('dialog '+selector);
  const name=$('#designName'),search=$('#findDesigns'),list=$('#designList');
  const confirmation=$('#confirmSave'),accept=$('#confirmDesign'),cancel=$('#cancelDesign');
  const issue=$('#libraryError'),note=$('#libraryNote');
  const date=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  name.value=suggestName(title,initial.designs,electric);
  name.onfocus=()=>name.select();

  function report(error){
    issue.textContent=error.name==='Error'?error.message:'Browser storage is unavailable. Export a copy to keep your design.';
    issue.scrollIntoView({block:'nearest'});
  }
  function save(existing){
    try{
      const saved=library.save(existing?existing.name:name.value,currentDesign(),existing);
      close();
      notify(saved.session?'Browser storage unavailable. Saved only in this tab.':
        (existing?'Updated “':'Saved “')+saved.name+'”.');
    }catch(error){report(error)}
  }

  function resetConfirm(){
    confirmation.hidden=true;
    accept.onclick=null;
    issue.textContent='';
  }

  function ask(entry,remove,button){
    issue.textContent='';
    confirmation.hidden=false;
    confirmation.querySelector('p').textContent=remove?'Delete “'+entry.name+'” from this browser?':
      'Replace “'+entry.name+'” with the current design?';
    accept.textContent=remove?'Delete':'Update';
    accept.classList.toggle('remove',remove);
    cancel.onclick=()=>{resetConfirm();button.focus()};
    accept.onclick=()=>{
      resetConfirm();
      if(!remove){save(entry);return}
      try{library.remove(entry);render();name.focus()}catch(error){report(error)}
    };
    cancel.focus();
    confirmation.scrollIntoView({block:'nearest'});
  }

  function render(state=library.list()){
    resetConfirm();
    const {designs,unavailable,damaged}=state;
    const query=fold(search.value);
    search.hidden=designs.length<5&&!query;
    $('#designCount').textContent=designs.length;
    note.textContent=unavailable?'Storage is unavailable. New saves last only in this tab.':
      'Saved in this browser. Export JSON to keep a separate copy.';
    if(damaged)note.textContent+=' Some saves could not be read.';
    list.replaceChildren();
    designs.filter(d=>fold(d.name+' '+workspaceLabel(d.electric)).includes(query)).forEach((entry,i)=>{
      const row=document.createElement('div');
      row.className='savedDesign';
      const preview=entry.art?pic(entry.art):icon(entry.electric==='labs'?'FlaskConical':entry.electric==='magnetism'?'Magnet':entry.electric?'Zap':'Orbit');
      row.innerHTML='<button data-open-design><span class="designArt">'+preview+'</span>'+
        '<span><b></b><small></small></span></button>'+
        (!entry.old&&entry.electric===electric?'<button data-update-design>Update</button>':'')+
        '<button data-remove-design>'+icon('Trash2')+'</button>';
      const open=row.querySelector('[data-open-design]'),update=row.querySelector('[data-update-design]');
      const remove=row.querySelector('[data-remove-design]');
      if(!i)open.id='load';
      open.title='Open '+entry.name;
      open.querySelector('b').textContent=entry.name;
      const when=entry.old?'Earlier save':entry.session?'This tab only':date.format(entry.updated);
      open.querySelector('small').textContent=workspaceLabel(entry.electric)+' · '+when;
      open.onclick=()=>readFileText(entry.text);
      if(update){
        update.title='Update '+entry.name+' with current design';
        update.onclick=()=>ask(entry,false,update);
      }
      remove.setAttribute('aria-label','Delete '+entry.name);
      remove.title='Delete '+entry.name;
      remove.onclick=()=>ask(entry,true,remove);
      list.append(row);
    });
    if(!list.children.length){
      const empty=document.createElement('p');
      empty.textContent=designs.length?'No matching designs.':'Save a design to reopen it here.';
      list.append(empty);
    }
  }
  $('#librarySave').onsubmit=e=>{e.preventDefault();resetConfirm();save()};
  search.oninput=()=>render();
  name.oninput=resetConfirm;
  render(initial);
}
