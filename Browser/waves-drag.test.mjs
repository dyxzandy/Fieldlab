import {test} from 'node:test';
import assert from 'node:assert/strict';
import {waves} from './waves.js';
import {defaults,readInvestigation} from './investigations.js';
import {changeSettings} from './lab-pins.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} vs ${expected}`);
const imageContext={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
const ctx=new Proxy({
  createLinearGradient:()=>({addColorStop(){}}),
  canvas:{ownerDocument:{createElement:()=>({getContext:()=>imageContext})}}
},{get:(obj,key)=>obj[key]??(()=>{})});
function instrument(id,overrides={}){
  const lab=waves.find(l=>l.id===id),v={...defaults(lab),...overrides},pins=[];
  lab.draw(ctx,640,420,v,.4,p=>pins.push(p));
  const pin=(key,i=0)=>pins.filter(p=>p.key===key)[i];
  function drag(key,dx,dy,i){
    const p=pin(key,i),next={...v};
    changeSettings(lab,next,p.map({x:p.x+dx,y:p.y+dy,dx,dy,start:v}));
    return instrument(id,next)
  }
  return {v,pin,pins,drag,readings:lab.measure(v).map(m=>m[1])}
}

test('Every setting on the string, tube, pulley, field and tank can be changed on the apparatus',()=>{
  for(const lab of waves){
    const {pins,v}=instrument(lab.id),adjustable=new Set();
    for(const p of pins){
      const {x,y}=p;
      assert.ok(x>0&&x<640&&y>0&&y<420&&p.hint,lab.id+' '+p.key);
      for(const [k,val] of Object.entries(p.map({x,y,dx:0,dy:0,start:v})))near(val,v[k]);
      for(const [dx,dy] of [[20,0],[-20,0],[0,20],[0,-20]]){
        const after={...v};
        changeSettings(lab,after,p.map({x:x+dx,y:y+dy,dx,dy,start:v}));
        for(const k of Object.keys(v))if(v[k]!==after[k])adjustable.add(k)
      }
    }
    assert.deepEqual(adjustable,new Set(Object.keys(v)),lab.id)
  }
});

test('The clamp and piston move with the pointer and doubling resonator length halves frequency',()=>{
  for(const id of ['string','resonance']){
    const initial=instrument(id),extended=instrument(id,{length:initial.v.length*2});
    const dx=extended.pin('length').x-initial.pin('length').x;
    assert.ok(dx>0);
    const moved=initial.drag('length',dx,0);
    near(moved.pin('length').x,extended.pin('length').x);
    near(moved.readings[2],initial.readings[2]/2)
  }
});

test('A two-axis ripple probe samples both paths and dragging either dipper changes spacing symmetrically',()=>{
  const tank=instrument('ripple',{spacing:20,x:0,y:15,lambda:4});
  const scale=(tank.pin('spacing',1).x-tank.pin('spacing').x)/20;
  const atNode=tank.drag('x',10*scale,0);
  near(atNode.readings[3],0);
  const below=atNode.drag('x',0,5*scale);
  near(below.readings[0],Math.hypot(20,20));near(below.readings[1],20);
  for(const i of [0,1])near(tank.drag('spacing',i?scale:-scale,0,i).v.spacing,22)
});

test('Rotating the charge pair turns the field vector without changing force or field magnitude',()=>{
  const pair=instrument('charges'),arm=pair.pin('distance',1).x-pair.pin('x').x;
  const turned=pair.drag('distance',-arm,-arm,1);
  near(turned.v.angle,90);
  near(turned.readings[0],pair.readings[0]);
  near(turned.readings[2],0);near(turned.readings[4],pair.readings[2]);
  near(turned.readings[5],pair.readings[5]);
  const onCharge=turned.drag('x',0,-arm);
  assert.deepEqual(onCharge.readings.slice(2),[null,null,null,null]);
  assert.ok(onCharge.drag('x',1,1).readings.every(Number.isFinite));
  near(pair.drag('distance',arm,0,1).readings[0],pair.readings[0]/4)
});

test('The ruler stop sets real pulley travel and the mass handles can balance the system',()=>{
  const pulley=instrument('pulley');
  const balanced=pulley.drag('left',0,20);
  near(balanced.readings[0],0);assert.equal(balanced.readings[2],null);
  const longer=pulley.drag('drop',0,200);
  near(longer.v.drop,100);
  near(longer.readings[2],pulley.readings[2]*Math.SQRT2)
});

test('Saved one-axis probes load at their original sampling positions',()=>{
  for(const id of ['ripple','charges']){
    const lab=waves.find(l=>l.id===id),values=defaults(lab);
    for(const key of lab.optional)delete values[key];
    const loaded=readInvestigation({id,values});
    assert.deepEqual(loaded.values,defaults(lab));
    assert.deepEqual(lab.measure(loaded.values),lab.measure(values));
    assert.throws(()=>readInvestigation({id,values:{...values,y:null}}))
  }
});
