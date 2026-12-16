import {pourPose} from './pour-placement.js';
import {loadedMass} from './liquid-load.js';
import {kineticEnergy,previewEnergy} from './kinetic.js';
import {pointRayAt,guidedRay} from './ray-aim.js';
import {potentialPair,planWaterPose} from './beam-placement.js';
import {spatialLight} from './spatial-optics.js';
import {instrumentTip} from './guide-index.js';
import {instrumentReadings,appendInstrument,instrumentColumns,instrumentCsv} from './instrument-data.js';
import {sensorReading} from './spatial-sensors.js';
import {alignPlacement,clearPlacement} from './placement-assist.js';
import {isVessel,aimAtWater,dropBall,initialFill} from './water-drop.js';
import {MAX_PARTS} from './capacity.js';
import {footprint,turnPlaced,runBlocker} from './sandbox.js';
import {createBlueprints} from './blueprints.js';
import {createPlaceMode} from './place-mode.js';
import {createExplore} from './explore.js';
import {createPip} from './pip.js';
import {gateFrame} from './gate.js';
import {labCanvas,preview} from './lab-canvas.js';
import {labControls} from './lab-pins.js';
import {equipmentShelf,toolImage} from './tool-shelf.js';
import {isTool,toolByKind,toolGroups,groupOf,toolPlan,findStation,nextStation,readingId,readingTools,setRigValues,inferMoved,hasMeasurements,realign} from './tools.js';
import {labById,labTitle} from './lab-objects.js';
import {enableInstall} from './install.js';
import {sampleBody,sampleColumns,derivedColumns,sampleCsv,sampleLength,measuredMass} from './measurements.js';
import {teachingLab,graphLab} from './investigations-ui.js';
import {magnetLab} from './magnet-ui.js';
import {encodeField} from './field-design.js';
import {createPlots} from './plots.js';
import {openLibrary} from './library.js';
import {openActivity} from './activities.js';
import {mechanics,mechanicsOrder,circuits,circuitsOrder,environment} from './lessons.js';
import {setupShelf} from './shelf.js';
import {moveSelection,turnSelection,duplicateSelection} from './transforms.js';
import {WORLD_LIMIT,resetSize,sizeAxes,arrange} from './catalog.js';
import {sizePanel,bindSize} from './size-editor.js';
import {encodeDesign,decodeDesign,editableDiagram} from './design-files.js';
import {schematic,freeBody} from './diagrams.js';
import {circuitLab} from './circuit-ui.js';
import {View} from './view.js';
import {make,preset,layout,tick,link,stretch,moving,attach,normalize,center} from './model.js';
import icons from './icons.json';
import art from './art.json';

