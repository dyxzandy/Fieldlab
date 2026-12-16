import {Vec3,Sphere} from 'cannon-es';

// Dimensions in gate-local metres, before the object's uniform scale. Changing
// the clear span lengthens the bridge without stretching the optics sideways.
export function gateFrame({length:l,height:h,width:w}){
  const trim=Math.sqrt(Math.min(l/.055,h/.23,w/.26));
  const foot=.011*trim,post=.009*trim,top=.018*trim;
  return {trim,foot,post,top,axis:(w-foot)/2,
    beams:[.07,.22,.42,.62,.82].map(f=>h*f)}
}
export function gateBoxes(p){
  const {length,height,width}=p,{foot,post,top,axis}=gateFrame(p);
  const pieces=[{x:0,y:height-top/2,z:0,length,height:top,width}];
  for(const z of [-axis,axis]){
    pieces.push({x:0,y:foot/2,z,length,height:foot,width:foot},
      {x:0,y:(height-top+foot)/2,z,length:.65*length,height:height-top-foot,width:post})
  }
  return pieces
}

// Test a finite optical path against the same solids that resolve contact.
// Clip a line segment against each convex face in local shape coordinates.
function cuts(shape,a,v){
  if(shape instanceof Sphere){
    const fraction=Math.max(0,Math.min(1,-a.dot(v)/v.lengthSquared()));
    return a.addScaledVector(fraction,v).lengthSquared()<=shape.radius**2
  }
  const {vertices,faces,faceNormals}=shape.convexPolyhedronRepresentation||shape;
  let lo=0,hi=1;
  for(let i=0;i<faces.length;i++){
    const n=faceNormals[i],speed=n.dot(v);
    const gap=n.dot(vertices[faces[i][0]])-n.dot(a);
    if(Math.abs(speed)<1e-12){
      if(gap<0)return false
    }else if(speed>0)hi=Math.min(hi,gap/speed);
    else lo=Math.max(lo,gap/speed);
    if(lo>hi)return false
  }
  return true
}
function interrupted(g,b,f,y,z,x=0){
  const {p,q}=g,{beams,axis,post}=gateFrame(p);
  const half=(axis-post/2)*p.scale;
  const inverse=q.mult(f===1?b.quaternion:b.previousQuaternion.slerp(b.quaternion,f)).conjugate();
  const path=inverse.vmult(new Vec3(0,0,2*half));
  for(const beam of beams){
    const start=inverse.vmult(new Vec3(-x,beam*p.scale-y,-half-z));
    for(let i=0;i<b.shapes.length;i++){
      const toShape=b.shapeOrientations[i].conjugate();
      if(cuts(b.shapes[i],toShape.vmult(start.vsub(b.shapeOffsets[i])),toShape.vmult(path)))return true
    }
  }
  return false
}

// Use the interpolated centre crossing for consistent time-of-flight readings.
// Multiple interrupted beams in that crossing still produce one observation.
export function gateReading(g,b,t,h){
  const normal=g.normal??=g.q.conjugate().vmult(new Vec3(1,0,0));
  const origin=normal.dot(g.origin);
  const prev=normal.dot(b.previousPosition)-origin,now=normal.dot(b.position)-origin;
  // A rocking load can cross the plane many times without ever clearing
  // the light path. Re-arm only when the actual silhouette clears all
  // five beams. Track each body separately, including simultaneous passes.
  function stillBlocking(){
    if(Math.abs(now)>b.boundingRadius)return false;
    const {x,y,z}=g.q.vmult(b.position.vsub(g.origin));
    return interrupted(g,b,1,y,z,x)
  }
  if(g.obscured?.has(b)){
    if(!stillBlocking())g.obscured.delete(b);
    return
  }
  if(!(prev<0&&now>=0||prev>0&&now<=0))return;
  const f=prev/(prev-now),point=new Vec3(),p=g.p;
  b.previousPosition.lerp(b.position,f,point);
  const {y,z}=g.q.vmult(point.vsub(g.origin));
  if(!interrupted(g,b,f,y,z))return;
  const time=t+f*h;
  // Body iteration order need not match the crossing times in a substep.
  if(!p.gateCount||time>=p.gateTime){p.gateTime=time;p.gateSpeed=b.velocity.length()}
  p.gateCount++;
  if(stillBlocking())(g.obscured??=new WeakSet()).add(b)
}
