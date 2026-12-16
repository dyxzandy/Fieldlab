import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGuideIndex,instrumentTip} from './guide-index.js';
import {inventory} from './tool-shelf.js';
import {MAX_PARTS} from './capacity.js';
import {MAX_COMPONENTS,MAX_WIRES} from './circuit.js';

const groups={
  Bodies:'Cart Block Mass Ball Puck Cylinder Domino Plank Wheel Hoop Cone Beam'.split(' '),
  Structures:'Ramp Platform Wall Bumper Post Steps Anchor'.split(' '),
  Surfaces:['Mat','Trampoline','Conveyor'],
  Connections:['Spring','Rope','Rod','Hinge'],
  Sensors:['Gate']
};
const name=k=>({Gate:'Photogate',Mat:'Friction mat'})[k]||k;
const find=createGuideIndex({groups,name});
const top=(q,state)=>find(q,state)[0];

test('Pip finds all shelf items, setups and DC components by their displayed names',()=>{
  const {tools,setups}=inventory(groups,name);
  assert.equal(tools.length,98);
  for(const t of tools){
    const item=top(t.name,{workspace:'mechanics'});
    assert.equal(item?.type,'tool',t.name);
    assert.equal(item.id,t.kind,t.name);
    assert.ok(item.detail);
    assert.equal(top('How do I add a '+t.name+'?').id,t.kind,t.name)
  }
  assert.equal(setups.length,18);
  for(const t of setups){
    const hit=top(t.name+' setup');
    assert.equal(hit?.type,'kit',t.name);
    assert.equal(hit.id,t.lab.id,t.name);
    assert.equal(top('Build a '+t.name+' setup').id,t.lab.id,t.name)
  }
  for(const kind of 'Battery Switch Resistor Rheostat Ammeter Voltmeter Lamp Capacitor Inductor Diode LED Fuse Thermistor LDR'.split(' ')){
    const item=top(kind,{workspace:'circuits'});
    assert.equal(item?.type,'circuit',kind);
    assert.equal(item.id,kind)
  }
});

test('Pip distinguishes tools from setups, handles natural requests, aliases and small typos',()=>{
  for(const [q,id] of [
    ['find me a lens','GlassLens'],['show me a convex lens','GlassLens'],['lens kit','lens'],
    ['place a pulley','AtwoodPulley'],['an Atwood machine','pulley'],['gravity','gravity'],
    ['A meter','Ammeter'],['v-meter','Voltmeter'],['resistance','Resistor'],['a photogtae','Gate'],
    ['tuning frk','TuningFork'],['inclined plane','Ramp'],['get me a trolley','Cart'],
    ['电流表','Ammeter'],['凸透镜','GlassLens'],['斜面','Ramp'],['参考线','guides'],
    ['free-body diagram','diagram'],['circuit diagram','diagram'],['open circuits','circuits'],['blank table','blank'],
    ['magnetic field','magnetism'],['more labs','labs'],['lens setup','lens']
  ])assert.equal(top(q)?.id,id,q)
});

test('Pip answers common controls and limitations without triggering a change',()=>{
  for(const [q,id] of [
    ['how to build','build'],['how do I move?','move'],['can I fly?','explore'],['place repeatedly','repeat'],
    ['reuse my blueprint','blueprints'],['how to stretch the cart','size'],['graph force vs time','graph'],
    ['Why is the graph flat?','flat'],['why isn’t the photogate working','gate'],['why can’t I edit','edit'],
    ['delete a wire','wire'],['Can I use wires in mechanics?','models'],['how to select multiple items','select'],
    ['show me the limits','limits'],['can I pour water?','pouring'],['how to enable AR','ar'],
    ['splash','fluids'],['how to line up','guides'],['trace rays','freeLight'],
    ['how to weigh things','instruments'],['how do magnets repel','fieldMotion'],
    ['what can you do?','pip'],['what can’t I do?','limits']
  ])assert.equal(top(q)?.id,id,q);
  assert.match(top('limits').detail,new RegExp(MAX_PARTS));
  const dc=top('limitations',{workspace:'circuits'}).detail;
  for(const n of [MAX_COMPONENTS,MAX_WIRES])assert.match(dc,new RegExp(n));
  assert.match(top('limits',{workspace:'magnetism'}).detail,/static fields/);
  assert.match(top('limits',{workspace:'labs'}).detail,/Add setup/);
  assert.deepEqual(find('ramp').map(h=>h.id),['Ramp']);
  assert.deepEqual(find(''),[]);
  assert.deepEqual(find('useless-unmatched-string'),[]);
  assert.deepEqual(find('<script>weirdobject</script>'),[])
});

