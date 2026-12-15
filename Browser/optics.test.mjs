import {test} from 'node:test';
import assert from 'node:assert/strict';
import {optics} from './optics.js';

const inputs=lab=>Object.fromEntries(lab.controls.map(([k,,,,,,initial])=>[k,initial]));
function measure(id,values={}){
  const lab=optics.find(row=>row.id===id);
  return lab.measure({...inputs(lab),...values}).map(row=>row[1])
}
function near(actual,expected){
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-8,actual+' vs '+expected)
}
test('Thin lens yields an inverted real image beyond focus and an upright virtual image inside',()=>{
  assert.deepEqual(measure('lens',{distance:40}),[20,40,-1,-6]);
  assert.deepEqual(measure('lens',{distance:10}),[20,-20,2,12]);
  assert.deepEqual(measure('lens',{distance:20}),[20,null,null,null]);
  const [f,q,m]=measure('lens',{power:-5,distance:40});
  near(f,-20);near(q,-40/3);near(m,1/3)
});
test('Mirrors follow f = R/2 and preserve image size in the plane limit',()=>{
  assert.deepEqual(measure('mirror',{distance:40,curvature:2.5}),[20,40,-1,-6]);
  assert.deepEqual(measure('mirror',{curvature:0}),[null,-50,1,6]);
  const [f,q,m]=measure('mirror',{curvature:-5});
  near(f,-10);near(q,-50/6);near(m,1/6)
});
test('Refraction at a lossless interface conserves power and obeys Snell’s law',()=>{
  const [r,critical,reflected,transmitted]=measure('refraction',{angle:30});
  near(Math.sin(r*Math.PI/180),1/3);assert.equal(critical,null);
  near(transmitted+reflected,100);near(measure('refraction',{angle:0})[2],4);
  const [t,c,R,T]=measure('refraction',{n1:1.5,n2:1,angle:45});
  assert.equal(t,null);near(c,41.810314895778596);near(R,100);near(T,0)
});
test('Double slit reports exact far-field bright position and small-angle spacing in mm',()=>{
  const [spacing,y,angle,path]=measure('interference',{wavelength:500,separation:.2,distance:2,order:3});
  near(spacing,5);near(y,2000*Math.tan(angle*Math.PI/180));near(path,1500);
  near(Math.sin(angle*Math.PI/180),.0075);
  assert.ok(y>3*spacing)
});
test('Diffraction grating distinguishes a grazing ray from an absent order',()=>{
  const settings={wavelength:500,density:1000,distance:100};
  const [d,theta,y,max]=measure('grating',settings);
  near(d,1);near(theta,30);near(y,100/Math.sqrt(3));near(max,2);
  assert.deepEqual(measure('grating',{...settings,order:2}),[1,90,null,2]);
  assert.deepEqual(measure('grating',{...settings,order:3}),[1,null,null,2])
});
test('Every optics input sweep keeps stable units and omits undefined measurements',()=>{
  for(const lab of optics){
    const v=inputs(lab),units=rows=>rows.map(([k,,unit])=>[k,unit]);
    const baseline=units(lab.measure(v));
    for(const [key,,,min,max,step,initial] of lab.controls){
      assert.ok(step>0&&min<=initial&&initial<=max);
      for(let i=0;i<=Math.round((max-min)/step);i++){
        const a=lab.measure({...v,[key]:min+i*step});
        assert.deepEqual(units(a),baseline);
        assert.ok(a.every(([,value])=>value===null||Number.isFinite(value)))
      }
    }
  }
})
test('An intermediate polarizer transmits light between crossed filters at 45 degrees',()=>{
  assert.deepEqual(measure('polarizers',{middle:0}),[50,50,0,0]);
  const [,middle,final,percent]=measure('polarizers',{middle:45});
  near(middle,25);near(final,12.5);near(percent,12.5);
  assert.deepEqual(measure('polarizers',{first:180,middle:0,last:0}),[50,50,50,50])
})
