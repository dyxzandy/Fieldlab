import {sampleLength as baseLength} from './measurements.js';
// Measurements here describe the bodies on the canvas. No setup record or
// preset is needed. A sensor without a signal reads null, not a measured zero.
import {center,rotation} from './catalog.js';
import {isTool,toolByKind} from './tools.js';
import {sensorReading,waterTemperature} from './spatial-sensors.js';
import {sensorIrradiance} from './optical-signal.js';
import {waterSpec} from './water.js';
import {rippleReading} from './ripple-contact.js';

const columns=[
  ['incidence','Angle of incidence','°','incidence_deg'],
  ['refraction','Angle of refraction','°','refraction_deg'],
  ['reflectance','Reflected power','%','reflected_percent'],
  ['beamDistance','First optical hit','cm','first_hit_cm'],
  ['beamElevation','Beam elevation','°','beam_elevation_deg'],
  ['illuminated','Ray detected','0/1','ray_detected'],
  ['irradiance','Irradiance','W/m²','irradiance_W_m2'],
  ['focalLength','Focal length','cm','focal_length_cm'],
  ['wavelength','Wavelength','nm','wavelength_nm'],
  ['waterDepth','Water depth','cm','water_depth_cm'],
  ['waterVolume','Liquid volume','mL','water_volume_mL'],
  ['vesselDisplaced','Displaced in vessel','mL','vessel_displaced_mL'],
  ['spilled','Spilled','mL','spilled_mL'],
  ['received','Received','mL','received_mL'],
  ['liquidMass','Liquid mass','g','liquid_mass_g'],
  ['probeTemperature','Water temperature','°C','water_temperature_C'],
  ['probeKelvin','Temperature','K','temperature_K'],
  ['panLoad','Pan load','g','pan_load_g'],
  ['panForce','Pan force','N','pan_force_N'],
  ['springLoad','Spring force','N','spring_load_N'],
  ['electricForce','Electric force','µN','electric_force_uN'],
  ['pairForce','Nearest pair','µN','charge_pair_uN'],
  ['electricField','Electric field','N/C','electric_field_N_per_C'],
  ['electricPotential','Electric potential','V','electric_potential_V'],
  ['magneticForce','Magnetic force','N','magnetic_force_N'],
  ['magneticTorque','Magnetic torque','N·m','magnetic_torque_Nm'],
  ['pressure','Gas pressure','kPa','gas_pressure_kPa'],
  ['addedPressure','Added pressure','kPa','pressure_added_kPa'],
  ['area','Piston area','cm²','piston_area_cm2'],
  ['stroke','Input travel','cm','pump_travel_cm'],
  ['volume','Gas volume','mL','gas_volume_mL'],
  ['amount','Argon','mmol','argon_mmol'],
  ['capacity','Heat capacity','J/K','heat_capacity_J_K'],
  ['soundSpeed','Sound speed','m/s','sound_speed_m_s'],
  ['airLength','Air column','cm','air_column_cm'],
  ['harmonic','Harmonic','','harmonic'],
  ['stringMass','String mass','g','string_mass_g'],
  ['tension','String tension setting','N','tension_setting_N'],
  ['phase','Phase offset','°','phase_deg'],
  ['dipperGap','Dipper spacing','cm','dipper_spacing_cm'],
  ['pathA','Path A','cm','path_A_cm'],
  ['pathB','Path B','cm','path_B_cm'],
  ['rippleAmplitude','Relative amplitude','×','relative_amplitude'],
  ['rotationRate','Coil rotation','Hz','coil_rotation_Hz'],
  ['turns','Coil turns','','coil_turns'],
  ['resistance','Resistance','Ω','resistance_ohm'],
  ['peakCurrent','Peak current','mA','peak_current_mA'],
  ['rmsInput','Input RMS voltage','V','rms_input_V'],
  ['rmsOutput','Output RMS voltage','V','rms_output_V'],
  ['ratio','Turns ratio','','turns_ratio'],
  ['bias','Retarding voltage','V','retarding_voltage_V'],
  ['photoCurrent','Photocurrent','nA','photocurrent_nA'],
  ['photonEnergy','Photon energy','eV','photon_energy_eV'],
  ['threshold','Threshold wavelength','nm','threshold_nm'],
  ['inputLight','Incident light','W/m²','incident_light_W_m2'],
  ['inclination','Inclination','°','inclination_deg'],
  ['crossings','Crossings','count','gate_crossings'],
  ['gateSpeed','Gate speed','m/s','gate_speed_m_s'],
  ['gateTime','Last crossing','s','gate_time_s'],
  ['rotorEmf','Induced EMF','V','induced_emf_V'],
  ['transverseField','Transverse field','mT','coil_transverse_field_mT'],
  ['peakEmf','Peak EMF','V','peak_emf_V'],
  ['inducedCurrent','Induced current','mA','induced_current_mA']
];

