import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout} from './model.js';
import {start,advance} from './dynamics.js';

const environment={gravity:0,gravityX:0,gravityZ:0,rails:false,friction:0,bounce:0};
function trial(parts,frames,gravity=0){
  const sim=start(layout(parts),{...environment,gravity});
  for(let i=0;i<frames;i++)assert.ok(advance(sim,1/240));
  return sim;
}
function near(value,target,tolerance=1e-7){
  assert.ok(Math.abs(value-target)<tolerance,`${value} should be near ${target}`);
}

test('Stretched carts rest on their tyres and stay within the visible wheel track',()=>{
  for(const [length,width,height] of [[.4,.06,.05],[.1,.21,.15]]){
    const c={...make('Cart',1),length,width,height,scale:1.2};
    const {mobile:[body]}=trial([c],120,9.81);
    for(const tyre of body.shapes.slice(1)){
      const radii=tyre.vertices.map(v=>Math.hypot(v.x,v.z));
      near(Math.min(...radii),Math.max(...radii))
    }
    body.updateAABB();
    const {lowerBound:lo,upperBound:hi}=body.aabb;
    near(lo.y,0,.0001);
    near(hi.y,height*c.scale,.0001);
    near(hi.x-lo.x,length*c.scale,.001);
    near(hi.z-lo.z,width*c.scale,.002);
    near(c.velocity,0,.002);
  }
});

test('A photogate records only crossings inside both resized spans',()=>{
  for(const width of [.26,.52])for(const height of [.115,.46]){
    const gate={...make('Gate',1),width,height};
    const ball={...make('Ball',2,-.1,.2),lift:.12,speed:1};
    trial([ball,gate],60);
    const through=width===.52&&height===.46;
    assert.equal(gate.gateCount,through?1:0);
    if(through){
      near(gate.gateTime,.1);
      near(gate.gateSpeed,1);
    }
  }
});

test('Doubling a hoop doubles the rim thickness as well as the outer radius',()=>{
  // The 161 mm opening radius clears a 50 mm ball at 100 mm off centre.
  // Moving its path another 20 mm sideways makes it clip the rim.
  for(const x of [.10,.12]){
    const hoop={...make('Hoop',1),length:.37,height:.37,width:.025,locked:true};
    const ball={...make('Ball',2,x,-.4),lift:.135,sideSpeed:1};
    trial([ball,hoop],120);
    if(x===.10)near(ball.vz,1);
    else assert.ok(ball.vz<.9);
  }
});

test('A miniature moving body cannot skip across a narrow wall between samples',()=>{
  const wall={...make('Wall',1),width:.02,scale:.25,yaw:90};
  const piece={...make('Domino',2,-.105),length:.0125,height:.0675,width:.0315,
    scale:.25,speed:4,locks:62,bounce:0};
  trial([piece,wall],12);
  assert.ok(piece.x<0&&piece.vx<=0);
});
