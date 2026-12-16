import {categories,labs} from './investigations.js';
import {toolsFor,toolByKind} from './tools.js';
import {preview} from './lab-canvas.js';
import {filterShelf,setupShelf} from './shelf.js';
import {toolThumbnail} from './view.js';

const images=new Map();
export function toolImage(kind){
  if(!images.has(kind))images.set(kind,toolThumbnail(kind));
  return images.get(kind)
}

const picks=['Cart','Ramp','GlassLens','AtwoodPulley','TuningFork','GraduatedBeaker','ThermalProbe','LeftMagnet'];
const type='application/x-fieldlab-equipment';
// One inventory for the shelf and phone picker. Quick picks appear only once
// in the full list, and return to their own sections in a subject filter.
export function inventory(groups,name){
  const tools=Object.entries(groups).flatMap(([section,kinds])=>kinds.map(kind=>({
    topic:'Mechanics',section,kind,name:name(kind),core:true,draggable:section!=='Connections'
  })));
  const setups=[];
  for(const [subject,group] of categories)for(const lab of group){
    const topic=lab.id==='pulley'?'Mechanics':subject==='Mechanics & fluids'?'Fluids':subject;
    const pieces=toolsFor(lab.id);
    setups.push({topic,section:topic,lab,name:lab.title,keywords:'setup '+lab.kit+' '+pieces.map(t=>t.name).join(' '),draggable:true});
    for(const t of pieces)tools.push({
      topic,section:topic==='Mechanics'?lab.title:topic,kind:t.kind,lab,
      name:({PhotonSource:'Photon source',PolarLamp:'Polarizer lamp'})[t.kind]||t.name,
      keywords:[t.name,t.aliases,lab.title].join(' '),draggable:true
    })
  }
  return {tools,setups,topics:[...new Set(tools.map(t=>t.topic))]}
}
export function sections(items,topic){
  const groups=new Map();
  if(!topic){
    const first=picks.map(k=>items.find(t=>t.kind===k)).filter(Boolean);
    if(first.length)groups.set('Quick picks',first)
  }
  for(const t of items){
    if(topic?t.topic!==topic:picks.includes(t.kind))continue;
    if(!groups.has(t.section))groups.set(t.section,[]);
    groups.get(t.section).push(t)
  }
  return [...groups]
}
function thumbnails(root){
  const load=b=>b.querySelector('img').src=toolImage(b.dataset.piece);
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting&&root.contains(e.target)){
      load(e.target);observer.unobserve(e.target)
    }
  },{rootMargin:'120px'}):null;
  for(const b of root.querySelectorAll('[data-piece]')){
    if(observer&&!images.has(b.dataset.piece))observer.observe(b);
    else load(b)
  }
  return observer
}

