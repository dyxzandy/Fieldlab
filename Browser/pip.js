import {createGuideIndex,instrumentTip} from './guide-index.js';

// Pip is a pocket-sized survey robot. A compass in the shell doubles as
// the status light when the selected experiment needs attention.
export const sprite=`<svg class="pipBot" viewBox="0 0 100 104" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
 <defs>
  <linearGradient id="pipCase" x2=".3" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#f6fcff"/><stop offset="1" stop-color="#aac7dd"/></linearGradient>
  <linearGradient id="pipGlass" x2=".2" y2="1"><stop stop-color="#31566c"/><stop offset=".5" stop-color="#112940"/><stop offset="1" stop-color="#123659"/></linearGradient>
  <linearGradient id="pipInk" x2="0" y2="1"><stop stop-color="#4b90fc"/><stop offset="1" stop-color="#1848c9"/></linearGradient>
 </defs>
 <ellipse cx="51" cy="99" rx="20" ry="3" fill="#19364f" opacity=".14"/>
 <g class="pipFloat" stroke="#183960" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
  <path fill="#7fdde6" d="M28 56C16 51 4 52 3 55c1 13 13 18 28 16m42-15c13-6 23-5 24-2 0 12-9 19-25 18"/>
  <path d="M9 58l10 4m72-4-10 4" stroke="#ecfffc"/>
  <path d="M25 64Q14 69 15 78q4 6 16-5m45-8q13 8 8 14-7 2-14-6" fill="url(#pipCase)"/>
  <path d="M40 76l-2 9q5 6 9 1l2-7m9 0 3 8q6 3 9-3l-4-9" fill="url(#pipInk)"/>
  <path d="M29 56q-4 27 21 27 25-1 22-28" fill="url(#pipCase)"/>
  <path d="M28 60q23 14 46-2l-1 8q-23 14-46 0z" fill="#fab535"/>
  <g transform="translate(49 73)"><circle r="8" fill="#194ab8"/><path d="M-2-2 4-5 2 2-4 5z" fill="#90fbfa" stroke="none"/></g>
  <g class="pipHead">
   <path d="M50 24Q51 15 62 9" stroke-width="3"/>
   <circle class="pipLamp" cx="64" cy="8" r="5" fill="#ffbe3b"/>
   <path d="M13 40C13 22 28 17 49 17q37 0 37 25 1 23-37 23-37-1-36-25Z" fill="url(#pipCase)"/>
   <rect x="9" y="36" width="9" height="16" rx="4" fill="url(#pipInk)"/>
   <rect x="81" y="35" width="9" height="16" rx="4" fill="url(#pipInk)"/>
   <rect x="19" y="28" width="57" height="31" rx="15" fill="url(#pipGlass)"/>
   <path d="M26 36q4-5 13-5" stroke="#81afc8" stroke-width="1.7"/>
   <g class="pipEyes" fill="#7ffaf4" stroke="none">
    <rect x="32" y="37" rx="3.25" width="6.5" height="12"/><rect x="55" y="37" rx="3.25" width="6.5" height="12"/>
   </g>
   <path d="M43 48q4 4 8 0" stroke="#7ffaf4" stroke-width="2"/>
   <path d="M44 22h9" stroke="#3673d6" stroke-width="3"/>
  </g>
 </g>
</svg>`;

const labels={splash:'Prepare a water drop',blank:'Start blank table',tools:'Browse equipment',setup:'Open designs',shortcuts:'Show shortcuts',guide:'Lab guide',
  size:'Open Size',finish:'Add optional pieces',focus:'Frame selection',frame:'Fit all',camera:'Camera views',
  aimWater:'Aim at water',refraction:'Try water refraction',
  release:'Release instrument',diagnose:'Show me',snap:'Grid and snapping',diagram:'Show diagram',
  circuits:'Open Circuits',mechanics:'Main canvas',magnetism:'Open Magnetism',labs:'Guided labs',
  graph:'Open graph',repeat:'Place repeatedly',explore:'Explore',blueprints:'Blueprints',reset:'Reset trial'};