// Only append channels the instrument can measure. Recording 256 bodies for
// 30 s at 60 Hz would otherwise allocate millions of unused data slots.
const vessel=['waterDepth','vesselDisplaced','waterVolume','spilled','received','liquidMass'];
const emitter=['wavelength','photonEnergy','beamDistance'];
const detector=['illuminated'];
const optic=['focalLength','illuminated'];
const magnetic=['magneticForce','magneticTorque'];
const profiles=new Map(Object.entries({
  RayBox:['incidence','refraction','reflectance','beamDistance','beamElevation'],
  OpticalBlock:['incidence','refraction','reflectance'],
  GlassLens:optic,CurvedMirror:optic,SlitSource:emitter,GratingSource:emitter,
  PolarLamp:['inputLight','beamDistance'],PhotonSource:['photonEnergy','wavelength'],
  SlitPlate:detector,SlitScreen:detector,GratingPlate:detector,AngleScreen:detector,
  PolarizerA:detector,PolarizerB:detector,PolarizerC:detector,PolarSensor:['irradiance','illuminated'],
  GraduatedBeaker:[...vessel,'probeTemperature'],RippleTank:[...vessel,'probeTemperature'],
  HotBeaker:[...vessel,'probeTemperature'],CoolBeaker:[...vessel,'probeTemperature'],
  ThermalProbe:['probeTemperature'],GasThermometer:['probeKelvin'],
  LabBalance:['panLoad','panForce'],SpringScale:['springLoad'],MixingCup:['capacity'],
  PumpCylinder:['area','addedPressure'],PumpPiston:['stroke','addedPressure'],
  LiftCylinder:['area','addedPressure'],HydraulicGauge:['addedPressure'],
  GasSyringe:['amount','pressure'],GasPlunger:['volume','pressure'],GasGauge:['pressure'],
  AirColumn:['soundSpeed'],TubePiston:['airLength'],TuningFork:['harmonic'],
  WaveDriver:['harmonic'],WaveString:['stringMass'],WaveTension:['tension','springLoad'],
  DipperA:['dipperGap'],DipperB:['phase','dipperGap'],RippleProbe:['rippleAmplitude','pathA','pathB'],
  RayProtractor:['inclination'],OpticalRule:['inclination'],MirrorRule:['inclination'],
  InductionRotor:['rotorEmf','peakEmf','transverseField','rotationRate','turns'],
  Galvanometer:['inducedCurrent','peakCurrent'],InductionLoad:['resistance'],
  PrimaryWinding:['turns','ratio'],SecondaryWinding:['turns','ratio'],TransformerCore:['ratio'],
  AcSupply:['rmsInput'],AcMeter:['rmsOutput'],TransformerLoad:['resistance'],
  VacuumPhotocell:['threshold'],RetardingSupply:['bias'],Nanoammeter:['photoCurrent'],
  ChargeA:['electricForce'],ChargeB:['electricForce'],
  LeftMagnet:magnetic,RightMagnet:magnetic,
  ElectricProbe:['electricField','electricPotential'],CoulombGauge:['pairForce'],
  Gate:['crossings','gateSpeed','gateTime']
}));


const position=['y','x','z'];
const immersion=['immersed','buoyancy','displaced'];
export function instrumentIds(p){
  if(p?.kind==='ImmersionBlock')return immersion;
  return profiles.get(p?.kind)??(isTool(p)?position:[])
}

export const instrumentColumns=columns.map(c=>c[3]);
export const instrumentMetrics=columns.map(([id,label,unit])=>({
  id,label,unit,
  read(row,body){
    const i=profiles.get(body?.kind)?.indexOf(id)??-1;
    return i<0?null:row[baseLength+i]??null
  }
}));
const lookup=new Map(instrumentMetrics.map(m=>[m.id,m]));
const numeric=v=>Number.isFinite(v)?v:null;
const csvIndex=new Map(instrumentMetrics.map(({id},i)=>[id,i]));
export function instrumentCsv(row,body){
  const ids=profiles.get(body.kind);
  const cells=Array(instrumentColumns.length).fill('');
  if(ids)for(let i=0;i<ids.length;i++){
    const value=row[baseLength+i];
    if(Number.isFinite(value))cells[csvIndex.get(ids[i])]=value.toFixed(6)
  }
  return cells
}

