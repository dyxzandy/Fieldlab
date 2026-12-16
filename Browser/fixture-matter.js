// Compound solids in the same unscaled, base-relative metres as tools-matter.
// The open bores and beaker interiors must admit objects, including plungers.
import {tubeWall} from './fixtures.js';

export function horizontalTube(x,y,z,radius,length,thickness=.004,segments=16){
  const center=radius-thickness/2,face=2*radius*Math.tan(Math.PI/segments);
  return Array.from({length:segments},(_,i)=>{
    const roll=2*Math.PI*i/segments;
    return [x,y+center*Math.cos(roll),z+center*Math.sin(roll),
      length,thickness,face,'box',0,roll]
  })
}

function beaker(radius,height){
  return [[0,.003,0,2*radius,.006,2*radius,'y'],
    ...tubeWall(0,height/2,0,radius+.001,height-.002)]
}

export function solids(kind,v){
  switch(kind){
    case 'GraduatedBeaker':return beaker(.085,.19);
    case 'HotBeaker':case 'CoolBeaker':
      return [...beaker(.072,.162),[0,.113,.073,.074,.029,.008]];
    case 'ImmersionBlock':{
      const side=.105*Math.sqrt(v.volume/160);
      return [[0,.0485,0,side,.097,side],[0,.104,0,.019,.019,.0036]]
    }
    case 'SpringScale':
      return [[0,.082,0,.044,.129,.032],[0,.136,.015,.062,.022,.008],
        [0,.011,0,.02,.02,.004],[0,.154,0,.02,.02,.004]];
    case 'RetortStand':
      return [[-.092,.011,0,.103,.022,.15],[-.103,.245,0,.016,.49,.016,'y'],
        [.012,.464,.017,.26,.01,.011],[-.103,.464,.009,.037,.03,.042],
        [-.103,.464,.039,.026,.026,.016,'z'],[.125,.457,.017,.01,.017,.01,'y']];
    case 'PumpCylinder':case 'LiftCylinder':{
      const r=.012*Math.sqrt(kind==='PumpCylinder'?v.inputArea:v.outputArea);
      const diameter=2*(r+.014);
      return [[0,.012,0,diameter,.024,diameter,'y'],
        ...tubeWall(0,.145,0,r+.005,.242,.005)]
    }
    case 'PumpPiston':case 'LiftPiston':{
      const d=.024*Math.sqrt(kind==='PumpPiston'?v.inputArea:v.outputArea);
      return [[0,.007,0,d,.014,d,'y'],[0,.126,0,d*.42,.224,d*.42,'y'],
        [0,.244,0,d+.026,.018,d+.026,'y']]
    }
    case 'GasGauge':case 'HydraulicGauge':
      return [[0,.009,0,.134,.018,.095],[0,.063,0,.024,.1,.024,'y'],
        [0,.045,0,.036,.031,.036,'y'],[0,.168,.002,.164,.164,.04,'z']];
    case 'GasThermometer':case 'ThermalProbe':
      return [[0,.055,0,.008,.11,.008,'y'],[0,.175,.001,.029,.154,.017],
        [0,.26,.005,.079,.031,.008]];
    case 'MixingCup':
      // A central opening in the lid admits the thermometer stem. Both
      // pieces can be released independently without intersecting at rest.
      return [[0,.008,0,.172,.016,.172,'y'],...tubeWall(0,.088,0,.086,.144,.01),
        ...tubeWall(0,.166,0,.089,.013,.08),
        [0,.085,.086,.113,.035,.008]];
    case 'LabBalance':
      return [[0,.018,0,.25,.036,.235],[0,.043,-.013,.192,.014,.192,'y'],
        [0,.019,.115,.108,.026,.008]];
    case 'GasSyringe':
      // Keep the supports below the bore. The outer collar has its own opening.
      return [...horizontalTube(0,.095,0,.053,.328,.0024),
        ...horizontalTube(.164,.095,0,.068,.014,.015,8),
        [-.158,.095,0,.016,.118,.118,'x'],[-.184,.095,0,.036,.022,.022,'x'],
        ...[-.124,.127].flatMap(x=>[[x,.012,0,.046,.024,.15],[x,.033,0,.028,.022,.063]])];
    case 'GasPlunger':
      return [[-.166,.063,0,.018,.101,.101,'x'],[0,.063,0,.32,.042,.042,'x'],
        [.167,.063,0,.016,.126,.126,'x']];
    default:return null
  }
}
