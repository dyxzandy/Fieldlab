import test from 'node:test';
import assert from 'node:assert/strict';
import {make,layout,attach} from './model.js';
import {start,advance} from './dynamics.js';

const zeroG={gravity:0,gravityX:0,gravityZ:0,rails:false,friction:0,bounce:.2};
function impact(kind,{x=0,y=.25,slack=0,fixture=false,object='Ball'}={}){
  const ends=[-.27,.27].map((x,i)=>({...make('Ball',i+1,x,fixture?-.16:0),lift:.20,sideSpeed:fixture?1:0}));
  const third=fixture?{...make('Wall',3),lift:.175}:make(object,3,x,-.18);
  if(!fixture){third.lift=y-third.height/2;third.sideSpeed=1}
  const parts=layout([...ends,third]);
  const link=attach(parts,kind,4,1,2);
  link.length+=slack;
  parts.push(link);
  const sim=start(layout(parts),zeroG);
  for(let i=0;i<75;i++)advance(sim,1/240);
  return parts
}
const near=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);

test('Contacts distribute normal impulse to both ends of each free connection',()=>{
  for(const kind of ['Rod','Spring','Rope','Hinge']){
    for(const object of ['Ball','Block']){
      const [a,b,c]=impact(kind,{object});
      assert.ok(a.vz>.1&&b.vz>.1&&c.vz<.9,kind+' and '+object);
      assert.ok(c.z<(a.z+b.z)/2);
      near(a.mass*a.vz+b.mass*b.vz+c.mass*c.vz,c.mass)
    }
  }
});
test('An off-centre rod strike loads the near joint more heavily and a clear pass misses',()=>{
  const [a,b,c]=impact('Rod',{x:-.13});
  assert.ok(a.vz>2*b.vz&&c.vz<0);
  const [left,right,miss]=impact('Rod',{y:.34});
  near(miss.vz,1);near(left.vz,0);near(right.vz,0)
});
test('Slack rope follows the bowed cable, not the straight line between endpoints',()=>{
  const [, ,low]=impact('Rope',{y:.098,slack:.08});
  const [, ,high]=impact('Rope',{slack:.08});
  assert.ok(low.vz<.8);near(high.vz,1)
});
test('A connector can hit a fixed wall between its endpoints',()=>{
  for(const kind of ['Rod','Spring','Hinge','Rope']){
    const [a,b,wall]=impact(kind,{fixture:true});
    assert.ok(a.z<0&&b.z<0&&a.vz+b.vz<0,kind);
    near(wall.z,0)
  }
});

test('A marble can hit the overhanging hinge cap while clearing the pivot body',()=>{
  for(const kind of ['Hinge','Rod']){
    const a={...make('Ball',1,-.27),lift:.20};
    const b={...make('Ball',2,.27),lift:.20,locked:true};
    const c={...make('Marble',3,-.4,.057),lift:.2435,scale:.25,speed:1};
    const parts=layout([a,b,c]);
    parts.push(attach(parts,kind,4,1,2));
    const sim=start(layout(parts),zeroG);
    for(let i=0;i<60;i++)advance(sim,1/240);
    if(kind==='Hinge')assert.ok(c.vx<0);
    else near(c.vx,1)
  }
});