const tip=(title,detail,action)=>({type:'help',title,detail,action});
const command=id=>({type:'command',id,title:labels[id]});
const experiments=[
  ['lens','Can you turn an image upside down?','Move the object arrow past the focal point of the lens. Compare the sign of the image height on each side.'],
  ['pulley','What sets a pulley in motion?','Try equal masses first. Increase just the left mass and compare the acceleration.'],
  ['ripple','Can two waves make still water?','Move the probe across the tank and look for a position where the waves cancel.'],
  ['transformer','Can you double the output voltage?','Keep the input fixed. Double the turns on the secondary coil and read the AC voltmeter.'],
  ['buoyancy','How does a block get lighter?','Change the immersed volume and compare the spring balance reading with the buoyant force.']
];
export function createPip({$,icon,pic,groups,name,context,act}){
  const search=createGuideIndex({groups,name});
  const launch=document.createElement('button');
  launch.id='pip';launch.type='button';launch.setAttribute('aria-expanded','false');launch.setAttribute('aria-controls','pipPanel');
  launch.innerHTML=sprite+'<span>Ask Pip</span>';
  const box=document.createElement('section');
  box.id='pipPanel';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-label','Pip, Fieldlab guide');
  box.innerHTML='<div class="pipHeader"><b>Pip</b><span>Lab guide</span><button id="pipClose" aria-label="Close guide">'+icon('X')+'</button></div>'+
    '<label class="pipSearch">'+icon('Search')+'<input type="search" id="pipQuery" maxlength="140" placeholder="Find equipment or ask how to…" autocomplete="off" aria-label="Search tools, setups and help"></label>'+
    '<div id="pipBody"></div><div class="pipFooter">Search and tips work offline</div>';
  document.body.append(box);
  const query=box.querySelector('input'),body=box.querySelector('#pipBody');
  let trial=0,focus=-1;
  const clean=()=>query.value.trim();
  const buttons=()=>[...body.querySelectorAll('button')];
  function close(refocus=false){
    if(box.hidden)return;
    box.hidden=true;launch.setAttribute('aria-expanded','false');
    if(refocus)launch.focus({preventScroll:true})
  }
  function move(special){
    const parent=$(special==='labs'?'#teachStage':special==='magnetism'?'#mgStage':'#scene');
    (parent||$('#scene')).append(launch);
    refresh()
  }
  function refresh(){
    const issue=context().problem;
    launch.classList.toggle('pipAlert',!!issue);
    launch.title=issue?issue.message+' Ask Pip for help.':'Ask Pip · Find tools and get help (Ctrl / ⌘ + K)';
    launch.setAttribute('aria-label',issue?launch.title:'Ask Pip');
    launch.querySelector('span').textContent=issue?'Check design':'Ask Pip';
    if(!box.hidden)draw()
  }
  function open(){
    if($('dialog').open)return;
    const rect=launch.getBoundingClientRect();
    box.style.setProperty('--pip-right',Math.max(10,Math.min(innerWidth-370,innerWidth-rect.right))+'px');
    box.style.setProperty('--pip-base',Math.min(Math.max(innerHeight-rect.top+6,12),Math.max(12,innerHeight-480))+'px');
    launch.setAttribute('aria-expanded','true');
    box.hidden=false;query.value='';draw();query.focus({preventScroll:true})
  }
  function action(hit){
    close();act(hit)
  }
  function textEl(tag,text,cls){
    const el=document.createElement(tag);el.textContent=text;
    if(cls)el.className=cls;
    return el
  }
  function draw(){
    const state=context(),q=clean(),items=document.createDocumentFragment();
    focus=-1;
    function row(hit,area=items){
      const b=document.createElement('button');
      b.className='pipItem';
      b.dataset.result=hit.type+'-'+hit.id;
      const {type,id,title,detail}=hit;
      let hint;
      if(type==='tool'||type==='circuit')b.innerHTML=pic(id);
      else b.innerHTML=icon(type==='kit'?'Layers3':type==='placed'?'Focus':type==='blueprint'?'Component':'Compass');
      const label=textEl('span','');
      label.append(textEl('strong',title));
      if(detail)label.append(textEl('small',detail));
      b.append(label);
      if(type==='tool')hint=state.placing&&!groups.Connections.includes(id)?'Place':groups.Connections.includes(id)?'Connect':'Add';
      if(type==='kit')hint=state.placing?'Place setup':'Add setup';
      if(type==='circuit')hint=state.workspace==='circuits'?'Add':'In Circuits';
      if(type==='blueprint')hint='Place';
      if(hint)b.append(textEl('b',hint));
      b.onclick=()=>action(hit);area.append(b)
    }
    function answer(hit){
      const a=textEl('div','', 'pipAnswer');
      a.append(textEl('strong',hit.title),textEl('p',hit.detail));
      if(hit.action&&labels[hit.action]){
        const b=textEl('button',labels[hit.action],'alt');
        b.dataset.action=hit.action;
        b.onclick=()=>action(command(hit.action));a.append(b)
      }
      items.append(a)
    }
    function suggest(text,fn){
      const b=textEl('button',text);
      b.onclick=fn;choices.append(b)
    }
    const choices=textEl('div','','pipOptions');
    if(q){
      const hits=search(q,state);
      const term=q.toLowerCase();
      const placed=state.placed.filter(p=>p.title.toLowerCase().includes(term));
      const builds=state.builds().filter(b=>b.title.toLowerCase().includes(term));
      if(!hits.length&&!placed.length&&!builds.length){
        answer(tip('I couldn’t find that here.','I can search Fieldlab equipment, setups and controls. Try “pulley”, “force graph” or “what can’t I do?”','tools'))
      }
      for(const hit of hits.slice(0,4)){
        if(hit.type==='help'){
          if(hit.id==='run'&&state.problem?.ids)hit.action='diagnose';
          answer(hit)
        }else row(hit)
      }
      if(placed.length||builds.length){
        items.append(textEl('h3','Your lab'));
        for(const p of placed.slice(0,5))row({...p,type:'placed'});
        for(const b of builds.slice(0,5))row({...b,type:'blueprint',detail:b.count+' pieces'})
      }
      for(const hit of hits.slice(4,24))hit.type==='help'?answer(hit):row(hit);
      suggest('Back to tips',()=>{query.value='';draw();query.focus()})
    }else{
      const instrument=state.workspace==='mechanics'&&state.mode==='design'&&instrumentTip(state);
      if(state.problem)answer(tip(state.problem.message,state.problem.hint,state.problem.ids?'diagnose':state.problem.action));
      else if(state.mode!=='design')answer(tip('Your trial is '+(state.mode==='run'?'running.':'paused.'),
        'Use Customize to graph force or acceleration. Export any data you need before resetting to edit.','graph'));
      else if(instrument)answer(instrument);
      else if(state.workspace==='mechanics')answer(tip('What would you like to build?',
        'Try a lens beside the ramp or a pulley above a cart. Search for a tool, add a whole setup, or ask why something won’t move.','tools'));
      else answer(tip('Try a different measurement',state.question||'Search for equipment by name, or ask me how to use a control.','graph'));
      if(state.workspace==='mechanics'&&state.mode==='design'){
        row(command('explore'));row(command('blueprints'));
        suggest('Try a challenge',()=>{
          const [id,title,detail]=experiments[trial++%experiments.length];
          body.replaceChildren();items.replaceChildren();
          answer(tip(title,detail));row({type:'kit',id,title:'Build this experiment'});
          items.append(choices);body.append(items);body.scrollTop=0
        })
      }
      suggest('What can’t I do?',()=>{query.value='limits';draw()});
      if(state.workspace==='mechanics'&&state.mode==='design'){
        if(instrument?.action!=='aimWater'&&instrument?.action!=='refraction')
          suggest('Bend light in water',()=>{query.value='water refraction';draw()});
        suggest('Try a splash',()=>{query.value='splash';draw()});
        suggest('Place copies',()=>{query.value='repeat';draw()});
        suggest('Start from scratch',()=>{query.value='blank table';draw()})
      }
    }
    items.append(choices);body.replaceChildren(items);body.scrollTop=0
  }
  launch.onclick=()=>box.hidden?open():close();
  $('#askPip').onclick=open;
  box.querySelector('#pipClose').onclick=()=>close(true);
  query.oninput=draw;
  box.addEventListener('focusout',e=>{
    if(e.relatedTarget&&!box.contains(e.relatedTarget)&&!launch.contains(e.relatedTarget))close()
  });
  query.onkeydown=e=>{
    if(e.isComposing)return;
    const list=buttons();
    if(['ArrowUp','ArrowDown'].includes(e.key)&&list.length){
      e.preventDefault();list[focus]?.classList.remove('pipFocus');
      focus=focus<0?(e.key==='ArrowDown'?0:list.length-1):(focus+(e.key==='ArrowDown'?1:-1)+list.length)%list.length;
      list[focus].classList.add('pipFocus');list[focus].scrollIntoView({block:'nearest'})
    }else if(e.key==='Enter'){
      e.preventDefault();if(focus>=0)list[focus]?.click();
      else if(clean()&&body.firstElementChild?.classList.contains('pipItem'))list[0]?.click()
    }
  };
  document.addEventListener('pointerdown',e=>{if(!launch.contains(e.target)&&!box.contains(e.target))close()},true);
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'&&!$('dialog').open){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)box.hidden?open():close(true)
    }else if(!box.hidden&&e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();close(true)}
  },true);
  return {move,close,refresh,open}
}
