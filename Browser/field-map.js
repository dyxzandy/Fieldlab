import {BAR_WIDTH, WIRE_RADIUS, fieldLines,fieldAt} from './magnetism.js';
import {fieldLimit} from './field-design.js';

const tau=Math.PI*2, rad=Math.PI/180, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const limit=v=>clamp(v,-fieldLimit,fieldLimit);
const round=(c,x,y,r,color)=>{c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill()};
const line=(c,x,y,a,b)=>{c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()};
const shadow=c=>{c.shadowColor='#182e4e40';c.shadowBlur=6;c.shadowOffsetY=3};
const fmt=n=>Math.abs(n)<1e-9?'0':String(+n.toPrecision(4));
function mark(c,x,y,angle,length,color){
  const a=length*Math.cos(angle),b=length*Math.sin(angle);
  c.beginPath();c.moveTo(x-a-.42*b,y-b+.42*a);c.lineTo(x,y);
  c.lineTo(x-a+.42*b,y-b-.42*a);c.lineWidth=1.8;c.strokeStyle=color;c.stroke()
}
function strokeField(c,path,px,py){
  const color='#247c91';
  c.beginPath();let d=0,segments=[];
  for(let i=0;i<path.length;i++){
    const x=px(path[i].x),y=py(path[i].y);
    if(!i)c.moveTo(x,y);
    else{
      c.lineTo(x,y);
      const a=px(path[i-1].x),b=py(path[i-1].y),l=Math.hypot(x-a,y-b);
      if(l>0){d+=l;segments.push({x,y,a,b,l,d})}
    }
  }
  c.lineWidth=1.35;c.strokeStyle=color;c.stroke();
  if(d<36)return;
  const count=Math.ceil(d/260);
  let j=0;
  for(let i=0;i<count;i++){
    const t=(i+.5)*d/count;
    while(segments[j].d<t)j++;
    const {x,y,a,b,l,d:end}=segments[j],k=(end-t)/l;
    mark(c,x+(a-x)*k,y+(b-y)*k,Math.atan2(y-b,x-a),7,color)
  }
}

function bar(c,width,height,angle,active){
  c.rotate(-angle*rad);
  c.save();shadow(c);
  c.beginPath();c.roundRect(-width/2,-height/2,width,height,clamp(height/9,1,6));
  c.fillStyle='#243f5d';c.fill();c.restore();
  c.save();c.clip();
  for(const s of [-1,1]){
    const g=c.createLinearGradient(0,-height/2,0,height/2);
    const palette=s===1?['#ff8977','#eb5244','#d43b36','#b33231']:['#699bf6','#3275d6','#2864be','#1b4894'];
    [0,.14,.87,.9].forEach((k,i)=>g.addColorStop(k,palette[i]));
    c.fillStyle=g;c.fillRect(s<0?-width/2:0,-height/2,width/2+.3,height);
    const size=Math.min(.52*height,.24*width,25);
    if(size>=7){
      c.fillStyle='white';c.font='700 '+size+'px Inter, sans-serif';
      c.save();c.translate(width*.327*s,-height*.022);
      if(Math.cos(angle*rad)<0)c.rotate(Math.PI);
      c.fillText(s<0?'S':'N',0,0);c.restore()
    }
  }
  c.restore();
  if(active){
    const dx=width/2+6,dy=height/2+6,a=Math.min(11,width*.24,height*.45);
    for(const i of [-1,1])for(const j of [-1,1]){
      c.beginPath();c.moveTo((dx-a)*i,dy*j);c.lineTo(dx*i,dy*j);c.lineTo(dx*i,(dy-a)*j);
      c.strokeStyle='#225edf';c.lineWidth=2;c.stroke()
    }
  }
}
function wire(c,r,current,active){
  c.save();shadow(c);round(c,0,0,r,'#805225');c.restore();
  round(c,0,0,r*.92,'#f8bb66');round(c,0,0,r*.73,'#fff6dc');
  if(active){
    c.beginPath();c.arc(0,0,r+5,0,tau);c.lineWidth=2;c.strokeStyle='#225edf';c.stroke()
  }
  c.lineWidth=2.3;c.strokeStyle='#613b17';
  if(current>0)round(c,0,0,r*.24,c.strokeStyle);
  else if(current<0){
    const d=.34*r;line(c,-d,-d,d,d);line(c,-d,d,d,-d)
  }
  c.fillStyle='#493b31';c.font='600 12px Inter, sans-serif';c.fillText(fmt(current)+' A',0,r+18)
}
function compass(c,r,b){
  c.save();shadow(c);round(c,0,0,r,'#354454');c.restore();
  round(c,0,0,r-1.5,'#d4dbe0');round(c,0,0,r-4,'#ffffff');
  c.save();c.strokeStyle='#667588';c.lineWidth=1;
  for(let i=0;i<32;i++){
    line(c,0,r-5,0,r-(i%4===0?9:6));c.rotate(tau/32)
  }
  c.restore();
  if(b.magnitude>1e-9){
    c.rotate(-Math.atan2(b.y,b.x));
    for(const s of [1,-1]){
      c.fillStyle=s>0?'#e14038':'#435a76';
      c.beginPath();c.moveTo(0,5);c.lineTo(s*(r-5),0);c.lineTo(0,-5);c.fill()
    }
  }
  round(c,0,0,3.4,'#293749');round(c,0,0,1.6,'white')
}

