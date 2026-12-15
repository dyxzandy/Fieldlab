// Rigid parts from tools-induction.js, measured from the underside of the
// base. The displayed magnetic field, light, and moving lead traces are
// overlays and contribute no volume to a collision.
const foot=(length,width)=>[0,.012,0,length,.024,width];
function posts(x,z,top=.04){
  return [-x,x].map(u=>[u,top-.006,z,.018,.012,.018,'y'])
}
function load(resistance){
  const x=-.067+.134*(resistance-50)/450;
  return [foot(.21,.128),
    ...[-.08,.08].map(u=>[u,.062,-.012,.017,.086,.07]),
    [0,.056,-.012,.15,.05,.05,'x'],[0,.098,-.012,.18,.01,.01,'x'],
    [x,.099,-.012,.022,.041,.027],...posts(.075,.043)]
}
function winding(turns){
  // The number of visible turns changes both the height of the winding
  // and the position of its two retaining flanges.
  const span=.045+.063*turns/500,wire=.45*span/(4+Math.round((turns-50)/45));
  const d=2*(.041+wire);
  return [foot(.115,.143),[0,.128,0,.046,.21,.046],
    [0,.129,0,d,span,d,'y'],
    ...[-1,1].map(s=>[0,.129+s*(span/2+.007),0,.098,.012,.098,'y']),
    ...posts(.032,.052)]
}

export function solids(kind,v){
  switch(kind){
    case 'LeftMagnet':case 'RightMagnet':
      return [foot(.111,.143),[0,.055,0,.058,.072,.071],
        [0,.153,0,.104,.145,.098]];
    case 'InductionRotor':
      return [foot(.18,.204),[0,.042,0,.058,.037,.058,'y'],
        [0,.161,0,.015,.2,.015,'y'],
        [0,.071,0,.032,.022,.032,'y'],[0,.248,0,.032,.02,.032,'y'],
        [0,.2705,0,.07,.019,.07,'y'],...posts(.033,.08,.036)];
    case 'Galvanometer':
      return [foot(.194,.135),[0,.091,-.02,.184,.14,.081],
        [0,.098,.025,.169,.109,.009],...posts(.055,.048)];
    case 'InductionLoad':return load(v.resistance);
    case 'TransformerLoad':return load(v.load);
    case 'TransformerCore':
      // Two yokes and two uprights leave the core window clear.
      return [foot(.138,.118),
        ...[.047,.21].map(y=>[0,y,0,.137,.046,.062]),
        ...[-.044,.044].map(x=>[x,.129,0,.011,.124,.026])];
    case 'PrimaryWinding':return winding(v.primary);
    case 'SecondaryWinding':return winding(v.secondary);
    case 'AcSupply':case 'RetardingSupply':
      return [foot(.18,.17),[0,.074,-.025,.171,.11,.11],
        [.045,.05,.0385,.032,.032,.017,'z'],...posts(.057,.062)];
    case 'AcMeter':case 'Nanoammeter':
      return [foot(.195,.153),[0,.081,-.021,.184,.118,.091],
        [0,.091,.029,.17,.081,.009],...posts(.057,.056)];
    case 'PhotonSource':
      return [foot(.165,.117),[0,.035,0,.044,.022,.044,'y'],
        [0,.0805,0,.022,.069,.022,'y'],[-.014,.16,0,.132,.09,.09,'x'],
        [.061,.16,0,.018,.076,.076,'x'],[.075,.16,0,.01,.06,.06,'x']];
    case 'VacuumPhotocell':
      // A sealed tube spans two narrow supports. Leave space below it.
      return [foot(.27,.165),...[-.1,.1].map(x=>[x,.058,0,.024,.069,.024,'y']),
        [0,.16,0,.25,.134,.134,'x'],...posts(.101,.061,.041)];
    default:return null
  }
}
