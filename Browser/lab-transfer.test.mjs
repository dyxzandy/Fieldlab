import test from 'node:test';
import assert from 'node:assert/strict';
import {labs,defaults} from './investigations.js';
import {transferOptions,updateLinks} from './lab-transfer.js';

const instrument=(id,uid,values={})=>({id,uid,values:{...defaults(labs.find(l=>l.id===id)),...values}});
const cart=()=>({kind:'Cart',id:1,mass:.5,speed:0,force:0,upForce:0,sideForce:0});
const get=(options,from,to)=>options.find(o=>o.from.startsWith(from+' · ')&&o.to===to);

test('A pulley can transfer forces on three axes, final speed or masses without a live link',()=>{
  const source=instrument('pulley',1),body=cart();
  const options=transferOptions(source,[source],[body]);
  assert.deepEqual(body,cart());
  assert.equal(options.length,6);
  for(const axis of ['X','Y','Z']){
    const option=get(options,'String tension','Cart 01 · Force '+axis);
    assert.equal(option.from,'String tension · 1.68 N');
    assert.equal(option.unit,'N');
    option.apply()
  }
  get(options,'Final speed','Cart 01 · Initial speed X').apply();
  const mass=get(options,'Left mass','Cart 01 · Mass');
  assert.equal(mass.unit,'kg');
  source.values.left=400;
  mass.apply();
  assert.deepEqual(body,{...cart(),mass:.15,speed:1.18,force:1.7,upForce:1.7,sideForce:1.7});
});

test('Transfers convert temperature, volume and length before rounding to destination steps',()=>{
  const source=instrument('calorimetry',1),gas=instrument('idealgas',2),block=instrument('buoyancy',3);
  get(transferOptions(source,[gas]),'Final temperature','Ideal gas law 02 · Temperature').apply();
  assert.equal(gas.values.temperature,310);
  const opts=transferOptions(gas,[block,source]);
  get(opts,'Gas volume','Buoyancy 03 · Block volume').apply();
  get(opts,'Temperature','Mixing water 01 · Cool temperature').apply();
  assert.equal(block.values.volume,100);
  assert.equal(source.values.coldTemp,37);
  const tube=instrument('resonance',4);
  get(transferOptions(instrument('string',5),[tube]),'Wavelength','Resonance tube 04 · Air column').apply();
  assert.equal(tube.values.length,80);
});

test('Distinguish peak and RMS readings, turns, optical indices and percentages',()=>{
  const generator=instrument('faraday',1),transformer=instrument('transformer',2);
  const options=transferOptions(generator,[transformer,instrument('refraction',3)]);
  assert.equal(get(options,'RMS voltage','AC transformer 02 · Input RMS').value,1.3);
  assert.equal(get(options,'Turns','AC transformer 02 · Secondary turns').value,100);
  assert.equal(get(options,'Peak EMF','AC transformer 02 · Input RMS'),undefined);
  assert.deepEqual(transferOptions(instrument('refraction',4),[instrument('buoyancy',5),generator]),[]);
});

test('Reject undefined, out-of-range and unrepresentably small transfers instead of saturating sliders',()=>{
  const body=cart();
  assert.deepEqual(transferOptions(instrument('charges',1),[],[body]),[]);
  assert.deepEqual(transferOptions(instrument('hydraulics',2),[],[body]),[]);
  const duplicate=instrument('pulley',4),first=instrument('pulley',3,{left:300});
  const options=transferOptions(first,[first,duplicate],[{...body,locked:true}]);
  assert.ok(options.length>0&&options.every(o=>o.to.startsWith('Atwood machine 04 · ')));
  get(options,'Left mass','Atwood machine 04 · Right mass').apply();
  assert.equal(duplicate.values.right,300);
  const lens=instrument('lens',6,{distance:20});
  assert.ok(!transferOptions(lens,[duplicate]).some(o=>o.from.startsWith('Image distance')));
});

test('Live readings propagate both inputs before recomputing downstream measurements in a reversed chain',()=>{
  const cup=instrument('calorimetry',1),pulley=instrument('pulley',2),body=cart();
  const items=[cup,pulley],bodies=[body];
  const upstream=transferOptions(cup,items);
  const left=get(upstream,'Cool water','Atwood machine 02 · Left mass').link;
  const right=get(upstream,'Hot water','Atwood machine 02 · Right mass').link;
  const end=get(transferOptions(pulley,items,bodies),'String tension','Cart 01 · Force Z').link;
  assert.deepEqual(left,{source:1,reading:'coldMass',type:'lab',target:2,key:'left'});
  assert.deepEqual(end,{source:2,reading:'index1',type:'body',target:1,key:'sideForce'});
  const links=[end,left,right];
  for(const mass of [300,150]){
    cup.values.coldMass=mass;
    cup.values.hotMass=250;
    const saved=JSON.parse(JSON.stringify(links));
    assert.deepEqual(updateLinks(saved,items,bodies),links);
    assert.equal(pulley.values.left,mass);
    assert.equal(pulley.values.right,250);
    assert.equal(body.sideForce,mass===300?2.7:1.85)
  }
});

test('A valid upstream reading can bring a dependent value into range before evaluation',()=>{
  const a=instrument('calorimetry',1),b=instrument('pulley',2),c=instrument('calorimetry',3);
  const items=[a,b,c];
  const ab=get(transferOptions(a,items),'Cool water','Atwood machine 02 · Left mass').link;
  const bc=get(transferOptions(b,items),'Left mass','Mixing water 03 · Hot water').link;
  b.values.left=500;
  assert.deepEqual(updateLinks([bc,ab],items),[bc,ab]);
  assert.equal(c.values.hotMass,200);
  b.values.left=500;
  assert.deepEqual(updateLinks([bc],items),[]);
  assert.equal(c.values.hotMass,200)
});

test('First valid owner wins and later feedback links cannot corrupt a chain',()=>{
  const items=[1,2,3].map(i=>instrument('pulley',i,{left:i*100}));
  const edge=(source,target,reading='left')=>({source,reading,type:'lab',target,key:'left'});
  const a=edge(1,2),b=edge(2,3);
  const links=[a,edge(1,2,'right'),b,edge(3,1),edge(1,1)];
  assert.deepEqual(updateLinks(links,items),[a,b]);
  assert.deepEqual(items.map(p=>p.values.left),[100,100,100])
});

test('Imported links cannot set arbitrary properties, change units, reference absent objects or inject data',()=>{
  const pulley=instrument('pulley',1),body=cart();
  const link={source:1,reading:'left',type:'body',target:1,key:'mass'};
  const invalid=[null,[],9,'oops',{},...[
    {source:2},{target:2},{target:'1'},{type:'lab'},{reading:'index1'},{reading:'constructor'},
    {key:'__proto__'},{key:'constructor'},{key:'locked'},{type:'__proto__'},{reading:['left']}
  ].map(change=>({...link,...change}))];
  assert.deepEqual(updateLinks(invalid,[pulley],[body]),[]);
  assert.deepEqual(body,cart());
  assert.deepEqual(updateLinks([{...link,value:1000,other:{}}],[pulley],[body]),[link]);
  assert.equal(body.mass,.15);
  body.locked=true;
  assert.deepEqual(updateLinks([link],[pulley],[body]),[]);
  assert.deepEqual(updateLinks(null,[pulley],[body]),[])
});
