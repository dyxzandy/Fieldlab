import {arrange,rotation,WORLD_LIMIT} from './catalog.js';
import {waterSpec} from './water.js';
import {waterPreview} from './water-drop.js';
import {clearPlacement} from './placement-assist.js';

// Plan one editable pose. The helper neither moves the receiving vessel
// nor sends liquid to it. A shelf or a lid in the way can still stop a pour.
export function pourPose(parts,source,target,settings){
  const a=waterSpec(source),b=target&&waterSpec(target);
  if(!a||!b||target===source)throw Error('Choose a different open vessel.');
  if(!source.locked)throw Error('Pin the pouring vessel to hold it in place.');
  if(!a.volume)throw Error('Fill the pouring vessel first.');
  if(rotation(target).vmult({x:0,y:1,z:0}).y<.9999)
    throw Error('Level the receiving vessel or use Pose to aim the stream by hand.');
  if(settings.gravity<=0||settings.gravityX||settings.gravityZ)
    throw Error('Use downward gravity for automatic pouring. Pose works with any gravity.');
  const y=target.y+b.rim+Math.max(.12,.6*a.rim)+a.halfX;
  if(y>20)throw Error('Lower the receiving vessel first.');
  const nearSide=Math.round(Math.atan2(target.z-source.z,source.x-target.x)*4/Math.PI)*45;
  for(const offset of [0,180,90,270,45,225,135,315]){
    const yaw=(nearSide+offset+360)%360;
    for(const tilt of [78,86,91]){
      const pose={x:0,z:0,y,lift:y,yaw,roll:0,pitch:tilt,tilt,quat:null,free:true};
      const stream=waterPreview([{...source,...pose}],settings).get(source.id).water.pours[0];
      if(!stream)continue;
      // Solve the free-flight trajectory to the middle of the open rim.
      const {position:p,velocity:v}=stream;
      const t=(v.y+Math.sqrt(v.y*v.y+2*settings.gravity*(p.y-target.y-b.rim)))/settings.gravity;
      pose.x=target.x-p.x-v.x*t;pose.z=target.z-p.z-v.z*t;
      if(!(Math.max(Math.abs(pose.x),Math.abs(pose.z))<=WORLD_LIMIT))continue;
      const trial=parts.map(q=>q===source?{...q,...pose}:{...q});
      arrange(trial);
      const {moved,blocked}=clearPlacement(trial,source.id);
      if(!moved&&!blocked)return pose
    }
  }
  throw Error('Make space above the opening or tilt the vessel by hand in Pose.')
}
