// All rays carry a share of the source power. Three parallel guide rays
// represent a single lamp. Uncalibrated emitters provide detection only.
export function sensorIrradiance(rays,sensor){
  let received=0;
  for(const r of rays){
    if(r.hitId!==sensor.id||r.activeHit===false)continue;
    if(!Number.isFinite(r.irradiance))return null;
    received+=r.irradiance
  }
  return received
}
