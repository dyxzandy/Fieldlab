import {aimRayAtWater} from './ray-aim.js';
import {arrange} from './catalog.js';
import {isVessel,waterPreview,initialFill} from './water-drop.js';
import {clearPlacement} from './placement-assist.js';

export function potentialPair(parts,p){
  const filled=q=>isVessel(q)&&initialFill(q)>0;
  const ray=q=>q?.kind==='RayBox';
  function nearest(test){
    let found,min=Infinity;
    for(const q of parts)if(test(q)){
      const d=p?Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z):0;
      if(d<min){found=q;min=d}
    }
    return found
  }
  return {box:ray(p)?p:nearest(ray),vessel:isVessel(p)?filled(p)?p:null:nearest(filled)}
}

// Leave other pieces exactly where the user placed them. Test real colliders
// before moving the emitter. Recompute displacement without the old source.
export function planWaterPose(parts,box,vessel,settings,angle=35){
  const wet=waterPreview(parts.filter(p=>p!==box),settings);
  for(const azimuth of [0,180,90,270,45,225,135,315]){
    const patch=aimRayAtWater(box,vessel,wet,angle,azimuth);
    const trial=parts.map(p=>p===box?{...p,...patch}:{...p});
    arrange(trial);
    const {moved,blocked}=clearPlacement(trial,box.id);
    const source=trial.find(q=>q.id===box.id);
    if(!moved&&!blocked&&!source.overlap&&!source.buried)return patch
  }
  throw Error('Clear a little space above the water, or turn the ray box manually in Pose.')
}
