import {categories,labs} from './investigations.js';
import {allTools,toolsFor,toolByKind} from './tools.js';
import {preview} from './lab-canvas.js';
import {matchesTool,setupShelf} from './shelf.js';
import {toolThumbnail} from './view.js';

const images=new Map();
export function toolImage(kind){
  if(!images.has(kind))images.set(kind,toolThumbnail(kind));
  return images.get(kind)
}
const searchKeys=t=>[t.aliases,t.lab.title,t.kind].join(' ');
const piece=t=>'<button draggable="true" data-piece="'+t.kind+'" data-kind="'+searchKeys(t)+'" title="Add '+t.name+' · '+t.lab.title+'"><img class="art" draggable="false" alt="">'+t.name+'</button>';
const kit=l=>'<button draggable="true" data-kit="'+l.id+'" data-kind="'+l.kit+' '+toolsFor(l.id).map(t=>t.name).join(' ')+'" title="Add '+l.title+' · '+toolsFor(l.id).length+' tools">'+preview(l)+l.title+'</button>';
const section=(name,rows)=>'<h3 class="shelfTitle">'+name+'</h3>'+rows;
const type='application/x-fieldlab-equipment';
export function equipmentShelf({$,$$,groups,icon,pic,name,add,placeTool,picker,dialog,close,canDrop,point}){
  let setups=false,category=0;
  const topics=['All tools','Mechanics','More labs',...categories.map(([name])=>name)];
  const core=Object.entries(groups).map(([group,items])=>section(group,
    items.map(k=>'<button data-tool="'+k+'" title="Add '+name(k).toLowerCase()+'">'+pic(k)+name(k)+'</button>').join(''))).join('');
  const extras=categories.map(([name,group])=>section(name,group.flatMap(l=>toolsFor(l.id)).map(piece).join('')));
  const load=b=>b.querySelector('img').src=toolImage(b.dataset.piece);
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){load(e.target);observer.unobserve(e.target)}
  },{rootMargin:'120px'}):null;
  function bind(root,modal=false){
    const buttons=root.querySelectorAll('[data-piece],[data-kit]');
    for(const b of buttons){
      if(b.dataset.piece){
        if(observer)observer.observe(b);else load(b)
      }
      const source=b.dataset.piece?{kind:b.dataset.piece}:{id:b.dataset.kit};
      b.onclick=()=>{if(modal)close();placeTool(source)};
      if(modal)b.draggable=false;
      else b.ondragstart=e=>{
        e.dataTransfer.setData(type,source.kind||source.id);e.dataTransfer.effectAllowed='copy'
      }
    }
    for(const b of root.querySelectorAll('[data-tool]'))b.onclick=()=>{if(modal)close();add(b.dataset.tool)}
  }
  const scene=$('#scene');
  scene.addEventListener('dragover',e=>{
    if(canDrop()&&e.dataTransfer.types.includes(type)){e.preventDefault();e.dataTransfer.dropEffect='copy'}
  });
  scene.addEventListener('drop',e=>{
    if(!canDrop()||!e.dataTransfer.types.includes(type))return;
    e.preventDefault();const item=e.dataTransfer.getData(type);
    if(toolByKind(item))placeTool({kind:item},point(e));
    else if(labs.some(l=>l.id===item))placeTool({id:item},point(e))
  });
  function library(){
    let filter='All';
    dialog('Equipment library',
      '<div class="search">'+icon('Search')+'<input type="search" placeholder="Find equipment" aria-label="Find equipment"><span></span></div>'+
      '<div class="filters">'+['All','Mechanics','More labs','Setups'].map(k=>'<button class="'+(k==='All'?'on':'')+'">'+k+'</button>').join('')+'</div><div class="library"></div>','wide');
    function list(){
      const query=$('.search input').value,has=key=>filter==='All'||filter===key;
      const base=has('Mechanics')?Object.values(groups).flat().filter(k=>matchesTool(k,name(k),query)):[];
      const tools=has('More labs')?allTools.filter(t=>matchesTool(searchKeys(t),t.name,query)):[];
      const sets=has('Setups')?labs.filter(l=>matchesTool(l.kit,l.title+' '+toolsFor(l.id).map(t=>t.name).join(' '),query)):[];
      const count=base.length+tools.length+sets.length;
      $('.search span').textContent=count+(count===1?' item':' items');
      const root=$('.library');
      root.innerHTML=base.map(k=>'<button data-tool="'+k+'">'+pic(k)+name(k)+'</button>').join('')+
        tools.map(piece).join('')+sets.map(kit).join('')||'<p>No matching equipment.</p>';
      bind(root,true)
    }
    $('.search input').oninput=list;
    $('.search input').onkeydown=e=>{if(e.key==='Enter')$('.library button')?.click()};
    $$('.filters button').forEach(b=>b.onclick=()=>{
      filter=b.textContent;$$('.filters button').forEach(t=>t.classList.toggle('on',t===b));list()
    });list()
  }
  let setupRows;
  function render(count){
    const rows=setups?(setupRows??=categories.map(([n,g])=>section(n,g.map(kit).join(''))).join('')):
      (category<2?core:'')+(category===1?'':category>2?extras[category-3]:extras.join(''));
    const root=setupShelf(setups?'kits':'mechanics'+category,'Equipment',count,rows,
      '<button id="browse" class="alt">'+icon('LayoutGrid')+'All equipment</button>',()=>picker(false),library);
    if(root.querySelector('#shelfTabs'))return;
    const head=root.querySelector('.toolhead');
    head.insertAdjacentHTML('beforeend','<div id="shelfTabs"><button aria-pressed="'+!setups+'">Tools</button><button aria-pressed="'+setups+'">Setups</button></div>'+
      (setups?'':'<select id="toolTopic" aria-label="Equipment category">'+topics.map((name,i)=>'<option '+(category===i?'selected':'')+'>'+name+'</option>').join('')+'</select>'));
    if(setups)$('#findEquipment').placeholder='Find a setup';
    $$('#shelfTabs button').forEach((b,i)=>b.onclick=()=>{setups=!!i;render(countNow())});
    function countNow(){return $('#list').innerHTML}
    if(!setups)$('#toolTopic').onchange=e=>{category=e.target.selectedIndex;render(countNow())};
    observer?.disconnect();bind(root)
  }
  return {render,library}
}
