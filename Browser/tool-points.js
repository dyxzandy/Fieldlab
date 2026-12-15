import {Euler,Quaternion,Vector3} from 'three';

// Map local attachment points with the same bottom pivot, shape stretch and
// rigid transform used by the model. No scene or camera is needed for a rig.
export function toolPoints(kits){
  const sizes=new Map(Object.values(kits).flat().map(d=>[d.kind,d.size]));
  const radians=Math.PI/180,euler=new Euler();
  function frame(p){
    const [l,w,h]=sizes.get(p.kind)||[p.length||1,p.width||1,p.height||1];
    const scale=new Vector3((p.length??l)/l,(p.height??h)/h,(p.width??w)/w).multiplyScalar(p.scale??1);
    const q=new Quaternion();
    if(p.quat)q.fromArray(p.quat);
    else q.setFromEuler(euler.set((p.roll||0)*radians,(p.yaw||0)*radians,(p.pitch??p.tilt??0)*radians,'YZX'));
    const base=new Vector3(p.x,p.y??p.lift??0,p.z);
    return {
      scale,
      world:(x=0,y=0,z=0)=>new Vector3(x,y,z).multiply(scale).applyQuaternion(q).add(base).toArray(),
      local:point=>new Vector3(...point).sub(base).applyQuaternion(q.clone().invert()).divide(scale)
    }
  }
  return {frame,point:(p,x,y,z)=>frame(p).world(x,y,z)}
}