const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
const icon=n=>icons[n]??'', pic=k=>'<img class="art" draggable="false" alt="" src="'+(toolByKind(k)?toolImage(k):art[k])+'">';
const groups={
  'Bodies':['Cart','Block','Mass','Ball','Puck','Cylinder','Domino','Plank','Wheel','Hoop','Cone','Beam'],
  'Structures':['Ramp','Platform','Wall','Bumper','Post','Steps','Anchor'],
  'Surfaces':['Mat','Trampoline','Conveyor'],
  'Connections':['Spring','Rope','Rod','Hinge'],
  'Sensors':['Gate']
};
const displayNames={PolarLamp:'Polarizer lamp',PhotonSource:'Photon source',Mat:'Friction mat',Gate:'Photogate'};
const name=k=>displayNames[k]||toolByKind(k)?.name||k;
const title=p=>name(p.kind)+' '+String(p.id).padStart(2,'0');
const fmt=n=>(+n).toFixed(2);
const defaults=()=>environment();
let lesson=15, settings=environment(lesson), parts=preset(lesson), selected=1, sensor=1, mode='design', history=[], future=[], stored=null;
let special='',bench,apparatus,placement,explore,pip;
let view, timer, last=0, carry=0, rate=1, frame=0, samples=[], peaks={}, records=[], runId=0;
let tab=0, sub=0, grid=false, ended=false;
const get=id=>parts.find(p=>p.id===id), edit=()=>mode==='design', running=()=>mode==='run';
const live=p=>p&&moving(p)&&!p.mount&&!p.locked;
// A pin prevents motion. Instruments keep emitting and measuring while fixed.
const trackable=p=>live(p)||isTool(p)||p?.kind==='Gate';
const observables=()=>parts.filter(trackable);
const tracked=()=>get(sensor), bodies=()=>parts.filter(live);
const copy=data=>JSON.parse(JSON.stringify(data));
const snapshot=()=>copy({parts,lesson,settings,selected,sensor,group:[...selection],labItems:apparatus?.items()||[],labLinks:apparatus?.links()||[],labIds:apparatus?.ids()||[]});
const nextId=()=>Math.max(0,...parts.map(p=>p.id))+1;
function restore(data){
  apparatus?.restore(data);
  ({parts,lesson,settings,selected,sensor}=copy(data));settings={...defaults(),...settings};
  selection.clear();for(const id of data.group||[])if(get(id))selection.add(id);
  mode='design';frame=carry=tab=sub=0;samples=[];peaks={};ended=false;
  normalize(parts);layout(parts);render()
}
function undoPoint(item=snapshot()){
  history.push(item);if(history.length>50)history.shift();
  future=[];editButtons()
}
function editButtons(){
  $('#undo').disabled=!history.length||!edit();$('#redo').disabled=!future.length||!edit();
}
function undo(forward=false){
  let from=forward?future:history,to=forward?history:future;
  if(!edit()||!from.length)return;
  to.push(snapshot());restore(from.pop());if(apparatus?.items().length)view?.fit(null);else view?.ensureVisible([...selection])
}
$('#undo').onclick=()=>special?bench.undo():electrical?dc.undo():undo();$('#redo').onclick=()=>special?bench.undo(true):electrical?dc.undo(true):undo(true);
function notify(s){
  if(special)return bench.notify(s);
  pip?.refresh();
  clearTimeout(timer);$('#toast').textContent=s;$('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,3100)
}
function panel(id=''){
  if(id&&$('main').classList.contains('narrow')&&innerWidth>900)$('#right').click();
  $('main').dataset.panel=id;
  $$('#tabs button').forEach(b=>b.classList.toggle('active',b.dataset.tab===id));
}
// Keep the apparatus visible above a phone's open data or property sheet.
const sheetHeight=new ResizeObserver(()=>{
  const sheet=$('main').dataset.panel;
  if(!sheet||innerWidth>760)return;
  const visible=sheet==='sensor'&&electrical?$('#meters'):$('#'+sheet);
  if(visible?.offsetHeight)$('main').style.setProperty('--sheet',visible.offsetHeight+'px');
});
for(const sheet of $$('#side > *'))sheetHeight.observe(sheet);
function select(id,add=false,drag=false){
  apparatus?.deselect();
  id=membership(selection,selected,id,edit()&&add,edit()&&drag);
  if(selected!==id)tab=sub=0;
  selected=id;
  if(get(id)&&(moving(get(id))||trackable(get(id))))sensor=get(id).mount||id;
  render()
}
let gridStep=.01;
const snap=v=>grid&&!bypass?Math.round(v/gridStep)*gridStep:v;
let refreshDimensions,preDrag,dc,electrical=false,guides=true,additive=false;
const selection=new Set();
// Automatic alignment is independent of the reference lines. A held X
// temporarily bypasses both the grid and the placement assist during a drag.
let autoPlace=true,bypass=false,lifting=false;
try{autoPlace=localStorage.getItem('fieldlab.autoPlace')!=='off'}catch{}
const autoButton=$('#autoPlace');
autoButton.setAttribute('aria-pressed',autoPlace);
autoButton.onclick=()=>{
  autoPlace=!autoPlace;autoButton.setAttribute('aria-pressed',autoPlace);
  try{localStorage.setItem('fieldlab.autoPlace',autoPlace?'on':'off')}catch{}
  placement?.refresh();
  notify(autoPlace?'Edges and centers snap together. Overlaps clear on drop. Hold X to bypass.':'Auto-adjust off. Drag freely or enter an exact position in Pose.')
};
function bypassPlacement(value){
  if(bypass===value)return;
  bypass=value;placement?.refresh()
}
document.addEventListener('keydown',e=>{
  if(e.code==='KeyX'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target?.closest?.('input,select,textarea,[contenteditable]'))bypassPlacement(true)
});
document.addEventListener('keyup',e=>{if(e.code==='KeyX')bypassPlacement(false)});
window.addEventListener('blur',()=>bypassPlacement(false));
function assistTolerance(){
  if(!autoPlace||bypass||!view)return 0;
  const span=2*view.distance*Math.tan(view.camera.fov*Math.PI/360);
  return Math.min(.04,Math.max(.0002,7*span/Math.max(1,view.canvas.clientHeight)))
}
function settle(ids,options={}){
  if(!assistTolerance())return;
  const correction=clearPlacement(parts,ids,options);
  if(correction.moved){
    if(correction.waterDrop)notify('Placed above the opening. Press Run to drop it.');
    else if(correction.probe)notify('Probe in place. Select it to check the temperature.');
    else if(correction.balance)notify('On the pan. Select the balance to check its reading.');
    else if(Math.hypot(correction.dx,correction.dy,correction.dz)>.035)notify('Moved to a clear spot. Hold X while dragging to place freely.')
  }
  return correction
}
function alignAdded(list,p,tolerance){
  const aligned=alignPlacement(list,p.id,{x:p.x,z:p.z,tolerance,drop:true});
  p.x=aligned.x;p.z=aligned.z
}
function settleAdded(added,point){
  const ids=added.filter(p=>!link(p)).map(p=>p.id);
  const tolerance=assistTolerance();
  if(tolerance&&point&&ids.length===1&&!grid)alignAdded(parts,added.find(p=>p.id===ids[0]),tolerance);
  layout(parts);
  if(tolerance&&ids.length)settle(ids,{drop:!!point})
}
function mark(ids){
  view?.multi([...ids]);
  $('#selectionBar').hidden=ids.size<2;
  $('#selectionBar b').textContent=ids.size+' selected';
  $('#multi').disabled=!electrical&&!edit()
}
function membership(ids,primary,id,add,drag){
  if(ids.size===0&&primary!=null)ids.add(primary);
  if(add){
    if(id!=null){
      if(!drag&&ids.has(id))ids.delete(id);
      else {ids.delete(id);ids.add(id)}
    }
  }else if(drag&&ids.has(id)){
    ids.delete(id);ids.add(id)
  }else{
    ids.clear();if(id!=null)ids.add(id);
  }
  return [...ids].at(-1)??null;
}
$('#multi').onclick=()=>{
  placement?.cancel();
  additive=!additive;if(additive)view?.setMode('select');
  $('#multi').classList.toggle('alt',additive);$('#multi').setAttribute('aria-pressed',additive);
  if(additive&&electrical)dc.terminal(-1);
  notify(additive?'Tap pieces to add or remove them. Drag to move the group.':'Single selection. Hold Shift to select more.')
};
$('#deleteGroup').onclick=()=>electrical?dc.remove():remove();
$('#clearGroup').onclick=()=>electrical?dc.pick(null):select(null);
function groupMove(id,x,z) {
  const p=get(id);
  if(selection.size<2||!preDrag){
    p.x=x;p.z=z;p.mount=0;layout(parts,id);return
  }
  const origin=preDrag.parts.find(q=>q.id===id);
  moveSelection(parts,preDrag.parts,selection,x-origin.x,z-origin.z)
}
// A corner drag edits the selected piece in place. Keep the Setup / Pose /
// Size tab and camera stable and take one undo snapshot for the gesture.
function beginFootprint(id){
  const p=get(id),before=snapshot(),source=before.parts.find(q=>q.id===id);
  if(!edit()||!p||link(p)||id!==selected)return null;
  const changed=()=>['length','width','height','x','z','lift'].some(key=>Math.abs(p[key]-source[key])>1e-9);
  let previewed=false;
  return {
    update(next){
      if(!edit()||p!==get(selected))return;
      // Reset dependent poses so shrinking a ramp and growing it again
      // in one gesture cannot permanently move or unload its riders.
      for(let i=0;i<parts.length;i++)Object.assign(parts[i],before.parts[i]);
      p.length=next.length/p.scale;p.width=next.width/p.scale;
      if(next.proportional)p.height=next.height/p.scale;
      if(!source.mount){
        p.x=next.x;p.z=next.z;
        if(p.free)p.lift=Math.min(20,Math.max(0,next.y))
      }
      layout(parts,p.id);previewed=true;
      view.sync(parts,selected,settings);mark(selection);
      refreshDimensions?.();updateSubtitle(p)
    },
    finish(cancelled){
      if(!previewed||!edit()||p!==get(selected))return;
      if(cancelled||!changed()){
        for(let i=0;i<parts.length;i++)Object.assign(parts[i],before.parts[i]);
        layout(parts)
      }else {undoPoint(before);settle([id])}
      render();
      if(!cancelled){
        view.ensureVisible([id]);
        if(p.overlap)notify('Separate overlapping pieces or lift one before running.')
      }
    }
  }
}
function beginCorner(id){
  const electric=electrical;
  const editSize=electric?dc.beginCorner(id):beginFootprint(id);
  if(!editSize)return null;
  const info=$('#coordinates');
  return {
    update(next){
      editSize.update(next);
      const p=(view.electrical||view).models.get(id)?.userData.part;
      if(!p)return;
      const cm=v=>Number((v*p.scale*100).toFixed(2))+' cm';
      info.textContent=electric?'X '+Math.round(p.scaleX*100)+'%   ·   Z '+Math.round(p.scaleZ*100)+'%':
        sizeAxes(p).includes('width')?cm(p.length)+' × '+cm(p.width)+(next.proportional?' × '+cm(p.height):''):'Diameter '+cm(p.length);
      if(!electric&&p.overlap)info.textContent+=' · Overlap';
      info.hidden=false
    },
    finish(cancelled){
      info.hidden=true;
      editSize.finish(cancelled);
      if(electric&&!cancelled&&electrical)view.ensureVisible([id])
    }
  }
}
function guide(p,items,isDevice=false,lines={}){
  const box=$('#coordinates');
  if(!guides||!p){
    view?.guides(); box.hidden=true; return
  }
  const aligned=axis=>Math.abs(p[axis])<.01||items.some(q=>q!==p&&(isDevice||(!link(q)&&!selection.has(q.id)&&q.mount!==p.id&&q.support!==p.id))&&Math.abs(p[axis]-q[axis])<.01);
  const ax=lines.x!=null||aligned('x'),az=lines.z!=null||aligned('z');
  view?.guides(lines.x??p.x,isDevice?0:lines.y??p.y,(isDevice?-1:1)*(lines.z??p.z),ax,az);
  box.hidden=false;
  const tag=(axis,n,on)=>'<span class="'+(on?'aligned':'')+'">'+axis+' '+n.toFixed(3)+' m</span>';
  box.innerHTML=tag('X',p.x,ax)+(isDevice?'':tag('Y',p.y,lines.y!=null))+tag('Z',p.z,az)
}
$('#forceVisible').onclick=e=>{
  const button=e.currentTarget,show=button.getAttribute('aria-pressed')!=='true';
  button.setAttribute('aria-pressed',show);view?.setForceVisible(show)
};
$('#guides').onclick=()=>{
  guides=!guides;guide();
  $('#guides').setAttribute('aria-pressed',guides);
  notify(guides?'Drag a piece to see alignment guides.':'Alignment guides hidden.')
};
try{
  view=new View($('#world'),{
    editable:()=>electrical||edit(),trialTime:()=>edit()?null:frame/240,
    placing:()=>placement?.ready()&&!special&&!electrical&&edit(),
    hidePlacement:()=>placement?.hide(),
    followPlacement:e=>placement.follow(e),
    place:e=>placement.tap(e),
    toggle:()=>{if(!electrical&&!special)toggle()},
    hasLabItems:()=>!!apparatus?.items().length,
    labCorners:(a,e,set)=>apparatus?.corners(a,e,set)||[],
    camera({zoom,x,z,mode,scale}){
      apparatus?.sync();placement?.refresh();
      const bar=$('#scaleBar');
      bar.hidden=!scale;
      if(scale){bar.style.width=scale.pixels+'px';bar.textContent=scale.label}
      $('#scene').classList.toggle('measuring',mode==='measure');
      view?.resizeHandles?.();
      $('#percent').textContent=zoom+'%';
      $('#percent').title='Fit all (0) · X '+x.toFixed(2)+' m, Z '+z.toFixed(2)+' m';
      for(const el of $$('[data-mode]'))el.setAttribute('aria-pressed',el.dataset.mode===mode);
    },
    additive:()=>additive&&(electrical||edit()),
    canCorner:id=>electrical?dc?.canCorner(id):edit()&&selected===id,
    beginCorner,
    device(id,add,drag){dc.pick(id,add,drag)},
    boxSelect(ids){
      if(electrical)return dc.boxSelect(ids);
      if(!edit())return;
      for(const id of ids)selection.add(id);
      select(ids[ids.length-1],true,true)
    },
    cut(index){dc.cut(index)},join(a,b){dc.join(a,b)},
    terminal(key){dc.terminal(key)},
    dragDevice(id,x,z){dc.drag(id,snap(x),snap(z),grid)},
    select(id,add,drag){preDrag=drag?snapshot():null;lifting=false;select(id,add,drag)},
    move(id,x,z){
      let p=get(id);if(!p||link(p))return;
      const tolerance=assistTolerance();
      const a=!grid&&tolerance?alignPlacement(parts,id,{x,z,ids:selection,tolerance}):{x:snap(x),z:snap(z)};
      groupMove(id,a.x,a.z);onToolMove(p);updateSubtitle(p);
      view.frame(parts,settings);guide(p,parts,false,a.guides);updateSpatial()
    },
    lift(id,y){
      const p=get(id);if(!p||link(p))return;
      lifting=true;
      const tolerance=assistTolerance();
      const a=!grid&&tolerance?alignPlacement(parts,id,{lift:y,tolerance}):{lift:snap(y)};
      p.lift=Math.min(20,Math.max(0,a.lift));layout(parts,id);onToolMove(p);updateSubtitle(p);
      view.frame(parts,settings);guide(p,parts,false,a.guides);updateSpatial()
    },
    end(){
      guide();
      if(electrical)return dc.end();
      if(preDrag){
        undoPoint(preDrag);
        const fix=settle(lifting?[selected]:selection,{lift:lifting});
        if(fix?.moved)onToolMove(get(selected))
      }
      preDrag=null;lifting=false;render()
    }
  });
}catch(e){$('#error').hidden=false;console.error(e)}
$$('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
if(location.protocol==='file:')$('#unity').hidden=true;
for(const b of $$('#tabs button'))b.onclick=()=>{
  if(b.dataset.tab==='sensor'&&!electrical&&edit()&&apparatus.items().length&&(apparatus.current()||!observables().length)){
    const p=apparatus.current()||apparatus.items()[0];
    panel();return apparatus.graph(p)
  }
  if(b.dataset.tab==='tools')return electrical?dc.library():edit()?library():picker(true);
  panel($('main').dataset.panel===b.dataset.tab?'':b.dataset.tab)
};
$('#home').onclick=$('#percent').onclick=()=>view?.home();
$('#focus').onclick=()=>!electrical&&edit()&&apparatus?.current()?apparatus.focus():view?.focus(electrical?dc.ids():[...selection]);
$('#duplicateGroup').onclick=()=>electrical?dc.duplicate():duplicate();
$('#rotateGroup').onclick=()=>electrical?dc.rotate(90):rotate();
for(const b of $$('[data-mode]'))b.onclick=()=>{
  placement?.cancel();
  if(additive)$('#multi').click();
  if(b.dataset.mode==='measure'&&electrical&&$('#cancelWire'))dc.terminal(-1);
  view?.setMode(view?.mode==='measure'&&b.dataset.mode==='measure'?'select':b.dataset.mode)
};
$('#zen').onclick=()=>{
  panel();
  const on=$('main').classList.toggle('zen');$('#zen').setAttribute('aria-pressed',on);
  $('#zen').innerHTML=icon(on?'Minimize2':'Maximize2');
  $('#zen').title=on?'Show panels (Z)':'Hide panels (Z)'
};
$('#right').onclick=()=>{
  const hidden=$('main').classList.toggle('narrow');
  $('#right').innerHTML=icon(hidden?'PanelRightOpen':'PanelRightClose');
  $('#right').title=hidden?'Show inspector':'Hide inspector';
  $('#right').setAttribute('aria-pressed',!hidden)
};
const menu=$('#extra');
$('#more').onclick=()=>{menu.hidden=!menu.hidden;$('#more').setAttribute('aria-expanded',!menu.hidden)};
document.addEventListener('click',e=>{if(!menu.hidden&&!e.target.closest('#more')){menu.hidden=true;$('#more').setAttribute('aria-expanded',false)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){menu.hidden=true;$('#more').setAttribute('aria-expanded',false);e.stopImmediatePropagation()}});
function shortcuts(){
  const list=[
    ['Pan the canvas','Drag empty space'],['Pan over equipment','Space + drag'],['Orbit the view','Right-drag'],['Select · Pan · Orbit','V · H · O'],
    ['Ruler · Exit tool','M · Esc'],['My designs','Ctrl / ⌘ + S'],['Search equipment','/'],['Ask Pip','Ctrl / ⌘ + K'],['Explore · move / up / down','WASD · E · Q'],['Rotate placement · Done','R · Esc'],['Notebook','N'],['Frame selection · Fit all','F · 0'],['Show or hide panels','Z'],['Toggle guides · Snap','G · B'],
    ['Select multiple','Shift + click or drag'],['Move 1 cm · 10 cm','Arrows · Shift + arrows'],
    ['Bypass snapping while dragging','Hold X'],['Resize a selected piece','S'],['Rotate 90°','R'],['Rotate 15° · 1°','[ ] · Shift + [ ]'],['Duplicate selection','Ctrl / ⌘ + D'],
    ['Undo · Redo','Ctrl / ⌘ + Z · Shift + Z'],
    ...(electrical?[['Connect terminals','Drag or tap two'],['Remove wire','Click wire']]:[['Lift a piece','Alt + drag'],['Run or pause','Space'],['Reset a trial','R']])
  ];
  dialog('Canvas shortcuts','<div class="keys">'+list.map(([t,k])=>'<div><span>'+t+'</span><kbd>'+k+'</kbd></div>').join('')+'</div>')
}
$('#shortcuts').onclick=shortcuts;
$('#home').title='Fit all (0)';
$('#in').title='Zoom in (+)';
$('#in').onclick=()=>view?.zoom(1.2);$('#out').onclick=()=>view?.zoom(1/1.2);
const options=$('#canvasOptions');
function showOptions(open){
  options.hidden=!open;
  $('#snapping').setAttribute('aria-expanded',open)
}
$('#snapping').onclick=()=>showOptions(options.hidden);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#canvasOptions,#snapping'))showOptions(false)});
document.addEventListener('focusin',e=>{if(!e.target.closest('#canvasOptions,#snapping'))showOptions(false)});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!options.hidden){
    e.preventDefault();e.stopImmediatePropagation();showOptions(false);$('#snapping').focus()
  }
});
function snapState(){
  placement?.refresh();
  $('#grid').setAttribute('aria-pressed',grid);
  $('#grid').dataset.step=gridStep;
  $('#snapping').classList.toggle('engaged',grid);
  $('#snapping').title=grid?'Snapping to '+Math.round(gridStep*100)+' cm':'Grid and snapping'
}
$('#grid').onclick=()=>{
  grid=!grid;snapState();notify(grid?'Snap to '+Math.round(gridStep*100)+' cm enabled.':autoPlace?'Grid off. Auto-adjust is still on.':'Free placement enabled.')
};
$('#gridStep').onchange=e=>{gridStep=+e.target.value;grid=true;snapState()};
function paperStyle(value){
  view?.setGridStyle?.(value);
  for(const tile of $$('[data-paper]'))tile.setAttribute('aria-pressed',+tile.dataset.paper===value)
}
for(const b of $$('[data-paper]'))b.onclick=()=>{
  paperStyle(+b.dataset.paper);
  try{localStorage.setItem('fieldlab.gridStyle',b.dataset.paper)}catch{}
};
try{const style=+localStorage.getItem('fieldlab.gridStyle');if(style===1||style===2)paperStyle(style)}catch{}
$('#world').addEventListener('pointerup',()=>{guide();panel()});
$('#world').addEventListener('pointercancel',()=>guide());
$('#view').onclick=()=>{
  dialog('Camera view',['Perspective','Top','Front','Side','Frame selection','Fit all'].map((n,i)=>'<button class="soft">'+icon(['Box','Square','Axis3D','FlipHorizontal2','ScanSearch','Focus'][i])+n+'</button>').join(''));
  $$('#contents button').forEach((b,i)=>b.onclick=()=>{close();if(i===4)$('#focus').click();else view?.preset(['home','top','front','side','home','home'][i])})
};

