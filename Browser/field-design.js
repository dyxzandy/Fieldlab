// Lengths are metres, positive wire currents point out of the XY plane.
export const labs=[
  ['Bar magnet','How does the field change with distance from a pole?'],
  ['Opposite poles','Which way does a compass point in the gap?'],
  ['Like poles','Where do the two fields cancel?'],
  ['Straight wire','How does reversing the current affect the field?'],
  ['Blank field','Place a source and move the compass to measure its field.']
];
export const sourceName=s=>(s.kind==='magnet'?'Bar magnet ':'Wire ')+String(s.id).padStart(2,'0');
export const maxSources=10;
export const fieldLimit=20;
export const newSource=(id,kind,x=0,y=0,angle=0)=>({id,kind,x,y,angle,length:.24,strength:kind==='magnet'?6:5});
export function fieldSetup(lesson=0){
  let sources=[],probe={x:.208,y:.092};
  if(lesson===0)sources.push(newSource(1,'magnet'));
  if(lesson===1||lesson===2){
    sources=[newSource(1,'magnet',-.18),newSource(2,'magnet',.18,0,lesson===2?180:0)];
    probe={x:0,y:0}
  }
  if(lesson===3){
    sources.push(newSource(1,'wire'));
    probe={x:.16,y:0}
  }
  return {lesson,sources,probe}
}

export function readField(input){
  const check=value=>{if(!value)throw Error('Invalid magnetic field design.')};
  const valid=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi;
  const point=p=>{check(p&&['x','y'].every(k=>valid(p[k],-fieldLimit,fieldLimit)));return {x:p.x,y:p.y}};
  check(input&&Number.isInteger(input.lesson)&&!!labs[input.lesson]);
  check(Array.isArray(input.sources)&&input.sources.length<=maxSources);
  const ids=new Set();
  const sources=input.sources.map(s=>{
    check(s&&Number.isInteger(s.id)&&valid(s.id,1,1e6)&&!ids.has(s.id));ids.add(s.id);
    check(s.kind==='magnet'||s.kind==='wire');
    check(valid(s.angle,0,360)&&valid(s.length,.08,.5)&&valid(s.strength,s.kind==='magnet'?.1:-20,20));
    return {id:s.id,kind:s.kind,...point(s),angle:s.angle,length:s.length,strength:s.strength}
  });
  return {lesson:input.lesson,sources,probe:point(input.probe)}
}

export function encodeField(data){
  return JSON.stringify({format:'Fieldlab',version:1,workspace:'magnetism',magnetism:readField(data)},null,2)
}
