import {Vector3} from 'three';

// A resize handle and its inspector slider share one edit transaction.
// Project the local axes through the current camera, including rotations.
export function projectAxes(model,camera,width,height,electric){
  const p=model.userData.part;
  const h=electric?(p.kind==='Lamp'?.15:p.kind==='Switch'&&!p.closed?.14:.09):p.height;
  const x=electric?.135:p.length/2,z=electric?.075:p.width/2;
  function screen(x,y,z){
    const v=new Vector3(x,y,z).applyMatrix4(model.matrixWorld).project(camera);
    return {x:(1+v.x)*width/2,y:(1-v.y)*height/2,z:v.z}
  }
  const base=screen(0,0,0),mid=screen(0,h*.5,0);
  const ramp=p.kind==='Ramp';
  return [[ramp?base:mid,screen(x,ramp?0:h*.5,0)],[mid,screen(0,h*.5,z)],
          [ramp?screen(-x,0,0):base,screen(ramp?-x:0,h,0)]]
    .map(([from,to])=>{
      const dx=to.x-from.x,dy=to.y-from.y,n=Math.hypot(dx,dy);
      if(n<.01||to.z>1||to.z< -1||!Number.isFinite(n))return null;
      const ux=dx/n,uy=dy/n,lead=Math.max(23,44-n);
      return {x:to.x+lead*ux,y:to.y+lead*uy,n,ux,uy,lead}
    })
}
export function handleValue(start,dx,dy){
  const {value,axis,min,max}=start;
  const amount=dx*axis.ux+dy*axis.uy;
  // Thin mats need finer control than the projection of their thickness.
  const v=value+amount*value/Math.max(30,axis.n);
  return Math.max(min,Math.min(max,v))
}

export function resizeHandles(view){
  const layer=document.createElement('div'),inspect=document.getElementById('inspect');
  layer.id='resizeHandles';layer.hidden=true;
  view.canvas.after(layer);
  let active=null;
  const dispatch=(el,type)=>el.dispatchEvent(new Event(type,{bubbles:true}));
  function move(el,value){
    el.value=String(value);
    dispatch(el,'input')
  }
  const grips=['X','Z','Y'].map(axis=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=axis;b.className='axisGrip';
    b.onpointerdown=e=>{
      if(active||!b.field||e.button!==0)return;
      e.preventDefault();
      const field=b.field;
      b.setPointerCapture(e.pointerId);
      active={b,field,id:e.pointerId,axis:b.axis,x:e.clientX,y:e.clientY,value:+field.value,
        min:+field.min,max:+field.max};
      b.classList.add('resizing')
    };
    b.onpointermove=e=>{
      if(!active||active.id!==e.pointerId||active.b!==b||!active.field.isConnected)return;
      const value=handleValue(active,e.clientX-active.x,e.clientY-active.y);
      move(active.field,Math.round(value*1000)/1000)
    };
    function finish(e){
      if(!active||active.id!==e.pointerId||active.b!==b)return;
      const {field}=active;
      active=null;b.classList.remove('resizing');
      if(field.isConnected)dispatch(field,'change');
      update()
    }
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=finish;
    b.onkeydown=e=>{
      const sign={ArrowLeft:-1,ArrowDown:-1,ArrowUp:1,ArrowRight:1}[e.key];
      if(!sign||!b.field)return;
      e.preventDefault();e.stopPropagation();
      const step=b.field.step==='any'?.1:1;
      move(b.field,+b.field.value+sign*step*(e.shiftKey?10:1));
      dispatch(b.field,'change')
    };
    b.onclick=e=>{if(e.detail===0)b.field?.focus({preventScroll:true})};
    layer.append(b);return b
  });
  function update(){
    const electric=!!view.electrical;
    const panel=inspect.querySelector(electric?'#circuitSize':'#shapeSize');
    const id=view.selectionIds?.size===1?view.selectionIds.values().next().value:null;
    const model=(view.electrical||view).models.get(id);
    const c=view.canvas,w=c.clientWidth,h=c.clientHeight;
    layer.hidden=!panel||!model||!panel.offsetWidth||view.mode!=='select'||h<155;
    if(layer.hidden)return;
    layer.style.top=c.offsetTop+'px';
    const axes=projectAxes(model,view.camera,w,h,electric);
    const keys=electric?['#s-scaleX','#s-scaleZ','#s-scaleY']:['#size-length','#size-width','#size-height'];
    const positions=[];
    for(let i=0;i<grips.length;i++){
      const b=grips[i],field=panel.querySelector(keys[i]),a=axes[i];
      b.hidden=!field||!a;
      if(b.hidden)continue;
      b.field=field;b.axis=a;
      const x=Math.max(16,Math.min(w-16,a.x)),y=Math.max(16,Math.min(h-16,a.y));
      if(Math.abs(x-a.x)>48||Math.abs(y-a.y)>48||positions.some(q=>Math.hypot(q.x-x,q.y-y)<32)){
        if(b!==active?.b)b.hidden=true;
        continue
      }
      positions.push({x,y});
      const name=field.getAttribute('aria-label');
      b.title='Drag to resize · '+name;
      b.setAttribute('aria-label','Resize '+name);
      b.style.left=x+'px';b.style.top=y+'px';
      b.style.setProperty('--rotation',Math.atan2(a.uy,a.ux)+'rad');
      b.style.setProperty('--stem',a.lead+'px');
      b.style.cursor=['ew-resize','nwse-resize','ns-resize','nesw-resize'][(Math.round(Math.atan2(a.uy,a.ux)*4/Math.PI)+4)%4]
    }
  }
  new MutationObserver(update).observe(inspect,{childList:true});
  new ResizeObserver(update).observe(inspect);
  return update
}
