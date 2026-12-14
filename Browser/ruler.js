import {Plane,Vector3} from 'three';

// View coordinates use -Z for circuit depth. The circuit inspector and
// its serialized designs use +Z, so change the sign at the readout only.
export function displacement(a,b,circuit=false){
  const x=b.x-a.x,y=b.y-a.y,z=(b.z-a.z)*(circuit?-1:1);
  return {x,y,z,distance:Math.hypot(x,y,z)};
}

export function onRulerPlane(ray,{elevation,azimuth,target},reference,step=0){
  const horizontal=elevation>.2;
  const normal=horizontal?new Vector3(0,1,0):new Vector3(Math.sin(azimuth),0,Math.cos(azimuth));
  // Front and side views use a vertical plane through the other endpoint.
  // This lets a student measure directly up or across from a snapped body.
  const plane=new Plane(normal,horizontal?0:-normal.dot(reference||target));
  const hit=ray.intersectPlane(plane,new Vector3());
  if(!hit)return null;
  if(step>0){
    const snap=n=>Math.round(n/step)*step;
    if(horizontal){hit.x=snap(hit.x);hit.z=snap(hit.z)}
    else{
      const right=new Vector3(normal.z,0,-normal.x),u=right.dot(hit);
      hit.addScaledVector(right,snap(u)-u);
      hit.y=snap(hit.y);
    }
  }
  return hit;
}

const format=v=>(+v.toFixed(3)).toFixed(3);
const mark=(element,x,y)=>element.style.transform='translate('+x+'px,'+y+'px)';
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const tools=(id,label,path)=>'<button type="button" id="'+id+'" title="'+label+'" aria-label="'+label+'">'+
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="'+path+'"/></svg></button>';

