import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matter} from './matter.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
// The editor converts pointer input to the instrument's drawing coordinates.
function apparatus(id,params={}){
  const lab=matter.find(l=>l.id===id);
  const values={...Object.fromEntries(lab.controls.map(([key,,,,,,start])=>[key,start])),...params};
  const pins=[];
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(target,key)=>target[key]??(()=>{})});
  lab.draw(ctx,600,380,values,.3,p=>pins.push(p));
  function drag(key,dx,dy,index=0){
    const p=pins.filter(p=>p.key===key)[index];
    const change=p.map({dx,dy,x:p.x+dx,y:p.y+dy,start:values});
    return apparatus(id,{...values,...change});
  }
  return {pins,values,drag,measurements:lab.measure(values).map(row=>row[1])}
}

test('Thermal and fluid instruments have stable drag origins at both limits for every setting',()=>{
  for(const lab of matter){
    for(let mask=0;mask<2**lab.controls.length;mask++){
      const start=Object.fromEntries(lab.controls.map(([key,,,min,max],i)=>[key,(mask>>i)&1?max:min]));
      const {pins}=apparatus(lab.id,start);
      assert.deepEqual(new Set(pins.map(p=>p.key)),new Set(Object.keys(start)));
      for(const p of pins){
        assert.ok(p.x>0&&p.x<600&&p.y>0&&p.y<380&&p.hint);
        near(p.map({dx:0,dy:0,x:p.x,y:p.y,start})[p.key],start[p.key]);
      }
    }
  }
});

test('Dragging water levels, thermometers and cup wall updates heat balance',()=>{
  const mixed=apparatus('calorimetry').drag('hotMass',0,-25).drag('coldTemp',0,-8);
  near(mixed.values.hotMass,200);
  near(mixed.measurements[0],53);
  const {measurements:[temp,lost,gained,cup]}=mixed.drag('capacity',10,0);
  assert.ok(temp<53&&cup>0);
  near(lost,gained+cup);
});

test('Gas syringe stopper and thumb plate drive the same compression and pressure curve',()=>{
  const gas=apparatus('idealgas');
  for(const i of [0,1]){
    const compressed=gas.drag('volume',-50,0,i);
    near(compressed.measurements[0],gas.measurements[0]*2);
    near(compressed.drag('temperature',60,0).measurements[0],gas.measurements[0]*3);
    near(compressed.drag('amount',0,24).measurements[0],gas.measurements[0]);
  }
});

test('Dragging the submerged block compensates for the rising liquid',()=>{
  const dry=apparatus('buoyancy',{submerged:0});
  const wet=dry.drag('submerged',0,48);
  near(wet.values.submerged,100);
  near(wet.measurements[3],120);
  near(wet.pins[0].y-dry.pins[0].y,48);
  near(wet.drag('volume',0,-8).values.volume,160);
  near(wet.drag('density',0,20).measurements[1],wet.measurements[1]*.8);
  near(wet.drag('mass',0,3.9).measurements[0],wet.measurements[0]+1);
});

test('Both hydraulic pistons, cylinder walls and force arrow preserve volume and work',()=>{
  const lift=apparatus('hydraulics');
  const push=lift.drag('stroke',0,35);
  const pull=lift.drag('stroke',0,-7,1);
  near(push.values.stroke,20);
  assert.deepEqual(push.measurements,pull.measurements);
  const wide=push.drag('outputArea',14.5,0).drag('inputArea',14.5*(Math.sqrt(5)-2),0).drag('force',0,-5);
  near(wide.values.inputArea,4);
  near(wide.values.outputArea,36);
  const [out,,,distance,work]=wide.measurements;
  near(out,720);
  near(100*work,out*distance);
});
