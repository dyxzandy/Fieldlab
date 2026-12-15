import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {labs,defaults} from './investigations.js';
import {W,H,newLabItem,readLabItems,cameraAxes,offset,labCorners,project,rotateXY,resizeLab} from './lab-objects.js';
import {findPin,beginPin} from './lab-pins.js';
import {encodeDesign,decodeDesign} from './design-files.js';
import {environment} from './lessons.js';
import {preset} from './model.js';

const makeBoard=()=>{
  const list=[];
  for(const [i,lab] of labs.entries())list.push(newLabItem(lab,list,{x:i-9,y:.5,z:0-i}));
  return list
};
test('All 18 models coexist with moving bodies in a saved table',()=>{
  const labItems=makeBoard();
  const clone=newLabItem(labItems[0],labItems,new Vector3());
  assert.notEqual(labItems[0].uid,clone.uid);
  clone.values.left=300;clone.paused=true;clone.angle=-37;clone.width=1.254;
  assert.notEqual(labItems[0].values.left,clone.values.left);
  labItems.push(clone);
  const data={parts:preset(1),lesson:1,settings:environment(1),labItems};
  const decoded=decodeDesign(encodeDesign(data,false)).data;
  assert.deepEqual(decoded.labItems,labItems);assert.equal(decoded.parts.length,data.parts.length);
  delete data.labItems;
  assert.equal(decodeDesign(encodeDesign(data,false)).data.labItems,undefined)
});
test('Invalid positions, controls and duplicate instrument IDs fail before opening a file',()=>{
  const first=makeBoard()[0];
  for(const p of [{x:NaN},{z:Infinity},{y:-10001},{width:0},{angle:800},{paused:'false'},{uid:0},{values:{}},{id:'unknown'}])
    assert.throws(()=>readLabItems([{...first,...p}]));
  assert.throws(()=>readLabItems([first,first]));
  assert.throws(()=>readLabItems(Array(33).fill(first).map((p,i)=>({...p,uid:i+1}))));
  assert.deepEqual(readLabItems([{...first,ignored:'extra'}]),[first])
});
test('Each corner scales about the opposite one after rotations, panning and orbiting',()=>{
  for(const angle of [0,29,90,-120,180])for(const elevation of [0,.3,1.56]){
    const axes=cameraAxes(.8,elevation);
    const p={...makeBoard()[0],angle};
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const delta=rotateXY(.23*sx,.23*sy*H/W,angle);
      const q={...p,...resizeLab(p,axes,sx,sy,delta.x,delta.y)};
      assert.ok(Math.abs(q.width-p.width-.23)<1e-8);
      const fixed=o=>{
        const a=rotateXY(-sx*o.width/2,-sy*o.width*H/W/2,angle);
        return offset(o,axes,a.x,a.y)
      };
      assert.ok(fixed(p).distanceTo(fixed(q))<1e-8)
    }
  }
});
test('World anchoring preserves the pointer displacement as the camera changes',()=>{
  const camera=new PerspectiveCamera(19,800/600,.1,100),view={camera,canvas:{clientWidth:800,clientHeight:600}};
  for(const azimuth of [0,.31,-1])for(const elevation of [0,.5,Math.PI/2-.01]){
    const axes=cameraAxes(azimuth,elevation);
    camera.position.copy(axes.right.clone().cross(axes.up).multiplyScalar(4));
    camera.lookAt(0,0,0);camera.updateMatrixWorld();
    const p=newLabItem(labs[0],[],new Vector3()),a=project(p,view);
    const b=project({...p,...offset(p,axes,51/a.ppm,-23/a.ppm)},view);
    assert.ok(Math.abs(b.cx-a.cx-51)<1e-8&&Math.abs(b.cy-a.cy+23)<1e-8);
    const corners=labCorners(makeBoard(),azimuth,elevation,new Set([-1]));
    assert.equal(corners.length,4);assert.ok(Math.abs(corners[0].distanceTo(corners[2])-p.width)<1e-8)
  }
});
test('Instrument input pins use the original affine frame and snap to actual limits',()=>{
  const lab=labs.find(l=>l.id==='idealgas'),v=defaults(lab);
  const pin={cx:20,cy:10,x:10,y:5,w:50,h:40,key:'volume',inverse:{transformPoint:p=>({x:p.x/2,y:p.y/2})},
    map:({dx,start})=>({volume:start.volume+dx,unsafe:992})};
  const first={x:25,y:12};
  assert.equal(findPin([pin],first),pin);
  assert.equal(findPin([pin],{x:200,y:20}),null);
  const move=beginPin(pin,first,lab,v);
  move({x:90,y:12});assert.equal(v.volume,135);
  move({x:2000,y:12});assert.equal(v.volume,250);
  move({x:-200,y:12});assert.equal(v.volume,50);
  assert.equal(v.unsafe,undefined)
});

test('Saved measurement links recover source, target and derived force, and reject forged targets',()=>{
  const parts=preset(1),first=parts.find(p=>p.mass>0&&!p.mount&&!p.locked);
  const p=makeBoard()[0],l={source:p.uid,reading:'index1',target:first.id,type:'body',key:'force'};
  const data={parts,lesson:1,settings:environment(1),labItems:[p],labLinks:[l]};
  const decoded=decodeDesign(encodeDesign(data,false)).data;
  assert.equal(decoded.parts.find(q=>q.id===first.id).force,1.7);
  assert.deepEqual(decoded.labLinks,[l]);
  for(const bad of [{key:'__proto__'},{source:88},{reading:'index200'},{target:-1}]){
    assert.throws(()=>decodeDesign(encodeDesign({...data,labLinks:[{...l,...bad}]},false)))
  }
});