test('Live blockers, missing parts and selected instruments affect only the current answer',()=>{
  const blocked='Separate Cart 01 and Gate 02 before running.';
  const query='why can’t I run?';
  assert.equal(top(query,{blocked}).detail,blocked);
  assert.equal(top(query,{blocked:{message:blocked,hint:'Try lifting.'}}).detail,blocked+' Try lifting.');
  assert.notEqual(top(query).detail,blocked);
  const state=Object.freeze({mode:'design',selected:Object.freeze({kind:'GlassLens',locked:true}),missing:['Object arrow','Optical ruler']});
  assert.equal(top('Why can’t I graph?',state).action,'graph');
  assert.equal(top('Why can’t I graph this incomplete setup?',state).action,'graph');
  assert.equal(top('Can I run with missing pieces?',state).id,'run');
  assert.equal(top('Don’t complete the setup',state).id,'standalone');
  const finish=top('finish setup',state);
  assert.equal(finish.action,'finish');
  for(const part of state.missing)assert.ok(finish.detail.includes(part));
  assert.equal(top('How do I release this?',state).action,'release');
  assert.equal(top('release',{...state,mode:'run'}).action,undefined);
  assert.equal(top('release').action,undefined);
  assert.equal(top('graph').action,'graph');
  assert.match(top('run',{workspace:'circuits'}).detail,/circuit updates/);
  assert.match(top('run',{mode:'pause'}).detail,/Resume/);
  assert.equal(top('Why can’t I add a piece?',{mode:'pause'}).id,'edit')
});

test('Each independent instrument gets a usable tip, and pinned tools can run and graph',()=>{
  for(const {kind,core} of inventory(groups,name).tools){
    if(core)continue;
    const state={workspace:'mechanics',mode:'design',selected:{kind,locked:true},rigTitle:'Guided lab',missing:['Other piece']};
    const tip=instrumentTip(state);
    assert.ok(tip?.title&&tip.detail,kind);
    assert.notEqual(tip.action,'finish',kind);
    assert.doesNotMatch(tip.detail,/other piece|finish setup|missing|complete the setup/iu);
    for(const query of ['can I run this pinned?', 'why can’t I graph?', 'do I need to finish a setup?']){
      const hits=find(query,state);
      assert.ok(hits.length);
      assert.ok(hits.every(hit=>hit.action!=='finish'&&hit.action!=='release'),kind);
      assert.doesNotMatch(hits[0].detail,/other piece|unpinned body|finish setup/i)
    }
  }
  assert.equal(instrumentTip({selected:{kind:'Cart'}}),null);
  assert.equal(top('I need a lens setup').type,'kit');
  assert.equal(top('I still need setup').id,'standalone')
});

test('Pip aims the existing ray box into water before suggesting any new equipment',()=>{
  const pair={workspace:'mechanics',mode:'design',selected:{kind:'RayBox',locked:true},missing:['Optical media','Protractor'],canAimWater:true};
  for(const query of ['refraction','water refraction','how to aim?', 'shine a light on water','ray box and beaker','why isn’t my ray box working?','光线折射']){
    const hit=top(query,pair);
    assert.equal(hit.action,'aimWater',query);
    assert.doesNotMatch(hit.detail,/protractor|optical media|guided|setup/i)
  }
  assert.equal(instrumentTip(pair).action,'aimWater');
  assert.equal(instrumentTip({...pair,selected:{kind:'GraduatedBeaker'}}).action,'aimWater');
  assert.equal(top('refraction',{...pair,mode:'run'}).action,undefined);
  assert.equal(top('refraction',{...pair,canAimWater:false}).action,'refraction');
  assert.equal(top('Ray box',pair).id,'RayBox');
  assert.equal(top('Refraction setup',pair).type,'kit');
  assert.equal(top('Refraction setup',pair).id,'refraction')
});
