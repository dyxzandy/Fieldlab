import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cornerPose,halfX,halfZ,overlap,preset} from './circuit.js';
import {circuitLab} from './circuit-ui.js';
import {DEG,WORLD_LIMIT} from './catalog.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} differs from ${b}`);
function local(p,u,v){
  const a=p.yaw*DEG;
  return {x:p.x+u*Math.cos(a)+v*Math.sin(a),z:p.z-u*Math.sin(a)+v*Math.cos(a)}
}
function proposal(p,length,width,sx=1,sz=1){
  return {length,width,...local(p,sx*(length/2-halfX(p)),sz*(width/2-halfZ(p)))}
}
function checkAnchor(p,q,sx=1,sz=1){
  const a=local(p,-sx*halfX(p),-sz*halfZ(p)),b=local(q,-sx*halfX(q),-sz*halfZ(q));
  near(a.x,b.x);near(a.z,b.z)
}

test('Each circuit corner keeps its diagonal partner fixed through rotation and size limits',()=>{
  for(const yaw of [0,37,90,123,270,351])for(const sx of [-1,1])for(const sz of [-1,1]){
    const p={id:1,x:3,z:-8,yaw,scaleX:.88,scaleZ:1.35},c={parts:[p]};
    for(const [length,width,l,w] of [[.36,.22,.36,.22],[1,.01,.675,.075],[0,1,.135,.375]]){
      const q=cornerPose(c,p.id,proposal(p,length,width,sx,sz));
      near(2*halfX(q),l);near(2*halfZ(q),w);
      checkAnchor(p,q,sx,sz)
    }
  }
});

test('A neighbouring device stops one edge and leaves the other free to grow',()=>{
  for(const yaw of [0,31,90,278]){
    const p={id:1,x:.4,z:-.2,yaw};
    const other={id:2,...local(p,.35,0),yaw};
    const q=cornerPose({parts:[p,other]},p.id,proposal(p,.54,.30));
    near(2*halfX(q),.35);near(2*halfZ(q),.30);
    assert.ok(!overlap(q,other));
    checkAnchor(p,q)
  }
});

test('Corner proposals stay within the design envelope and reject invalid coordinates',()=>{
  const p={id:1,x:WORLD_LIMIT-.03,z:0,yaw:0},c={parts:[p]};
  const q=cornerPose(c,1,proposal(p,.54,.225));
  near(q.x,WORLD_LIMIT);assert.ok(q.x<=WORLD_LIMIT);
  near(2*halfX(q),.33);near(2*halfZ(q),.225);
  checkAnchor(p,q);
  assert.equal(cornerPose(c,1,{...proposal(p,.3,.15),x:Infinity}),null);
  assert.equal(cornerPose(c,7,proposal(p,.3,.15)),null)
});

// Exercise the real controller and undo stack, supplying inert inspector nodes.
function controller(t){
  const prior=globalThis.document,nodes=new Map();
  const $=selector=>{
    if(!nodes.has(selector))nodes.set(selector,{
      dataset:{},children:[],style:{setProperty(){}},classList:{toggle(){}},setAttribute(){},
      querySelector:$,querySelectorAll:()=>[],min:50,max:250
    });
    return nodes.get(selector)
  };
  globalThis.document={querySelector:$};
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior});
  const empty=()=>'';
  const dc=circuitLab({$,$$:()=>[],icon:empty,pic:empty,controls:empty,mark:empty,copy:structuredClone});
  dc.enter();
  return {dc,$}
}

test('Circuit corner preview updates mounted fields and groups every movement into one undo',t=>{
  const {dc,$}=controller(t);
  const before=preset(0),p=before.parts[1];
  $('#sizeDC').onclick();
  assert.match($('#inspect').innerHTML,/id="keepProportions">/);
  const tx=dc.beginCorner(p.id);
  for(const length of [.3,.42,.54])tx.update(proposal(p,length,.18));
  assert.equal($('#s-scaleX').value,200);assert.equal($('#s-scaleZ').value,120);
  tx.finish();tx.finish();
  const after=structuredClone(dc.design()),resistor=after.parts[1];
  checkAnchor(p,resistor);
  assert.deepEqual(after.wires,before.wires);
  assert.deepEqual({...resistor,x:p.x,z:p.z,scaleX:1,scaleZ:1},p);
  assert.equal(after.parts[2].current,.06);
  dc.undo();assert.deepEqual(dc.design(),before);assert.ok($('#undo').disabled);
  dc.undo(true);assert.deepEqual(dc.design(),after);
  $('#poseDC').onclick();
  const drag=dc.beginCorner(p.id);
  drag.update(proposal(resistor,.405,.18));
  near(+$('#dc-x').value,Number(dc.design().parts[1].x.toFixed(3)));
  drag.finish(true);
  assert.deepEqual(dc.design(),after)
});

test('Cancelled and empty circuit drags preserve history, and wiring blocks resizing',t=>{
  const {dc,$}=controller(t),p=preset(0).parts[1];
  assert.equal(dc.beginCorner(1),null);
  assert.ok(dc.canCorner(p.id));
  dc.beginCorner(p.id).finish();
  assert.ok($('#undo').disabled);
  const first=dc.beginCorner(p.id);
  first.update(proposal(p,.40,.20));first.finish();
  dc.undo();
  const drag=dc.beginCorner(p.id);
  assert.equal(dc.beginCorner(p.id),null);
  drag.update(proposal(p,.35,.2));drag.finish(true);
  drag.update(proposal(p,.43,.21));
  assert.ok($('#undo').disabled);assert.ok(!$('#redo').disabled);
  assert.deepEqual(dc.design(),preset(0));
  dc.terminal(4);
  assert.equal(dc.canCorner(p.id),false);
  assert.equal(dc.beginCorner(p.id),null);
  dc.terminal(-1);
  assert.ok(dc.canCorner(p.id))
});

test('Locked circuit corners preserve the scale ratios including when stopped at a neighbouring part',()=>{
  const p={id:1,x:0,z:0,yaw:0,scaleX:1.1,scaleY:.9,scaleZ:1.2};
  const c={parts:[p,{...p,x:.42,id:2}]};
  const target={...proposal(p,.27*2.2,.15*2.4),proportional:true};
  const q=cornerPose(c,p.id,target);
  assert.ok(q.scaleX>p.scaleX&&q.scaleX<2.2);
  near(q.scaleX/p.scaleX,q.scaleY/p.scaleY);near(q.scaleZ/p.scaleZ,q.scaleY/p.scaleY);
  checkAnchor(p,q)
});
