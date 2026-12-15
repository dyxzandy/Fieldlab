// The existing blue L marks are the targets. Project the same bracket
// vertices as the renderer, including the elevated Canvas2D circuit base.
import {Plane,Raycaster,Vector2,Vector3} from 'three';
import {sizeAxes,sizeLimits} from './catalog.js';

export function bracketShape(p,flatCircuit=false){
  if(flatCircuit)return {x:.144,z:.083,y:.019,rx:.025,rz:.024};
  const x=p.length/2+.012,z=p.width/2+.012;
  const y=['Mat','Ice','Sand'].includes(p.kind)?p.height+.002:.003;
  const arm=Math.min(.038,x*.6,z*.6);
  return {x,z,y,rx:arm,rz:arm}
}

function screen(point,camera,b){
  const v=point.clone().project(camera);
  return new Vector2(b.left+(1+v.x)*b.width/2,b.top+(1-v.y)*b.height/2)
}
function segmentDistance(point,start,end){
  const delta=end.clone().sub(start);
  const t=Math.max(0,Math.min(1,point.clone().sub(start).dot(delta)/(delta.lengthSq()||1)));
  return point.distanceTo(delta.multiplyScalar(t).add(start))
}
const deviceBase={length:.27,width:.15};
export function pickCorner(model,camera,bounds,x,y,touch=false,electric=false,flatCircuit=false){
  if(!model?.visible||!model.userData.marker?.visible||model.userData.link)return null;
  const p=model.userData.part;
  if(!p)return null;
  const shape=bracketShape(electric?deviceBase:p,flatCircuit);
  const world=(x,z)=>new Vector3(x,shape.y,z).applyMatrix4(model.matrixWorld);
  const project=v=>screen(v,camera,bounds);
  const center=project(world(0,0)),point=new Vector2(x,y);
  // On tiny objects, preserve a usable central region for moving the piece.
  const body=project(new Vector3(0,electric?.035:p.height*.5,0).applyMatrix4(model.matrixWorld));
  let best=null;
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const tip=world(sx*shape.x,sz*shape.z);
    const depth=tip.clone().project(camera).z;
    if(depth< -1||depth>1)continue;
    const corner=project(tip);
    const a=project(world(sx*(shape.x-shape.rx),sz*shape.z));
    const c=project(world(sx*shape.x,sz*(shape.z-shape.rz)));
    const distance=Math.min(segmentDistance(point,corner,a),segmentDistance(point,corner,c));
    const radius=Math.min(touch?19:9,Math.max(4,corner.distanceTo(center)*.48));
    if(distance>radius||distance>point.distanceTo(body)*.85)continue;
    const score=distance+corner.distanceTo(point)*.015;
    if(best&&score>=best.score)continue;
    const dx=corner.x-center.x,dy=corner.y-center.y;
    const cursor=['ew-resize','nwse-resize','ns-resize','nesw-resize'][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+4)%4];
    best={id:p.id,sx,sz,corner,tip,cursor,score,shape}
  }
  return best
}

