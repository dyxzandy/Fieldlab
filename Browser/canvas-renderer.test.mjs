import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {CanvasRenderer,scaleAtFocus} from './canvas-renderer.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);

function fixture(distance=4){
  const ctx={
    lines:[],rects:[],
    setTransform(...args){this.transform=args},
    fillRect(...rect){this.rects.push(rect)},
    moveTo(x,y){this.start=[x,y]},
    lineTo(x,y){this.lines.push([...this.start,x,y])},
    beginPath(){},stroke(){},save(){},restore(){},setLineDash(){}
  };
  const canvas={clientWidth:800,clientHeight:600,getContext:type=>type==='2d'?ctx:null};
  const camera=new PerspectiveCamera(90,4/3,.001,100);
  const target=new Vector3();
  camera.position.set(0,.6*distance,.8*distance);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const gridStyle={value:2};
  const view={canvas,camera,distance,target,models:new Map(),table:{visible:false},
    floor:{material:{uniforms:{gridStyle}}}};
  return {view,camera,canvas,ctx,gridStyle,renderer:new CanvasRenderer(view)};
}

test('Scale bar agrees with projected lengths at camera focus across zoom levels',()=>{
  for(const [distance,meters,label] of [[.02,.005,'5 mm'],[.5,.1,'10 cm'],[8,2,'2 m']]){
    const {view,camera,canvas}=fixture(distance);
    const scale=scaleAtFocus(view);
    const end=new Vector3(meters,0,0).project(camera);
    assert.equal(scale.label,label);
    close(scale.pixels,end.x*canvas.clientWidth/2);
    close(scale.ppm,300/distance);
  }
});

test('Canvas backing resolution follows pixel ratio without changing the scale in CSS pixels',()=>{
  const {view,camera,canvas,ctx,renderer}=fixture();
  const scale=scaleAtFocus(view);
  renderer.setPixelRatio(1.5);
  renderer.setSize(800,600);
  renderer.render(new Scene(),camera);
  assert.equal(renderer.getPixelRatio(),1.5);
  assert.deepEqual([canvas.width,canvas.height],[1200,900]);
  assert.deepEqual(ctx.transform,[1.5,0,0,1.5,0,0]);
  assert.deepEqual(ctx.rects,[[0,0,800,600]]);
  assert.deepEqual(scaleAtFocus(view),scale);
});

test('A collapsed canvas skips rendering and resumes when visible again',()=>{
  const {view,camera,canvas,ctx,renderer}=fixture();
  canvas.clientHeight=0;
  assert.equal(scaleAtFocus(view),null);
  renderer.render(new Scene(),camera);
  assert.equal(ctx.rects.length,0);
  canvas.clientHeight=600;
  renderer.render(new Scene(),camera);
  assert.equal(ctx.rects.length,1);
});

test('Mechanics and circuit guides cross at the projected target even with the grid hidden',()=>{
  for(const electrical of [null,{models:new Map(),leads:[]}]){
    const {view,camera,renderer,ctx}=fixture();
    view.electrical=electrical;
    view.guideState={x:0,y:.5,z:0,alignedX:true,alignedZ:false};
    renderer.render(new Scene(),camera);
    assert.equal(ctx.lines.length,3);
    for(const [x,y,u,v] of ctx.lines.slice(0,2)){
      close((x+u)/2,400);
      close((y+v)/2,300);
    }
    const [x,y,u,v]=ctx.lines[2];
    close(x,400);close(y,300);close(u,400);
    assert.ok(v<y);
  }
});

test('Switching from a line grid to dots uses only visible projected points',()=>{
  const {camera,renderer,ctx,gridStyle}=fixture();
  gridStyle.value=0;
  renderer.render(new Scene(),camera);
  assert.ok(ctx.lines.length>0);
  assert.ok(ctx.lines.every(line=>line.every(Number.isFinite)));
  ctx.lines.length=ctx.rects.length=0;
  gridStyle.value=1;
  renderer.render(new Scene(),camera);
  assert.equal(ctx.lines.length,0);
  assert.ok(ctx.rects.length>1);
  for(const [x,y,w,h] of ctx.rects.slice(1)){
    assert.ok(x+w/2>=0&&x+w/2<=800&&y+h/2>=0&&y+h/2<=600);
  }
});
