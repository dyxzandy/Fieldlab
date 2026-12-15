import {test} from 'node:test';
import assert from 'node:assert/strict';
import {matter} from './matter.js';
import {kits,rigs} from './tools-matter.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
function setup(id,v={},angle=0,scale=1){
  const lab=matter.find(l=>l.id===id);
  const values={...Object.fromEntries(lab.controls.map(c=>[c[0],c[6]])),...v};
  const a=angle*Math.PI/180;
  const parts=rigs[id].place(values).map(([x,z,y=0])=>({
    x:.6+scale*(x*Math.cos(a)+z*Math.sin(a)),z:.5+scale*(z*Math.cos(a)-x*Math.sin(a)),
    y:.2+scale*y,scale,yaw:angle
  }));
  const infer=i=>rigs[id].infer(parts,values,i);
  return {lab,values,parts,infer}
}

test('Fluid and heat kits assign each setting once and permit missing or moved instruments',()=>{
  for(const lab of matter){
    const {id}=lab,rig=rigs[id],{parts,values}=setup(id);
    assert.deepEqual(kits[id].flatMap(p=>p.keys).sort(),lab.controls.map(c=>c[0]).sort());
    assert.equal(kits[id].length,parts.length);
    for(let i=0;i<parts.length;i++){
      const rest=parts.map((p,index)=>index===i?null:p);
      for(const line of rig.lines?.(rest,values,0)||[])assert.ok([...line.a,...line.b].every(Number.isFinite));
      for(let j=0;j<rest.length;j++)if(rest[j])for(const value of Object.values(rig.infer?.(rest,values,j)||{}))
        assert.ok(Number.isFinite(value))
    }
  }
});

test('A syringe plunger sets volume along its rotated axis and halving the volume doubles pressure',()=>{
  for(const angle of [0,90,143,270])for(const scale of [.5,1,2]){
    const {parts,infer,values,lab}=setup('idealgas',{},angle,scale);
    near(infer(1).volume,100);
    const a=angle*Math.PI/180;
    parts[1].x-=.060*Math.cos(a)*scale;
    parts[1].z+=.060*Math.sin(a)*scale;
    near(infer(1).volume,50);
    near(lab.measure({...values,...infer(1)})[0][1],2*lab.measure(values)[0][1])
  }
});

test('Either hydraulic piston sets travel with the correct cross-sectional area ratio',()=>{
  for(const inputArea of [2,10])for(const outputArea of [10,50]){
    const {parts,infer}=setup('hydraulics',{inputArea,outputArea,stroke:12});
    near(infer(1).stroke,12);near(infer(3).stroke,12);
    parts[1].y-=.08;
    parts[3].y+=.08*inputArea/outputArea;
    near(infer(1).stroke,20);near(infer(3).stroke,20)
  }
});

test('Lowering a block accounts for rising water, and moving it out of the beaker removes buoyancy',()=>{
  for(const volume of [50,120,160])for(const submerged of [0,50,100]){
    const {parts,infer,values,lab}=setup('buoyancy',{volume,submerged});
    near(infer(1).submerged,submerged);
    parts[1].x+=.18;
    near(infer(1).submerged,0);
    near(lab.measure({...values,...infer(1)})[1][1],0)
  }
});
