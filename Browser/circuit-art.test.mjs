import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Resvg} from '@resvg/resvg-js';
import {PerspectiveCamera,Scene} from 'three';
import {add,preset,names} from './circuit.js';
import {componentLabel,ledLevel} from './circuit-art.js';
import {drawCircuit} from './circuit-draw.js';
import {schematic} from './diagrams.js';
import {View} from './view.js';

const kinds=['Capacitor','Inductor','Diode','LED','Fuse','Thermistor','LDR'];
function fixtures(){
  const c=preset(4);
  for(const [i,kind] of kinds.entries()){
    const p=add(c,kind,{x:.35*(i%4-1.5),z:i<4?.13:-.13});
    assert.ok(p,kind)
  }
  return c
}

test('Each additional component has an SVG shelf icon, distinct symbol and correct units',()=>{
  const c=fixtures();
  for(const kind of kinds){
    const icon=readFileSync(new URL('./art/'+kind+'.svg',import.meta.url));
    const image=new Resvg(icon).render();
    assert.equal(image.width,100);assert.equal(image.height,70);
    assert.ok(image.pixels.some(v=>v>0))
  }
  for(let i=5;i<names.length;i++){
    const setup=preset(i),svg=schematic(setup);
    assert.equal((svg.match(/data-lead=/g)||[]).length,setup.wires.length,names[i]);
    if(setup.parts.some(p=>p.tripped))assert.ok(svg.includes('>Open</text>'));
    const meter=setup.parts.find(p=>p.kind==='Ammeter');
    if(meter&&Math.abs(meter.current)>.00001&&Math.abs(meter.current)<.01)
      assert.ok(svg.includes('>'+meter.current.toFixed(5)+' A</text>'))
  }
  for(const yaw of [0,90,180,270]){
    for(const p of c.parts)p.yaw=yaw;
    const svg=schematic(c);
    assert.doesNotMatch(svg,/undefined|NaN|Infinity/);
    for(const [i,code] of ['C','L','D','LED','F','RT','LDR'].entries()){
      assert.ok(svg.includes('>'+code+(i+1)+'</text>'));
      assert.ok(svg.includes('>'+componentLabel(c.parts[i])+'</text>'))
    }
    assert.equal(new Resvg(svg).render().width,1120)
  }
});

test('LED and fuse reflect current, polarity, fault and trip state',()=>{
  const led={kind:'LED',current:.02};
  assert.equal(ledLevel(led,false),1);
  assert.equal(ledLevel(led,true),0);
  led.current=-.02;assert.equal(ledLevel(led,false),0);
  led.current=.005;assert.equal(ledLevel(led,false),.5);
  assert.equal(componentLabel({kind:'Fuse',tripped:true}),'OPEN')
});

test('Both renderers support all seven additions at changed scale and orientation',t=>{
  const painted=[],swatch={addColorStop(){}};
  const ctx={beginPath(){},roundRect(){},fill(){},clearRect(){},stroke(){},lineTo(){},
    quadraticCurveTo(){},closePath(){},save(){},restore(){},rotate(){},translate(){},ellipse(){},scale(){},
    createRadialGradient:()=>swatch,createLinearGradient:()=>swatch,fillText(text){painted.push(text)}};
  const prior=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior});
  const view=Object.assign(Object.create(View.prototype),{
    scene:new Scene(),models:new Map(),arrow:{},renderer:{shadowMap:{}},
    canvas:{clientWidth:960,clientHeight:720},camera:new PerspectiveCamera(42,4/3,.01,10),
    elevation:1,setTable(){},guideLayer(){},clearGesture(){},home(){},draw(){}
  });
  view.camera.position.set(0,1.6,.85);view.camera.lookAt(0,0,0);view.camera.updateMatrixWorld();
  const c=fixtures();
  for(const p of c.parts)Object.assign(p,{scaleX:.8,scaleY:1.8,scaleZ:1.25,yaw:30});
  c.parts[3].current=.02;c.parts[4].tripped=true;
  view.circuit(c,1);
  t.after(()=>view.electrical.clear());
  for(const p of c.parts){
    assert.ok(painted.includes(componentLabel(p)));
    assert.equal(view.electrical.models.get(p.id).userData.posts.length,2)
  }
  painted.length=0;
  drawCircuit(ctx,view,v=>{
    const p=v.clone().project(view.camera);return {x:480*(p.x+1),y:360*(1-p.y),z:p.z}
  });
  for(const p of c.parts)assert.ok(painted.includes(componentLabel(p)),p.kind)
});
