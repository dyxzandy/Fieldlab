import {appliedVector} from './force-vectors.js';

// Samples use the lab frame. A force setting can follow a rotating body, so
// its components must be recorded on every frame, not copied at graph time.
export const sampleColumns=[
  'speed_m_per_s','distance_m','kinetic_energy_J','x_m','y_m','z_m',
  'vx_m_s','vy_m_s','vz_m_s','wx_rad_s','wy_rad_s','wz_rad_s',
  'ax_m_s2','ay_m_s2','az_m_s2','applied_Fx_N','applied_Fy_N','applied_Fz_N'
];

export function sampleBody(p,t,previous){
  const force=appliedVector(p);
  const prev=previous?.data[p.id], dt=t-previous?.t;
  // Keep the initial sample blank. A zero would falsely imply equilibrium.
  const acceleration=prev&&dt>0?
    [(p.vx-prev[6])/dt,(p.vy-prev[7])/dt,(p.vz-prev[8])/dt]:[null,null,null];
  return [p.velocity,p.distance,.5*(p.mass+p.payload)*p.velocity**2,p.cx,p.cy,p.cz,
    p.vx,p.vy,p.vz,p.wx,p.wy,p.wz,...acceleration,force.x,force.y,force.z]
}

export const derivedColumns=['net_Fx_N','net_Fy_N','net_Fz_N','acceleration_m_s2','net_force_N','applied_force_N'];
export function sampleCsv(data,mass){
  const acceleration=data.slice(12,15);
  const net=acceleration.map(a=>a==null?null:a*mass);
  const length=v=>v.some(x=>x==null)?null:Math.hypot(...v);
  return [...data,...net,length(acceleration),length(net),length(data.slice(15,18))]
    .map(n=>n==null?'':n.toFixed(6))
}
