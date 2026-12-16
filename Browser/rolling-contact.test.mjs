import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,tick} from './model.js';
import {cartGeometry} from './colliders.js';
import {freeBody} from './diagrams.js';

const env={gravity:9.81,gravityX:0,gravityZ:0,friction:.35,bounce:.35,rails:false};
const run=(parts,seconds,g=env)=>{
  for(let i=0;i<Math.round(240*seconds);i++)assert.ok(tick(parts,1/240,g))
};
const near=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b+' ± '+tol);
function pureRolling(kind,x=0,z=0,speed=1,scale=1){
  const p=make(kind,1,x,z);
  return Object.assign(p,{speed,scale,spinZ:-speed*360/(Math.PI*p.length*scale)})
}

test('A wheel and a hollow hoop roll without striking their own polygon corners',()=>{
  for(const kind of ['Wheel','Hoop'])for(const yaw of [0,30,90]){
    const p=pureRolling(kind,0,0,yaw?.6:1,yaw?.8:1);
    p.yaw=yaw;
    run(layout([p]),2);
    const angle=yaw*Math.PI/180;
    near(p.cx,2*p.speed*Math.cos(angle));
    near(p.cz,-2*p.speed*Math.sin(angle));
    near(p.cy,p.height*p.scale/2);
    near(p.vy,0);
    near(p.velocity,p.speed);
    near(Math.hypot(p.wx,p.wy,p.wz),Math.abs(p.spinZ)*Math.PI/180)
  }
});

test('No-slip acceleration on a slope follows each shape’s own rotational inertia',()=>{
  for(const [kind,ratio] of [['Wheel',.5],['Hoop',.9],['Ball',.4]]){
    const p=make(kind,1,-.3);
    const r=Object.assign(make('Ramp',2),{angle:15,length:1,mu:.55});
    run(layout([p,r]),.5);
    near(p.velocity,.5*env.gravity*Math.sin(Math.PI/12)/(1+ratio));
    near(p.velocity,-p.wz*p.length/2)
  }
});

test('A round rim can slide on a smooth surface or tip over onto its side',()=>{
  for(const kind of ['Wheel','Hoop']){
    const p=make(kind,1);p.speed=.7;
    run(layout([p]),.7,{...env,friction:0});
    near(p.cx,.49);near(p.wz,0);
    const tipped=make(kind,1);tipped.sideSpeed=1;
    run(layout([tipped]),2);
    near(tipped.cy,tipped.width/2)
  }
});

test('Rolling across a deck ends at the edge, and a hoop stays hollow',()=>{
  const wheel=pureRolling('Wheel',-.3,0,.6);
  const platform=Object.assign(make('Platform',2),{length:1,height:.15});
  const a=layout([wheel,platform]);
  run(a,1);near(wheel.cx,.3);near(wheel.cy,.15+wheel.height/2);
  run(a,1);assert.ok(wheel.cx>.5);assert.ok(wheel.cy<.1);
  const hoop=make('Hoop',1);
  const ball=Object.assign(make('Ball',2,0,-.4),{sideSpeed:1,free:true,lift:(hoop.height-.1)/2});
  run(layout([hoop,ball]),.8,{...env,gravity:0});
  near(ball.cz,.4);near(ball.vz,1);near(hoop.velocity,0)
});

test('Cart rolling resistance is distinct from sideways skid and deck friction',()=>{
  for(const yaw of [0,90]){
    for(const options of [{speed:1},{sideSpeed:1},{speed:1,tilt:180}]){
      const p=Object.assign(make('Cart',1),options,{yaw});
      run(layout([p]),.5);
      if(options.sideSpeed||options.tilt){
        near(Math.hypot(p.cx,p.cz),1/(2*env.gravity*env.friction),.004);
        near(p.wheelTurn,0,.005)
      }else{
        near(p.velocity,1-.12*env.gravity*env.friction*.5);
        near(p.wheelTurn*cartGeometry(p).radius,Math.hypot(p.cx,p.cz))
      }
      assert.equal(JSON.stringify(p).includes('wheelTurn'),false)
    }
  }
});

test('Sideways static grip holds a cart against a small shove even as it rolls',()=>{
  const p=Object.assign(make('Cart',1),{speed:1,sideForce:.6});
  const a=layout([p]);
  assert.match(freeBody(a,p,env,'XZ'),/0.634/);
  run(a,.5);
  near(p.cz,0);
  assert.ok(p.cx>.4)
});

test('A belt drives the wheels of a stationary cart, but flight cannot start wheel rotation',()=>{
  const p=make('Cart',1),belt=make('Conveyor',2);
  p.locks=1;
  run(layout([p,belt]),.2);
  near(p.cx,0);near(p.wheelTurn*cartGeometry(p).radius,-belt.speed*.2);
  const airborne=Object.assign(make('Cart',1),{speed:1,lift:.5});
  run(layout([airborne]),.2);
  near(airborne.cx,.2);near(airborne.wheelTurn,0);
  const coast=Object.assign(make('Cart',1),{speed:1});
  run(layout([coast]),.2,{...env,friction:0});
  near(coast.wheelTurn*cartGeometry(coast).radius,.2)
});
