import {test} from 'node:test';
import assert from 'node:assert/strict';
import {induction} from './induction.js';

const initial=(lab,i=6)=>Object.fromEntries(lab.controls.map(row=>[row[0],row[i]]));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' ≠ '+b);
function handles(lab,values){
  const pins={};
  const ctx=new Proxy({},{get:(c,k)=>c[k]??(()=>{})});
  lab.draw(ctx,640,420,values,.55,pin=>{pins[pin.key]=pin});
  return pins
}
function edit(lab,start,key,dx,dy){
  const move=handles(lab,start)[key].map({start,dx,dy});
  return {...start,...move}
}
test('Every electromagnetic control has a distinct reachable grip across its range',()=>{
  for(const lab of induction)for(const i of [3,4,6]){
    const start=Object.freeze(initial(lab,i)),pins=handles(lab,start);
    for(const [key] of lab.controls){
      const p=pins[key];
      assert.ok(p && p.hint && p.x>=0 && p.x<=600 && p.y>=0 && p.y<=340,key);
      near(edit(lab,start,key,0,0)[key],start[key]);
      assert.notEqual(edit(lab,start,key,4,-4)[key],start[key]);
      for(const q of Object.values(pins)){
        if(p!==q)assert.ok(Math.abs(q.x-p.x)>p.w/2 || Math.abs(q.y-p.y)>p.h/2,key+' covers '+q.key)
      }
    }
  }
});
test('Resizing the rotating coil doubles flux and adjusting its resistor halves current',()=>{
  const lab=induction[0],v=initial(lab),baseline=lab.measure(v);
  const expanded=edit(lab,v,'area',0,65*(1-Math.SQRT1_2));
  near(lab.measure(expanded)[0][1],baseline[0][1]*2);
  const resistance=edit(lab,v,'resistance',v.resistance/4.5,0);
  near(lab.measure(resistance)[3][1],baseline[3][1]/2);
  const stopped=edit(lab,v,'rate',-144*v.rate/5,0);
  near(lab.measure(stopped)[1][1],0)
});
test('Winding motion follows the pointer and can balance the transformer',()=>{
  const lab=induction[1],v=initial(lab),dy=-(v.primary-v.secondary)*60/450;
  const balanced=edit(lab,v,'secondary',0,dy);
  near(handles(lab,balanced).secondary.y,handles(lab,v).secondary.y+dy);
  near(lab.measure(balanced)[1][1],v.voltage)
});
test('A longer wavelength or more retarding voltage can each stop photocurrent',()=>{
  const lab=induction[2],v=initial(lab);
  assert.ok(lab.measure(v)[4][1]>0);
  near(lab.measure(edit(lab,v,'wavelength',80,0))[4][1],0);
  near(lab.measure(edit(lab,v,'bias',24,0))[4][1],0)
});