// Each preview is calculated from the initial pointer and object. There is
// no jump from grabbing the middle of an arm or reversing at a size limit.
export function cornerDrag(model,camera,bounds,hit,x,y,electric=false,proportional=false){
  const p=model.userData.part,origin=model.position.clone(),q=model.quaternion.clone();
  const {sx,sz,tip,shape}=hit;
  const along=new Vector3(sx,0,0).applyQuaternion(q);
  const across=new Vector3(0,0,sz).applyQuaternion(q);
  const normal=new Vector3(0,1,0).applyQuaternion(q);
  const plane=new Plane().setFromNormalAndCoplanarPoint(normal,tip);
  const ray=new Raycaster();
  const onPlane=(cx,cy)=>{
    ray.setFromCamera(new Vector2((cx-bounds.left)*2/bounds.width-1,1-(cy-bounds.top)*2/bounds.height),camera);
    if(Math.abs(ray.ray.direction.dot(normal))<.12)return null;
    return ray.ray.intersectPlane(plane,new Vector3())
  };
  const start=onPlane(x,y);
  const diameter=!electric&&!sizeAxes(p).includes('width');
  const length=electric?.27*model.scale.x:p.length*p.scale;
  const width=electric?.15*model.scale.z:p.width*p.scale;
  const limit=(key,value)=>{
    const base=key==='length'?.27:.15;
    const [min,max]=electric?[.5*base,2.5*base]:sizeLimits(p,key).map(v=>v*p.scale);
    return Math.max(min,Math.min(max,value))
  };
  // Model padding scales with an electrical device. A mounted mass stays
  // centred on its host and grows on both sides instead of sliding off it.
  const fx=electric?.27/(shape.x+.135):p.mount?2:1;
  const fz=electric?.15/(shape.z+.075):p.mount?2:1;
  const step=camera.position.distanceTo(tip)*.0001;
  const axis=v=>screen(tip.clone().addScaledVector(v,step),camera,bounds)
    .sub(screen(tip,camera,bounds)).divideScalar(step);
  const u=axis(along),v=axis(across),diagonal=u.clone().add(v);
  const projected=(d,axis)=>d.dot(axis)/Math.max(1e-9,axis.lengthSq());
  if(proportional){
    // Project the movement along the visible diagonal and undo perspective
    // foreshortening. This also works with the table nearly edge-on.
    const diagonal=along.clone().multiplyScalar(length/fx).addScaledVector(across,width/fz);
    const forward=camera.getWorldDirection(new Vector3());
    const depth=tip.clone().sub(camera.position).dot(forward);
    let slope=camera.isPerspectiveCamera?diagonal.dot(forward)/depth:0;
    let direction=axis(diagonal).multiplyScalar(1+step*slope);
    const ux=u.clone().multiplyScalar(length/fx),vz=v.clone().multiplyScalar(width/fz);
    if(direction.length()<.2*Math.max(ux.length(),vz.length())){
      direction=ux.lengthSq()>vz.lengthSq()?ux:vz;slope=0
    }
    const ranges=electric?[p.scaleX??1,p.scaleY??1,p.scaleZ??1].map(v=>[.5/v,2.5/v]):
      sizeAxes(p).filter(k=>p.kind!=='Ramp'||k!=='height').map(k=>sizeLimits(p,k).map(bound=>bound/p[k]));
    const min=Math.max(...ranges.map(r=>r[0])),max=Math.min(...ranges.map(r=>r[1]));
    const height=electric?0:p.height*p.scale;
    return (cx,cy)=>{
      const k=projected(new Vector2(cx-x,cy-y),direction);
      const ratio=Math.max(min,Math.min(max,1+k/Math.max(.001,1-k*slope)));
      const pos=origin.clone();
      if(!p.mount)pos.addScaledVector(along,length*(ratio-1)/2).addScaledVector(across,width*(ratio-1)/2);
      return {length:length*ratio,width:width*ratio,height:height*ratio,proportional:true,
        x:pos.x,y:pos.y,z:electric?-pos.z:pos.z}
    }
  }
  return (cx,cy)=>{
    const point=start&&onPlane(cx,cy),drag=new Vector2(cx-x,cy-y);
    let a=0,b=0;
    if(diameter){
      // Follow the visible diagonal so a horizontal pull grows a ball
      // even when the table is nearly edge-on.
      a=b=projected(drag,diagonal)
    }else if(point){
      point.sub(start);a=point.dot(along);b=point.dot(across)
    }else if(u.lengthSq()>=v.lengthSq()){
      a=projected(drag,u)
    }else b=projected(drag,v);
    const nextL=limit('length',length+a*fx);
    const nextW=diameter?nextL:limit('width',width+b*fz);
    const pos=origin.clone();
    if(!p.mount)pos.addScaledVector(along,(nextL-length)/2).addScaledVector(across,(nextW-width)/2);
    return {length:nextL,width:nextW,x:pos.x,y:pos.y,z:electric?-pos.z:pos.z}
  }
}
