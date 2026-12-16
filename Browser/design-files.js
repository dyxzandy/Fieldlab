import {updateLinks} from './lab-transfer.js';
import {readLabItems} from './lab-objects.js';
// Portable v1 designs use Unity's coordinate system, enum order and SI units.
// Keep this contract in sync with DesignFiles.cs. Only design inputs travel.
import {readInvestigation} from './investigations.js';
import {toolByKind,readingTools} from './tools.js';
import {readField} from './field-design.js';
import {make,layout,moving,link} from './model.js';
import {mechanics as setups, circuits} from './lessons.js';
import {WORLD_LIMIT} from './catalog.js';
import {MAX_PARTS} from './capacity.js';
import {solve,MAX_COMPONENTS,MAX_WIRES} from './circuit.js';
const mechanics='Cart Block Mass Ramp Mat Ball Marble Cylinder Puck Domino Plank Crate Wheel Cone Hoop Beam Platform Wall Bumper Post Steps Wedge Trampoline Conveyor Ice Sand Anchor Spring Rope Rod Hinge Gate'.split(' ');
const devices='Battery Resistor Rheostat Ammeter Voltmeter Switch Lamp Capacitor Inductor Diode LED Fuse Thermistor LDR'.split(' ');
const horizontal=[-WORLD_LIMIT,WORLD_LIMIT];
const limits={
  x:horizontal,z:horizontal,mass:[0,10],angle:[0,80],length:[0,30000],mu:[0,1],speed:[-4,4],force:[-10,10],tilt:[-180,180],roll:[-180,180],
  lift:[0,20],scale:[.25,3],upSpeed:[-4,4],sideSpeed:[-4,4],upForce:[-10,10],sideForce:[-10,10],spinX:[-1080,1080],spinY:[-1080,1080],
  spinZ:[-1080,1080],gravityScale:[0,2],drag:[0,5],bounce:[-1,1],stiffness:[0,120],damping:[0,6],locks:[0,63],yaw:[0,360],a:[0,1e6],b:[0,1e6],mount:[0,1e6]
};
const environment={gravity:[0,20],gravityX:[-15,15],gravityZ:[-15,15],friction:[0,1],bounce:[0,1]};
const copy=(p,keys)=>Object.fromEntries(keys.map(k=>[k,p[k]]));
const fields=['id','free','locked','width','height',...Object.keys(limits)];
const dFields=['id','x','z','yaw','value','closed','scaleX','scaleY','scaleZ'];
const valid=ok=>{if(!ok)throw Error('Invalid or unsupported Fieldlab design.')};
const integer=(x,min=0,max=1e6)=>Number.isInteger(x)&&x>=min&&x<=max;
const bool=v=>typeof v==='boolean';
function check(p,ranges){
  for(const [k,[min,max]] of Object.entries(ranges))
    valid(Number.isFinite(p[k])&&p[k]>=min&&p[k]<=max)
}
function mirror(p){
  for(const k of ['z','roll','sideSpeed','sideForce','spinX','spinY'])p[k]=-p[k];
  p.yaw=(360-Math.round(p.yaw)%360)%360;
  return p
}
export function encodeDesign(data,electric){
  const file={format:'Fieldlab',version:1,workspace:electric?'circuits':'mechanics'};
  const lesson=data.lesson;
  if(electric)file.circuit={lesson,
    parts:data.parts.map(p=>({...copy(p,dFields),kind:devices.indexOf(p.kind),
      ...(p.kind==='Capacitor'&&p.charge?{chargeC:p.charge}:{}),
      ...(p.kind==='Fuse'&&p.tripped?{tripped:true}:{})})),
    wires:data.wires.map(w=>({a:w.a,b:w.b}))};
  else{
    // Keep Unity's numeric parts self-contained. Connections to browser
    // instruments are inserted last, so their indices include all tools.
    const parts=[],tools=[],toolLinks=[];
    const instrumentIds=new Set(data.parts.filter(p=>toolByKind(p.kind)).map(p=>p.id));
    data.parts.forEach((p,index)=>{
      const saved=mirror(copy(p,fields)),tool=toolByKind(p.kind);
      if(p.waterFill!=null)saved.waterFill=p.waterFill;
      if(tool)tools.push({...saved,kind:p.kind,index:index-toolLinks.length,station:p.station,params:copy(p.params,tool.keys)});
      else if(link(p)&&(instrumentIds.has(p.a)||instrumentIds.has(p.b)))toolLinks.push({...saved,kind:p.kind,index});
      else parts.push({...saved,kind:mechanics.indexOf(p.kind)})
    });
    file.mechanics={lesson,schemaVersion:2,...data.settings,gravityZ:-data.settings.gravityZ,parts};
    if(tools.length)file.mechanics.tools=tools
    if(toolLinks.length)file.mechanics.toolLinks=toolLinks
  }
  if(!electric&&data.labItems?.length)file.mechanics.labItems=readLabItems(data.labItems);
  if(!electric&&data.labLinks?.length)file.mechanics.labLinks=data.labLinks;
  return JSON.stringify(file,null,2)
}
function readPart(p,kind){
  check(p,limits);valid(['yaw','locks','a','b','mount'].every(k=>integer(p[k]))&&bool(p.free)&&bool(p.locked));
  const q=Object.assign(make(kind,p.id),mirror(copy(p,fields)));
  if(!link(q))valid(q.length<=6);
  // Instruments exported before they could move had zero mass and no pin.
  if(toolByKind(kind)&&q.mass===0){q.mass=make(kind,p.id).mass;q.locked=true}
  if(moving(q))valid(q.mass>0);
  // Old v1 files omit width and height. Unity also accepts zero as a legacy default.
  for(const [key,max] of [['width',6],['height',10]]){
    if(key in p)valid(Number.isFinite(p[key])&&p[key]>=0&&p[key]<=max);
    if(!q[key])q[key]=make(q.kind,q.id)[key]
  }
  q._laid=true;return q
}
function restoreTools(tools,parts,ids){
  valid(Array.isArray(tools)&&tools.length+parts.length<=MAX_PARTS);
  const stations=new Map();
  let previous=-1;
  for(const p of tools){
    valid(p&&integer(p.id,1)&&!ids.has(p.id)&&integer(p.station,1)&&typeof p.kind==='string');
    ids.add(p.id);
    const tool=toolByKind(p.kind);
    valid(tool&&tool.kind===p.kind&&integer(p.index,previous+1,parts.length));
    previous=p.index;
    if(!stations.has(p.station))stations.set(p.station,{lab:tool.lab.id,kinds:new Set()});
    const station=stations.get(p.station);
    valid(station.lab===tool.lab.id&&!station.kinds.has(p.kind));
    station.kinds.add(p.kind);
    valid(p.params&&typeof p.params==='object'&&!Array.isArray(p.params)&&Object.keys(p.params).length===tool.keys.length);
    for(const key of tool.keys){
      const [,,,min,max]=tool.lab.controls.find(c=>c[0]===key);
      valid(Number.isFinite(p.params[key])&&p.params[key]>=min&&p.params[key]<=max)
    }
    const q=readPart(p,p.kind);
    valid(!q.a&&!q.b&&!q.mount);
    q.station=p.station;q.params=copy(p.params,tool.keys);
    if('waterFill' in p){
      valid(['RippleTank','GraduatedBeaker','HotBeaker','CoolBeaker'].includes(p.kind)&&Number.isFinite(p.waterFill)&&p.waterFill>=0&&p.waterFill<=100);
      q.waterFill=p.waterFill
    }
    parts.splice(p.index,0,q)
  }
}
function restoreToolLinks(rows,parts,ids){
  valid(Array.isArray(rows)&&rows.length+parts.length<=MAX_PARTS);
  const instruments=new Set(parts.filter(p=>toolByKind(p.kind)).map(p=>p.id));
  let previous=-1;
  for(const p of rows){
    valid(p&&integer(p.id,1)&&!ids.has(p.id)&&typeof p.kind==='string'&&link(p));
    valid(integer(p.index,previous+1,parts.length)&&!p.mount&&(instruments.has(p.a)||instruments.has(p.b)));
    previous=p.index;
    ids.add(p.id);
    parts.splice(p.index,0,readPart(p,p.kind))
  }
}
export function decodeDesign(text){
  valid(typeof text==='string'&&text.length<=1048576);
  // Read only our data block. Never render or execute content from an imported drawing.
  const embedded=text.match(/<metadata id="fieldlab">([^<]*)<\/metadata>/);
  if(embedded)text=embedded[1];
  const file=JSON.parse(text.replace(/^\uFEFF/,''));
  valid(file?.format==='Fieldlab'&&file.version===1&&['mechanics','circuits','magnetism','labs'].includes(file.workspace));
  if(file.workspace==='labs')return {electric:'labs',data:readInvestigation(file.investigation)};
  if(file.workspace==='magnetism')return {electric:'magnetism',data:readField(file.magnetism)};
  const electric=file.workspace==='circuits';
  const input=electric?file.circuit:file.mechanics;
  valid(input&&Array.isArray(input.parts)&&input.parts.length<=(electric?MAX_COMPONENTS:MAX_PARTS)&&integer(input.lesson,0,(electric?circuits:setups).length-1));
  const ids=new Set(),lesson=input.lesson;
  for(const p of input.parts){
    valid(p&&integer(p.id,1)&&!ids.has(p.id)&&integer(p.kind,0,electric?devices.length-1:31));
    ids.add(p.id)
  }
  if(electric){
    const parts=input.parts.map(p=>{
      const kind=devices[p.kind];
      valid(bool(p.closed)&&integer(p.yaw,0,359));
      check(p,{x:horizontal,z:horizontal,value:[0,10000]});
      if(['Capacitor','Inductor','LDR'].includes(kind))valid(p.value>=1);
      if(kind==='Thermistor')valid(p.value<=100);
      if(kind==='Fuse')valid(p.value>=10&&p.value<=2000);
      if(['Diode','LED'].includes(kind))valid(p.value===0);
      if(['Battery','Resistor','Lamp','Rheostat'].includes(kind))
        valid(p.value>=1&&p.value<=(kind==='Battery'?12:kind==='Rheostat'?500:1000));
      const part={...copy(p,dFields),kind};
      if('chargeC' in p){
        valid(kind==='Capacitor'&&Number.isFinite(p.chargeC)&&Math.abs(p.chargeC)<=10000);
        part.charge=p.chargeC
      }
      if('tripped' in p){
        valid(kind==='Fuse'&&bool(p.tripped));
        if(p.tripped){part.tripped=true;part.tripRating=part.value}
      }
      for(const k of ['scaleX','scaleY','scaleZ']){
        if(!(k in p))part[k]=1;
        valid(Number.isFinite(part[k])&&part[k]>=.5&&part[k]<=2.5)
      }
      return part
    });
    const seen=new Set();
    valid(Array.isArray(input.wires)&&input.wires.length<=MAX_WIRES);
    const wires=input.wires.map(({a,b})=>{
      const pair=[a,b].sort((x,y)=>x-y).join('/');
      valid([a,b].every(k=>integer(k,2,2000001)&&ids.has(Math.floor(k/2)))&&a!==b&&!seen.has(pair));
      seen.add(pair);return {a,b}
    });
    const c={lesson,parts,wires};solve(c);
    return {electric,data:c}
  }
  check(input,environment);valid(bool(input.rails));
  const settings=copy(input,[...Object.keys(environment),'rails']);settings.gravityZ*=-1;
  const parts=input.parts.map(p=>readPart(p,mechanics[p.kind]));
  if('tools' in input)restoreTools(input.tools,parts,ids);
  if('toolLinks' in input)restoreToolLinks(input.toolLinks,parts,ids);
  const find=id=>parts.find(q=>q.id===id);
  for(const p of parts){
    if(p.mount)valid(p.kind==='Mass'&&['Cart','Block'].includes(find(p.mount)?.kind));
    if(link(p))valid(p.length>0&&p.a!==p.b&&[p.a,p.b].every(id=>find(id)&&!link(find(id))&&!find(id).mount&&find(id).kind!=='Gate'))
  }
  const extra={};
  if('labItems' in input)extra.labItems=readLabItems(input.labItems);
  if('labLinks' in input){
    valid(Array.isArray(input.labLinks)&&input.labLinks.length<=100);
    extra.labLinks=updateLinks(input.labLinks,[...(extra.labItems||[]),...readingTools(parts)],parts.filter(moving));
    valid(extra.labLinks.length===input.labLinks.length)
  }
  layout(parts);
  return {electric,data:{parts,settings,lesson,...extra,selected:parts[0]?.id??null,sensor:parts.find(moving)?.id??null}}
}

export function editableDiagram(svg,text){
  // All design fields are typed numbers, booleans or fixed workspace names.
  const safe=text.replaceAll('&','\\u0026').replaceAll('<','\\u003c').replaceAll('>','\\u003e');
  return svg.replace('</svg>','<metadata id="fieldlab">'+safe+'</metadata></svg>')
}
