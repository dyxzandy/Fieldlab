import {loadedMass} from './liquid-load.js';
import {kineticEnergy,rotational,translational} from './kinetic.js';
import {appliedVector} from './force-vectors.js';

// Samples use the lab frame. A force setting can follow a rotating body, so
// its components must be recorded on every frame, not copied at graph time.
export const sampleColumns=[
  'speed_m_per_s','distance_m','kinetic_energy_J','x_m','y_m','z_m',
  'vx_m_s','vy_m_s','vz_m_s','wx_rad_s','wy_rad_s','wz_rad_s',
  'ax_m_s2','ay_m_s2','az_m_s2','applied_Fx_N','applied_Fy_N','applied_Fz_N'
];
const interactionColumns=[
  'buoyancy_N','immersed_percent','displaced_mL',
  'water_Fx_N','water_Fy_N','water_Fz_N','field_Fx_N','field_Fy_N','field_Fz_N'
];

// Mass can change within one trial as liquid leaves or enters a vessel.
// The export keeps its existing mass_kg column ahead of the other readings.
const massIndex=sampleColumns.length+interactionColumns.length;
export const sampleLength=massIndex+1;
export const measuredMass=(row,fallback)=>row?.[massIndex]??fallback;
export function sampleBody(p,t,previous){
  const force=appliedVector(p);
  const prev=previous?.data[p.id], dt=t-previous?.t;
  // Keep the initial sample blank. A zero would falsely imply equilibrium.
  const acceleration=prev&&dt>0?
    [(p.vx-prev[6])/dt,(p.vy-prev[7])/dt,(p.vz-prev[8])/dt]:[null,null,null];
  return [p.velocity,p.distance,kineticEnergy(p),p.cx,p.cy,p.cz,
    p.vx,p.vy,p.vz,p.wx,p.wy,p.wz,...acceleration,force.x,force.y,force.z,
    p.buoyancy??0,(p.immersed??0)*100,(p.displaced??0)*1e6,
    p.waterForce?.x??0,p.waterForce?.y??0,p.waterForce?.z??0,
    p.fieldForce?.x??0,p.fieldForce?.y??0,p.fieldForce?.z??0,loadedMass(p)]
}

export const derivedColumns=['net_Fx_N','net_Fy_N','net_Fz_N','acceleration_m_s2','net_force_N','applied_force_N',...interactionColumns,
  'translational_energy_J','rotational_energy_J'];
export function sampleCsv(data,mass){
  mass=measuredMass(data,mass);
  const acceleration=data.slice(12,15);
  const net=acceleration.map(a=>a==null?null:a*mass);
  const length=v=>v.some(x=>x==null)?null:Math.hypot(...v);
  // Keep every existing CSV column in place for saved analysis sheets.
  return [...data.slice(0,18),...net,length(acceleration),length(net),length(data.slice(15,18)),...data.slice(18,massIndex),
    translational(data,mass),rotational(data,mass)]
    .map(n=>n==null?'':n.toFixed(6))
}
