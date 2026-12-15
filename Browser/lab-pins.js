// Each instrument draws in its own units. Preserve its affine frame, including
// nested translations, so dragging is accurate at every zoom and pixel ratio.
export function drawLab(c,w,h,lab,values,t,handles=true,hover='',scale=1){
  const pins=[],base=c.getTransform().inverse();
  c.save();
  lab.draw(c,w,h,values,t,p=>{
    const frame=base.multiply(c.getTransform());
    const {x,y}=frame.transformPoint({x:p.x,y:p.y});
    if(Number.isFinite(x+y))pins.push({...p,cx:x,cy:y,inverse:frame.inverse()})
  });
  c.restore();
  if(handles){
    c.save();c.setLineDash([]);c.globalAlpha=1;c.lineWidth=1.8;
    for(const p of pins){
      const hot=hover===p.key;
      c.beginPath();c.arc(p.cx,p.cy,(hot?6:4.5)*scale,0,2*Math.PI);
      c.strokeStyle='#fff';c.lineWidth=4*scale;c.stroke();
      c.strokeStyle='#2059c7';c.lineWidth=2*scale;c.stroke();
      c.fillStyle=hot?'#2059c7':'#fff';c.fill()
    }
    c.restore()
  }
  return pins
}
export function findPin(pins,pt,radius=14){
  let best=null,score=Infinity;
  for(const p of pins){
    const d=Math.hypot(p.cx-pt.x,p.cy-pt.y);
    const q=p.inverse.transformPoint(pt),x=Math.abs(q.x-p.x),y=Math.abs(q.y-p.y);
    const inside=p.w&&p.h?x<=p.w/2&&y<=p.h/2:Math.hypot(x,y)<=(p.r??20);
    if(d<score&&(d<=radius||inside)){best=p;score=d}
  }
  return best
}
export function changeSettings(lab,values,updates){
  for(const [key,,,min,max,step] of lab.controls){
    if(!Number.isFinite(updates?.[key]))continue;
    const snapped=min+Math.round((updates[key]-min)/step)*step;
    values[key]=+Math.min(max,Math.max(min,snapped)).toPrecision(12)
  }
}
export function beginPin(pin,pt,lab,values){
  const start={...values},a=pin.inverse.transformPoint(pt);
  return point=>{
    const {x,y}=pin.inverse.transformPoint(point);
    changeSettings(lab,values,pin.map({x,y,dx:x-a.x,dy:y-a.y,start}))
  }
}
export function pinLabel(lab,values,pin){
  const [key,name,unit]=lab.controls.find(([key])=>key===pin.key);
  return name+'  '+values[key]+(unit?' '+unit:'')
}
export function labControls(target,lab,values,{begin,update,finish}){
  target.replaceChildren();
  const displays=[];
  for(const [key,title,unit,min,max,step] of lab.controls){
    const row=document.createElement('div');
    row.className='mgControl';row.dataset.param=key;
    row.innerHTML='<label>'+title+'<span><input type="number" aria-label="Exact '+title+'">'+unit+'</span></label><input type="range" aria-label="'+title+'">';
    target.append(row);
    const [exact,range]=row.querySelectorAll('input');
    for(const el of [exact,range])Object.assign(el,{min,max,step,value:values[key]});
    function display(){
      exact.value=values[key];range.value=values[key];
      range.style.setProperty('--value',100*(values[key]-min)/(max-min)+'%')
    }
    display();displays.push(display);
    let before;
    range.oninput=()=>{
      before??=begin();values[key]=+range.value;display();update(key)
    };
    range.onchange=()=>{if(before)finish(before);before=null};
    exact.onchange=()=>{
      if(Number.isFinite(exact.valueAsNumber)){
        range.value=exact.value;range.oninput();range.onchange()
      }else display()
    };
    exact.onkeydown=e=>{if(e.key==='Enter')exact.blur()};
    exact.onfocus=()=>exact.select()
  }
  return ()=>displays.forEach(fn=>fn())
}