function opticalReadings(p,rays){
  let boundary,first;
  for(const ray of rays){
    if(ray.branch||ray.sourceId!==p.id)continue;
    first??=ray;
    boundary??=ray.refraction
  }
  let distance=null,elevation=null;
  if(first){
    const [x,y,z]=first.b.map((coord,i)=>coord-first.a[i]);
    if(first.hitId!=null)distance=100*Math.hypot(x,y,z);
    elevation=Math.atan2(y,Math.hypot(x,z))*180/Math.PI
  }
  if(p.kind==='PolarLamp')return [p.params.input,distance];
  if(p.kind!=='RayBox')return [p.params.wavelength,photonEnergy(p),distance];
  return [...angles(boundary),distance,elevation]
}
function angles(contact){
  return [contact?.incident,contact?.transmitted,Number.isFinite(contact?.power)?100*contact.power:null]
}

// Read the actual spring link between the two anchors. For several
// connections the scale reports the magnitude of their resultant force.
function springLoad(parts,p){
  const origin=center(p);
  let fx=0,fy=0,fz=0,connected=false;
  for(const s of parts){
    if(s.kind!=='Spring'||s.a!==p.id&&s.b!==p.id)continue;
    const q=parts.find(b=>b.id===(s.a===p.id?s.b:s.a));
    if(!q)continue;
    connected=true;
    const n=center(q).vsub(origin),length=n.normalize();
    if(length<1e-8)continue;
    const rate=n.x*(q.vx-p.vx)+n.y*(q.vy-p.vy)+n.z*(q.vz-p.vz);
    const force=s.stiffness*(length-s.length)+s.damping*rate;
    fx+=n.x*force;fy+=n.y*force;fz+=n.z*force
  }
  return connected?Math.hypot(fx,fy,fz):null
}

const photonEnergy=p=>1239.841984/p.params.wavelength;

// Use only inputs on physically connected pieces. A pump and piston, for
// instance, have a pressure even without the return cylinder or output piston.
// Never read the parameter defaults of a missing piece from toolGroups().
function connected(parts,p,required,index){
  const params={};
  for(const kind of required){
    const tool=parts.find(q=>q.station===p.station&&q.kind===kind);
    if(!tool)return null;
    Object.assign(params,tool.params)
  }
  return toolByKind(p.kind).lab.measure(params)[index][1]
}
const pump=['PumpCylinder','PumpPiston'];
const syringe=['GasSyringe','GasPlunger','GasThermometer'];
const transformer=['TransformerCore','PrimaryWinding','SecondaryWinding'];

