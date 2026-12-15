import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fieldAt,magnetPoles,fieldLines,BAR_WIDTH,POLE_RADIUS,WIRE_RADIUS} from './magnetism.js';

const bar={id:1,kind:'magnet',x:0,y:0,angle:0,strength:6,length:.24};
const wire={id:2,kind:'wire',x:0,y:0,strength:5};
const bounds={left:-.6,right:.6,bottom:-.4,top:.4};
const close=(a,b)=>assert(Math.abs(a-b)<1e-10,`${a} should be ${b}`);

test('A long wire follows the right-hand rule with signed current and inverse radius',()=>{
  // 5 A at 10 cm gives 10 µT. +Z points out of the page.
  for(const [x,y,bx,by] of [[.1,0,0,10],[0,.1,-10,0],[-.1,0,0,-10],[0,-.2,5,0]]){
    const b=fieldAt([wire],x,y);
    close(b.x,bx);close(b.y,by);close(b.magnitude,Math.hypot(bx,by));
    const reverse=fieldAt([{...wire,strength:-10}],x,y);
    close(reverse.x,-2*bx);close(reverse.y,-2*by);
  }
});

test('Uniform current density keeps the wire field continuous and zero on its axis',()=>{
  assert.equal(WIRE_RADIUS,.012);
  const read=r=>fieldAt([wire],r,0).magnitude;
  assert.equal(read(0),0);
  close(read(WIRE_RADIUS),1/WIRE_RADIUS);
  close(read(WIRE_RADIUS/2),read(WIRE_RADIUS)/2);
  close(read(2*WIRE_RADIUS),read(WIRE_RADIUS)/2);
  close(fieldAt([{...wire,strength:0}],.04,0).magnitude,0);
});

test('A bar has an axial outward field and a returning equatorial field in µT',()=>{
  const {n,s}=magnetPoles(bar);
  close(n.x,.12-BAR_WIDTH/4);close(s.x,-n.x);assert.equal(n.y,0);
  const axial=fieldAt([bar],.3,0),equator=fieldAt([bar],0,.13);
  const term=dx=>.1*bar.strength*dx/(dx*dx+POLE_RADIUS**2)**1.5;
  close(axial.x,term(.3-n.x)-term(.3-s.x));
  close(equator.x,-.2*bar.strength*n.x/(n.x*n.x+.13**2+POLE_RADIUS**2)**1.5);
  assert.equal(axial.y,0);assert.equal(equator.y,0);
  assert(axial.x>0&&equator.x<0);
  for(const p of [n,s])assert(Number.isFinite(fieldAt([bar],p.x,p.y).magnitude));
});

test('Translating, rotating or flipping a magnet transforms the measured vector',()=>{
  const base=fieldAt([bar],.2,.1);
  const rotated={...bar,x:.5,y:.8,angle:90};
  const r=fieldAt([rotated],.4,1);
  close(r.x,-base.y);close(r.y,base.x);
  assert.equal(magnetPoles(rotated).n.x,rotated.x);
  const flip=fieldAt([{...bar,angle:180}],.2,.1);
  close(flip.x,-base.x);close(flip.y,-base.y);
  assert.equal(fieldAt([{...bar,angle:180}],.2,0).y,0);
});

test('Mixed sources superpose as vectors and opposing pairs can cancel',()=>{
  const a=fieldAt([bar],.17,-.06),b=fieldAt([wire],.17,-.06);
  const c=fieldAt([bar,wire],.17,-.06);
  close(c.x,a.x+b.x);close(c.y,a.y+b.y);close(c.magnitude,Math.hypot(c.x,c.y));
  const left={...bar,x:-.2},right={...bar,id:3,x:.2};
  close(fieldAt([left,{...right,angle:180}],0,0).magnitude,0);
  close(fieldAt([left,right],0,0).x,2*fieldAt([left],0,0).x);
  assert.deepEqual(fieldAt([],1,1),{x:0,y:0,magnitude:0});
  assert.deepEqual(fieldLines([wire,{...wire,id:3,strength:-5}],bounds),[]);
  assert.deepEqual(fieldLines([],bounds),[]);
});

test('Wire traces form closed, concentric circles and reverse with current',()=>{
  for(const strength of [4,-4]){
    const lines=fieldLines([{...wire,strength}],bounds,.06);
    const loops=lines.filter(l=>l[0]===l.at(-1));
    assert(loops.length>=5);
    for(const line of loops){
      const radius=Math.hypot(line[0].x,line[0].y);
      for(const p of line)close(Math.hypot(p.x,p.y),radius);
      const [p,q]=line;
      assert(strength*(p.x*q.y-p.y*q.x)>0);
    }
  }
});

test('Projected field lines follow the combined field, including mixed sources and panned views',()=>{
  const left={...bar,x:-.2},right={...bar,x:.2,id:3};
  const cases=[[bar],[left,right],[left,{...right,angle:180}],[{...left,angle:35},{...right,angle:120}],
    [left,{...wire,x:.2}],[{...wire,x:-.2},{...wire,id:4,x:.2,strength:-5}],
    [{...wire,x:20,y:-20}],[{...bar,x:-15,y:20}]];
  for(const sources of cases){
    const lines=fieldLines(sources,bounds,.06);
    assert(lines.length>3);
    for(const line of lines){
      for(const {x,y} of line)assert(x>=bounds.left&&x<=bounds.right&&y>=bounds.bottom&&y<=bounds.top);
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y;
        const v=fieldAt(sources,(a.x+b.x)/2,(a.y+b.y)/2);
        // A positive cosine near 1 checks both orientation and curvature.
        assert(dx*v.x+dy*v.y>.97*Math.hypot(dx,dy)*v.magnitude);
      }
    }
  }
});
