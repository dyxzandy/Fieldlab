import {rippleLines,dipper} from './ripple-contact.js';
import {spatialLight,emitsLight} from './spatial-optics.js';
// Rays, tubes and cords are scene geometry, not handles. Both renderers
// depth-test the same meshes; picking remains on each independent instrument.
import {Group,Mesh,CylinderGeometry,MeshBasicMaterial,Vector3,Box3,PerspectiveCamera} from 'three';
import {drawMechanics} from './mechanics-draw.js';

const up=new Vector3(0,1,0);
const traced=new Set(['ripple','refraction','grating','interference','polarizers']);
export class ToolLines extends Group {
  constructor(){
    super();
    this.segmentGeometry=new CylinderGeometry(1,1,1,8);
    this.a=new Vector3();this.b=new Vector3();
    this.time=0;this.last=null;this.enabled=false;
    this.setGroups([])
  }
  setGroups(groups,parts,wet){
    this.rays=[];
    this.rigs=groups.filter(g=>g.rig?.lines&&(!parts||!traced.has(g.id)));
    // Reuse the same segment pool for freely placed light sources. Rays
    // change on motion or adjustment, not on the diagram animation clock.
    if(parts){
      if(parts.some(dipper))this.rigs.push({rig:{animated:true,lines:(_,__,t)=>rippleLines(parts,wet,t)}});
      const rays=this.rays=spatialLight(parts,groups,wet);
      if(rays.length||parts.some(emitsLight))this.rigs.push({rig:{lines:()=>rays}})
    }
    this.redraw();
    this.animated=this.visible&&this.rigs.some(g=>g.rig.animated);
    if(!this.animated)this.last=null
  }
  play(enabled,reset=false){
    if(this.enabled!==enabled||reset)this.last=null;
    this.enabled=enabled;
    if(reset){this.time=0;this.redraw()}
  }
  // During a trial, redraw even a stationary apparatus on a single step.
  // Only the design preview advances on the display's wall clock.
  sample(time){
    if(!this.animated||time==null||this.time===time)return false;
    this.time=time;this.redraw();return true
  }
  tick(now){
    if(!this.animated||!this.enabled)return false;
    if(this.last!=null)this.time+=Math.min(.075,Math.max(0,(now-this.last)/1000));
    this.last=now;
    this.redraw();
    return true
  }
  redraw(){
    // Reuse a high-water pool for variable-length animations. No per-frame
    // geometry allocation, no shadows from light rays, no changes to targets.
    let count=0;
    for(const {rig,parts,values} of this.rigs){
      for(const {a,b,radius=.002,color='#34516d'} of rig.lines(parts,values,this.time)||[]){
        this.a.fromArray(a);this.b.fromArray(b).sub(this.a);
        const length=this.b.length();
        if(!(length>1e-7&&radius>0&&Number.isFinite(length+radius)))continue;
        let segment=this.children[count++];
        if(!segment){
          segment=new Mesh(this.segmentGeometry,new MeshBasicMaterial());
          this.add(segment)
        }
        segment.visible=true;
        segment.material.color.set(color);
        segment.position.copy(this.a).addScaledVector(this.b,.5);
        segment.scale.set(radius,length,radius);
        segment.quaternion.setFromUnitVectors(up,this.b.multiplyScalar(1/length))
      }
    }
    for(let i=count;i<this.children.length;i++)this.children[i].visible=false;
    this.visible=count>0
  }
}

// Render shelf images from the same 3D models, without another WebGL context.
// Fit the default geometry in camera space, including long benches and rods.
let scratch;
export function thumbnail(model,groups){
  if(!scratch){
    const canvas=document.createElement('canvas');
    canvas.width=176;canvas.height=124;
    scratch={output:canvas,canvas:{clientWidth:88,clientHeight:62},ctx:canvas.getContext('2d'),
      camera:new PerspectiveCamera(18,88/62,.001,20),models:new Map(),toolLines:new ToolLines()}
  }
  const {ctx,camera,models}=scratch;
  const bounds=new Box3().setFromObject(model,true);
  const center=bounds.getCenter(new Vector3());
  const direction=new Vector3(.65,.53,1).normalize();
  camera.position.copy(center).add(direction);
  camera.lookAt(center);camera.updateMatrixWorld();
  const tan=Math.tan(camera.fov*Math.PI/360)*.89;
  let distance=.05;
  const pt=new Vector3();
  for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])
    for(const z of [bounds.min.z,bounds.max.z]){
      pt.set(x,y,z).applyMatrix4(camera.matrixWorldInverse);
      distance=Math.max(distance,1+pt.z+Math.max(Math.abs(pt.x)/camera.aspect,Math.abs(pt.y))/tan)
    }
  camera.position.copy(center).addScaledVector(direction,distance);
  camera.updateMatrixWorld();
  models.set(1,model);
  // Standalone moving parts include a galvanometer needle and induction coil.
  scratch.toolLines.setGroups(groups);
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,88,62);
  drawMechanics(ctx,scratch,p=>{
    const v=p.clone().project(camera);
    return {x:(v.x+1)*44,y:(1-v.y)*31,z:v.z}
  });
  models.clear();
  return scratch.output.toDataURL('image/png')
}
