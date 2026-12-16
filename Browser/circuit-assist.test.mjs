import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEG,WORLD_LIMIT} from './catalog.js';
import {overlap,cornerPose,halfX,halfZ,preset} from './circuit.js';
import {alignCorner,clearCircuit,assistCircuit} from './circuit-assist.js';
import {circuitLab} from './circuit-ui.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} differs from ${b}`);
const part=(id,x,z,yaw=0)=>({id,x,z,yaw});
function local(p,u,v){
  const a=p.yaw*DEG;
  return {x:p.x+u*Math.cos(a)+v*Math.sin(a),z:p.z-u*Math.sin(a)+v*Math.cos(a)}
}

test('Circuit drag aligns scaled edges and centerlines, with exact guide positions',()=>{
  const fixed=[{...part(2,.7,.3,90),scaleZ:2}];
  const p=part(1,.411,.304);
  const result=assistCircuit([p],fixed,p,.008);
  near(result.parts[0].x,.415);near(result.guides.x,.55);
  near(result.parts[0].z,.3);near(result.guides.z,.3);
  assert.deepEqual(assistCircuit([p],fixed,p,.003),{parts:[p],guides:{}});
  assert.deepEqual(assistCircuit([p],[{...fixed[0],x:50}],p,.008),{parts:[p],guides:{}});
  assert.deepEqual(p,part(1,.411,.304))
});

test('The nearest clear point can lie at a corner formed by two blockers',()=>{
  const moving=[part(1,0,0)],fixed=[part(2,.24,0),part(3,0,.13)];
  const [q]=clearCircuit(moving,fixed);
  near(q.x,-.03);near(q.z,-.02);
  assert.ok(fixed.every(s=>!overlap(q,s)));
  const atLimit=[part(4,WORLD_LIMIT,0)],other=[part(5,WORLD_LIMIT-.25,0)];
  const [edge]=clearCircuit(atLimit,other);
  near(edge.x,WORLD_LIMIT);near(Math.abs(edge.z),.15);
  assert.ok(!overlap(edge,other[0]))
});

test('A rotated multi-selection slides along a rotated obstruction as one body',()=>{
  for(const angle of [0,9,47,90,133,190,270,320]){
    const p=part(1,2,-3,angle),neighbor={...p,id:2,...local(p,.23,0)};
    const group=[p,{...p,id:3,...local(p,-.4,.23)}];
    const [a,b]=clearCircuit(group,[neighbor]);
    const target=local(p,-.04,0);
    near(a.x,target.x);near(a.z,target.z);
    near(a.x-b.x,p.x-group[1].x);near(a.z-b.z,p.z-group[1].z);
    assert.ok(!overlap(a,neighbor)&&!overlap(b,neighbor));
    assert.deepEqual(p,part(1,2,-3,angle))
  }
});

test('Corner alignment preserves the opposite corner, locked ratios and independent axes',()=>{
  for(const yaw of [0,42,90,320])for(const side of [-1,1]){
    const p=part(1,1,2,yaw),q={...p,id:2,...local(p,.39*side,0)};
    const request={length:.383,width:.21,...local(p,.0565*side,.03)};
    const aligned=alignCorner(p,[p,q],request,.008);
    const applied=cornerPose({parts:[p,q]},1,aligned);
    near(2*halfX(applied),.39);near(2*halfZ(applied),.21);
    const before=local(p,-side*halfX(p),-halfZ(p)),after=local(applied,-side*halfX(applied),-halfZ(applied));
    near(before.x,after.x);near(before.z,after.z);
    assert.ok(!overlap(applied,q));
    assert.equal(alignCorner(p,[p,q],request,0),request);
    const locked={...request,proportional:true};
    assert.equal(alignCorner(p,[p,q],locked,.008),locked)
  }
});

test('Assisted circuit drags keep wires, meter values, undo and grid or temporary overrides',t=>{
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
  let tolerance=.01,guides;
  const empty=()=>'';
  const dc=circuitLab({$,$$:()=>[],icon:empty,pic:empty,controls:empty,mark:empty,copy:structuredClone,
    assistTolerance:()=>tolerance,guide:(p,items,isDevice,lines)=>{guides=lines}});
  dc.enter();
  const before=preset(0),p=dc.picked();
  dc.drag(p.id,.051,.253,true);near(p.x,.051);near(p.z,.253);
  tolerance=0;dc.drag(p.id,.052,.248);near(p.x,.052);near(p.z,.248);
  tolerance=.01;dc.drag(p.id,.052,.248);near(p.x,.045);near(p.z,.245);
  near(guides.x,.045);near(guides.z,.245);
  dc.drag(p.id,-.08,.245);dc.end();
  near(p.x,-.045);near(p.z,.245);
  assert.deepEqual(dc.design().wires,before.wires);
  near(dc.design().parts[2].current,.06);
  dc.undo();assert.deepEqual(dc.design(),before);assert.ok($('#undo').disabled)
});