// Keep the expensive field drawing in a separate layer when moving the probe.
export function fieldMap(canvas,api){
  const base=document.createElement('canvas'),c=canvas.getContext('2d');
  let w=0,h=0,dpr=1,scale=1,cx=0,cy=0,zoom=1,homeScale=1,pending=0,invalid=true,gesture=null;
  const px=x=>w/2+(x-cx)*scale,py=y=>h/2-(y-cy)*scale;
  const world=(x,y)=>({x:cx+(x-w/2)/scale,y:cy-(y-h/2)/scale});
  const bounds=()=>({left:cx-w/(2*scale),right:cx+w/(2*scale),bottom:cy-h/(2*scale),top:cy+h/(2*scale)});
  const r=()=>w<490?23:30;
  const wireRadius=()=>Math.max(13,scale*WIRE_RADIUS);
  const tools={lines:true,vectors:false,grid:true};
  function paint(){
    const ctx=base.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#f9fbfd';ctx.fillRect(0,0,w,h);
    ctx.lineJoin=ctx.lineCap='round';
    const {sources}=api.design(),extent=bounds();
    const len=[.005,.01,.02,.05,.1,.2,.5,1,2,5,10,20,50].find(l=>l*scale>=44)||50;
    if(tools.grid){
      ctx.lineWidth=1;
      for(const axis of ['x','y']){
        const x=axis==='x',lo=x?extent.left:extent.bottom,hi=x?extent.right:extent.top;
        for(let i=Math.ceil(lo/len);i<=hi/len;i++){
          const v=Math.round(x?px(i*len):py(i*len))+.5;
          ctx.strokeStyle=i?'#e2e9ef':'#bfceda';
          if(x)line(ctx,v,0,v,h);else line(ctx,0,v,w,v)
        }
      }
    }
    if(tools.lines&&sources.length){
      const lines=fieldLines(sources,extent,clamp(Math.min(w,h)/11,29,52)/scale);
      for(const path of lines)strokeField(ctx,path,px,py)
    }
    if(tools.vectors){
      const d=clamp(Math.min(w,h)/9,38,68);
      for(let x=w/2%d;x<w;x+=d)for(let y=h/2%d;y<h;y+=d){
        const p=world(x,y),b=fieldAt(sources,p.x,p.y);
        if(b.magnitude<1e-9)continue;
        const a=-Math.atan2(b.y,b.x),size=5+Math.min(10,2.7*Math.log1p(b.magnitude));
        const u=Math.cos(a)*size,v=Math.sin(a)*size;
        ctx.strokeStyle=tools.lines?'#52658f':'#247382';ctx.lineWidth=1.5;
        line(ctx,x-u,y-v,x+u,y+v);mark(ctx,x+u,y+v,a,5,ctx.strokeStyle)
      }
    }
    for(const s of sources){
      ctx.save();ctx.translate(px(s.x),py(s.y));ctx.textAlign='center';ctx.textBaseline='middle';
      if(s.kind==='magnet')bar(ctx,s.length*scale,BAR_WIDTH*scale,s.angle,s.id===api.selected());
      else wire(ctx,wireRadius(),s.strength,s.id===api.selected());
      ctx.restore()
    }
    api.scale(len,scale*len,zoom)
  }
  function draw(){
    pending=0;
    if(!canvas.clientWidth||!w||!h)return;
    if(invalid){paint();invalid=false}
    c.setTransform(1,0,0,1,0,0);c.drawImage(base,0,0);
    const {sources,probe}=api.design();
    c.save();c.setTransform(dpr,0,0,dpr,0,0);c.translate(px(probe.x),py(probe.y));
    compass(c,r(),fieldAt(sources,probe.x,probe.y));c.restore()
  }
  function update(redraw=true){
    invalid||=redraw;
    if(!pending)pending=requestAnimationFrame(draw)
  }
  function resize(fit=false){
    if(!canvas.clientWidth||!canvas.clientHeight)return;
    w=canvas.clientWidth;h=canvas.clientHeight;dpr=Math.min(window.devicePixelRatio||1,2);
    base.width=canvas.width=Math.round(w*dpr);base.height=canvas.height=Math.round(h*dpr);
    if(fit||homeScale===1){
      const {sources,probe}=api.design();
      let l=-.33,right=.33,bot=-.2,top=.2;
      for(const p of [...sources,probe]){
        const radius=p.kind==='magnet'?p.length/2+.018:.04;
        l=Math.min(l,p.x-radius);right=Math.max(right,p.x+radius);
        top=Math.max(top,p.y+radius);bot=Math.min(bot,p.y-radius)
      }
      cx=(l+right)/2;cy=(top+bot)/2;zoom=1;
      homeScale=Math.max(1,Math.min((w-60)/(right-l),(h-60)/(top-bot),1500))
    }else if(canvas.dataset.width){
      homeScale*=Math.min(w,h*1.65)/Math.max(1,+canvas.dataset.width)
    }
    canvas.dataset.width=Math.min(w,h*1.65);
    scale=homeScale*zoom;update()
  }
  function zoomAt(factor,x=w/2,y=h/2){
    const p=world(x,y);
    zoom=clamp(zoom*factor,.33,6);scale=homeScale*zoom;
    cx=limit(p.x-(x-w/2)/scale);cy=limit(p.y+(y-h/2)/scale);update()
  }
  function hit(x,y,touch){
    const {sources,probe}=api.design();
    if(Math.hypot(px(probe.x)-x,py(probe.y)-y)<=r()+4)return {probe:true};
    for(let j=sources.length-1;j>=0;j--){
      const s=sources[j],dx=x-px(s.x),dy=py(s.y)-y;
      if(s.kind==='wire'){
        if(Math.hypot(dx,dy)<=wireRadius()+8)return {s};
        continue
      }
      const a=s.angle*rad,u=dx*Math.cos(a)+dy*Math.sin(a),v=dy*Math.cos(a)-dx*Math.sin(a);
      const rx=s.length*scale/2,ry=BAR_WIDTH*scale/2;
      const dist=Math.hypot(Math.abs(u)-rx-6,Math.abs(v)-ry-6);
      if(api.selected()===s.id&&dist<(touch?15:8))return {s,side:Math.sign(u)||1};
      if(Math.abs(u)<rx+6&&Math.abs(v)<ry+6)return {s}
    }
    return {}
  }
  const point=e=>{const rect=canvas.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top]};
  const pointers=new Map();
  const pinch=()=>{
    const [[x,y],[a,b]]=[...pointers.values()];
    return {x:(x+a)/2,y:(y+b)/2,d:Math.max(2,Math.hypot(a-x,b-y))}
  };
  function cancel(){
    if(gesture?.before)api.finish(gesture.before,true);
    pointers.clear();gesture=null;canvas.style.cursor=''
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();canvas.setPointerCapture(e.pointerId);
    const [x,y]=point(e);pointers.set(e.pointerId,[x,y]);
    if(pointers.size>1){
      if(gesture?.before)api.finish(gesture.before,true);
      gesture={multi:pinch()};return
    }
    const target=hit(x,y,e.pointerType!=='mouse');
    if(target.s)api.select(target.s.id);
    const p=target.s||api.design().probe;
    gesture={...target,x,y,cx,cy,id:e.pointerId,start:{...p},before:api.snapshot()};
    canvas.style.cursor=target.side?'ew-resize':'grabbing'
  };
  canvas.onpointermove=e=>{
    const [x,y]=point(e),g=gesture;
    if(!g){
      const t=hit(x,y,false);canvas.style.cursor=t.side?'ew-resize':t.s||t.probe?'grab':'crosshair';return
    }
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,[x,y]);
    if(g.multi){
      if(pointers.size<2)return;
      const p=pinch();zoomAt(p.d/g.multi.d,p.x,p.y);g.multi=p;return
    }
    if(!g.moved&&Math.hypot(x-g.x,y-g.y)<3)return;
    g.moved=true;
    const dx=(x-g.x)/scale,dy=(g.y-y)/scale;
    if(g.side){
      const a=g.s.angle*rad;
      g.s.length=clamp(g.start.length+2*g.side*(dx*Math.cos(a)+dy*Math.sin(a)),.08,.5)
    }else if(g.s||g.probe){
      const p=g.s||api.design().probe;
      p.x=limit(g.start.x+dx);p.y=limit(g.start.y+dy)
    }else{cx=limit(g.cx-dx);cy=limit(g.cy-dy)}
    api.refresh(!g.probe)
  };
  canvas.onpointerup=e=>{
    const g=gesture;pointers.delete(e.pointerId);
    if(!g||g.multi&&pointers.size)return;
    gesture=null;canvas.style.cursor='';
    if(g.multi)return;
    if(!g.moved&&!g.s&&!g.probe){
      const p=world(g.x,g.y);api.design().probe={x:limit(p.x),y:limit(p.y)};api.refresh(false)
    }
    api.finish(g.before)
  };
  canvas.onpointercancel=cancel;
  canvas.onlostpointercapture=e=>{if(pointers.has(e.pointerId))cancel()};
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();zoomAt(Math.exp(-e.deltaY*.0015),...point(e))
  },{passive:false});
  new ResizeObserver(()=>resize()).observe(canvas);
  return {update,bounds,tools,zoomAt,cancel,fit:()=>resize(true),center:()=>({x:cx,y:cy})}
}
