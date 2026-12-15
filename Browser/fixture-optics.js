// Bottom-centred solids in the same unscaled metres as tools-optics.js.
// The optical axis is 16 cm high. A rolling object can pass beside a stem
// and underneath the instrument head without hitting an invisible wall.
const axis=.16;
function stand(top,length=.064,width=.1){
  return [
    [0,.01,0,length,.02,width],
    [0,.028,0,.03,.016,.03,'y'],
    [0,(top+.036)/2,0,.016,top-.036,.016,'y']
  ]
}
function mount(kind,v){
  // Approximate the curved optical surface with coaxial disks. The outer
  // ring is thin even when a high positive power produces a thick centre.
  const mirror=kind==='CurvedMirror';
  const sag=.012*(mirror?2*v.curvature:v.power)/20;
  const ring=mirror?.01:.008+2*Math.max(0,-sag);
  const pieces=[...stand(.065,.046,.124),
    [0,.069,0,.024,.012,.024,'y'],[0,axis,0,ring,.194,.194,'x']];
  if(mirror&&sag!==0){
    pieces.push([sag/2,axis,0,Math.abs(sag)+.006,.14,.14,'x'])
  }else if(sag>0){
    pieces.push([0,axis,0,.008+sag,.15,.15,'x'],[0,axis,0,.008+2*sag,.086,.086,'x'])
  }
  return pieces
}

export function solids(kind,v){
  switch(kind){
    case 'GlassLens':case 'CurvedMirror':return mount(kind,v);
    case 'LensArrow':case 'MirrorArrow':{
      const h=v.height/100,tip=Math.min(.025,h*.48),r=Math.min(.016,h*.45);
      return [...stand(axis-.01,.042,.078),
        [0,axis-.005,0,.024,.01,.024,'y'],
        [0,axis+(h-tip)/2,0,.009,h-tip,.009],
        [0,axis+h-.75*tip,0,1.6*r,tip/2,1.6*r,'y'],
        [0,axis+h-.25*tip,0,.6*r,tip/2,.6*r,'y']]
    }
    case 'OpticalRule':case 'MirrorRule':
      return [[0,.0105,0,1.12,.021,.037],[v.position/100,.023,0,.01,.004,.032]];
    case 'RayBox':
      return [[0,.009,0,.108,.018,.108,'y'],[0,.039,0,.071,.042,.072],
        [0,.064,0,.062,.008,.062,'y']];
    case 'OpticalBlock':return [[0,.024,0,.338,.048,.338,'y']];
    case 'RayProtractor':return [[0,.0055,0,.434,.011,.434,'y']];
    case 'PolarLamp':case 'SlitSource':case 'GratingSource':
      return [...stand(.124),[-.01,axis,0,.102,.072,.076],
        [.0465,axis,0,.011,.06,.06,'x'],[.061,axis,0,.018,.05,.05,'x']];
    case 'SlitPlate':case 'GratingPlate':
      return [...stand(.095,.046,.11),[0,axis,0,.02,.13,.117]];
    case 'SlitScreen':case 'AngleScreen':
      return [...stand(.06,.055,.12),[0,axis,0,.019,.2,.344]];
    case 'PolarizerA':case 'PolarizerB':case 'PolarizerC':
      return [...stand(.079),[0,axis,0,.012,.162,.162,'x']];
    case 'PolarSensor':
      return [...stand(.11),[0,.161,0,.066,.103,.114],
        [-.039,axis,0,.012,.074,.074,'x']];
    default:return null
  }
}