const illuminated=(rays,p)=>Number(rays.some(r=>r.hitId===p.id&&r.activeHit!==false));
function values(parts,p,rays,wet){
  switch(p.kind){
    case 'RayBox':case 'SlitSource':case 'GratingSource':case 'PolarLamp':
      return opticalReadings(p,rays);
    case 'OpticalBlock':
      return angles(rays.find(r=>!r.branch&&r.refraction?.id===p.id&&r.refraction.surface==='media')?.refraction);
    case 'PolarSensor':return [sensorIrradiance(rays,p),illuminated(rays,p)];
    case 'PhotonSource':return [photonEnergy(p),p.params.wavelength];
    case 'VacuumPhotocell':return [1239.841984/p.params.work];
    case 'RayProtractor':case 'OpticalRule':case 'MirrorRule':{
      const axis=rotation(p).vmult({x:0,y:1,z:0});
      return [Math.atan2(Math.hypot(axis.x,axis.z),axis.y)*180/Math.PI]
    }
    case 'GlassLens':case 'CurvedMirror':{
      const power=p.kind==='GlassLens'?p.params.power:2*p.params.curvature;
      return [power?100/power:null,illuminated(rays,p)]
    }
    case 'GraduatedBeaker':case 'HotBeaker':case 'CoolBeaker':case 'RippleTank':{
      const w=p.water??wet?.get(p.id)?.water??waterSpec(p);
      return [Math.max(0,w.level-w.bottom)*100,w.displaced*1e6,w.volume*1e6,w.spilled*1e6,
        w.received*1e6,w.volume*w.density*1000,waterTemperature(p,w)]
    }
    case 'GasThermometer':{
      const water=sensorReading(parts,p,wet);
      if(water)return [water.value];
      const attached=parts.some(q=>q.station===p.station&&q.kind==='GasSyringe');
      return [attached?p.params.temperature:null]
    }
    case 'LabBalance':{
      const reading=sensorReading(parts,p,wet);
      return [reading.value,reading.force]
    }
    case 'ThermalProbe':case 'CoulombGauge':
      return [sensorReading(parts,p,wet)?.value];
    case 'SpringScale':return [springLoad(parts,p)];
    case 'MixingCup':return [p.params.capacity];
    case 'PumpCylinder':return [p.params.inputArea,connected(parts,p,pump,1)];
    case 'PumpPiston':return [p.params.stroke,connected(parts,p,pump,1)];
    case 'LiftCylinder':return [p.params.outputArea,connected(parts,p,pump,1)];
    case 'HydraulicGauge':return [connected(parts,p,pump,1)];
    case 'GasSyringe':return [p.params.amount,connected(parts,p,syringe,0)];
    case 'GasPlunger':return [p.params.volume,connected(parts,p,syringe,0)];
    case 'GasGauge':return [connected(parts,p,syringe,0)];
    case 'DipperA':case 'DipperB':case 'RippleProbe':return rippleReading(parts,p,wet);
    case 'AirColumn':return [331.3*Math.sqrt((273.15+p.params.temp)/273.15)];
    case 'TubePiston':return [p.params.length];
    case 'TuningFork':return [2*p.params.mode-1];
    case 'WaveDriver':return [p.params.mode];
    case 'WaveString':return [p.params.length*p.params.density];
    case 'WaveTension':return [p.params.tension,springLoad(parts,p)];
    case 'InductionRotor':{
      const signal=p.coilSignal;
      return [signal?.emf(),signal?.peak,signal?.transverse,p.params.rate,p.params.turns]
    }
    case 'Galvanometer':{
      // Only wires require a common bench. Each nearby magnet contributes
      // to the field even if it belongs to a different experiment.
      const signal=parts.find(q=>q.station===p.station&&q.kind==='InductionRotor')?.coilSignal;
      const load=parts.find(q=>q.station===p.station&&q.kind==='InductionLoad');
      if(!signal||!load)return [];
      const gain=1000/load.params.resistance,volts=signal.emf();
      return [volts==null?null:volts*gain,signal.peak*gain]
    }
    case 'InductionLoad':return [p.params.resistance];
    case 'PrimaryWinding':return [p.params.primary,connected(parts,p,transformer,0)];
    case 'SecondaryWinding':return [p.params.secondary,connected(parts,p,transformer,0)];
    case 'TransformerCore':return [connected(parts,p,transformer,0)];
    case 'AcSupply':return [p.params.voltage];
    case 'AcMeter':return [connected(parts,p,[...transformer,'AcSupply'],1)];
    case 'TransformerLoad':return [p.params.load];
    case 'RetardingSupply':return [p.params.bias];
    case 'Nanoammeter':return [connected(parts,p,['PhotonSource','VacuumPhotocell','RetardingSupply'],4)];
    case 'LeftMagnet':case 'RightMagnet':
      return [p.fieldForce?.length(),p.fieldTorque?.length()];
    case 'ChargeA':case 'ChargeB':return [p.fieldForce?.length()*1e6];
    case 'ElectricProbe':return [p.electricField?.length(),p.electricPotential];
    case 'Gate':return [p.gateCount,p.gateCount?p.gateSpeed:null,p.gateCount?p.gateTime:null];
    default:return [illuminated(rays,p)]
  }
}

export function appendInstrument(row,parts,p,rays=[],wet){
  const ids=profiles.get(p.kind);
  if(!ids)return row;
  const readings=values(parts,p,rays,wet);
  for(let i=0;i<ids.length;i++)row.push(numeric(readings[i]));
  return row
}

export function instrumentReadings(parts,p,rays=[],wet){
  const ids=instrumentIds(p);
  if(ids===immersion){
    const q=wet?.get(p.id)??p;
    return [
      {id:'immersed',label:'Immersed volume',unit:'%',value:(q.immersed??0)*100},
      {id:'buoyancy',label:'Buoyant force',unit:'N',value:q.buoyancy??0},
      {id:'displaced',label:'Displaced water',unit:'mL',value:(q.displaced??0)*1e6}
    ]
  }
  if(ids===position){
    const c=center(p);
    return ids.map(id=>({id,label:'Position '+id.toUpperCase(),unit:'m',value:c[id]}))
  }
  if(!ids.length)return [];
  const readings=values(parts,p,rays,wet);
  return ids.map((id,i)=>{
    const {label,unit}=lookup.get(id);
    return {id,label,unit,value:numeric(readings[i])}
  })
}