function add(k,point,yaw=0){
  if(!edit())return;
  if(parts.length>=MAX_PARTS)return notify('This design holds up to '+MAX_PARTS+' pieces.');
  if(nextId()>1000000)return notify('No more IDs available for this design.');
  if(groups.Connections.includes(k))return connectDialog(k);
  undoPoint();
  const id=nextId(),at=point||(settings.rails?{x:0,z:0}:view?.center()||{x:0,z:0});
  const p=make(k,id,snap(at.x),snap(at.z));
  if(point){p._laid=true;p.yaw=yaw}
  parts.push(p);
  if(assistTolerance())settleAdded([p],point);
  else layout(parts,id);
  if(p.crowded){
    p.free=true;p.lift=.4;p._laid=true;layout(parts,id);
    if(p.crowded){restore(history.pop());notify('Make room for this piece first.');return}
  }
  panel();select(id);if(!point)view?.ensureVisible([id]);
}
function remove(){
  if(!edit()||!get(selected))return;
  const drop=new Set([...selection,selected]);
  undoPoint();parts=parts.filter(p=>!drop.has(p.id)&&(!link(p)||(!drop.has(p.a)&&!drop.has(p.b))));
  layout(parts);select(null)
}
function rotate(delta=90){
  if(!edit()||!selection.size)return;
  const primary=get(selected);
  if(selection.size===1&&get(primary?.support)?.kind==='Ramp'){
    if(Math.abs(delta)===90)delta=180;
    else return notify('Choose Free placement in Pose to turn across a ramp.');
  }
  const before=snapshot();
  if(turnSelection(parts,selection,delta)){undoPoint(before);settle(selection);render()}
}
function duplicate(){
  if(!edit()||!selection.size)return;
  const result=duplicateSelection(parts,selection);
  if(result.error)return notify(result.error);
  undoPoint();parts=result.parts;selected=result.map.get(selected)??result.ids[0];
  selection.clear();for(const id of result.ids)selection.add(id);
  if(moving(get(selected)))sensor=selected;
  render();view?.ensureVisible([...selection])
}
function nudge(key,step){
  if(!edit()||!selection.size)return;
  const dx=(key==='ArrowRight'?1:key==='ArrowLeft'?-1:0)*step;
  const dz=(key==='ArrowDown'?1:key==='ArrowUp'?-1:0)*step;
  const before=snapshot();undoPoint(before);
  moveSelection(parts,before.parts,selection,dx,dz);onToolMove(get(selected));
  render();view?.ensureVisible([...selection])
}
function surfacePoint(e,kind){
  const {origin,direction}=view.screenRay(e.clientX,e.clientY);
  if(kind&&assistTolerance()&&!grid){
    const hit=aimAtWater(parts,origin,direction,kind);
    if(hit)return hit
  }
  const t=-origin.y/direction.y;
  if(!(t>0&&direction.y<-.04))return null;
  const x=snap(origin.x+t*direction.x),z=snap(origin.z+t*direction.z);
  return Math.max(Math.abs(x),Math.abs(z))<=WORLD_LIMIT?{x,z}:null
}
function askForPiece({kind,id},at){
  if(at===null)return notify('Tilt the view toward the floor or press 0 to fit the canvas.');
  if(!view||!edit())return;
  const instrument=toolByKind(kind);
  if(!at&&placement.active()&&!groups.Connections.includes(kind)){
    const pieces=kind?[make(kind,1)]:toolPlan([],{id,center:{x:0,z:0}},make);
    placement.choose({kind,kit:id,title:kind?name(kind):labById(id).title,...footprint(pieces)});
    return
  }
  if(groups.Connections.includes(kind))placement.cancel();
  if(instrument||id)placeTool({id,kind},at);else add(kind,at)
}
const equipment=equipmentShelf({$,$$,groups,icon,pic,name,picker,dialog,close,
  add:(kind,at)=>askForPiece({kind},at),placeTool:askForPiece,
  onRepeat:on=>placement.arm(on),isRepeat:()=>!!placement?.active(),
  onBlueprints:()=>blueprints.open(),
  canDrop:()=>edit()&&!electrical&&!special&&!!view,point:surfacePoint
});
const blueprints=createBlueprints({$,$$,icon,pic,name,dialog,close,notify,state:()=>({parts,selection}),
  insert(id){
    try{
      const info=blueprints.list().find(b=>b.id===id);
      const sample=blueprints.make(id,[],{x:0,z:0});
      placement.choose({blueprint:id,title:info.title,...footprint(sample)})
    }catch(error){notify(error.message)}
  }
});
function stamp(source,at,yaw){
  if(!edit()||special||electrical)return;
  if(source.kind&&!isTool({kind:source.kind}))return add(source.kind,at,yaw);
  try{
    const created=source.blueprint?blueprints.make(source.blueprint,parts,at):
      toolPlan(parts,{kind:source.kind,id:source.kit,center:at,drop:at},make);
    turnPlaced(created,at,yaw);
    undoPoint();apparatus.deselect();parts.push(...created);settleAdded(created,at);
    selection.clear();
    for(const p of created)if(!link(p))selection.add(p.id);
    selected=selection.values().next().value;tab=sub=0;
    panel();render()
  }catch(error){notify(error.message)}
}
// Resolve against nearby copies so hovering never moves an existing rider
// or changes a live reading. On drop the complete canvas is checked again.
function previewPlacement(source,at,yaw){
  const tolerance=assistTolerance();
  if(!source.kind||!tolerance||parts.length>=MAX_PARTS||nextId()>1000000)return at;
  const p=toolByKind(source.kind)?
    toolPlan(parts,{kind:source.kind,center:at,drop:at},make)[0]:make(source.kind,nextId(),at.x,at.z);
  p._laid=true;p.yaw=yaw;
  const margin=1.6+Math.hypot(p.length,p.width);
  const near=parts.filter(q=>link(q)||Math.hypot(q.x-at.x,q.z-at.z)<=margin+q.scale*Math.hypot(q.length,q.width,q.height));
  const list=near.map(q=>({...q}));list.push(p);
  if(!grid)alignAdded(list,p,tolerance);
  // In a dense scene avoid a full collision pass on every pointer event.
  if(near.length>48)return p;
  arrange(list);
  const fix=clearPlacement(list,p.id,{drop:true});
  return {x:p.x,y:p.y,z:p.z,...fix}
}
placement=createPlaceMode({$,icon,pic,view,point:surfacePoint,place:stamp,preview:previewPlacement,
  change(){
    if(placement.active()){
      explore?.cancel();panel();
      if(additive){additive=false;$('#multi').setAttribute('aria-pressed',false);$('#multi').classList.remove('alt')}
    }
    view?.setMode('select');equipment.syncRepeat()
  }
});
explore=createExplore({$,icon,view,change(){
  if(explore.active()){placement.cancel();panel();view?.setMode('select')}
}});
$('#explore').onclick=()=>explore.toggle();
const library=equipment.library;
const referenceBench=g=>hasMeasurements(g)&&(g.id!=='refraction'||guidedRay(g.parts));
function canAim(p){
  if(!isVessel(p)&&p?.kind!=='RayBox')return false;
  const pair=potentialPair(parts,p);
  return !!(pair.box&&pair.vessel)
}
function beamBoundary(p){
  return view?.toolLines?.rays?.find(r=>!r.branch&&r.sourceId===p.id&&r.refraction)?.refraction
}
function pourControl(p){
  if(!p.locked)return '';
  const receivers=parts.filter(q=>q!==p&&isVessel(q));
  if(!receivers.length)return '';
  return '<div class="beamControls pourControls"><select id="pourTarget" aria-label="Pour into another vessel">'+
    '<option value="">Pour into…</option>'+receivers.map(q=>'<option value="'+q.id+'">'+title(q)+'</option>').join('')+
    '</select></div>'
}
function beamControls(p){
  const aim=canAim(p)?mini('aimWater','Aim at water',true,'Focus'):'';
  const targets=p.kind==='RayBox'?parts.filter(q=>q!==p&&!link(q)):[];
  if(!aim&&!targets.length)return '';
  return '<div class="beamControls">'+aim+(targets.length?
    '<select id="beamTarget" aria-label="Point ray box at"><option value="">Point at…</option>'+
    targets.map(q=>'<option value="'+q.id+'">'+title(q)+'</option>').join('')+'</select>':'')+'</div>'
}
function prepareBeam(p,addMissing=false){
  if(!edit())return;
  let {box,vessel}=potentialPair(parts,p);
  if(!addMissing&&(!box||!vessel))return notify('Select a ray box and a filled vessel.');
  if(isVessel(p)&&!vessel)return notify('Add some water first.');
  const count=Number(!box)+Number(!vessel);
  if(parts.length+count>MAX_PARTS||nextId()+count-1>1000000)return notify('Make room for these tools first.');
  placement.cancel();explore.cancel();
  const before=snapshot();
  function add(kind){
    const center=view.center();
    const [q]=toolPlan(parts,{kind,center,drop:center},make);
    parts.push(q);layout(parts);return q
  }
  try{
    if(!vessel){
      vessel=add('GraduatedBeaker');
      if(clearPlacement(parts,vessel.id).blocked)throw Error('Make space for the beaker first.')
    }
    box??=add('RayBox');
    Object.assign(box,planWaterPose(parts,box,vessel,settings));
    layout(parts);
    undoPoint(before);panel();tab=sub=0;select(box.id);view.focus([box.id,vessel.id])
  }catch(e){restore(before);notify(e.message)}
}

