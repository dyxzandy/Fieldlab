import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,tick} from './model.js';
import {runBlocker} from './sandbox.js';
import {potentialPair,planWaterPose} from './beam-placement.js';
import {spatialLight} from './spatial-optics.js';
import {environment} from './lessons.js';
import {instrumentReadings} from './instrument-data.js';
import {decodeDesign,encodeDesign} from './design-files.js';
import {plotDefaults} from './plots.js';

const settings=environment(4);
const readings=parts=>instrumentReadings(parts,parts.find(q=>q.kind==='RayBox'),spatialLight(parts));

test('The first graph of an unobstructed ray shows a detectable quantity',()=>{
  const box=make('RayBox',1),parts=layout([box]);
  const trace=readings(parts);
  assert.equal(trace.find(t=>t.id==='incidence').value,null);
  const {metric,compare}=plotDefaults({...box,freeBeam:true});
  assert.equal(metric,'beamElevation');
  assert.equal(compare,'none');
  assert.equal(trace.find(t=>t.id===metric).value,90);
  assert.equal(plotDefaults({...box,freeBeam:false}).compare,'metric:refraction')
});

test('Ray and beaker work in either order, through design round-trip and a fixed-only trial',()=>{
  for(const reverse of [false,true]){
    const box=make('RayBox',reverse?1:2),v=make('GraduatedBeaker',reverse?2:1,.35,.04);
    const parts=layout(reverse?[box,v]:[v,box]);
    const before=structuredClone(parts);
    const pose=planWaterPose(parts,box,v,settings);
    assert.deepEqual(parts,before);
    Object.assign(box,pose);layout(parts);
    assert.ok(box.locked&&v.locked);
    assert.equal(runBlocker(parts,settings,p=>p.kind),null);
    const saved=encodeDesign({parts,lesson:4,settings});
    const loaded=layout(decodeDesign(saved).data.parts);
    assert.equal(loaded.length,2);
    for(const h of [null,0,1/240,1/240]){
      if(h!==null)tick(loaded,h,settings);
      const [incidence,refraction]=readings(loaded);
      assert.ok(Math.abs(incidence.value-35)<1e-6);
      assert.ok(Math.abs(refraction.value-25.486)<.001)
    }
  }
});

test('Nearest suitable pair skips empty water and preserves the selected instrument',()=>{
  const dry=make('GraduatedBeaker',1,.12,0),v=make('CoolBeaker',2,-.7,0),other=make('HotBeaker',3,1,0);
  dry.waterFill=0;
  const box=make('RayBox',4),far=make('RayBox',5,1.3,0);
  const parts=layout([dry,v,other,box,far]);
  assert.deepEqual(potentialPair(parts,box),{box,vessel:v});
  assert.deepEqual(potentialPair(parts,other),{box:far,vessel:other});
  assert.ok(!potentialPair(parts,dry).vessel);
  assert.throws(()=>planWaterPose(parts,box,dry,settings),/Add water/)
});

test('A second box approaches the other side without moving the first',()=>{
  const v=make('GraduatedBeaker',1),a=make('RayBox',2,.6),b=make('RayBox',3,-.6);
  const parts=layout([v,a,b]);
  Object.assign(a,planWaterPose(parts,a,v,settings));layout(parts);
  const before=structuredClone(parts);
  const pose=planWaterPose(parts,b,v,settings);
  assert.deepEqual(parts,before);
  assert.notEqual(pose.yaw,a.yaw);
  Object.assign(b,pose);layout(parts);
  for(const source of [a,b])assert.ok(spatialLight(parts).some(r=>r.sourceId===source.id&&r.refraction?.id===v.id))
});
