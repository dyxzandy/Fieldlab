import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Body,Box,Quaternion,Sphere,Vec3} from 'cannon-es';
import {make,layout} from './model.js';
import {start,advance} from './dynamics.js';
import {gateFrame,gateBoxes,gateReading} from './gate.js';

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' vs '+y);
const zeroG={gravity:0,gravityX:0,gravityZ:0,rails:false,friction:0,bounce:.2};
test('The five photogate solids leave the opening clear at the size limits',()=>{
  for(const length of [.0275,.055,.165])for(const width of [.13,.26,.78])for(const height of [.115,.23,.69]){
    const p={length,width,height};
    const [bridge,leftFoot,left,rightFoot,right]=gateBoxes(p);
    const {beams}=gateFrame(p);
    near(bridge.y+bridge.height/2,height);
    near(bridge.width,width);near(bridge.length,length);
    for(const [foot,post] of [[leftFoot,left],[rightFoot,right]]){
      near(Math.abs(foot.z)+foot.width/2,width/2);
      near(foot.y-foot.height/2,0);
      near(foot.y+foot.height/2,post.y-post.height/2);
      near(post.y+post.height/2,bridge.y-bridge.height/2);
      for(const shape of [foot,post])assert.ok(Math.abs(shape.z)-shape.width/2>0);
      for(const y of beams)assert.ok(y>foot.height&&y<height-bridge.height)
    }
  }
});

function sweep(p,shape,y,z=0){
  const origin=new Vec3(-12,.4,7);
  const orientation=new Quaternion().setFromEuler(.25,.6,-.4);
  const g={p,q:orientation.conjugate(),origin};
  const b=new Body({mass:1,shape,quaternion:orientation});
  b.velocity.set(3,4,0);
  const at=x=>orientation.vmult(new Vec3(x,y,z)).vadd(origin);
  b.previousPosition.copy(at(-.02));b.position.copy(at(.06));
  gateReading(g,b,1,.04);
  return b
}
test('Only a real optical interruption at a scaled, rotated gate records a passage',()=>{
  const p={...make('Gate',1),scale:2};
  sweep(p,new Sphere(.006),.142);
  assert.equal(p.gateCount,0,'a tiny body missed the beam array');
  sweep(p,new Sphere(.006),.1012,.28);
  assert.equal(p.gateCount,0,'the beams end at the receivers');
  sweep(p,new Sphere(.006),.1012);
  assert.equal(p.gateCount,1);
  near(p.gateTime,1.01);near(p.gateSpeed,5);
  sweep(p,new Box(new Vec3(.016,.069,.05)),.095);
  assert.equal(p.gateCount,2,'one crossing interrupts two beams but counts once')
});

function trial(z,y,diameter){
  const p=make('Gate',1);
  const ball={...make('Ball',2,-.15,z),length:.05,scale:diameter/.05,lift:y-diameter/2,speed:2};
  const sim=start(layout([p,ball]),zeroG);
  for(let i=0;i<40;i++)assert.ok(advance(sim,1/240));
  return {p,ball}
}
test('A ball rebounds from each solid section of a photogate and crosses an open beam unimpeded',()=>{
  for(const [z,y,d] of [[.1245,.00625,.0125],[-.1245,.05,.025],[0,.221,.025]]){
    const {p,ball}=trial(z,y,d);
    assert.ok(ball.vx<0&&ball.x<0,'solid section at y='+y);
    assert.equal(p.gateCount,0)
  }
  const {p,ball}=trial(0,.05,.025);
  near(ball.vx,2);
  assert.equal(p.gateCount,1);
  near(p.gateTime,.075);near(p.gateSpeed,2)
});