function prepareDrop(vessel){
  if(!edit())return;
  placement.cancel();explore.cancel();
  const create=!vessel;
  if(parts.length+(create?2:1)>MAX_PARTS||nextId()+(create?1:0)>1000000)return notify('Make room for the drop first.');
  const before=snapshot();
  try{
    if(create){
      const center=view.center();
      [vessel]=toolPlan(parts,{kind:'GraduatedBeaker',center,drop:center},make);
      parts.push(vessel);layout(parts);
      if(clearPlacement(parts,vessel.id).blocked)throw Error('Make space for a beaker first.')
    }
    const ball=dropBall(vessel,nextId());
    parts.push(ball);layout(parts);
    if(ball.overlap)throw Error('There is an obstacle above the water. Clear it first.');
    undoPoint(before);panel();select(ball.id);view.focus([vessel.id,ball.id]);
    notify('Press Run to drop the ball. Try 0.25× for slow motion.')
  }catch(e){restore(before);notify(e.message)}
}
function placeTool({id,kind,values,station},point,legacy){
  if(!edit())return;
  const d=toolByKind(kind);
  if(d&&!station)station=findStation(parts,d,get(selected)?.station,point)?.uid;
  const center=point||view?.center()||{x:0,z:0};
  const drop=d&&(point||!station&&center);
  let created;
  try{created=toolPlan(parts,{id,kind,station,drop,center,values},make)}
  catch(err){notify(err.message);return}
  if(!station&&!point){
    // Keep the working area around the camera clear of existing equipment.
    const radius=p=>.5*Math.max(p.length,p.width)*p.scale;
    const local=parts.filter(p=>!link(p)&&Math.abs(p.z-center.z)<radius(p)+.6&&Math.abs(p.x-center.x)<radius(p)+1.6);
    if(local.length){
      // Click-to-add continues a nearby row. Camera framing after the first
      // addition can shift the ground under the viewport center by a full
      // instrument width, enough to miss a lens with a horizontal light beam.
      const anchor=get(selected);
      if(d&&assistTolerance()&&!grid&&local.includes(anchor))created[0].z=anchor.z;
      // Leave room for the rest of a kit when clicking its first tool.
      const footprint=d?toolPlan([],{id:d.id,values,center},make):created;
      const offset=d?created[0].x-footprint[d.index].x:0;
      const left=Math.min(...footprint.map(p=>p.x+offset-radius(p)));
      const delta=Math.max(0,Math.max(...local.map(p=>p.x+radius(p)))+.12-left);
      for(const p of created)p.x=Math.min(WORLD_LIMIT,p.x+delta)
    }
  }
  undoPoint();view?.setMode('select');panel();
  parts.push(...created);
  const first=created[0];
  if(legacy)apparatus.replace(legacy,readingId(first.station));
  if(station&&!point)layout(parts);
  else settleAdded(created,point);
  if(station&&drop){inferMoved(parts,first);layout(parts)}
  // A shelf click can line up a new emitter. Never override an explicit
  // drop, kit, existing source pose, or the user's auto-adjust preference.
  if(kind==='RayBox'&&!point&&!station&&assistTolerance()){
    const {vessel}=potentialPair(parts,first);
    if(vessel&&(vessel.id===selected||Math.hypot(vessel.x-center.x,vessel.z-center.z)<1)){
      try{
        const patch=planWaterPose(parts,first,vessel,settings);
        Object.assign(first,patch);layout(parts)
      }catch{/* Keep the normal shelf position if the space is occupied. */}
    }
  }
  tab=sub=0;select(first.id);$('#side').scrollTop=0;
  const ids=groupOf(parts,first).parts.filter(Boolean).map(p=>p.id);
  if(!point){
    if(parts.length===ids.length||parts.length<8)view?.fit(null);
    else view?.focus(ids)
  }else view?.ensureVisible([first.id]);
  if(innerWidth<=760)notify(name(first.kind)+(created.length>1?' + '+(created.length-1)+' tools':'')+' added. Tap Properties to edit.')
}
function onToolMove(p){
  if(!isTool(p)||selection.size>1)return;
  const keys=inferMoved(parts,p);
  if(!keys.length)return;
  for(const key of keys)apparatus.detach('lab',readingId(p.station),key);
  apparatus.propagate();layout(parts);refreshTool?.();
  view?.sync(parts,selected,settings);mark(selection)
}
function graphTools(g){
  if(referenceBench(g))return graphLab({$,dialog,icon,download},g.lab,g.values);
  $('#expandPlot').click()
}
let refreshTool;
function toolDetails(p){
  const g=groupOf(parts,p),n=g.parts.filter(Boolean).length,full=n===g.kit.length;
  const choices=toolGroups(parts).filter(other=>other.id===g.id&&!other.parts[toolByKind(p.kind).index]);
  const ideal=referenceBench(g);
  return '<div class="toolDetails"><div id="labInputs"></div>'+
    (ideal?'<div id="labOutput"></div>':'')+
    (ideal?'<div class="rigActions">'+mini('rigPlot','Model graph',false,'ChartSpline')+
      (full?mini('labUse','Use a reading',false,'ArrowRight'):'')+'</div>':'')+
    '<details class="optionalRig"><summary>Related equipment</summary>'+
    '<div class="rigList">'+g.kit.map((d,i)=>{
      const q=g.parts[i];
      return '<button data-slot="'+i+'" aria-pressed="'+(p===q)+'" title="'+(q?'Select ':'Add ')+name(d.kind)+'">'+(q?pic(d.kind):icon('Plus'))+'<span>'+name(d.kind)+'</span></button>'
    }).join('')+'</div><div class="rigActions">'+
    (!full?mini('rigFinish','Add remaining tools',false,'Plus'):'')+
    (n>1?mini('rigSelect','Select setup',false,'Layers3'):'')+'</div>'+
    (n>1||choices.length?'<details class="rigJoin"><summary>Setup '+g.uid+'</summary><select aria-label="Assign tool to setup"><option value="'+g.uid+'">Setup '+g.uid+' (current)</option>'+
      choices.map(other=>'<option value="'+other.uid+'">Join setup '+other.uid+'</option>').join('')+(n>1?'<option value="">Separate this tool</option>':'')+'</select>'+(n>1?mini('rigAlign','Align setup',false,'RotateCcw'):'')+'</details>':'')+'</details></div>'
}
// Change the angle by moving the emitter, never by overriding the
// measured ray. Intervening objects and the vessel rim still matter.
function bindIncidence(p){
  const hit=beamBoundary(p),vessel=get(hit?.id);
  if(!isVessel(vessel)||hit.surface!=='water'||hit.from!==1)return;
  const target=document.createElement('div');
  $('#labInputs').before(target);
  const values={aimAngle:Math.round(hit.incident)};
  let last=values.aimAngle;
  const refresh=labControls(target,{controls:[['aimAngle','Aim from normal','°',0,70,1]]},values,{
    begin:snapshot,finish:undoPoint,
    update(){
      try{
        const pose=planWaterPose(parts,p,vessel,settings,values.aimAngle);
        Object.assign(p,pose);last=180-pose.tilt;
        layout(parts);view.sync(parts,selected,settings);mark(selection);updateSubtitle(p);updateData();
        if(last<values.aimAngle)notify('Angle limited by the rim. Raise the water level to aim lower.')
      }catch(e){notify(e.message)}
      values.aimAngle=last;refresh()
    }
  })
}
function bindTool(p){
  const g=groupOf(parts,p),values={...g.values},d=toolByKind(p.kind);
  const modelMass=k=>g.id==='calorimetry'&&(k==='hotMass'||k==='coldMass');
  const controls=g.lab.controls.filter(([k])=> (!modelMass(k)||referenceBench(g))&&
    !(g.id==='refraction'&&k==='angle'&&!guidedRay(g.parts))&&g.parts.some(q=>q&&Object.hasOwn(q.params,k)))
    .sort(([a],[b])=>Number(d.keys.includes(b))-Number(d.keys.includes(a)))
    .map(([k,label,...rest])=>[k,modelMass(k)?label+' (model)':label,...rest]);
  if(p.kind==='RayBox')bindIncidence(p);
  const uid=readingId(p.station);
  const refresh=labControls($('#labInputs'),{controls},values,{
    begin:snapshot,finish:undoPoint,
    update(key){
      apparatus.detach('lab',uid,key);
      setRigValues(groupOf(parts,p),{[key]:values[key]});
      apparatus.propagate();layout(parts);view?.sync(parts,selected,settings);mark(selection);
      updateSubtitle(p);refreshTool();updateData();pip?.refresh()
    }
  });
  refreshTool=()=>{
    Object.assign(values,groupOf(parts,p).values);refresh();
    const out=$('#labOutput');
    if(out)out.innerHTML=g.lab.measure(values).map(([k,v,u])=>'<div class="mgMetric"><span>'+k+'</span><b>'+(Number.isFinite(v)?+v.toPrecision(5)+' '+u:'—')+'</b></div>').join('')
  };
  refreshTool();
  for(const el of $$('.rigList button')){
    const i=+el.dataset.slot,q=g.parts[i];
    el.onclick=()=>q?select(q.id):placeTool({kind:g.kit[i].kind,station:p.station})
  }
  if($('#rigFinish'))$('#rigFinish').onclick=()=>placeTool({id:g.id,station:p.station});
  if($('#rigSelect'))$('#rigSelect').onclick=()=>{
    selection.clear();for(const q of g.parts)if(q)selection.add(q.id);render()
  };
  if($('#rigPlot'))$('#rigPlot').onclick=()=>graphTools(groupOf(parts,p));
  if($('#labUse'))$('#labUse').onclick=()=>apparatus.transfer(readingTools(parts).find(q=>q.uid===uid));
  if($('#rigAlign'))$('#rigAlign').onclick=()=>{
    undoPoint();realign(groupOf(parts,p));layout(parts);render();
    view?.ensureVisible(g.parts.filter(Boolean).map(q=>q.id))
  };
  const choose=$('.rigJoin select');
  if(choose)choose.onchange=()=>{
    undoPoint();p.station=+choose.value||nextStation(parts);
    onToolMove(p);select(p.id)
  }
}
function connectDialog(k){
  const list=parts.filter(p=>!link(p)&&!p.mount&&p.kind!=='Gate');
  const start=list.filter(p=>k!=='Hinge'||live(p));
  const heading='Add '+name(k).toLowerCase();
  if(list.length<2||!list.some(live)){
    dialog(heading,'<p>Add two pieces to the table first. At least one must be an unpinned moving body. Photogates, mounted masses and connectors cannot be endpoints.</p><button class="primary">Browse equipment</button>');
    $('#contents button').onclick=library;
    return
  }
  const descriptions={Hinge:'The first body pivots around its local Z axis. Its center attaches to the second piece.',Spring:'The spring starts at its relaxed length. Move an endpoint or adjust its rest length to set it in motion.',Rod:'Hold two centers a fixed distance apart while they swing or rotate.',Rope:'A rope pulls only when stretched to its maximum length.'};
  const options=items=>items.map(q=>'<option value="'+q.id+'">'+title(q)+'</option>').join('');
  dialog(heading,'<div class="product">'+pic(k)+'<p>'+descriptions[k]+'</p></div><label class="choice">First endpoint<select id="first">'+options(start)+'</select></label><label class="choice">Second endpoint<select id="second"></select></label><p id="pairHint"></p><button class="primary" id="join">'+icon('Link2')+'Connect</button>');
  if(start.includes(get(selected)))$('#first').value=selected;
  function update(){
    const first=+$('#first').value;
    const eligible=list.filter(p=>p.id!==first&&(live(p)||live(get(first)))&&!parts.some(l=>l.kind===k&&[l.a,l.b].includes(first)&&[l.a,l.b].includes(p.id)));
    $('#second').innerHTML=options(eligible);$('#join').disabled=!eligible.length;
    $('#pairHint').textContent=eligible.length?'':'Choose another first endpoint or add another movable body.'
  }
  $('#first').onchange=update;update();
  $('#join').onclick=()=>{
    if(parts.length>=MAX_PARTS||nextId()>1000000){$('#pairHint').textContent='This build is full.';return}
    const p=attach(parts,k,nextId(),+$('#first').value,+$('#second').value);
    if(!p){$('#pairHint').textContent='Choose another pair of endpoints.';return}
    undoPoint();parts.push(p);layout(parts);close();select(p.id);panel('inspect')
  }
}
function renderTools(){
  const count=icon('Layers3')+(parts.length+apparatus.items().length);
  if(edit())return equipment.render(count);
  const rows=observables().map(p=>
    '<button data-track="'+p.id+'" data-kind="'+p.kind+'" class="'+(p.id===sensor?'on':'')+'" title="Track '+title(p)+'">'+pic(p.kind)+title(p)+'</button>').join('');
  const tools=setupShelf('tracking','Track equipment',count,rows,'',()=>picker(false));
  for(const b of tools.querySelectorAll('[data-track]'))b.onclick=()=>{select(+b.dataset.track);panel();view?.focus([+b.dataset.track])}
}
function render(){
  apparatus?.propagate();
  if(!trackable(tracked()))sensor=get(tracked()?.mount)?.id||bodies()[0]?.id||observables()[0]?.id||null;
  view?.sync(parts,selected,settings);
  if(!edit()||!selection.has(selected))selection.clear();
  if(selected!=null)selection.add(selected);
  mark(selection);
  $('main').classList.toggle('run',running());
  $('#experimentTitle').textContent=$('#experiments span').textContent=mechanics[lesson][0];
  $('#aim h1').textContent=edit()?'Design':running()?'Running':'Paused';
  $('#aim p').textContent=mechanics[lesson][1];
  $('#reset').title=edit()?'Fit all (0)':'Reset trial (R)';
  $('#run').innerHTML=icon(running()?'Pause':'Play')+(edit()?'Run':running()?'Pause':'Resume');
  $('#step').hidden=mode!=='pause';$('#step').disabled=ended||frame>=7200;
  if(mode==='pause'&&(ended||frame>=7200))$('#run').innerHTML=icon('RotateCcw')+'Restart';
  const model=apparatus.current(),picked=get(selected),rig=groupOf(parts,picked);
  const onlyLabs=edit()&&!observables().length&&apparatus.items().length>0;
  view?.playTools(edit());
  if(rig){
    const ready=referenceBench(rig),pair=picked.kind==='RayBox'&&potentialPair(parts,picked);
    $('#experimentTitle').textContent=ready?rig.lab.title:name(picked.kind);
    $('#aim p').textContent=!edit()?'Open Live data to inspect the readings.':ready?rig.lab.question:picked.kind==='RayBox'?
      (pair.vessel?'Aim at water or turn the ray box in Pose.':'The beam follows the red aperture. Turn it in Pose.'):
      isVessel(picked)?'Drop an object into the water or aim a beam at it.':'Move a tool to explore what changes.'
  }
  $('main').classList.toggle('onlyLabs',!!onlyLabs);
  $('main').classList.toggle('inspectingLab',!!model&&edit());
  if(edit()&&model){
    const lab=labById(model.id);
    $('#experimentTitle').textContent=labTitle(model);
    $('#aim p').textContent=lab.question
  }
  if(onlyLabs)$('#run').innerHTML=apparatus.transport();
  $('#rate').textContent=rate+'×';
  $('#tabs button:first-child').innerHTML=icon(edit()?'LayoutGrid':'MousePointer2')+(edit()?'Equipment':'Track');
  renderTools();
  $('#track').innerHTML=(tracked()?title(tracked()):'No object')+icon('ChevronDown');
  $('#track').disabled=!observables().length;
  $('#record').disabled=$('#csv').disabled=edit()||!tracked();
  $('#count').hidden=!records.length;$('#count').textContent=records.length;
  apparatus?.sync();editButtons();inspector();updateData();pip?.refresh()
}
const ctrl=(key,label,unit,min,max,step=.01)=>[key,label,unit,min,max,step];
const common={
  scale:ctrl('scale','Scale','×',.25,3),mass:ctrl('mass','Mass','kg',.01,10),
  mu:ctrl('mu','Friction (μ)','',0,1,.005),bounce:ctrl('bounce','Restitution','',0,1),
  length:ctrl('length','Length','m',.15,1.5,.001),speed:ctrl('speed','Initial speed X','m/s',-4,4),
  force:ctrl('force','Force X','N',-10,10,.05),
  lift:ctrl('lift','Lift Y','m',0,20,.005)
};
const uni=(key,name,unit,min,max,step=.01)=>['X','Y','Z'].map((a,i)=>ctrl(key[i],name+' '+a,unit,min,max,step));
function controls(obj,defs){
  return '<div class="fields">'+defs.map(([key,n,u,min,max,step])=>{
    const val=key==='waterFill'?initialFill(obj):obj[key]===-1&&key==='bounce'?settings.bounce:obj[key];
    return '<div class="field"><div class="row"><label for="s-'+key+'">'+n+'</label><div class="quantity"><input aria-label="Exact '+n+'" type="number" data-number="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'">'+u+'</div></div><input id="s-'+key+'" aria-label="'+n+'" type="range" data-key="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'"></div>'
  }).join('')+'</div>'
}
function connect(obj,scope){
  for(const input of $$(scope+' input[type=range][data-key]')){
    const key=input.dataset.key, num=input.parentElement.querySelector('input[type=number]');
    // A slider handles nearby edits. Typing a value moves that window anywhere
    // on the canvas while preserving precise centimetre and millimetre steps.
    function recenter(v){
      if(!['x','z','lift'].includes(key)&&!(key==='length'&&+num.max>100))return;
      const radius=key==='length'?1.5:1;
      const center=Math.round(v*1000)/1000;
      input.min=Math.max(+num.min,center-radius);
      input.max=Math.min(+num.max,center+radius);
    }
    recenter(+num.value);
    input.value=num.value;
    function output(){
      num.value=(+input.value).toFixed(+input.step>=1?0:+input.step<.01?3:2);
      input.style.setProperty('--value',100*(+input.value-input.min)/(input.max-input.min)+'%')
    }
    output();
    let touched=false;
    function changed(){
      if(!touched){undoPoint();touched=true}
      if(obj.id)apparatus?.detach('body',obj.id,key);
      obj[key]=+input.value;
      output();
      if(obj.id){
        if(['x','z','lift'].includes(key))obj.mount=0;
        layout(parts,obj.id);if(['x','z','lift'].includes(key))onToolMove(obj);updateSubtitle(obj)
      }
      view?.sync(parts,selected,settings);mark(selection);updateData();
      if(obj.id&&['x','z','lift'].includes(key))guide(obj,parts)
    }
    function done(){
      guide();touched=false;pip?.refresh();
      const val=key==='bounce'&&obj[key]===-1?settings.bounce:obj[key];
      recenter(val);input.value=val;output();
      if(obj.id&&['x','z','lift','scale','length','angle'].includes(key))view?.ensureVisible([obj.id]);
      if(obj.id&&obj.overlap)notify('Select Clear overlap, or lift one piece before running.');
      if(obj.id&&(!!$('#clearSpace')!==!!obj.overlap||
        isVessel(obj)&&canAim(obj)!==!!$('#aimWater')))inspector();
      if(obj.id&&obj.mount)render();
    }
    input.oninput=changed;input.onchange=done;
    num.onchange=()=>{
      if(num.value!==''&&Number.isFinite(num.valueAsNumber)){
        const n=Math.min(+num.max,Math.max(+num.min,num.valueAsNumber));
        recenter(n);input.value=n;changed()
      }
      done()
    };
    num.onkeydown=e=>{if(e.key==='Enter')num.blur()};
    num.onfocus=()=>num.select()
  }
}
function updateSubtitle(p){
  if(!$('#subtitle'))return;
  const s=get(p.support),m=get(p.mount);
  $('#subtitle').textContent=p.overlap?'Overlaps '+(get(p.obstacle)?title(get(p.obstacle)):'another piece'):isTool(p)?(p.locked?'Fixed position':'Moves in trials'):link(p)?title(get(p.a))+' ↔ '+title(get(p.b)):
    m?'Loaded on '+title(m):p.locked?'Pinned':p.free?'Free placement':p.payload?'Loaded · '+fmt(p.mass+p.payload)+' kg':p.lift?(s?fmt(p.lift)+' m above '+title(s):'Raised '+fmt(p.lift)+' m'):s?'On '+title(s):p.kind==='Gate'?'Solid frame · 5 optical beams':moving(p)?'On table':'Fixed to table';
  $('#subtitle').classList.toggle('warn',!!p.overlap);
  const clearance=$('#gateClearance');
  if(clearance&&p.kind==='Gate'){
    const {foot,top}=gateFrame(p);
    const cm=n=>Number((n*p.scale*100).toFixed(2));
    clearance.textContent=cm(p.width-2*foot)+' × '+cm(p.height-top)+' cm'
  }
}
function tabs(labels,active,cls='sections'){
  return '<div class="'+cls+'">'+labels.map((t,i)=>'<button class="'+(active===i?'active':'')+'">'+t+'</button>').join('')+'</div>'
}
function mini(id,t,on=false,iconName=''){
  return '<button id="'+id+'" class="'+(on?'alt':'soft')+'">'+icon(iconName)+t+'</button>'
}
function inspector(){
  refreshDimensions=refreshTool=null;
  const p=get(selected), box=$('#inspect');
  if(apparatus?.inspector(box))return;
  const head=(title,btn)=>'<div class="row head"><h2>'+icon('SlidersHorizontal')+title+'</h2>'+btn+'</div>';
  const binding=(id,fn)=>{const btn=$('#'+id);if(btn)btn.onclick=fn};
  if(!edit()){
    const s=tracked();
    const q=p&&(link(p)||p.kind==='Gate'||isTool(p))?p:s;
    box.innerHTML=head('Trial '+String(runId).padStart(2,'0'),'<span class="small">'+(running()?'Running':'Paused')+'</span>')+
      '<div class="product">'+pic(q.kind)+'<div><b>'+title(q)+'</b><span>'+(live(q)?isVessel(q)?'Moving vessel':fmt(q.mass+q.payload)+' kg total mass':'Instrument')+'</span></div><button id="pick" class="small" title="Select piece">'+icon('ChevronDown')+'</button></div><div id="spatial" hidden></div><div class="metrics" id="measurements"></div><div class="row actions"><button id="back" class="soft">'+icon('RotateCcw')+'Reset to edit</button></div>';
    $('#back').onclick=reset;$('#pick').onclick=()=>picker(false);updateSpatial();
    return
  }
  const row=(...items)=>'<div class="row controls">'+items.join('')+'</div>';
  if(!p){
    const defs=sub?[ctrl('gravityX','Gravity X','m/s²',-15,15,.05),ctrl('gravityZ','Gravity Z','m/s²',-15,15,.05)]:
       [ctrl('gravity','Gravity ↓','m/s²',0,20),ctrl('friction','Table friction (μ)','',0,1),common.bounce];
    box.innerHTML=head('Environment','<button id="default" class="small">Earth defaults</button>')+
      tabs(['Table','Gravity vector'],sub,'sub')+controls(settings,defs)+
      row(mini('rails',settings.rails?'Table rails':'Infinite floor',settings.rails,'Box'),mini('pick','Pieces',false,'Layers3'));
    $$('.sub button').forEach((b,i)=>b.onclick=()=>{sub=i;inspector()});
    connect(settings,'#inspect');
    $('#default').onclick=()=>{undoPoint();settings=defaults();render()};
    $('#rails').onclick=()=>{undoPoint();settings.rails=!settings.rails;render();view?.home()};
    $('#pick').onclick=()=>picker(false);return
  }
  const actions='<div class="row actions">'+(!link(p)?'<button class="soft" id="rotate" '+(p.mount?'disabled':'')+'>'+icon('RotateCw')+'Rotate</button><button class="soft" id="copy">'+icon('Copy')+'Copy</button>':'<button class="soft" id="pair">'+icon('Link2')+'Another link</button>')+
    '<button class="delete" id="del" title="Remove equipment">'+icon('Trash2')+'</button></div>';
  let content='';
  const d=common, rest=ctrl('length',p.kind==='Rope'?'Maximum length':'Rest length','m',.01,30000,.001);
  if(link(p)){
    if(p.kind==='Hinge')content='<p class="info">The first piece pivots about its own Z axis. Move it to change the pivot point.</p>';
    else {
      content=controls(p,[rest,...(p.kind==='Spring'?[ctrl('stiffness','Stiffness','N/m',1,120,1),ctrl('damping','Damping','Ns/m',0,6,.05)]:[])])+
        row(mini('match','Match current separation',false,'Ruler'));
    }
  }else{
    const labels=p.mount?['Setup','Size']:moving(p)?['Setup','Pose','Size','Motion','Body']:['Setup','Pose','Size','Surface'];
    if(tab>=labels.length)tab=sub=0;
    if(isTool(p))content+=beamControls(p)+'<div id="spatial" hidden></div>';
    content+=tabs(isTool(p)?['Instrument',...labels.slice(1)]:labels,tab);
    if(p.kind==='Gate'&&['Setup','Size'].includes(labels[tab]))
      content+='<div class="gateClearance"><span>Clear opening</span><b id="gateClearance"></b></div>';
    switch(labels[tab]){
      case 'Size':
        content+=sizePanel(p,mini('resetSize','Reset size',false,'RotateCcw'),view?.keepProportions);
        break;
      case 'Setup':{
        if(isTool(p)){
          content+='<div class="bodyState"><span>'+(p.locked?'Pinned · active':'Free in trials')+'</span>'+
            mini('releaseTool',p.locked?'Release':'Pin',p.locked,p.locked?'LockOpen':'Lock')+'</div>'+
            (isVessel(p)?controls(p,[ctrl('waterFill','Water fill','%',0,100,.1)]):'')+
            (isVessel(p)?pourControl(p)+mini('waterDrop','Add ball above water',true,'ArrowDownToLine'):'')+
            (!p.locked?controls(p,[ctrl('mass',isVessel(p)?'Empty mass':'Body mass','kg',.01,10)])+
              '<p class="info">Body mass affects motion and collisions.</p>':'')+toolDetails(p);
          break
        }
        if(p.mount){
          content+=controls(p,[d.mass])+'<p class="info">Drag this mass away from its host to unload it.</p>';
          break
        }
        const fields=moving(p)?[d.mass,d.speed,d.force]:[stretch(p)?d.length:d.lift,d.scale];
        if(!moving(p)&&p.kind!=='Gate'){
          fields.push(p.kind==='Ramp'?ctrl('angle','Ramp angle','°',1,75,.01):p.kind==='Conveyor'?ctrl('speed','Belt speed','m/s',-2,2):p.kind==='Bumper'||p.kind==='Trampoline'?d.bounce:d.mu)
        }
        content+=controls(p,fields);
        if(p.kind==='Gate')content+='<p class="info">The opening is measured between the feet and below the top bar. A pass registers when the object interrupts a beam as its center crosses the gate.</p>';
        break
      }
      case 'Surface':
        content+=controls(p,[d.mu,d.bounce]);
        if(['Mat','Ice','Sand'].includes(p.kind))
          content+=row(...['Ice','Mat','Sand'].map(k=>mini('material'+k,k,k===p.kind)));
        else content+='<p class="info">Friction resists sliding. Restitution controls rebound.</p>';
        break;
      case 'Pose':
        content+=tabs(['Move','Rotate','Scale'],sub,'sub');
        if(sub===0)content+=controls(p,[ctrl('x','Position X','m',-WORLD_LIMIT,WORLD_LIMIT,.001),p.free?ctrl('lift','Position Y','m',0,20,.005):d.lift,ctrl('z','Position Z','m',-WORLD_LIMIT,WORLD_LIMIT,.001)]);
        if(sub===1)content+=controls(p,[ctrl('roll','Roll X','°',-180,180,1),ctrl('yaw','Yaw Y','°',0,360,1),ctrl('tilt','Tilt Z','°',-180,180,1)]);
        if(sub===2)content+=controls(p,[d.scale])+'<p class="info">Scaling changes the dimensions and leaves mass unchanged.</p>';
        content+=row(mini('free',p.free?'Free placement':'Snap to supports',!p.free,p.free?'Move3d':'Magnet'),mini('zeroPose','Level',false,'RotateCcw'));
        break;
      case 'Motion':
        if(isTool(p)&&p.locked)content+='<div class="bodyState"><span>Pinned · active</span>'+mini('releaseTool','Release',true,'LockOpen')+'</div>';
        content+=tabs(['Velocity','Force','Spin'],sub,'sub');
        content+=controls(p,sub===0?uni(['speed','upSpeed','sideSpeed'],'Velocity','m/s',-4,4):sub===1?uni(['force','upForce','sideForce'],'Force','N',-10,10,.05):uni(['spinX','spinY','spinZ'],'Spin','°/s',-1080,1080,5));
        content+=row(mini('zeroMotion','Clear motion',false,'RotateCcw'));break;
      case 'Body':
        content+=tabs(['Material','Locks'],sub,'sub');
        if(sub===0){
          content+=controls(p,[...(isTool(p)?[d.mu]:[]),d.bounce,ctrl('gravityScale','Gravity scale','×',0,2),ctrl('drag','Air resistance','/s',0,5,.05)]);
          content+=row(mini('inherit','Use table restitution',p.bounce<0,'RotateCcw'))
        }else{
          for(let i=0;i<2;i++){
            content+='<div class="axisrow"><span>Lock '+(i?'rotation':'position')+'</span>'+[0,1,2].map(j=>'<button data-bit="'+(3*i+j)+'" class="'+(p.locks&(1<<(3*i+j))?'primary':'soft')+'">'+'XYZ'[j]+'</button>').join('')+'</div>'
          }
          content+=row(mini('pin',p.locked?'Unpin':'Pin body',p.locked,p.locked?'LockOpen':'Lock'),mini('unlock','Release all'));
        }
    }
  }
  const separate=p.overlap?mini('clearSpace','Clear overlap',true,'Move'):'';
  box.innerHTML=head('Properties','<button class="small" id="env" title="Edit environment">'+icon('Settings2')+'Environment</button>')+
    '<div class="product">'+pic(p.kind)+'<div><b>'+title(p)+'</b><span id="subtitle"></span></div><button class="small" id="pick" title="Select equipment">'+icon('ChevronDown')+'</button></div>'+separate+content+actions;
  connect(p,'#inspect');updateSubtitle(p);
  if(isTool(p)){
    if($('#labInputs'))bindTool(p);
    binding('aimWater',()=>prepareBeam(p));
    const target=$('#beamTarget');
    if(target)target.onchange=()=>{
      const q=get(+target.value);target.value='';
      if(!q)return;
      try{
        const patch=pointRayAt(p,q,view?.wet);
        change(()=>Object.assign(p,patch));view?.focus([p.id,q.id])
      }catch(e){notify(e.message)}
    };
    updateSpatial()
  }
  if($('#shapeSize')){
    $('#keepProportions').onchange=e=>{view.keepProportions=e.target.checked};
    refreshDimensions=bindSize(box,p,{
      begin:()=>undoPoint(),
      apply:()=>{
        layout(parts,p.id);updateSubtitle(p);
        view?.sync(parts,selected,settings);mark(selection);updateData()
      },
      end:()=>{
        const result=settle([p.id]);
        if(result?.moved){view?.sync(parts,selected,settings);mark(selection);updateSubtitle(p);updateData()}
        pip?.refresh();view?.ensureVisible([p.id]);
        if(p.overlap)notify('Select Clear overlap, or lift one piece before running.');
        if(!!$('#clearSpace')!==!!p.overlap)inspector()
      }
    });
    $('#resetSize').onclick=()=>{
      change(()=>resetSize(p));view?.ensureVisible([p.id])
    }
  }
  $$('.sections button').forEach((b,i)=>b.onclick=()=>{
    if(b.textContent==='Size')view?.setMode('select');
    tab=i;sub=0;inspector()
  });
  $$('.sub button').forEach((b,i)=>b.onclick=()=>{sub=i;inspector()});
  if(isTool(p)&&(!live(p)||$('#labInputs')))apparatus.linkPanel(box,'lab',readingId(p.station));
  else apparatus.linkPanel(box,'body',p.id);
  function change(fn){undoPoint();fn();layout(parts,p.id);render()}
  $('#pick').onclick=()=>picker(false);
  $('#env').onclick=()=>select(null);
  for(const kind of ['Ice','Mat','Sand'])binding('material'+kind,()=>change(()=>{
    const material=make(kind,p.id);
    Object.assign(p,{kind,mu:material.mu,height:material.height});
  }));
  binding('rotate',()=>rotate());binding('copy',duplicate);binding('del',remove);
  binding('match',()=>change(()=>p.length=Math.max(.01,center(get(p.a)).distanceTo(center(get(p.b))))));
  binding('pair',()=>connectDialog(p.kind));
  binding('free',()=>change(()=>{p.free=!p.free;p.lift=p.free?Math.min(20,Math.max(0,p.y)):0}));
  binding('zeroPose',()=>change(()=>{p.tilt=p.roll=p.yaw=0}));
  binding('zeroMotion',()=>change(()=>{for(const k of ['speed','force','sideForce','upForce'])apparatus.detach('body',p.id,k);p.speed=p.upSpeed=p.sideSpeed=p.force=p.upForce=p.sideForce=p.spinX=p.spinY=p.spinZ=0}));
  binding('inherit',()=>change(()=>p.bounce=-1));
  binding('pin',togglePin);
  binding('waterDrop',()=>prepareDrop(p));
  const pour=$('#pourTarget');
  if(pour)pour.onchange=()=>{
    const q=get(+pour.value);pour.value='';
    if(!q)return;
    try{
      const patch=pourPose(parts,p,q,settings);
      undoPoint();Object.assign(p,patch);layout(parts);
      select(q.id);view?.focus([p.id,q.id]);notify('Press Run to pour. Try 0.25× to watch the stream.')
    }catch(e){notify(e.message)}
  };
  binding('clearSpace',()=>{
    const before=snapshot(),result=clearPlacement(parts,p.id);
    if(!result.moved)return notify('Try lifting this piece or making it smaller.');
    undoPoint(before);onToolMove(p);render();view?.ensureVisible([p.id])
  });
  binding('releaseTool',togglePin);
  function togglePin(){
    change(()=>{p.locked=!p.locked;if(!p.locked)sensor=p.id});
    if(!p.locked&&p.overlap)notify('Move this instrument clear of '+(get(p.obstacle)?title(get(p.obstacle)):'nearby pieces')+' before running.')
  }
  binding('unlock',()=>change(()=>{p.locks=0;p.locked=false}));
  $$('[data-bit]').forEach(b=>b.onclick=()=>change(()=>p.locks^=1<<(+b.dataset.bit)))
}
const plots=createPlots({$,icon,dialog,close,download,notify});
const clock=()=>frame/240;
function measure(){
  let row={t:clock(),data:{}};
  const rays=spatialLight(parts,activeTools);
  for(const p of parts){
    if(!trackable(p))continue;
    const v=p.velocity||0;
    row.data[p.id]=appendInstrument(sampleBody(p,row.t,samples.at(-1)),parts,p,rays);
    peaks[p.id]=Math.max(v,peaks[p.id]||0)
  }
  samples.push(row)
}
function designSpeed(p){return p?.startSpeed||0}
// Only rebuild labels on a selection change. Keep the live readout nodes stable
// while the simulation samples at 60 Hz, even when decimal values do not change.
const metrics={
  live:[['Speed','m/s'],['Distance','m'],['Kinetic energy','J']],
  gate:[['Crossings',''],['Last crossing','s'],['Gate speed','m/s']],
  motion:[['Peak speed','m/s'],['Center height','m'],['Angular speed','rad/s']],
  link:[['Separation','m'],['Set length','m']],hinge:[['Separation','m']]
};
function setReading(node,text){
  if(node.textContent!==text)node.textContent=text
}
const readouts=new WeakMap();
function readings(root,labels,...values){
  let cache=readouts.get(root);
  if(cache?.labels!==labels){
    root.replaceChildren();
    const nodes=labels.map(([name,unit])=>{
      const row=document.createElement('div'),value=document.createElement('b');
      const text=document.createTextNode(''),suffix=document.createElement('em');
      row.className='row';suffix.textContent=unit;value.append(text,suffix);
      row.append(name,value);root.append(row);return text
    });
    cache={labels,nodes};readouts.set(root,cache)
  }
  for(let i=0;i<labels.length;i++)setReading(cache.nodes[i],values[i])
}
let plotBodies=[], instruments=[], activeTools=[];
function refreshPlotBodies(){
  activeTools=toolGroups(parts).filter(g=>g.id==='faraday'||!g.parts.some(p=>p&&!p.locked));
  plotBodies=observables().map(b=>({id:b.id,kind:b.kind,locked:b.locked,label:title(b),mass:loadedMass(b,view?.wet),
    freeBeam:b.kind==='RayBox'&&!beamBoundary(b),
    gravity:settings.gravity*b.gravityScale,gravityX:settings.gravityX*b.gravityScale,gravityZ:settings.gravityZ*b.gravityScale}));
  instruments=parts.filter(t=>t.kind==='Gate')
}
// Keep contact readings separate from the ideal experiment below them.
function updateSpatial(){
  const box=$('#spatial');
  if(!box)return;
  const selectedPart=get(selected);
  const item=edit()||isTool(selectedPart)?selectedPart:tracked();
  const p=view?.wet?.get(item?.id)||item;
  if(!p){box.hidden=true;return}
  const rows=[];
  const add=(label,value,unit)=>rows.push([label,typeof value==='string'?value:
    Number.isFinite(value)?+value.toPrecision(4)+' '+unit:'—']);
  const reading=sensorReading(parts,item,view?.wet);
  if(reading){
    add(reading.label,reading.value,reading.unit);
    if(item.kind==='LabBalance')add('Pan force',reading.force,'N')
  }
  else if(p.kind==='CoulombGauge')add('Nearest pair','Needs two charges');
  else if(p.kind==='GasThermometer'&&readInstrument(item)[0]?.value!=null)
    add('Gas temperature',readInstrument(item)[0].value,'K');
  else if(p.kind==='ThermalProbe'||p.kind==='GasThermometer')add('Probe tip','Outside water');
  if(p.water){
    add('Water depth',Math.max(0,p.water.level-p.water.bottom)*100,'cm');
    add('Liquid volume',p.water.volume*1e6,'mL');
    if(p.water.volume)add('Liquid mass',p.water.volume*p.water.density*1000,'g');
    add('Total mass',loadedMass(item,view?.wet),'kg');
    if(!reading&&p.water.volume>0&&Number.isFinite(p.water.temperature))add('Temperature',p.water.temperature,'°C');
    if(p.water.received)add('Received',p.water.received*1e6,'mL');
    if(p.water.displaced||p.kind==='GraduatedBeaker')add('Displaced',p.water.displaced*1e6,'mL');
    if(p.water.spilled)add(edit()?'Will spill':'Spilled',p.water.spilled*1e6,'mL')
  }
  if(item.fieldForce){
    const charge=p.kind.startsWith('Charge');
    add(charge?'Electric force':'Magnetic force',item.fieldForce.length()*(charge?1e6:1),charge?'µN':'N')
  }
  if(item.electricField){
    add('Electric field',item.electricField.length(),'N/C');
    add('Potential',item.electricPotential,'V')
  }
  if(p.waterForce&&!p.water&&live(p)&&(!edit()||p.immersed>0)){
    add('Immersed',p.immersed*100,'%');add('Buoyant force',p.buoyancy,'N');
    add('Water force Y',p.waterForce.y,'N')
  }
  if(item.kind==='RayBox'||item.kind==='OpticalBlock'||(!edit()&&!rows.length&&isTool(item))){
    for(const r of readInstrument(item)){
      if(r.value!=null)add(r.label,r.value,r.unit);
      else if(r.id==='refraction'&&rows.length)add(r.label,'Internal reflection')
    }
  }
  box.hidden=rows.length===0;
  while(box.children.length>rows.length)box.lastChild.remove();
  for(const [i,[label,value]] of rows.entries()){
    let row=box.children[i];
    if(!row){
      row=document.createElement('div');
      row.append(document.createElement('span'),document.createElement('b'));box.append(row)
    }
    setReading(row.firstChild,label);setReading(row.lastChild,String(value))
  }
}
const readInstrument=p=>instrumentReadings(parts,p,view?.toolLines?.rays,view?.wet);
const instrumentLabels=new Map();
function updateData(){
  updateSpatial();
  setReading($('#clock'),fmt(clock()));
  const p=tracked(),v=p?(edit()?designSpeed(p):p.velocity):0;
  let observed=isTool(p)||p?.kind==='Gate'?readInstrument(p):[];
  const freeBeam=p?.kind==='RayBox'&&observed[0]?.value==null;
  if(freeBeam)observed=observed.slice(3).reverse();
  else observed=observed.slice(0,3);
  if(observed.length){
    const key=freeBeam?'freeBeam':p.kind;
    if(!instrumentLabels.has(key))instrumentLabels.set(key,observed.map(r=>[r.label,r.unit]));
    readings($('#sensor .metrics'),instrumentLabels.get(key),...observed.map(r=>r.value==null?'—':String(+r.value.toPrecision(5))))
  }else{
    const energy=edit()?previewEnergy(parts,p,view?.wet):p?kineticEnergy(p):0;
    readings($('#sensor .metrics'),metrics.live,fmt(v),fmt(p?.distance||0),
      energy>0&&energy<.01?String(+energy.toPrecision(3)):energy.toFixed(3))
  }
  const q=get(selected), gates=$('#gates');
  let visible=0;
  if(!edit())for(const g of instruments){
    if(!g.gateCount||g===q)continue;
    const row=gates.children[visible++]||gates.appendChild(document.createElement('span'));
    setReading(row,title(g)+' · '+fmt(g.gateSpeed)+' m/s · '+fmt(g.gateTime)+' s')
  }
  while(gates.childElementCount>visible)gates.lastChild.remove();
  if(!edit()&&p){
    const target=$('#measurements');
    if(q?.kind==='Gate')readings(target,metrics.gate,String(q.gateCount),fmt(q.gateTime),fmt(q.gateSpeed));
    else if(link(q))readings(target,q.kind==='Hinge'?metrics.hinge:metrics.link,
      fmt(center(get(q.a)).distanceTo(center(get(q.b)))),fmt(q.length));
    else if(isTool(q)&&!live(q)){
      target.hidden=true
    }else readings(target,metrics.motion,fmt(peaks[p.id]||0),fmt(p.cy),fmt(Math.hypot(p.wx,p.wy,p.wz)))
  }
  if(edit())refreshPlotBodies();
  plots.update({samples,sensor,bodies:plotBodies,
    edit:edit(),time:clock(),speed:v,runId,lesson:mechanics[lesson][0]})
}
new ResizeObserver(()=>plots.resize()).observe($('#chart'));
function simulate(n){
  for(let i=0;i<n && frame<7200;i++){
    if(tick(parts,1/240,settings)===false){ended=true;break;}
    if(++frame%4===0)measure();
  }
  view?.frame(parts,settings);
  if(ended){mode="pause";render();notify("A body left the lab. Reset to try again.");return}
  if(frame>=7200){mode='pause';render();notify('30 seconds recorded. Reset to run again.')}
  else updateData()
}
function loop(now){
  if(!running())return;
  carry+=Math.max(0,Math.min((now-last)/1000,.15))*rate*240;last=now;
  const n=Math.floor(carry/4)*4;
  if(n){carry-=n;simulate(n)}
  if(running())task=requestAnimationFrame(loop)
}
let task;
function toggle(){
  placement.cancel();explore.cancel();
  if(running()){pause();return}
  if(frame>=7200||ended)reset();
  if(edit()){
    if(!observables().length&&apparatus.items().length)return apparatus.toggle();
    if(!observables().length)return notify('Add an instrument or a movable object to run.');
    const issue=runBlocker(parts,settings,title);
    if(issue){
      select(issue.ids[0]);view?.focus(issue.ids);
      return notify(issue.message)
    }
    stored=snapshot();layout(parts);tick(parts,0,settings);refreshPlotBodies();
    if(!link(get(selected))&&get(selected)?.kind!=='Gate'&&!isTool(get(selected)))selected=sensor;
    runId++;measure();
  }
  mode='run';last=performance.now();panel();render();task=requestAnimationFrame(loop)
}
function pause(){if(!running())return;cancelAnimationFrame(task);mode='pause';render()}
function reset(){
  if(edit()){view?.home();notify('Ready to run. The setup is unchanged.');return}
  cancelAnimationFrame(task);const prev=sensor;restore(stored);if(get(prev)){selected=sensor=prev;render()}panel()
}
$('#run').onclick=toggle;$('#reset').onclick=reset;
$('#step').onclick=()=>simulate(4);$('#rate').onclick=()=>{rate=rate===1?.5:rate===.5?.25:1;$('#rate').textContent=rate+'×'};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
function dialog(head,body,cls=""){
  $("dialog").className=cls;
  pip?.close();pause();$('#dialogtitle').textContent=head;$('#contents').innerHTML=body;
  showOptions(false);
  if(!$('dialog').open)$('dialog').showModal()
}
function close(){$('dialog').close()}
$('#close').onclick=close;$('dialog').onclick=e=>{if(e.target===$('dialog')){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}};
function option(i,t,s){return '<button class="option">'+i+'<span>'+t+'<small>'+s+'</small></span>'+icon('ChevronRight')+'</button>'}
// A blank workspace is an action, not a lesson in the sequence.
function chooseExperiment(electric,current,load){
  clearTimeout(timer);$('#toast').hidden=true;
  const setups=electric?circuits:mechanics, order=electric?circuitsOrder:mechanicsOrder;
  const cards=order.map((id,index)=>{
    const [title,question,kind]=setups[id],active=current===id;
    return '<button class="option lessonCard" data-lesson="'+id+'"'+(active?' aria-current="true"':'')+'>'+
      '<span class="setupArt">'+pic(kind)+'</span><span class="setupText"><b>'+title+'</b><small>'+question+'</small></span>'+
      (active?icon('Check'):'')+'</button>'
  });
  dialog(electric?'Choose a circuit':'Choose an experiment',
    '<div class="presets setupList">'+cards.join('')+'</div>','wide setupDialog');
  const blank=$('#blankDesign');
  blank.innerHTML=icon('Plus')+setups[4][0];
  blank.onclick=()=>{close();load(4)};
  for(const b of $$('#contents [data-lesson]'))b.onclick=()=>{close();load(+b.dataset.lesson)};
  const list=$('.setupList');
  list.scrollTop=0;
}
function loadMechanics(i){
  placement.cancel();explore.cancel();
  if(!edit())reset();
  undoPoint();view?.setMode('select');
  const pieces=preset(i),first=pieces[0]?.id??null;
  restore({lesson:i,parts:pieces,settings:environment(i),selected:first,sensor:first});
  panel();view?.home()
}
$('#experiments').onclick=()=>{
  if(special)return bench.presets();
  if(electrical)return dc.lessons();
  chooseExperiment(false,lesson,loadMechanics)
};
function picker(track){
  const list=track?observables():[...parts,...(edit()?apparatus.items():[])];
  dialog(track?'Track an object':'Select equipment',list.length?'<div class="presets">'+list.map(p=>p.uid?option(preview(labById(p.id)),labTitle(p),"Lab equipment"):option(pic(p.kind),title(p),moving(p)?fmt(loadedMass(p,view?.wet))+' kg':link(p)?title(get(p.a))+' / '+title(get(p.b)):fmt(p.length*p.scale)+' m')).join('')+'</div>':'<p>Add equipment to the table first.</p>',list.length>5?'wide':'');
  $$('.option').forEach((b,i)=>b.onclick=e=>{close();if(list[i].uid){apparatus.select(list[i],e.shiftKey||additive);apparatus.focus();panel('inspect');return}select(list[i].id,e.shiftKey||additive);panel(track?'sensor':'inspect');view?.focus([list[i].id])})
}
$('#track').onclick=()=>picker(true);
$('#setup').onclick=()=>openLibrary({icon,pic,dialog,close,notify,currentDesign,readFileText,fileControls,
  electric:special||electrical,title:!special&&!electrical&&edit()&&isTool(get(selected))?$('#experimentTitle').textContent:$('#experiments span').textContent});
