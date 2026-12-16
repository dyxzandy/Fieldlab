import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {WORLD_LIMIT} from './catalog.js';
import {moveCamera} from './explore.js';

function fixture(azimuth=0,elevation=.6){
  return {target:new Vector3(),azimuth,elevation,distance:3,autoFit:true,draws:0,positionCamera(){this.draws++}}
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);

test('Explore translates relative to current heading with independent altitude at any orbit angle',()=>{
  for(const el of [0,Math.PI/6,Math.PI/2]){
    const v=fixture(Math.PI/2,el);
    v.target.y=.25;
    moveCamera(v,new Set('W'),.04);
    assert.ok(v.target.x<0);
    near(v.target.z,0);near(v.target.y,.25);
    moveCamera(v,new Set('D'),.04);
    near(v.target.z,v.target.x);
    moveCamera(v,new Set('E'),.04);
    near(v.target.y,.25-v.target.x);
    for(const key of 'QAS')moveCamera(v,new Set(key),.04);
    near(v.target.x,0);near(v.target.z,0);
    near(v.target.y,.25);
    assert.equal(v.distance,3);assert.equal(v.elevation,el);
    assert.equal(v.autoFit,false)
  }
});

test('Explore normalizes diagonal speed and respects zoom, elapsed time and fast travel',()=>{
  function distance(keys,frames,fast=false,scale=1){
    const v=fixture(.6);
    v.distance*=scale;
    for(let i=0;i<frames;i++)moveCamera(v,new Set(keys),1/frames,fast);
    return v.target.length()
  }
  const normal=distance('W',30);
  near(distance('WD',120),normal);
  near(distance('WDE',60),normal);
  near(distance('W',60,true),normal*4);
  near(distance('W',60,false,.3),normal*.3);
  near(distance('WS',60),0)
});

test('Camera movement stays above the floor, bounds long pauses and returns smoothly from distant pans',()=>{
  const v=fixture();
  for(let i=0;i<100;i++)moveCamera(v,new Set('Q'),.08,true);
  near(v.target.y+v.distance*Math.sin(v.elevation),.025*v.distance);
  v.target.set(WORLD_LIMIT-.001,0,-WORLD_LIMIT-100);
  moveCamera(v,new Set('DW'),.05);
  near(v.target.x,WORLD_LIMIT);near(v.target.z,-WORLD_LIMIT-100);
  moveCamera(v,new Set('S'),100);
  assert.ok(v.target.z>-WORLD_LIMIT-100&&v.target.z<-WORLD_LIMIT-99.9);
  const draws=v.draws;
  for(const dt of [0,-1,Infinity,NaN])assert.equal(moveCamera(v,new Set('A'),dt),false);
  assert.equal(v.draws,draws)
});
