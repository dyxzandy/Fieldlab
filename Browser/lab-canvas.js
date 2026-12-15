import {defaults} from './investigations.js';
import {W,H,limit,labById,labTitle,newLabItem,cameraAxes,offset,labCorners,project,rotateXY,resizeLab,clamp} from './lab-objects.js';
import {drawLab,findPin,beginPin,pinLabel,labControls} from './lab-pins.js';
import {graphLab} from './investigations-ui.js';
import {transferOptions,updateLinks} from './lab-transfer.js';

const thumbnails=new Map();
const fmt=v=>Number.isFinite(v)?String(+v.toPrecision(5)):'—';
export function preview(lab){
  if(!thumbnails.has(lab.id)){
    const canvas=document.createElement('canvas');
    canvas.width=192;canvas.height=126;
    const c=canvas.getContext('2d');c.scale(192/W,126/H);
    lab.draw(c,W,H,defaults(lab),.32);
    thumbnails.set(lab.id,canvas.toDataURL())
  }
  return '<img class="art" alt="" draggable="false" src="'+thumbnails.get(lab.id)+'">'
}
export function labButton(lab){
  return '<button data-apparatus="'+lab.id+'" draggable="true" data-kind="'+lab.kit+'" title="Add '+lab.title+' · '+lab.kit+'">'+preview(lab)+lab.title+'</button>'
}
const transferType='application/x-fieldlab-apparatus';

