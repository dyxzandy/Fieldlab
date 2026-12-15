import {test} from 'node:test';
import {make,layout,preset} from './model.js';
import {start,advance} from './dynamics.js';
import {fixtureParts,fixtureValues} from './fixture-parts.js';
import {toolPlan,allTools} from './tools.js';
import {labs} from './investigations.js';
import assert from 'node:assert/strict';

const settings={gravity:0,friction:0,bounce:0,rails:false};
test('Every independent 3D instrument has positive solid volumes at all control limits',()=>{
  assert.equal(allTools.length,71);
  for(const lab of labs)for(const index of [3,4,6]){
    const params=Object.fromEntries(lab.controls.map(c=>[c[0],c[index]]));
    const parts=toolPlan([],{id:lab.id,center:{x:0,z:0},values:params},make);
    for(const p of parts){p.yaw=23;p.roll=15;p.width*=.77;p.length*=1.34;p.height*=.81}
    const values=fixtureValues(parts),sim=start(layout(parts),settings);
    for(const p of parts){
      const shapes=fixtureParts(p,values);
      assert.ok(shapes.length>0,p.kind);
      assert.equal(shapes.length,sim.all.get(p.id).shapes.length,p.kind);
      for(const s of shapes){
        assert.ok(s.axes.every(a=>a.length()>0&&Number.isFinite(a.length())),p.kind);
        assert.ok(Number.isFinite(s.offset.length()),p.kind)
      }
      const body=sim.all.get(p.id);body.updateAABB();
      assert.ok(Number.isFinite(body.aabb.upperBound.lengthSquared()),p.kind)
    }
  }
});
test('Frame and platform openings remain clear and a solid overlap is detected before a trial',()=>{
  const p=make('Gate',1),ball=make('Ball',2);
  layout([p,ball]);assert.ok(!p.overlap&&!ball.overlap);
  ball.z=.112;layout([p,ball]);
  assert.ok(p.overlap&&ball.overlap);assert.equal(ball.obstacle,p.id);
  p.yaw=90;layout([p,ball]);assert.ok(!p.overlap);
  const table={...make('Platform',1),height:.16};
  const bead={...make('Marble',2),free:true};
  layout([table,bead]);assert.ok(!bead.overlap);
  bead.x=.176;bead.z=.097;layout([table,bead]);assert.ok(bead.overlap);
  bead.x=bead.z=0;bead.lift=.1;layout([table,bead]);assert.ok(bead.overlap)
});
test('The projectile clears the gate at both speeds in the lab guide',()=>{
  for(const speed of [2,3]){
    const parts=preset(14);parts[0].speed=speed;
    const sim=start(layout(parts),{...settings,gravity:9.81});
    for(let i=0;i<76;i++)advance(sim,1/240);
    const [a,b,gate]=parts;
    assert.equal(gate.gateCount,1);
    assert.ok(Math.abs(gate.gateTime-.60/speed)<1e-6);
    assert.ok(Math.abs(a.y-b.y)<1e-6)
  }
});
test('Open vessels and independently resized bores admit a marble and stop it at the solid walls',()=>{
  const trial=(part,ball,gravity=0,seconds=.8)=>{
    const sim=start(layout([part,ball]),{gravity,friction:0,bounce:0,rails:false});
    for(let i=0;i<Math.round(seconds*240);i++){assert.ok(advance(sim,1/240));ball.minX=Math.min(ball.minX??Infinity,ball.x)}
    return ball
  };
  for(const [sx,sy,sz] of [[1,1,1],[2,.75,1.2],[.65,1.75,1.25]]){
    for(const clear of [true,false]){
      const tube=make('AirColumn',1);tube.length*=sx;tube.height*=sy;tube.width*=sz;
      const ball=trial(tube,{...make('Marble',2,-sx*.5-.12,clear?0:.046*sz),lift:.105*sy-.013,speed:3,scale:.5,bounce:0});
      if(clear)assert.ok(Math.abs(ball.vx-3)<1e-8&&ball.x>.5*sx);
      else assert.ok(ball.vx<1);
    }
    for(const kind of ['GraduatedBeaker','CoolBeaker','HotBeaker','RippleTank']){
      const cup=make(kind,1);cup.length*=sx;cup.height*=sy;cup.width*=sz;
      const bottom=(kind==='RippleTank'?.016:.006)*sy;
      const ball=trial(cup,{...make('Marble',2),lift:.39,bounce:0},9.81);
      assert.ok(Math.abs(ball.y-bottom)<.0005,JSON.stringify({kind,sy,bottom,y:ball.y}))
    }
  }
  const screw=make('GasSyringe',1);
  const bead=trial(screw,{...make('Marble',2,.32),lift:.069,speed:-1,bounce:0});
  assert.ok(Math.abs(bead.minX+.124)<.004);
});