$('#record').onclick=()=>{
  const p=tracked();if(!p||edit())return;
  const note=readInstrument(p).filter(r=>r.value!=null)
    .map(r=>r.label+' '+Number(r.value.toPrecision(5))+' '+r.unit).join(' · ');
  records.unshift([runId,title(p),fmt(loadedMass(p)),fmt(clock()),fmt(p.distance),fmt(peaks[p.id]||0),note]);
  $('#count').hidden=false;$('#count').textContent=records.length;notify('Reading saved in the notebook.')
};
function download(rows,filename){
  const url=URL.createObjectURL(new Blob([rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}));
  const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
$('#csv').onclick=()=>{
  const rows=[['trial','time_s','id','kind','mass_kg',...sampleColumns,...derivedColumns,...instrumentColumns]];
  const measured=observables();
  for(const s of samples)for(const p of measured){
    const row=s.data[p.id],mass=measuredMass(row,p.mass+p.payload);
    rows.push([runId,s.t.toFixed(5),p.id,p.kind,mass,...sampleCsv(row,mass),...instrumentCsv(row,p)])
  }
  download(rows,'Fieldlab-trial-'+runId+'.csv')
};
$('#book').onclick=()=>{
  if(special)return bench.notebook();
  if(electrical)return dc.notebook();
  dialog('Lab notebook',records.length?'<p>Readings from this session, newest first.</p><table><thead><tr><th>Trial</th><th>Object</th><th>kg</th><th>s</th><th>m</th><th>Peak m/s</th><th>Instrument readings</th></tr></thead><tbody>'+records.map(r=>'<tr>'+r.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table><button class="primary" id="notes">'+icon('FileDown')+'Download readings</button>':'<p>Run an experiment and choose <b>Record</b> in Live data to compare readings across trials. The notebook lasts for this session.</p>');
  if($('#notes'))$('#notes').onclick=()=>download([['trial','object','mass_kg','seconds','distance_m','peak_m_per_s','instrument_readings'],...records],'Fieldlab-notebook.csv')
};
$('#help').onclick=()=>electrical?dc.help():dialog('Using Fieldlab',
  '<p><b>Build.</b> Try a starter experiment or choose Blank table. The main shelf includes all 98 tools. Ask Pip (Ctrl or Cmd + K) to find one or check what is blocking a trial. Click or drag individual instruments onto the table. Choose Setups to add all the pieces together. Every instrument can run on its own. Use Related equipment for optional additions. Select a ray box and choose Aim at water to direct its beam into a filled beaker. Drag corners to resize. Select Use a reading to link a value to another instrument or a moving body. Drop a mass on a block or cart to load it.</p>'+
  '<p><b>Explore.</b> Use the compass to fly with WASD, E to rise and Q to descend. Hold Shift to speed up. Touch controls work on phones. Press Esc or Done to exit.</p>'+
  '<p><b>Build copies.</b> Turn on Place repeatedly, choose equipment, then click to stamp copies. R rotates and Esc finishes. Save a selection in Blueprints to reuse it in other builds.</p>'+
  '<p><b>Resize.</b> Drag a blue corner to stretch length and width independently. Press S or open Properties → Size to adjust height, enter exact dimensions or turn on Keep proportions. Round pieces use a diameter. On a ramp, rise controls the angle. Resizing leaves mass unchanged.</p>'+
  '<p><b>Place.</b> Drag horizontally or hold Alt and drag vertically. In Pose, enter exact coordinates and angles. Switch off Snap to supports to set the bottom height directly. Auto-adjust lines up nearby edges and centers, then clears overlaps on drop. Hold X to bypass it. Grid and snapping controls auto-adjust, guides, grid style and snap distance. Select a friction mat and use Surface to choose ice or sand.</p>'+
  '<p><b>Water.</b> Ask Pip for a splash, or drag a ball into an open vessel from the shelf. Press Run. Try a different body mass, water fill or drop height. To transfer water, select a pinned vessel and choose Pour into… in Instrument. In Live data, compare received volume and temperature.</p>'+
  '<p><b>Instruments.</b> Lower a thermometer into a beaker, put a free object on a balance or bring a probe near a charge. Their displays follow nearby pieces. Release a magnet and turn a second magnet around to reverse the interaction.</p>'+
  '<p><b>Motion.</b> Set speed, force and spin on three axes. Amber arrows show applied force in newtons. Toggle them in Grid and snapping. A dot points toward you and a cross points away. X and Z follow the body and Y points up for speed and force. Spin starts in local coordinates. In Body, pin the whole piece or lock any movement or rotation axis.</p>'+
  '<p><b>Connect.</b> Add two pieces first, then choose a connector and two endpoints. Try an anchor and a ball joined by a rod. Place a photogate across a path to measure crossings.</p>'+
  '<p><b>Measure.</b> Use the ruler (M) to check distances. Tap two points or drag. Teal dots follow equipment centers. Front and side views show vertical distances. Space runs or pauses. Step forward 1/60 s when paused. Choose Customize in Live data to set both axes, overlay another reading, compare bodies or pin a trial. Net force is loaded mass times the change in velocity over each 1/60 s interval. The first interval starts at zero time and ends at the first acceleration reading. Export CSV before resetting with R.</p>'+
  '<p><b>Navigate.</b> Drag empty space to pan. Right-drag to orbit. Use F to frame your selection and 0 to fit all. Shift-click to select multiple pieces or hold Shift and drag a box around them. Move or delete the group as one edit. Scroll or pinch to zoom. Ctrl or Cmd + Z undoes edits, and Shift + Ctrl or Cmd + Z redoes them.</p>'+
  '<p><b>Augmented reality.</b> The web app uses a virtual canvas. In a native Unity mobile build, allow camera access, scan a level surface and tap Place lab. To return to AR while editing, tap AR next to View.</p>'+
  '<p>The browser uses Cannon for 3D motion. Unity uses PhysX. Results may differ between engines.</p>');
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){
    e.preventDefault();
    if(!e.repeat&&!$('dialog').open){document.activeElement?.blur();$('#setup').click()}
    return
  }
  if(e.target.closest?.('#pipPanel')||$('dialog').open||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
  if(special)return bench.key(e);
  if(placement.key(e))return;
  if(!electrical&&apparatus?.key(e))return;
  if(e.target.closest?.('#tools')&&['PageDown','PageUp','Home','End','ArrowDown','ArrowUp'].includes(e.code)){
    const shelf=$('#tools');
    e.preventDefault();
    const dy={PageDown:shelf.clientHeight*.72,PageUp:-shelf.clientHeight*.72,Home:-shelf.scrollHeight,End:shelf.scrollHeight,ArrowDown:74,ArrowUp:-74};
    shelf.scrollBy({top:dy[e.code]});return
  }
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey){
    if(e.key==='/'){
      e.preventDefault();
      const input=$('#findEquipment');
      if(input?.offsetWidth){input.focus();input.select()}
      else {$('#tabs button:first-child').click();$('.search input')?.focus()}
      return
    }
    if(e.code==='KeyS'){
      const size=$$('#inspect .sections button').find(b=>b.textContent.trim()==='Size');
      if(size){
        if($('main').classList.contains('zen'))$('#zen').click();
        view?.setMode('select');panel('inspect');size.click()
      }else notify('Select a piece in edit mode to change its size.');
      return
    }
    const action={KeyN:'book',KeyM:'measure',Digit0:'home',Home:'home',KeyF:'focus',KeyV:'cursor',KeyH:'pan',KeyO:'orbit',KeyZ:'zen',KeyB:'grid',Equal:'in',Minus:'out'}[e.code];
    if(action){e.preventDefault();if(!e.repeat||['in','out'].includes(action))$('#'+action).click();return}
    if(e.key==='Escape'&&($('main').classList.contains('zen')||view?.mode!=='select')){
      if($('main').classList.contains('zen'))$('#zen').click();
      view?.setMode('select');return
    }
    if(e.key==='?'){shortcuts();return}
  }
  if(e.code==='KeyG'&&!e.ctrlKey&&!e.metaKey){if(!e.repeat)$('#guides').click();return}
  if(view?.mode==='measure'&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();view.ruler.clear();return}
  if(electrical)return dc.key(e);
  if(e.ctrlKey||e.metaKey){
    if(e.code==='KeyZ'||e.code==='KeyY'){e.preventDefault();undo(e.shiftKey||e.code==='KeyY')}
    if(e.code==='KeyD'){e.preventDefault();if(!e.repeat)duplicate()}
  }else{
    
    if(e.code==='KeyR'&&!e.repeat)edit()?rotate():reset();
    if(['BracketLeft','BracketRight'].includes(e.code))rotate((e.shiftKey?1:15)*(e.code==='BracketLeft'?-1:1));
    if(e.code.startsWith('Arrow')&&edit()&&selection.size){e.preventDefault();nudge(e.code,e.shiftKey?.1:.01)}
    if(e.key==='Delete'||e.key==='Backspace')remove();
    if(e.key==='Escape'){panel();if(edit())select(null)}
    if(e.code==='KeyE'&&edit())library()
  }
});
const hints=$('#directions').innerHTML;
dc=circuitLab({$, $$, assistTolerance, afterRender:()=>pip?.refresh(), icon, pic, chooseExperiment, notify, panel, dialog, close, option, download, controls, guide, view, copy, membership, mark, additive:()=>additive});
apparatus=labCanvas({$,icon,view,notify,panel,snapshot,undoPoint,render,dialog,close,download,edit,
  readingTools:()=>readingTools(parts),convert:p=>placeTool(p,{x:p.x,z:p.z},p),
  active:()=>!special&&!electrical,additive:()=>additive,snap,bodies,
  clearBodies(){selected=null;selection.clear();tab=sub=0},
  restore,relayout(){layout(parts);view?.sync(parts,selected,settings);mark(selection);updateData()}
});
const guided=teachingLab({$,icon,pic,dialog,close,download,place:source=>{
  workspace(false);
  if(edit())placeTool(source);
  else{
    dialog('Add to the Mechanics canvas','<p>Reset the current motion trial to edit the canvas. This clears the trial graph and keeps your starting equipment.</p><button class="primary" id="placeAfterReset">Reset trial and add</button>');
    $('#placeAfterReset').onclick=()=>{close();reset();placeTool(source)}
  }
}});
const magnets=magnetLab({$,icon,dialog,close,download,circuit:()=>dc.design()});
function workspace(toDc){
  placement.cancel();explore.cancel();pip?.close();
  clearTimeout(timer);$('#toast').hidden=true;
  pause();guide();panel();preDrag=null;view?.setMode('select');
  if(special)bench.leave();
  special=typeof toDc==='string'?toDc:'';
  document.body.classList.toggle('labMode',!!special);

  if(toDc){view?.playTools(false);$('main').classList.remove('inspectingLab','onlyLabs')}
  $('main').hidden=!!special;$('#maglab').hidden=special!=='magnetism';$('#teaching').hidden=special!=='labs';
  $('#magnetism').setAttribute('aria-pressed',special==='magnetism');
  $('#moreLabs').setAttribute('aria-pressed',special==='labs');
  if(special){
    bench=special==='labs'?guided:magnets;
    if(electrical)dc.leave();
    document.body.classList.remove('dc');
    $('#mechanics').setAttribute('aria-pressed',false);
    $('#circuits').setAttribute('aria-pressed',false);
    apparatus.sync();bench.enter();pip?.move(special);return
  }
  electrical=toDc;additive=false;$('#multi').setAttribute('aria-pressed','false');$('#multi').classList.remove('alt');
  $('#diagram').title=toDc?'Circuit diagram':'Free-body diagram';
  $('#diagram').innerHTML=icon(toDc?'CircuitBoard':'Axis3D')+'<span>'+(toDc?'Diagram':'Free-body')+'</span>';
  document.body.classList.toggle('dc',toDc);
  $('#mechanics').setAttribute('aria-pressed',!toDc);
  $('#circuits').setAttribute('aria-pressed',toDc);
  $('#dcDock').hidden=$('#meters').hidden=!toDc;
  $('#transport').hidden=$('#sensor').hidden=toDc;
  $('#directions').innerHTML=toDc?'<span>'+icon('Cable')+'Drag to wire · click a wire to remove</span>':hints;
  $('#side').scrollTop=0;
  if(toDc){apparatus.sync();dc.enter();view?.home()}
  else {dc.leave();render();view?.home()}
  pip?.move(special)
}
$('#mechanics').onclick=()=>{if(special||electrical)workspace(false)};
$('#circuits').onclick=()=>{if(special||!electrical)workspace(true)};
$('#magnetism').onclick=()=>{if(special!=='magnetism')workspace('magnetism')};
$('#moreLabs').onclick=()=>{if(special!=='labs')workspace('labs');else guided.presets()};
$('#inquiry').onclick=$('#activities').onclick=()=>special?bench.help():!electrical&&edit()&&apparatus.current()?apparatus.help():!electrical&&edit()&&isTool(get(selected))?toolActivity(groupOf(parts,get(selected))):openActivity({
  electric:electrical,id:electrical?dc.design().lesson:lesson,icon,pic,dialog,close,
  guide:()=>$('#help').click(),choose:()=>$('#experiments').click()
});
function toolActivity(g){
  const p=get(selected)||g.parts.find(Boolean);
  const tip=instrumentTip({selected:p,canAimWater:canAim(p)});
  dialog(tip.title,'<p>'+tip.detail+'</p>'+
    '<p>Run records data even when an instrument is pinned. Release it to let gravity and collisions move it.</p>'+
    '<button id="rigAction" class="primary">Open live data</button>');
  $('#rigAction').onclick=()=>{close();$('#expandPlot').click()}
}
const existingHelp=$('#help').onclick;
$('#help').onclick=()=>special?bench.help():existingHelp();
// Pip reads the same live state used by Run, the inspector and the shelf.
// Only an explicit button or result activation edits the design.
function guideState(){
  const workspace=special||(electrical?'circuits':'mechanics');
  const main=workspace==='mechanics',dcMode=workspace==='circuits';
  const current=dcMode?dc.picked():main?get(selected):null;
  const rig=main&&edit()?groupOf(parts,current):null;
  const missing=rig?rig.kit.filter((t,i)=>!rig.parts[i]).map(t=>name(t.kind)):[];
  const question=rig?rig.lab.question:special?$(special==='labs'?'#teachTitle span':'#mgTitle span').textContent:$('#aim p').textContent;
  const problem=main&&edit()?runBlocker(parts,settings,title):
    dcMode&&dc.design().fault?{message:dc.design().status,hint:'Check for a path from one battery terminal to the other through a load. Look for wires that bypass the load.',action:'diagram'}:null;
  let blocked=problem;
  if(!problem&&main&&edit()&&!observables().length)blocked='Add an instrument or a movable object.';
  const placed=(dcMode?dc.design().parts:main?parts:[]).map(p=>({id:p.id,title:title(p),detail:'Find on canvas'}));
  return {workspace,mode:main?mode:'design',problem,blocked,selected:current,rigTitle:rig?.lab.title,
    canAimWater:main&&edit()&&canAim(current),missing,question,placed,builds:blueprints.list,placing:placement.ready()}
}
function requireBoard(fn){
  if(electrical||special)workspace(false);
  if(edit())return fn();
  dialog('Return to editing?','<p>Reset restores the starting layout and clears the current time graph. Export any readings you want to keep first.</p><button id="resumeBuilding" class="primary">Reset and continue</button>');
  $('#resumeBuilding').onclick=()=>{close();reset();fn()}
}
function pipAction({id,type}){
  if(type==='placed'){
    if(electrical)dc.pick(id);
    else select(id);
    view?.focus([id]);return
  }
  if(type==='blueprint')return requireBoard(()=>blueprints.insert(id));
  if(type==='tool'||type==='kit')return requireBoard(()=>askForPiece(type==='tool'?{kind:id}:{id}));
  if(type==='circuit'){
    if(special||!electrical)workspace(true);
    dc.add(id);return
  }
  const rig=!special&&!electrical&&edit()?groupOf(parts,get(selected)):null;
  switch(id){
    case 'aimWater':return requireBoard(()=>prepareBeam(get(selected)));
    case 'refraction':return requireBoard(()=>prepareBeam(get(selected),true));
    case 'diagnose':{
      const issue=guideState().problem;
      if(issue?.ids){
        placement.cancel();select(issue.ids[0]);view?.focus(issue.ids);notify(issue.hint)
      }
      break
    }
    case 'release':
      if(rig&&get(selected).locked){
        placement.cancel();tab=sub=0;inspector();$('#releaseTool').click();panel('inspect')
      }
      break;
    case 'finish':
      if(rig)placeTool({id:rig.id,station:rig.uid});
      break;
    case 'size':{
      if(special||!electrical&&!edit())return notify('Select a piece on an editable Mechanics or Circuits canvas.');
      const b=$$('#inspect .sections button').find(el=>el.textContent==='Size');
      if(b){placement.cancel();panel('inspect');b.click()}
      else notify('Select one piece to edit its size.');
      break
    }
    case 'splash':requireBoard(()=>prepareDrop(isVessel(get(selected))?get(selected):null));break;
    case 'blank':requireBoard(()=>loadMechanics(4));break;
    case 'tools':if(electrical&&!special)dc.library();else requireBoard(library);break;
    case 'blueprints':requireBoard(()=>blueprints.open());break;
    case 'repeat':requireBoard(()=>{placement.arm(true);library()});break;
    case 'explore':
      if(special||electrical)workspace(false);
      if(!explore.active())explore.toggle();
      break;
    case 'snap':case 'camera':case 'focus':case 'frame':case 'diagram':
      if(special)workspace(false);
      $('#'+({snap:'snapping',camera:'view',frame:'home'}[id]||id)).click();
      break;
    case 'graph':
      if(special)bench.graph();
      else if(electrical)$('#timeGraph')?.click();
      else if(observables().length)$('#expandPlot').click();
      else notify('Add a tool to graph its readings.');
      break;
    case 'setup':case 'shortcuts':case 'mechanics':case 'circuits':case 'magnetism':
      $('#'+id).click();break;
    case 'labs':$('#moreLabs').click();break;
    case 'guide':$('#help').click();break;
    case 'reset':if(!special&&!electrical&&!edit())$('#reset').click();break
  }
}
pip=createPip({$,icon,pic,groups,name,context:guideState,act:pipAction});
workspace(location.hash==='#labs'?'labs':location.hash==='#magnetism'?'magnetism':location.hash==='#circuits');