export function labCanvas(api){
  const {$,icon,view,notify,panel,snapshot,undoPoint,render,dialog,close,edit,active}=api;
  const layer=document.createElement('div');
  layer.id='labLayer';$('#world').after(layer);
  const label=document.createElement('span');label.className='pinNote';layer.append(label);label.hidden=true;
  const nodes=new Map(),selected=new Set();
  let items=[],links=[],frame,drag,hover,settings,updateInfo;
  const current=()=>items.find(p=>p.uid===[...selected].at(-1));
  const group=()=>items.filter(p=>selected.has(p.uid));
  const axes=()=>cameraAxes(view.azimuth,view.elevation);
  const focus=()=>view.focus([...selected].map(uid=>-uid));
  function clear(){selected.clear();settings=updateInfo=null;hover=null;label.hidden=true}
  function restore(data){
    clear();items=structuredClone(data.labItems||[]);links=structuredClone(data.labLinks||[]);
    for(const id of data.labIds||[])if(items.some(p=>p.uid===id))selected.add(id);
    for(const {el} of nodes.values())el.remove();
    nodes.clear();drag=null
  }
  function deselect(){if(selected.size){clear();sync()}}
  function select(p,add=false){
    if(!edit())return;
    const remove=add&&selected.has(p.uid);
    if(!add)clear();
    if(remove)selected.delete(p.uid);
    else selected.add(p.uid);
    api.clearBodies();render();
    if(!add)$('#side').scrollTop=0
  }
  function add(source,drop){
    if(!edit())return notify('Reset the trial to add equipment.');
    if(items.length>=limit)return notify('This canvas holds up to '+limit+' lab setups.');
    const lab=labById(source.id);if(!lab)return;
    view.setMode('select');panel();undoPoint();
    const {right}=axes();
    let center=view.target.clone();
    if(drop){
      const r=view.canvas.getBoundingClientRect();
      const ppm=r.height/(2*view.distance*Math.tan(view.camera.fov*Math.PI/360));
      center=offset(center,axes(),(drop.clientX-r.left-r.width/2)/ppm,(drop.clientY-r.top-r.height/2)/ppm)
    }else if(items.length||view.models.size){
      const points=view.corners(null),edge=Math.max(...points.map(p=>p.clone().sub(center).dot(right)));
      center.addScaledVector(right,edge+.1+(source.width||.78)/2)
    }
    const p=newLabItem(source,items,center);items.push(p);
    select(p);
    if(drop){if((project(p,view)?.size||0)<110)focus()}
    else if(items.length>2||view.distance>12)focus();
    else view.fit(null);
    notify('Drag blue points to experiment. Drag the title to move. F zooms in.')
  }
  function bind(root,fromDialog=false){
    for(const b of root.querySelectorAll('[data-apparatus]')){
      const id=b.dataset.apparatus;
      b.onclick=()=>{if(fromDialog)close();add({id})};
      b.ondragstart=e=>{e.dataTransfer.setData(transferType,id);e.dataTransfer.effectAllowed='copy'}
    }
  }
  $('#scene').addEventListener('dragover',e=>{
    if(active()&&edit()&&e.dataTransfer.types.includes(transferType)){e.preventDefault();e.dataTransfer.dropEffect='copy'}
  });
  $('#scene').addEventListener('drop',e=>{
    if(!active()||!edit()||!e.dataTransfer.types.includes(transferType))return;
    e.preventDefault();add({id:e.dataTransfer.getData(transferType)},e)
  });
  function request(){if(!frame&&items.length&&active())frame=requestAnimationFrame(draw)}
  function sync(){
    for(const [id,n] of nodes)if(!items.some(p=>p.uid===id)){n.el.remove();nodes.delete(id)}
    layer.hidden=!active()||!items.length;
    if(layer.hidden){cancelAnimationFrame(frame);frame=0;return}
    layer.dataset.interactive=edit()&&view.mode==='select';
    layer.style.top=view.canvas.offsetTop+'px';
    layer.style.height=view.canvas.clientHeight+'px';
    for(const p of items){
      const n=nodes.get(p.uid)||create(p),s=project(p,view);
      n.s=s;
      n.el.hidden=!s||s.size<1||s.cx+s.size<0||s.cy+s.size<0||s.cx-s.size>layer.clientWidth||s.cy-s.size>layer.clientHeight;
      if(n.el.hidden)continue;
      const {cx,cy,size}=s,sel=edit()&&selected.has(p.uid);
      n.el.dataset.selected=sel;n.el.dataset.tiny=size<180;
      Object.assign(n.el.style,{width:size+'px',height:size*H/W+'px',left:cx+'px',top:cy+'px',
        transform:'translate(-50%,-50%) rotate('+p.angle+'deg)',zIndex:sel?2:1});
      const lab=labById(p.id),[name,value,unit]=lab.measure(p.values)[0];
      n.caption.textContent=labTitle(p);
      n.reading.textContent=fmt(value)+(Number.isFinite(value)?' '+unit:'');
      n.reading.title=name;n.dirty=true
    }
    request()
  }
  function draw(now){
    frame=0;
    if(!active()||!items.length)return;
    let again=false;
    for(const p of items){
      const n=nodes.get(p.uid);
      if(!n||n.el.hidden)continue;
      const lab=labById(p.id),animate=lab.animated&&!p.paused&&!$('dialog').open&&drag?.p!==p;
      if(animate){again=true;if(n.prev)n.t+=Math.max(0,Math.min(.07,(now-n.prev)/1000))}
      n.prev=animate?now:0;
      if(!animate&&!n.dirty)continue;
      n.dirty=false;
      const canvas=n.canvas,w=clamp(Math.round(n.s.size*Math.min(2,devicePixelRatio||1)),320,1600),h=Math.round(w*H/W);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const c=canvas.getContext('2d');
      c.setTransform(w/W,0,0,h/H,0,0);c.clearRect(0,0,W,H);c.beginPath();
      n.pins=drawLab(c,W,H,lab,p.values,n.t,edit()&&(selected.has(p.uid)||hover?.p===p),hover?.p===p?hover.pin?.key:'',clamp(W/n.s.size,.7,2.4))
    }
    if(again)request()
  }
  $('dialog').addEventListener('close',request);
  function point(e,n,p){
    const r=layer.getBoundingClientRect(),s=n.s;
    const pt=rotateXY(e.clientX-r.left-s.cx,e.clientY-r.top-s.cy,-p.angle);
    return {x:W/2+pt.x*W/s.size,y:H/2+pt.y*W/s.size}
  }
  function hint(n,p,pin,e){
    if(hover?.p!==p||hover?.pin?.key!==pin?.key){n.dirty=true;request()}
    hover={p,pin};label.hidden=!pin;
    if(!pin)return;
    const r=layer.getBoundingClientRect();
    label.textContent=drag?pinLabel(labById(p.id),p.values,pin):pin.hint;
    label.style.left=Math.max(6,Math.min(r.width-label.offsetWidth-6,e.clientX-r.left-label.offsetWidth/2))+'px';
    label.style.top=clamp(e.clientY-r.top-label.offsetHeight-20,5,r.height-label.offsetHeight-5)+'px'
  }
  function create(p){
    const el=document.createElement('div');el.className='labObject';
    el.innerHTML='<div class="labCaption">'+icon('GripVertical')+'<b></b><span></span></div><canvas></canvas>'+
      ['-1,-1','1,-1','1,1','-1,1'].map(c=>'<i data-corner="'+c+'"></i>').join('');
    const n={el,caption:el.querySelector('b'),reading:el.querySelector('span'),canvas:el.querySelector('canvas'),pins:[],t:0,dirty:true};
    layer.append(el);nodes.set(p.uid,n);
    el.setAttribute('role','group');el.setAttribute('aria-label',labTitle(p));
    const hit=e=>e.target===n.canvas&&n.s.size>=130?findPin(n.pins,point(e,n,p),Math.max(12,10*W/n.s.size)):null;
    el.onwheel=e=>{
      e.preventDefault();if(!drag)view.zoom(Math.exp(-e.deltaY*(e.deltaMode ? .031 : .0016)),e.clientX,e.clientY)
    };
    el.onpointerdown=e=>{
      if(e.button||!edit()||drag)return;
      e.preventDefault();
      const add=e.shiftKey||api.additive(),corner=e.target.dataset.corner;
      const pin=!add&&!corner&&hit(e);
      if(!selected.has(p.uid)||add||pin&&current()!==p)select(p,add);
      if(!selected.has(p.uid))return;
      const before=snapshot(),pt=point(e,n,p);
      drag={p,pointer:e.pointerId,before,corner,pin,axes:axes(),x:e.clientX,y:e.clientY,
        ppm:n.s.ppm,move:pin?beginPin(pin,pt,labById(p.id),p.values):null};
      el.setPointerCapture(e.pointerId);hint(n,p,pin,e);
      el.dataset.dragging='true';n.dirty=true;request()
    };
    el.onpointermove=e=>{
      if(!drag){
        const pin=hit(e);hint(n,p,pin,e);
        el.style.cursor=pin?'grab':'move';return
      }
      if(drag.pointer!==e.pointerId||drag.p!==p)return;
      const dx=(e.clientX-drag.x)/drag.ppm,dy=(e.clientY-drag.y)/drag.ppm;
      if(!drag.moved&&Math.hypot(dx,dy)*drag.ppm<2)return;
      drag.moved=true;
      if(drag.pin){
        const old={...p.values};
        drag.move(point(e,n,p));
        changed(p,Object.keys(old).filter(k=>old[k]!==p.values[k]));
        hint(n,p,drag.pin,e)
      }else{
        view.autoFit=false;
        const original=q=>drag.before.labItems.find(v=>v.uid===q.uid);
        if(drag.corner){
          const [sx,sy]=drag.corner.split(',').map(Number);
          Object.assign(p,resizeLab(original(p),drag.axes,sx,sy,dx,dy))
        }else for(const q of group()){
          const v=offset(original(q),drag.axes,dx,dy);
          Object.assign(q,{x:api.snap(v.x),y:api.snap(v.y),z:api.snap(v.z)})
        }
      }
      settings?.();updateInfo?.();sync()
    };
    function done(e){
      if(!drag||drag.p!==p||drag.pointer!==e.pointerId)return;
      const {before,moved}=drag;
      drag=null;el.dataset.dragging='false';hover=null;label.hidden=true;
      if(e.type==='pointercancel'){api.restore(before);return}
      if(moved)undoPoint(before);
      else if(n.s.size<180&&selected.has(p.uid))focus();
      n.dirty=true;request()
    }
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=done;
    el.onpointerleave=()=>{if(!drag){hover=null;label.hidden=true;n.dirty=true;request()}};
    el.ondblclick=()=>{if(selected.has(p.uid))focus()};
    return n
  }
  function change(fn){
    if(!edit())return;
    undoPoint();fn();api.relayout();render()
  }
  function rotate(deg){
    change(()=>{for(const p of group())p.angle=(p.angle+deg+540)%360-180})
  }
  function remove(){
    change(()=>{items=items.filter(p=>!selected.has(p.uid));clear()})
  }
  function duplicate(){
    const picked=group();
    if(items.length+picked.length>limit)return notify('This canvas holds up to '+limit+' lab setups.');
    change(()=>{
      clear();
      const dx=Math.max(...picked.map(p=>p.width))+.12;
      for(const p of picked){
        const q=newLabItem(p,items,offset(p,axes(),dx,0));items.push(q);selected.add(q.uid)
      }
    });
    view.fit(null)
  }
  // A direct edit to a driven property returns it to manual control.
  function detach(type,id,key){
    const old=links.length;
    links=links.filter(l=>l.type!==type||l.target!==id||(key&&key!==l.key));
    if(links.length!==old){
      notify('Reading link removed. Undo to restore it.');
      showLinks()
    }
  }
  function propagate(){
    if(!links.length||!edit())return;
    const next=updateLinks(links,items,api.bodies());
    if(next.length!==links.length)notify('A link was removed because its target or reading is unavailable.');
    links=next
  }
  function changed(p,keys){
    for(const k of keys)detach('lab',p.uid,k);
    if(links.length){
      propagate();
      if(links.some(l=>l.type==='body'))api.relayout();
      showLinks()
    }
  }
  function showLinks(){
    const root=$('#readingLinks');
    if(!root)return;
    const type=root.dataset.type,id=+root.dataset.id;
    root.replaceChildren();
    for(const l of links){
      if(!(type==='lab'&&id===l.source)&&!(type===l.type&&l.target===id))continue;
      const source=items.find(q=>q.uid===l.source);
      if(!source)continue;
      const opt=transferOptions(source,items,api.bodies()).find(o=>o.link.reading===l.reading&&o.link.type===l.type&&o.link.target===l.target&&o.link.key===l.key);
      if(!opt)continue;
      const button=document.createElement('button');
      button.title='Remove reading link';
      button.innerHTML=icon('Link2')+'<span>'+labTitle(source)+' · '+opt.from+'<br>→ '+opt.to+'</span>'+icon('X');
      button.onclick=()=>change(()=>{links=links.filter(a=>a!==l)});
      root.append(button)
    }
  }
  function linkPanel(box,type,id){
    if(!links.length)return;
    const root=document.createElement('div');root.id='readingLinks';root.dataset.type=type;root.dataset.id=id;
    box.append(root);showLinks()
  }
  function transfer(p){
    const choices=transferOptions(p,items,api.bodies());
    if(!choices.length)return dialog('Use a reading','<p>Add a body or a second instrument with a matching quantity and range. For example, copy the string tension from an Atwood machine to a cart’s applied force.</p>');
    const sources=[...new Set(choices.map(c=>c.from))];
    const select=(id,title)=>'<label>'+title+'<select id="'+id+'"></select></label>';
    dialog('Use a reading','<div class="labTransfer">'+select('transferFrom',labTitle(p))+select('transferTo','Set a property on')+
      '<p>Link updates the target as you change this setup. Editing the target by hand breaks the link. Values round to the nearest available step.</p><div class="row"><button id="transferApply" class="soft">Copy once</button><button id="transferLink" class="primary">Link</button></div></div>');
    const from=$('#transferFrom'),to=$('#transferTo');
    sources.forEach(s=>from.add(new Option(s,s)));
    let available;
    from.onchange=()=>{
      available=choices.filter(c=>c.from===from.value);
      to.replaceChildren(...available.map((o,i)=>new Option(o.to+'  →  '+o.value+' '+o.unit,i)))
    };
    from.onchange();
    function apply(linked){
      const o=available[+to.value],l=o.link;
      const next=links.filter(v=>v.type!==l.type||v.target!==l.target||v.key!==l.key);
      if(linked){
        next.push(l);
        if(next.length>100){close();notify('This table already has 100 reading links.');return}
        const trial=updateLinks(next,structuredClone(items),api.bodies().map(b=>({id:b.id,kind:b.kind})));
        if(trial.length!==next.length){
          close();notify('This would create a loop or invalidate another reading. Try Copy once.');return
        }
      }
      close();change(()=>{links=next;o.apply();propagate()});
      notify(o.to+(linked?' linked at ':' set to ')+o.value+' '+o.unit)
    }
    $('#transferApply').onclick=()=>apply(false);
    $('#transferLink').onclick=()=>apply(true)
  }
  function inspector(box){
    const p=current();
    if(!p||!edit())return false;
    const lab=labById(p.id),multi=selected.size>1;
    const button=(id,label,img,cls='soft')=>'<button class="'+cls+'" id="lab'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(img)+(id==='Delete'||id==='Reset'?'':label)+'</button>';
    box.innerHTML='<div class="row head"><h2>'+icon('FlaskConical')+(multi?selected.size+' selected':labTitle(p))+'</h2><button class="small" id="labFocus" title="Frame selection (F)">'+icon('ScanSearch')+'</button></div>'+
      '<div class="row controls">'+button('Copy','Copy','Copy')+button('Turn','Rotate','RotateCw')+button('Delete','Delete','Trash2','delete')+'</div>'+
      '<div class="labDetails"><details id="labPose"><summary>Position &amp; size</summary><div></div></details>'+
      '<div id="labInputs"></div><div class="row controls">'+
      (lab.animated?button('Play',p.paused?'Play':'Pause',p.paused?'Play':'Pause'):'')+button('Graph','Graph','ChartSpline','alt')+button('Reset','Reset settings','RotateCcw')+
      '</div><div id="labOutput"></div><button id="labUse" class="soft">'+icon('ArrowRight')+'Use a reading</button></div>';
    $('#labFocus').onclick=focus;$('#labCopy').onclick=duplicate;$('#labTurn').onclick=()=>rotate(90);$('#labDelete').onclick=remove;
    if(multi){$('.labDetails').hidden=true;settings=updateInfo=null;return true}
    $('#labUse').onclick=()=>transfer(p);
    $('#labReset').onclick=()=>change(()=>{detach('lab',p.uid);p.values=defaults(lab);propagate();nodes.get(p.uid).t=0});
    if(lab.animated)$('#labPlay').onclick=()=>change(()=>p.paused=!p.paused);
    $('#labGraph').onclick=()=>graphLab(api,lab,p.values);
    const refresh=labControls($('#labInputs'),lab,p.values,{begin:snapshot,update:key=>{changed(p,[key]);updateInfo();sync()},finish:undoPoint});
    const pose=$('#labPose div');
    const fields=[['x','X','m',-10000,10000],['y','Y','m',-10000,10000],['z','Z','m',-10000,10000],['width','Width','m',.12,6],['angle','Rotation','°',-180,180]];
    for(const [key,title,unit,min,max] of fields){
      const row=document.createElement('label');
      row.innerHTML=title+'<span><input type="number" min="'+min+'" max="'+max+'" step="'+(key==='angle'?1:.01)+'" aria-label="Apparatus '+title+'">'+unit+'</span>';
      pose.append(row);
      const input=row.querySelector('input');
      input.onchange=()=>{
        if(Number.isFinite(input.valueAsNumber)){
          undoPoint();p[key]=clamp(input.valueAsNumber,min,max);view.autoFit=false;sync();
          if(!project(p,view)||nodes.get(p.uid).el.hidden)focus()
        }
        settings()
      };
      input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
    }
    settings=()=>{
      refresh();
      pose.querySelectorAll('input').forEach((el,i)=>el.value=+p[fields[i][0]].toFixed(4))
    };
    updateInfo=()=>{
      $('#labOutput').innerHTML=lab.measure(p.values).map(([k,v,u])=>'<div class="mgMetric"><span>'+k+'</span><b>'+fmt(v)+(Number.isFinite(v)?' '+u:'')+'</b></div>').join('')
    };
    linkPanel(box,'lab',p.uid);settings();updateInfo();return true
  }
  const graph=p=>graphLab(api,labById(p.id),p.values);
  function help(){
    const lab=labById(current().id);
    dialog(lab.title,'<p><b>'+lab.question+'</b></p><p>'+lab.guide+'</p><p>Drag blue points to adjust the equipment. Drag the title to move the setup or a corner to resize it. Press F to focus and 0 to see the full table.</p><p>Use a reading to link a measurement to another instrument or body. An input you set by hand stops following its link.</p>')
  }
  const animated=()=>items.filter(p=>labById(p.id).animated);
  function transport(){
    if(!animated().length)return icon('ChartSpline')+'Graph';
    const playing=animated().some(p=>!p.paused);
    return icon(playing?'Pause':'Play')+(playing?'Pause':'Play')
  }
  function toggle(){
    const targets=animated();
    if(!targets.length){
      const p=current()||items[0];graphLab(api,labById(p.id),p.values);return
    }
    const pause=targets.some(p=>!p.paused);
    change(()=>{for(const p of targets)p.paused=pause})
  }
  function key(e){
    if(!edit()||!selected.size)return false;
    if(e.code==='KeyF')focus();
    else if(e.code==='KeyD'&&(e.ctrlKey||e.metaKey)){if(!e.repeat)duplicate()}
    else if(e.key==='Delete'||e.key==='Backspace')remove();
    else if(e.key==='Escape'){if(drag)api.restore(drag.before);else clear();panel();render()}
    else if(!e.ctrlKey&&!e.metaKey){
      if(e.code==='KeyR')rotate(90);
      else if(e.code==='KeyS'&&$('#labPose')){panel('inspect');$('#labPose').open=true}
      else if(e.code==='BracketRight'||e.code==='BracketLeft')rotate((e.code==='BracketRight'?1:-1)*(e.shiftKey?1:15));
      else if(e.key.startsWith('Arrow')){
        const step=e.shiftKey ? .1 : .01;
        change(()=>{for(const p of group()){
          const v=offset(p,axes(),step*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),step*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
          Object.assign(p,{x:v.x,y:v.y,z:v.z})
        }})
      }else return false
    }else return false;
    e.preventDefault();return true
  }
  return {add,bind,propagate,graph,help,transport,toggle,links:()=>links,detach,linkPanel,deselect,restore,sync,inspector,focus,key,current,select,
    items:()=>items,ids:()=>[...selected],corners:(az,el,set)=>labCorners(items,az,el,set)}
}