export class Ruler {
  constructor(view){
    this.view=view;
    this.points=[];
    this.snap=true;
    this.dots=new Map();
    const root=this.root=document.createElement('div');
    root.id='ruler';root.hidden=true;
    root.innerHTML='<div id="rulerDots"></div>'+
      '<svg id="rulerLine" aria-hidden="true"><line/><line/></svg>'+
      '<div id="rulerA" class="rulerPoint" aria-hidden="true">A</div><div id="rulerB" class="rulerPoint" aria-hidden="true">B</div>'+
      '<div id="rulerPanel" class="float" role="group" aria-label="Ruler">'+
      '<div id="rulerReadout"><strong></strong><small></small></div>'+
      tools('rulerCenters','Snap to centers','M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4ZM4 9h5m6 0h5')+
      tools('rulerClear','Clear measurement','M3 11a9 9 0 1 1 3 7M3 4v7h7')+
      tools('rulerExit','Exit ruler (Esc)','m6 6 12 12M18 6 6 18')+
      '</div><span class="rulerVoice" role="status"></span>';
    view.canvas.after(root);
    const find=s=>root.querySelector(s);
    this.ends=[find('#rulerA'),find('#rulerB')];
    this.caption=find('strong');this.detail=find('small');
    this.voice=find('.rulerVoice');
    this.holder=find('#rulerDots');this.line=find('#rulerLine');
    this.clearButton=find('#rulerClear');
    this.clearButton.onclick=()=>this.clear();
    find('#rulerExit').onclick=()=>view.setMode('select');
    this.magnet=find('#rulerCenters');
    this.magnet.setAttribute('aria-pressed','true');
    this.magnet.onclick=()=>{
      this.snap=!this.snap;
      this.magnet.setAttribute('aria-pressed',this.snap);
      this.preview=null;this.render();
    };
  }
  enable(on){
    this.root.hidden=!on;
    this.view.canvas.parentElement.classList.toggle('measuring',on);
    this.clear();
  }
  clear(){
    this.points=[];this.preview=null;this.drag=null;
    this.voice.textContent='';
    this.render();
  }
  // Anchored points retain the object identity, never a stale numeric id
  // reused by another design. Free points are fixed in physical space.
  position(anchor){
    if(!anchor.part)return anchor.point;
    const data=this.view.electrical||this.view;
    const model=data.models.get(anchor.part.id);
    if(!model||model.userData.part!==anchor.part)return null;
    return this.view.electrical?model.position:model.userData.center;
  }
  screen(point){
    const v=point.clone().project(this.view.camera);
    if(!(v.z>=-1&&v.z<=1))return null;
    return {x:(1+v.x)*.5*this.width,y:(1-v.y)*.5*this.height};
  }
  nearest(x,y,touch){
    let best=touch?26:17,chosen=null;
    if(this.snap)for(const dot of this.dots.values()){
      if(dot.hidden)continue;
      const d=Math.hypot(x-dot.x,y-dot.y);
      if(d<=best){chosen=dot.anchor;best=d}
    }
    return chosen;
  }
  hit(x,y,touch,other){
    const b=this.view.canvas.getBoundingClientRect();
    const center=this.nearest(x-b.left,y-b.top,touch);
    if(center)return center;
    const grid=document.getElementById('grid');
    const step=grid?.getAttribute('aria-pressed')==='true'?(+grid.dataset.step||.01):0;
    const point=onRulerPlane(this.view.screenRay(x,y),this.view,other&&this.position(other),step);
    return point?{point}:null;
  }
  begin(x,y,touch){
    // Refresh after a keyboard edit, even if the canvas has not yet drawn.
    this.render();
    const b=this.view.canvas.getBoundingClientRect();
    let index=this.points.length===1?1:0,handle=false;
    if(this.points.length===2){
      let best=touch?25:14;
      this.points.forEach((a,i)=>{
        const p=this.screen(this.position(a));
        if(!p)return;
        const d=Math.hypot(x-b.left-p.x,y-b.top-p.y);
        if(d<=best){index=i;best=d;handle=true}
      });
    }
    this.drag={index,handle,touch};
    this.preview=handle?this.points.slice():this.points.slice(0,index);
    if(!handle){
      const a=this.hit(x,y,touch,this.preview[0]);
      if(a)this.preview.push(a);
    }
    this.render();
  }
  move(x,y){
    if(!this.drag)return;
    const {index,handle,touch}=this.drag;
    const i=handle?index:1;
    if(!this.preview.length)return;
    const point=this.hit(x,y,touch,this.preview[1-i]);
    if(point)this.preview[i]=point;
    this.render();
  }
  end(commit){
    if(!this.drag)return;
    if(commit)this.commit(this.preview);
    else{this.drag=null;this.preview=null;this.render()}
  }
  commit(anchors){
    this.points=anchors;this.drag=null;this.preview=null;
    this.render();
    this.voice.textContent=this.caption.textContent+' '+this.detail.textContent;
  }
  targets(){
    const data=this.view.electrical||this.view;
    for(const [id,dot] of this.dots){
      if(!data.models.has(id)){dot.remove();this.dots.delete(id)}
      else if(!this.snap)dot.hidden=true;
    }
    if(!this.snap)return;
    for(const [id,model] of data.models){
      let dot=this.dots.get(id);
      const anchor={part:model.userData.part};
      const s=model.visible&&!model.userData.link&&this.screen(this.position(anchor));
      if(!s||s.x<0||s.x>this.width||s.y<0||s.y>this.height){
        if(dot)dot.hidden=true;
        continue;
      }
      if(!dot){
        dot=document.createElement('button');dot.type='button';
        dot.dataset.rulerCenter=id;
        dot.onclick=()=>this.commit(this.points.length===1?[this.points[0],dot.anchor]:[dot.anchor]);
        this.holder.appendChild(dot);this.dots.set(id,dot);
      }
      if(dot.anchor?.part!==anchor.part)dot.setAttribute('aria-label','Measure at '+anchor.part.kind+' '+id+' center');
      if(dot.hidden)dot.hidden=false;
      dot.anchor=anchor;
      if(dot.x!==s.x||dot.y!==s.y){
        dot.x=s.x;dot.y=s.y;mark(dot,s.x,s.y);
      }
    }
  }
  render(){
    if(this.root.hidden)return;
    const view=this.view;
    this.width=view.canvas.clientWidth;this.height=view.canvas.clientHeight;
    const anchors=this.preview||this.points;
    const points=anchors.map(a=>this.position(a));
    if(points.some(a=>!a)){this.clear();return}
    this.targets();
    this.clearButton.disabled=!anchors.length;
    const screen=points.map(a=>this.screen(a));
    this.ends.forEach((end,i)=>{
      const p=screen[i];end.hidden=!p;
      if(p)mark(end,p.x,p.y);
    });
    const visible=screen[0]&&screen[1];
    this.line.style.display=visible?'':'none';
    if(visible)for(const path of this.line.children){
      path.setAttribute('x1',screen[0].x);path.setAttribute('y1',screen[0].y);
      path.setAttribute('x2',screen[1].x);path.setAttribute('y2',screen[1].y);
    }
    this.root.dataset.count=points.length;
    if(points.length===2){
      const d=displacement(points[0],points[1],!!view.electrical);
      text(this.caption,format(d.distance)+' m');
      text(this.detail,'ΔX '+format(d.x)+'   ΔY '+format(d.y)+'   ΔZ '+format(d.z)+' m');
    }else{
      text(this.caption,points.length?'Choose the end point':'Choose two points or drag');
      const plane=view.elevation>.2?'XZ floor':'Vertical plane';
      text(this.detail,plane+(this.snap?' · Snap to centers':' · Free points'));
    }
  }
}