export function equipmentShelf({$,$$,groups,icon,pic,name,add,placeTool,picker,dialog,close,canDrop,point,onRepeat,isRepeat=()=>false,onBlueprints}){
  const {tools,setups,topics}=inventory(groups,name);
  const draggable=new Set(tools.filter(t=>t.core&&t.draggable).map(t=>t.kind));
  function button(t){
    const attr=t.core?'data-tool="'+t.kind+'"':t.kind?'data-piece="'+t.kind+'"':'data-kit="'+t.lab.id+'"';
    const image=t.core?pic(t.kind):t.kind?'<img class="art" draggable="false" alt="">':preview(t.lab);
    const hint=t.core?'':t.kind?' · '+t.lab.title:' · '+toolsFor(t.lab.id).length+' tools';
    return '<button '+attr+' draggable="'+t.draggable+'" data-topic="'+t.topic+'" data-kind="'+
      [t.kind,t.topic,t.section,t.keywords].join(' ')+'" title="Add '+t.name+hint+'">'+image+t.name+'</button>'
  }
  const rows=(items,topic)=>sections(items,topic).map(([label,group])=>
    '<h3 class="shelfTitle">'+(items===setups?'<span>Setups · </span>':'')+label+'</h3>'+group.map(button).join('')).join('');
  const topicMenu=(id,label,topic)=>'<div class="topicMenu"><select id="'+id+'" aria-label="Equipment category">'+
    '<option>'+label+'</option>'+topics.map(t=>'<option'+(t===topic?' selected':'')+'>'+t+'</option>').join('')+
    '</select>'+icon('ChevronDown')+'</div>';
  const actions=modal=>'<div class="buildActions"><button id="'+(modal?'repeatLibrary':'repeatPlacement')+'" type="button" aria-pressed="'+isRepeat()+
    '" title="Choose a tool or setup, then click the canvas to place each copy. Press Esc to stop.">Place repeatedly<span></span></button>'+
    '<button id="'+(modal?'libraryBlueprints':'blueprints')+'" type="button">'+icon('Component')+'Blueprints</button></div>';
  function syncRepeat(){
    for(const b of $$('#repeatPlacement,#repeatLibrary'))b.setAttribute('aria-pressed',isRepeat())
  }
  function repeat(value){onRepeat(value);syncRepeat()}
  function bind(root,modal=false){
    for(const b of root.querySelectorAll('[data-piece],[data-kit],[data-tool]')){
      const {tool,piece,kit}=b.dataset;
      b.onclick=()=>{
        if(modal)close();
        if(tool){
          if(!draggable.has(tool)&&isRepeat())repeat(false);
          add(tool)
        }else placeTool(piece?{kind:piece}:{id:kit})
      };
      if(modal)b.draggable=false;
      else if(b.draggable)b.ondragstart=e=>{
        e.dataTransfer.setData(type,tool||piece||kit);e.dataTransfer.effectAllowed='copy'
      }
    }
    return thumbnails(root)
  }
  const scene=$('#scene');
  scene.addEventListener('dragover',e=>{
    if(canDrop()&&e.dataTransfer.types.includes(type)){e.preventDefault();e.dataTransfer.dropEffect='copy'}
  });
  scene.addEventListener('drop',e=>{
    if(!canDrop()||!e.dataTransfer.types.includes(type))return;
    e.preventDefault();const item=e.dataTransfer.getData(type);
    if(draggable.has(item))add(item,point(e,item));
    else if(toolByKind(item))placeTool({kind:item},point(e,item));
    else if(labs.some(l=>l.id===item))placeTool({id:item},point(e))
  });

  let kitRows;
  const allTools=rows(tools),allSetups=()=>kitRows??=rows(setups);
  function library(){
    dialog('Equipment library',
      '<div class="search">'+icon('Search')+'<input type="search" placeholder="Find equipment" aria-label="Find equipment"><span role="status"></span></div>'+
      '<div class="libraryControls"><div class="filters">'+['All','Tools','Setups'].map((k,i)=>
        '<button class="'+(i?'':'on')+'" aria-pressed="'+!i+'">'+k+'</button>').join('')+'</div>'+
      topicMenu('libraryTopic','All subjects')+'</div>'+
      '<div class="library">'+allTools+allSetups()+'<p hidden>No matches in this category.</p></div>'+actions(true),'wide equipmentDialog');
    const root=$('#contents .library'),input=$('#contents .search input'),subject=$('#libraryTopic');
    const observer=bind(root,true);
    $('dialog').addEventListener('close',()=>observer?.disconnect(),{once:true});
    let filter='All';
    function list(){
      const count=filterShelf(root,input.value,b=>(!subject.selectedIndex||b.dataset.topic===subject.value)&&
        (filter==='All'||(filter==='Setups')===!!b.dataset.kit));
      $('#contents .search span').textContent=count+(count===1?' item':' items');
      root.querySelector('p').hidden=!!count;
      root.scrollTop=0
    }
    subject.onchange=input.oninput=list;
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)root.querySelector('button:not([hidden])')?.click()};
    $('#repeatLibrary').onclick=()=>repeat(!isRepeat());
    $('#libraryBlueprints').onclick=()=>{close();onBlueprints()};
    $$('#contents .filters button').forEach(b=>b.onclick=()=>{
      filter=b.textContent;
      for(const t of $$('#contents .filters button')){
        t.classList.toggle('on',t===b);t.setAttribute('aria-pressed',t===b)
      }
      list()
    });list()
  }

  let kits=false,topic,observer;
  const subjects=new Map();
  function render(count){
    const key=(kits?'kits':'mechanics')+(topic?topics.indexOf(topic)+1:'');
    if(topic&&!subjects.has(key))subjects.set(key,rows(kits?setups:tools,topic));
    const items=topic?subjects.get(key):kits?allSetups():allTools;
    const root=setupShelf(key,'Equipment',count,items,actions(false),()=>picker(false),library);
    if(root.querySelector('#shelfTabs'))return;
    const head=root.querySelector('.toolhead');
    head.insertAdjacentHTML('beforeend','<div id="shelfTabs"><button aria-pressed="'+!kits+'">Tools <span>'+tools.length+
      '</span></button><button aria-pressed="'+kits+'">Setups <span>'+setups.length+'</span></button></div>'+
      '<div class="shelfScope">'+topicMenu('toolTopic',kits?'All setups':'All tools',topic)+
      '<button type="button" id="browse" title="All equipment" aria-label="All equipment">'+icon('LayoutGrid')+'</button></div>');
    if(kits)$('#findEquipment').placeholder='Find a setup';
    $('#browse').onclick=library;
    $('#repeatPlacement').onclick=()=>repeat(!isRepeat());
    $('#blueprints').onclick=()=>onBlueprints();
    $$('#shelfTabs button').forEach((b,i)=>b.onclick=()=>{
      kits=!!i;render($('#list').innerHTML);
      $$('#shelfTabs button')[i].focus({preventScroll:true})
    });
    $('#toolTopic').onchange=e=>{
      topic=topics[e.target.selectedIndex-1];render($('#list').innerHTML);
      $('#toolTopic').focus({preventScroll:true})
    };
    observer?.disconnect();observer=bind(root)
  }
  return {render,library,syncRepeat}
}
