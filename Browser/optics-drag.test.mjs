import {test} from 'node:test';
import assert from 'node:assert/strict';
import {optics} from './optics.js';
import {defaults,readInvestigation} from './investigations.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
const width=640,height=420;
function scene(id,patch={}){
  const lab=optics.find(v=>v.id===id);
  const start={...defaults(lab),...patch},pins=[];
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},
    {get:(o,k)=>o[k]??(()=>{})});
  lab.draw(ctx,width,height,start,0,p=>pins.push(p));
  const handle=(key,i=0)=>pins.filter(p=>p.key===key)[i];
  const drag=(key,dx,dy,i)=>{
    const p=handle(key,i);
    const update=p.map({x:p.x+dx,y:p.y+dy,dx,dy,start});
    return scene(id,{...start,...update})
  };
  return {start,pins,handle,drag,outputs:lab.measure(start).map(([,n])=>n)}
}

test('Optics handles stay reachable and preserve settings when grabbed at every range limit',()=>{
  for(const lab of optics)for(let mask=0;mask<2**lab.controls.length;mask++){
    const v=Object.fromEntries(lab.controls.map(([key,,,min,max],i)=>[key,(mask>>i)&1?max:min]));
    const {start,pins}=scene(lab.id,v);
    assert.deepEqual(new Set(pins.map(p=>p.key)),new Set(Object.keys(v)));
    for(const {x,y,hint,map} of pins){
      assert.ok(hint&&x>0&&x<width&&y>0&&y<height,lab.id+' '+hint);
      for(const [key,value] of Object.entries(map({x,y,dx:0,dy:0,start})))near(value,start[key])
    }
  }
});

test('Sliding a lens or mirror changes distance and magnification while the object stays put',()=>{
  for(const id of ['lens','mirror']){
    const initial=scene(id);
    const ten=10*(width-44)/220;
    const slid=initial.drag('position',-ten,0);
    near(slid.start.distance,40);
    near(slid.handle('height').x,initial.handle('height').x);
    near(slid.outputs[1],40);near(slid.outputs[2],-1);
    const raised=slid.drag('height',ten,-10);
    near(raised.start.distance,30);
    near(raised.handle('height').y,slid.handle('height').y-10);
    near(raised.outputs[3],-2*raised.start.height);
    const focus=raised.drag('distance',ten,0);
    assert.equal(focus.outputs[1],null);
    const plane=initial.drag(id==='lens'?'power':'curvature',-126/8,0);
    assert.equal(plane.outputs[0],null);
    const {position,...legacy}=initial.start;
    assert.deepEqual(readInvestigation({id,values:legacy}).values,initial.start)
  }
});

test('Swinging the ray box past the critical ray produces total internal reflection',()=>{
  const incident=scene('refraction',{angle:0,n1:1.5,n2:1});
  const r=height/2-incident.handle('angle').y;
  const tilted=incident.drag('angle',-r*Math.sqrt(.5),r*(1-Math.sqrt(.5)));
  near(tilted.start.angle,45);
  assert.equal(tilted.outputs[0],null);
  near(tilted.outputs[2],100);
  near(tilted.drag('n2',112/3,0).outputs[0],45)
});

test('Double-slit aperture drags mirror each other and screen travel changes the fringe spacing',()=>{
  const initial=scene('interference');
  const right=initial.drag('separation',width*.13*.3,0,1);
  const left=initial.drag('separation',-width*.13*.3,0,0);
  assert.deepEqual(right.outputs,left.outputs);
  near(right.outputs[0]*2,initial.outputs[0]);
  const long=right.drag('distance',0,(height-62)*.15);
  near(long.start.distance,3);
  near(long.outputs[0],initial.outputs[0])
});

test('Stretching the grating changes spacing and moving the screen scales the position',()=>{
  const initial=scene('grating');
  const widthDelta=initial.handle('density').x-width/2;
  const spread=initial.drag('density',widthDelta,0);
  near(spread.start.density,300);
  near(spread.outputs[0],2*initial.outputs[0]);
  const farther=initial.drag('distance',0,initial.handle('distance').y-(initial.handle('density').y-8));
  near(farther.outputs[1],initial.outputs[1]);
  near(farther.outputs[2],2*initial.outputs[2])
});

test('Rotating either end of a polarizer axis gives the same transmission',()=>{
  const crossed=scene('polarizers',{middle:0});
  near(crossed.outputs[3],0);
  for(const sign of [-1,1]){
    const turned=crossed.drag('middle',sign*40,-sign*40);
    near(turned.start.middle,45);near(turned.outputs[3],12.5)
  }
});
