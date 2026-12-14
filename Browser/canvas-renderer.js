// When the browser has no WebGL 2 context, keep the camera, raycasting,
// model positions, instrumentation and simulation shared with the 3D view.
import {Vector3} from 'three';
import {drawCircuit} from './circuit-draw.js';
import {drawMechanics} from './mechanics-draw.js';

export function scaleAtFocus(view){
  const span=2*view.distance*Math.tan(view.camera.fov*Math.PI/360);
  const ppm=view.canvas.clientHeight/span;
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  const target=92/ppm;
  const base=10**Math.floor(Math.log10(target));
  const meters=base*(target/base>=5?5:target/base>=2?2:1);
  const [factor,unit]=meters<.01?[1000,'mm']:meters<1?[100,'cm']:[1,'m'];
  return {ppm,pixels:meters*ppm,label:Number((meters*factor).toPrecision(5))+' '+unit}
}

function drawPlane(ctx,view,project,ppm){
  const w=view.canvas.clientWidth,h=view.canvas.clientHeight;
  const table=view.table.visible, style=view.floor.material.uniforms.gridStyle.value;
  const pos=new Vector3();
  const point=(x,z)=>project(pos.set(x,0,z));
  ctx.fillStyle=table?'#e5e9ec':'#f6f8fa';
  ctx.fillRect(0,0,w,h);
  if(!table&&style===2)return;
  const cx=view.target.x,cz=view.target.z,range=Math.hypot(w,h)/ppm;
  const base=10**Math.floor(Math.log10(24/ppm));
  const gap=[1,2,5,10].find(k=>k*base*ppm>=19)*base;
  // Clip distant lines to the front half-space before projection. This
  // also avoids inverted lines at near-horizontal camera angles.
  const front=p=>p.z<1&&p.z> -1;
  ctx.save();
  if(table){
    const corners=[point(-.8,-.43),point(.8,-.43),point(.8,.43),point(-.8,.43)];
    ctx.beginPath();
    for(const q of corners)ctx.lineTo(q.x,q.y);
    ctx.closePath();ctx.fillStyle='#fafbfc';ctx.fill();
    ctx.strokeStyle='#8396a8';ctx.lineWidth=3;ctx.stroke();ctx.clip()
  }
  const line=(x,z,dx,dz)=>{
    let prev=point(x,z);
    for(let j=1;j<=12;j++){
      const next=point(x+dx*j/12,z+dz*j/12);
      if(front(prev)&&front(next)){ctx.moveTo(prev.x,prev.y);ctx.lineTo(next.x,next.y)}
      prev=next
    }
  };
  const r=Math.min(170,Math.ceil(range/gap*1.55)), x0=Math.round(cx/gap), z0=Math.round(cz/gap);
  if(style===0){
    for(const major of [false,true]){
      ctx.beginPath();
      for(let i=-r;i<=r;i++){
        const x=x0+i,z=z0+i;
        if((x%5===0)===major)line(x*gap,cz-r*gap,0,2*r*gap);
        if((z%5===0)===major)line(cx-r*gap,z*gap,2*r*gap,0)
      }
      ctx.lineWidth=1;ctx.strokeStyle=major?'#6887a529':'#8198b018';ctx.stroke()
    }
  }else if(style===1){
    ctx.fillStyle='#6e89a356';
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      const q=point((x0+i)*gap,(z0+j)*gap);
      if(front(q)&&q.x>=0&&q.x<=w&&q.y>=0&&q.y<=h)ctx.fillRect(q.x-.8,q.y-.8,1.6,1.6)
    }
  }
  ctx.restore()
}

function drawGuides(ctx,project,guides) {
  if(!guides)return;
  const {x,y,z,alignedX,alignedZ}=guides;
  const start=project(new Vector3(x,0,z));
  ctx.save();ctx.lineWidth=1.25;ctx.setLineDash([6,4]);
  for(const [dx,dz,match] of [[0,.01,alignedX],[.01,0,alignedZ]]){
    const end=project(new Vector3(x+dx,0,z+dz));
    const length=Math.hypot(end.x-start.x,end.y-start.y);
    if(length<1e-5)continue;
    const ax=4000*(end.x-start.x)/length,ay=4000*(end.y-start.y)/length;
    ctx.strokeStyle=match?'#00826d':'#2565ef';ctx.beginPath();
    ctx.moveTo(start.x-ax,start.y-ay);ctx.lineTo(start.x+ax,start.y+ay);ctx.stroke()
  }
  if(y>.009){
    const end=project(new Vector3(x,y,z));
    ctx.strokeStyle='#c87b18';ctx.setLineDash([]);ctx.beginPath();
    ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);ctx.stroke()
  }
  ctx.restore()
}

export class CanvasRenderer {
  constructor(view) {
    this.view=view;
    this.ctx=view.canvas.getContext('2d',{alpha:false});
    if(!this.ctx)throw Error('Canvas unavailable');
    this.shadowMap={};this.extensions={has:()=>false};
    this.ratio=1
  }
  setPixelRatio(ratio){this.ratio=ratio}
  getPixelRatio(){return this.ratio}
  setSize(width,height){
    const c=this.view.canvas;
    c.width=Math.round(width*this.ratio);c.height=Math.round(height*this.ratio)
  }
  render(scene,camera) {
    const ctx=this.ctx,view=this.view;
    const size=scaleAtFocus(view);
    if(!size)return;
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    const tmp=new Vector3(),hw=view.canvas.clientWidth/2,hh=view.canvas.clientHeight/2;
    const project=point=>{
      tmp.copy(point).project(camera);
      return {x:(1+tmp.x)*hw,y:(1-tmp.y)*hh,z:tmp.z}
    };
    ctx.setTransform(this.ratio,0,0,this.ratio,0,0);
    ctx.save();drawPlane(ctx,view,project,size.ppm);ctx.restore();
    ctx.save();
    if(view.electrical)drawCircuit(ctx,view,project);
    else drawMechanics(ctx,view,project);
    ctx.restore();drawGuides(ctx,project,view.guideState)
  }
}