// Design files can travel independently of the browser's local library.
function saveText(content,type,filename){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const link=document.createElement('a');link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function currentDesign(){
  if(special==='labs')return JSON.stringify({format:'Fieldlab',version:1,workspace:'labs',investigation:bench.design()},null,2);
  if(special)return encodeField(bench.design());
  return encodeDesign(electrical?dc.design():edit()?snapshot():stored,electrical)
}
function fileControls(){
  const root=$('#contents');
  root.insertAdjacentHTML('beforeend','<section class="exchange"><div class="row"><button id="exportDesign" class="alt">'+icon('FileDown')+'Export JSON</button><button id="importDesign" class="alt">'+icon('FolderOpen')+'Import JSON / SVG</button></div><button class="small" id="useText">'+icon('ClipboardList')+'Copy or paste design</button><div id="jsonText" hidden><textarea spellcheck="false" aria-label="Design JSON"></textarea><div class="row"><button id="copyText" class="soft">Copy</button><button id="pasteText" class="primary">Open pasted design</button></div></div><p id="fileError" role="alert"></p></section>');
  $('#exportDesign').onclick=()=>saveText(currentDesign(),'application/json','Fieldlab-'+(special||(electrical?'circuits':'mechanics'))+'.json');
  $('#importDesign').onclick=()=>$('#openDesign').click();
  $('#useText').onclick=()=>{
    const textarea=$('#jsonText textarea');
    $('#jsonText').hidden=!$('#jsonText').hidden;
    if(!$('#jsonText').hidden){textarea.value=currentDesign();textarea.focus();textarea.select()}
  };
  $('#copyText').onclick=async()=>{
    const t=$('#jsonText textarea');t.focus();t.select();
    try{await navigator.clipboard.writeText(t.value);$('#copyText').textContent='Copied'}
    catch{$('#copyText').textContent='Use Ctrl/Cmd + C'}
  };
  $('#pasteText').onclick=()=>readFileText($('#jsonText textarea').value)
}
function readFileText(text){
  let target;
  try{target=decodeDesign(text)}catch{
    const message='Choose a valid Fieldlab design file up to 1 MB. Your design is unchanged.';
    if($('#fileError'))$('#fileError').textContent=message;else notify(message);
    return
  }
  close();panel();placement.cancel();explore.cancel();
  view?.setMode('select');if((special||electrical)!==target.electric)workspace(target.electric);
  if(special)bench.load(target.data);
  else if(electrical)dc.load(target.data);
  else{if(!edit())reset();undoPoint();restore(target.data);view?.home()}
  notify('Design imported. Undo to restore the previous setup.')
}
$('#openDesign').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  let text='';
  try{if(file.size<=1048576)text=await file.text()}catch{}
  readFileText(text)
};

