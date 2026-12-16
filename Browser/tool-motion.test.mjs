import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allTools,toolPlan} from './tools.js';
import {labs} from './investigations.js';
import {make,layout,attach,center} from './model.js';
import {start,advance} from './dynamics.js';
import {environment} from './lessons.js';
import {sampleBody,sampleCsv} from './measurements.js';
import {encodeDesign,decodeDesign,editableDiagram} from './design-files.js';

const settings={...environment(4),gravity:0,rails:false,friction:0,bounce:0};
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const step=(sim,n)=>{for(let i=0;i<n;i++)assert.ok(advance(sim,1/240))};

test('Every instrument starts pinned, can fall onto its own solids and has finite rotational inertia',()=>{
  assert.equal(allTools.length,71);
  for(const {kind} of allTools){
    const p=make(kind,1);
    assert.ok(p.locked);
    assert.equal(start(layout([p]),settings).mobile.length,0);
    p.locked=false;p.lift=.14;
    const sim=start(layout([p]),{...settings,gravity:9.81,friction:.3});
    const [body]=sim.mobile;
    assert.ok(body.inertia.toArray().every(v=>v>0&&Number.isFinite(v)),kind);
    advance(sim,0);close(p.y,.14);close(p.x,0);close(p.z,0);
    step(sim,12);close(p.vy,-9.81*.05);
    step(sim,160);body.updateAABB();
    close(body.aabb.lowerBound.y,0,.002);
    assert.ok(p.quat.every(Number.isFinite),kind)
  }
});

test('All standard station geometries start clear when released, including the thermometer in the lid',()=>{
  for(const lab of labs){
    const parts=toolPlan([],{id:lab.id,center:{x:0,z:0}},make);
    for(const p of parts)p.locked=false;
    layout(parts);
    for(const p of parts)assert.ok(!p.buried&&!p.overlap,p.kind);
    if(lab.id==='calorimetry'){
      const probe=parts.find(p=>p.kind==='ThermalProbe');
      probe.x+=.026;layout(parts);assert.ok(probe.overlap)
    }
  }
});

test('Released instruments transfer momentum and report velocity, acceleration and forces',()=>{
  const lens={...make('GlassLens',1),locked:false};
  const cart={...make('Cart',2,-.35),speed:1};
  const collision=start(layout([lens,cart]),settings);
  step(collision,130);
  assert.ok(lens.vx>.1&&cart.vx<1);
  close(lens.mass*lens.vx+cart.mass*cart.vx,cart.mass);
  const stand={...make('RetortStand',3),locked:false,lift:.5,speed:.4,force:.6,mass:.3,
    sideSpeed:.2,upForce:1,locks:2,spinX:40};
  const sim=start(layout([stand]),settings);
  advance(sim,0);
  const previous={t:0,data:{3:sampleBody(stand,0)}};
  step(sim,12);
  const row=sampleBody(stand,.05,previous);
  close(stand.vx,.5);close(stand.vy,0);close(stand.vz,.2);
  assert.ok(stand.wx>0);
  close(row[12],2);close(row[15],.6);close(row[16],1);
  close(+sampleCsv(row,stand.mass)[18],.6)
});

test('All mechanical links can join a pinned stand to a moving instrument at their visual centres',()=>{
  for(const kind of ['Spring','Rope','Rod','Hinge']){
    const stand={...make('RetortStand',1),lift:.14};
    const scale={...make('SpringScale',2,.38),lift:.2,speed:1};
    const parts=layout([stand,scale]);
    assert.equal(attach(parts,kind,3,2,1),null);
    scale.locked=false;
    const joint=attach(parts,kind,3,2,1);
    parts.push(joint);
    const sim=start(layout(parts),settings);
    step(sim,60);close(stand.x,0);
    if(kind==='Spring')assert.ok(scale.vx<0);
    else close(center(scale).distanceTo(center(stand)),joint.length,.0003)
  }
});

test('Browser-only connections and released poses round-trip in order without dangling Unity endpoints',()=>{
  const lens={...make('GlassLens',1),locked:false,mass:.32,yaw:35,spinZ:30,lift:.4,force:.7};
  const parts=layout([lens,make('Block',2,.35)]);
  parts.push(attach(parts,'Spring',3,1,2),make('RetortStand',4,-.55));
  parts.push(attach(parts,'Rod',5,4,1),make('Gate',6,2));
  const text=encodeDesign({lesson:4,parts,settings},false),file=JSON.parse(text);
  assert.deepEqual(file.mechanics.parts.map(p=>p.id),[2,6]);
  const restored=decodeDesign(editableDiagram('<svg></svg>',text)).data;
  assert.deepEqual(restored.parts.map(p=>p.id),[1,2,3,4,5,6]);
  assert.equal(encodeDesign(restored,false),text);
  file.mechanics.tools[0].mass=0;
  const legacy=decodeDesign(JSON.stringify(file)).data.parts[0];
  assert.ok(legacy.locked&&legacy.mass>0);
  for(const patch of [{index:99},{kind:'Gate'},{id:1},{a:6},{b:5}]){
    const bad=structuredClone(file);
    Object.assign(bad.mechanics.toolLinks[0],patch);
    assert.throws(()=>decodeDesign(JSON.stringify(bad)))
  }
});
