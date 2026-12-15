import {labs} from './investigations.js';

const byId=new Map(labs.map(lab=>[lab.id,lab]));
const motion=[
  ['mass','Mass','kg',.01,10,.01],['speed','Initial speed X','m/s',-4,4,.01],
  ['force','Force X','N',-10,10,.05],['upForce','Force Y','N',-10,10,.05],['sideForce','Force Z','N',-10,10,.05]
];
// Convert via a common unit. Quantities without a unit need explicit
// identities so that a coil's turn count never becomes a refractive index.
const scales={
  g:['kg',.001],cm:['m',.01],mm:['m',.001],'µm':['m',1e-6],nm:['m',1e-9],
  'µN':['N',1e-6],'°C':['K',1,273.15],'cm³':['mL',1]
};
function quantity(name,unit){
  if(name==='Phase offset')return ['phase',1];
  if(unit==='V'&&name.includes('RMS'))return ['RMS voltage',1];
  if(!unit||unit==='%'){
    if(['Turns','Primary turns','Secondary turns'].includes(name))return ['turns',1];
    if(['Order','Bright order','Highest order'].includes(name))return ['order',1];
    if(['Upper index','Lower index'].includes(name))return ['index',1];
    return [name,1]
  }
  return scales[unit]||[unit,1]
}
const tag=(title,id)=>title+' '+String(id>1e6?id-1e6:id).padStart(2,'0');
const fmt=n=>Math.abs(n)<.1?+n.toPrecision(3):+n.toFixed(2);

function readings(p){
  const lab=byId.get(p.id);
  return [
    ...lab.measure(p.values).map(([name,value,u],i)=>['index'+i,name,u,value]),
    ...lab.controls.map(([key,name,u])=>[key,name,u,p.values[key]])
  ]
}
function convert([,name,u,n],[,label,unit,min,max,step]){
  const [kind,scale,offset=0]=quantity(name,u);
  const [other,factor,zero=0]=quantity(label,unit);
  if(kind!==other||!Number.isFinite(n))return;
  const raw=(n*scale+offset-zero)/factor;
  if(raw<min-1e-10||raw>max+1e-10)return;
  const value=+(min+step*Math.round((raw-min)/step+1e-10)).toPrecision(12);
  // Reject coarse approximations (e.g. a 2.7 mm fringe spacing rounded
  // to 5 mm). Compare temperatures on their absolute scale.
  if(Math.abs((value-raw)*factor)>.05*Math.abs(n*scale+offset)+1e-12)return;
  return value
}
function destinations(instruments,bodies){
  const targets=[];
  for(const p of bodies)if(!p.mount&&!p.locked)
    targets.push({title:tag(p.kind,p.id),type:'body',target:p.id,obj:p,fields:motion});
  for(const p of instruments){
    const lab=byId.get(p.id);
    if(lab)targets.push({title:tag(lab.title,p.uid),type:'lab',target:p.uid,obj:p.values,fields:lab.controls})
  }
  return targets
}
export function transferOptions(source,instruments=[],bodies=[]){
  if(!byId.has(source.id))return [];
  const targets=destinations(instruments,bodies),options=[];
  for(const row of readings(source)){
    const [reading,name,u,n]=row;
    if(!Number.isFinite(n))continue;
    const from=name+' · '+fmt(n)+(u?' '+u:'');
    for(const {title,type,target,obj,fields} of targets){
      if(type==='lab'&&target===source.uid)continue;
      for(const field of fields){
        const [key,label,unit]=field,value=convert(row,field);
        if(value===undefined)continue;
        const link={source:source.uid,reading,type,target,key};
        options.push({from,to:title+' · '+label,value,unit,link,apply(){obj[key]=value}})
      }
    }
  }
  return options
}

// A later link cannot close a cycle or take over an existing destination.
// Defer numeric conversion until each upstream instrument has been updated.
export function updateLinks(links,items=[],bodies=[]){
  if(!Array.isArray(links)||!links.length)return [];
  const instruments=new Map(items.filter(p=>byId.has(p.id)).map(p=>[p.uid,p]));
  const targets=new Map(destinations(items,bodies).map(d=>[d.type+d.target,d]));
  const incoming=new Map(),rows=new Map(),used=new Set(),edges=[];
  function dependsOn(source,target,seen=new Set()){
    if(source===target)return true;
    if(seen.has(source))return false;
    seen.add(source);
    return incoming.get(source)?.some(e=>dependsOn(e.link.source,target,seen))
  }
  for(const raw of links){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))continue;
    const {source,reading,type,target,key}=raw;
    if(!Number.isSafeInteger(source)||!Number.isSafeInteger(target)||source<1||target<1||
       (type!=='lab'&&type!=='body')||typeof reading!=='string'||typeof key!=='string')continue;
    const p=instruments.get(source),dest=targets.get(type+target);
    if(!p||!dest||used.has(type+target+':'+key))continue;
    // Only descriptors from our catalog can be read or written. Ignore all
    // extra properties in imported links, including any saved display value.
    const field=dest.fields.find(f=>f[0]===key);
    if(!field)continue;
    if(!rows.has(source))rows.set(source,readings(p));
    const row=rows.get(source).find(r=>r[0]===reading);
    if(!row||quantity(row[1],row[2])[0]!==quantity(field[1],field[2])[0])continue;
    const edge={link:{source,reading,type,target,key},field,obj:dest.obj};
    if(type==='lab'){
      if(dependsOn(source,target))continue;
      if(!incoming.has(target))incoming.set(target,[]);
      incoming.get(target).push(edge)
    }
    used.add(type+target+':'+key);
    edges.push(edge)
  }
  const done=new Set();
  function apply(e){
    if(done.has(e))return;
    done.add(e);
    const {source,reading,key}=e.link;
    for(const parent of incoming.get(source)||[])apply(parent);
    const row=rows.get(source).find(r=>r[0]===reading);
    const value=convert(row,e.field);
    if(value===undefined)return;
    e.obj[key]=value;
    e.valid=true;
    if(e.link.type==='lab'&&rows.has(e.link.target))
      rows.set(e.link.target,readings(instruments.get(e.link.target)))
  }
  edges.forEach(apply);
  return edges.filter(e=>e.valid).map(e=>e.link)
}