$('#diagram').onclick=()=>{
  if(special)return bench.graph();
  const options=parts.filter(p=>moving(p)&&!p.mount);
  let body=options.find(p=>p.id===get(selected)?.mount||p.id===selected)||tracked()||options[0];
  if(!electrical&&!body)return notify('Add a moving body to draw its free-body diagram.');
  const switchPart=electrical&&dc.design().parts.find(p=>p.kind==='Switch');
  const controls=electrical?
    (switchPart?'<button id="diagramSwitch" class="alt"></button>':'<span>DC schematic</span>'):
    '<select id="diagramBody" aria-label="Diagram body">'+options.map(p=>'<option value="'+p.id+'" '+(body===p?'selected':'')+'>'+title(p)+'</option>').join('')+'</select><select id="projection" aria-label="Projection"><option value="XY">Front · XY</option><option value="ZY">Side · ZY</option><option value="XZ">Top · XZ</option></select>';
  dialog(electrical?'Circuit diagram':'Free-body diagram',
    '<div class="diagramTools">'+controls+'<button id="exportSvg" class="primary">'+icon('FileDown')+'Export SVG</button></div><div id="drawing"></div>','drawingDialog');
  let svg;
  function draw(){
    if(electrical){
      svg=schematic(dc.design());
      if(switchPart)$('#diagramSwitch').innerHTML=icon('Power')+(switchPart.closed?'Open switch':'Close switch')
    }else{
      body=get(+$('#diagramBody').value);
      svg=freeBody(parts,body,settings,$('#projection').value,edit())
    }
    $('#drawing').innerHTML=svg
  }
  if(switchPart)$('#diagramSwitch').onclick=()=>{dc.flip(switchPart);draw()};
  if(!electrical)$('#projection').onchange=$('#diagramBody').onchange=draw;
  draw();
  $('#exportSvg').onclick=()=>saveText(editableDiagram(svg,currentDesign()),'image/svg+xml;charset=utf-8','Fieldlab-'+(electrical?'circuit':'free-body-'+body.id)+'.svg')
};

enableInstall({$,icon,dialog,notify});
