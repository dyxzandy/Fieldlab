// Collision shapes follow the instruments in tools-waves. Wave traces,
// field vectors and liquid surfaces are visualizations with no rigid mass.
import {horizontalTube} from './fixture-matter.js';

function stand(height){
  return [[0,.011,0,.102,.022,.09],[0,height/2,0,.016,height,.016,'y'],
    [0,.031,0,.034,.018,.034,'y']]
}
const signs=[-1,1];

export function solids(kind,v){
  switch(kind){
    case 'WaveDriver':
      return [...stand(.131),[0,.127,0,.105,.082,.085],[.054,.128,0,.012,.05,.05,'x']];
    case 'WaveString':{
      const diameter=.048+.0014*v.density;
      return [...stand(.165),[0,.13,0,.048,.057,.048,'y'],
        [0,.13,0,diameter,.032,diameter,'y'],[0,.105,0,.068,.006,.068,'y'],
        [0,.155,0,.068,.006,.068,'y']]
    }
    case 'WaveTension':case 'CoulombGauge':
      return [...stand(.103),[0,.105,.0025,.088,.088,.033,'z']];
    case 'TuningFork':{
      const h=.119-.008*(v.mode-1);
      return [...stand(.082),[0,.081,0,.054,.013,.014],
        ...signs.map(s=>[.021*s,.081+h/2,0,.012,h,.014])]
    }
    case 'AirColumn':
      return [...horizontalTube(0,.105,0,.05,1),
        ...signs.flatMap(s=>[[.47*s,.01,0,.042,.02,.108],[.47*s,.036,0,.024,.042,.025]]),
        [0,.046,0,1,.008,.013]];
    case 'TubePiston':
      return [[-.046,.045,0,.015,.088,.088,'x'],[0,.045,0,.088,.012,.012,'x'],
        [.047,.045,0,.013,.04,.04,'x']];
    case 'RippleTank':
      return [[0,.008,0,.55,.016,.33],
        ...signs.flatMap(s=>[[.269*s,.032,0,.012,.05,.329],[0,.032,.159*s,.535,.05,.012]])];
    case 'DipperA':case 'DipperB':case 'RippleProbe':
      return [[0,.033,0,.008,.066,.008,'y'],[0,.005,0,.022,.01,.022,'y'],
        [0,.073,0,.042,.036,.042,'y']];
    case 'ChargeA':case 'ChargeB':
      return [[0,.0095,0,.086,.019,.086,'y'],[0,.066,0,.01,.1,.01,'y'],
        [0,.134,0,.076,.076,.076,'sphere']];
    case 'ElectricProbe':
      return [[0,.007,0,.048,.014,.048,'y'],[0,.069,0,.008,.122,.008,'y'],
        [0,.134,0,.039,.04,.039]];
    case 'AtwoodPulley':
      return [[0,.01,-.045,.16,.02,.105],[0,.192,-.067,.018,.371,.018,'y'],
        [0,.38,-.037,.026,.026,.098,'z'],[0,.38,0,.15,.15,.031,'z'],
        [0,.38,.018,.128,.128,.006,'z'],[0,.38,.027,.028,.028,.015,'z']];
    case 'HangingLeft':case 'HangingRight':{
      const h=.022+.035*(kind==='HangingLeft'?v.left:v.right)/500;
      return [[0,.057-h/2,0,.058,h,.058,'y'],[0,.056,0,.062,.004,.062,'y'],
        [0,.059-h,0,.062,.004,.062,'y'],[0,.061,0,.026,.008,.026,'y'],
        [0,.073,0,.025,.025,.005]]
    }
    case 'TravelRuler':
      return [[0,.007,0,.06,.014,.064],[0,.18,0,.037,.345,.009],
        [0,.03+.003*v.drop,0,.046,.011,.016]];
    default:return null
  }
}
