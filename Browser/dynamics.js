import {syncLiquidLoads} from './liquid-load.js';
import {rememberInertia} from './kinetic.js';
import {resolveLinkContacts} from './link-contact.js';
import {fixtureValues,isFixture} from './fixture-parts.js';
import {collider,cartGeometry} from './colliders.js';
import {spinTyres} from './cart-traction.js';
import {enableRolling} from './rolling-contact.js';
import {gateReading} from './gate.js';
import {startFields,applyFields,sampleFields} from './spatial-fields.js';
import {startWater,applyWater,sampleWater} from './water.js';
import {startBalances,sampleBalances} from './balance-load.js';
// Six-degree-of-freedom model. Serialized equipment stays independent of
// the solver world so a trial can be reset to its exact original design.
import {
  World, Body, Vec3, Quaternion, Box, Plane,
  Spring, HingeConstraint, DistanceConstraint, SAPBroadphase
} from 'cannon-es';
import {ContactSolver} from './contact.js';
import {moving,link,center,rotation,launch,DEG} from './catalog.js';

const vector=(x=0,y=0,z=0)=>new Vec3(x,y,z);
function stop(world,half,x,y,z,mu){
  const b=new Body({shape:new Box(half),position:vector(x,y,z)});
  b._mu=mu;b._bounce=0;
  world.addBody(b);
}
function directed(q,x,y,z){
  const out=q.vmult(vector(x,0,z));out.y+=y;return out;
}
function createBody(world,p,payload,settings,values){
  const dynamic=moving(p)&&!p.locked;
  const mass=dynamic?p.mass+p.payload:0;
  const q=rotation(p);
  const offset=payload ? payload.mass/(p.mass+p.payload)*(p.height*p.scale+payload.height*payload.scale)/2 : 0;
  const b=new Body({mass,position:center(p).vadd(q.vmult(vector(0,offset))),quaternion:q,
    allowSleep:!(p.force||p.upForce||p.sideForce),sleepSpeedLimit:.004,sleepTimeLimit:.4,
    linearDamping:1-Math.exp(-p.drag),angularDamping:1-Math.exp(-p.drag)});
  b._offset=offset;b._p=p;b._payload=payload;
  b._mu=isFixture(p)||!moving(p)?p.mu:(p.kind==='Puck'?.25:1);
  b._bounce=p.bounce>=0?p.bounce:settings.bounce;
  if(p.kind==='Conveyor')b._belt=q.vmult(vector(p.speed));
  collider(b,p,payload,values);
  rememberInertia(b);
  if(dynamic){
    // Shorter steps keep a shrunken item from crossing a thin surface in
    // a single update. Preserve the normal step limit on full-size pieces.
    const thin=p.kind==='Hoop'?p.length*(.012/.185):p.length;
    b._maxTravel=Math.min(.009,.75*p.scale*Math.min(thin,p.height,p.width));
    b._lockedAxes=p.locks;
    b.linearFactor.set(p.locks&1?0:1,p.locks&2?0:1,p.locks&4?0:1);
    b.angularFactor.set(p.locks&8?0:1,p.locks&16?0:1,p.locks&32?0:1);
    b.velocity.copy(launch(p));
    q.vmult(vector(p.spinX*DEG,p.spinY*DEG,p.spinZ*DEG)).vmul(b.angularFactor,b.angularVelocity);
  }
  world.addBody(b);
  return b;
}

function connect(world,p,A,B,springs){
  if(!A||!B||(!A.mass&&!B.mass))return;
  A.allowSleep=B.allowSleep=false;
  const pa=A._anchor||vector(0,-A._offset),pb=B._anchor||vector(0,-B._offset);
  const ca=A.pointToWorldFrame(pa),cb=B.pointToWorldFrame(pb);
  const rest=p.length>0?p.length:Math.max(.01,ca.distanceTo(cb));
  if(p.kind==='Spring'){
    const s=new Spring(A,B,{localAnchorA:pa,localAnchorB:pb,restLength:rest});
    s.stiffness=p.stiffness;s.damping=p.damping;springs.push(s);
  }else if(p.kind==='Hinge'){
    const axis=vector(0,0,1);
    world.addConstraint(new HingeConstraint(A,B,{pivotA:pa,pivotB:B.pointToLocalFrame(ca),
      axisA:axis,axisB:B.vectorToLocalFrame(A.vectorToWorldFrame(axis)),collideConnected:false}));
  }else{
    const rope=p.kind==='Rope';
    const constraint=new DistanceConstraint(A,B,rest);
    const e=constraint.distanceEquation;
    if(rope)e.maxForce=0;
    constraint.update=()=>{
      const a=A.vectorToWorldFrame(pa),b=B.vectorToWorldFrame(pb);
      B.position.vadd(b).vsub(A.position.vadd(a),e.ni);
      const d=e.ni.normalize();
      if(d<1e-8)e.ni.set(1,0,0);
      e._spanError=Math.abs(d-rest);
      e.enabled=!rope||d>=rest-1e-6;
      a.addScaledVector(rest/2,e.ni,e.ri);
      b.addScaledVector(-rest/2,e.ni,e.rj);
    };
    world.addConstraint(constraint);
  }
}

export function start(parts,settings){
  const gravity=vector(settings.gravityX||0,-settings.gravity,settings.gravityZ||0);
  const world=new World({gravity,solver:new ContactSolver(),allowSleep:true});
  world.broadphase=new SAPBroadphase(world);
  world.defaultContactMaterial.friction=0;
  world.defaultContactMaterial.restitution=0;
  if(settings.rails){
    stop(world,vector(.8,.025,.43),0,-.025,0,settings.friction);
    for(const s of [-1,1]){
      stop(world,vector(.02,.4,.47),.82*s,.35,0,.03);
      stop(world,vector(.84,.4,.02),0,.35,.45*s,.03);
    }
  }else{
    // An analytic plane has neither seams between tiles nor hidden edges.
    const floor=new Body({shape:new Plane(),quaternion:new Quaternion().setFromEuler(-Math.PI/2,0,0)});
    floor._mu=settings.friction;floor._bounce=0;
    world.addBody(floor);
  }
  const values=fixtureValues(parts);
  const all=new Map(),mobile=[],springs=[],gates=[],belts=[],carts=[];
  for(const p of parts){
    if(link(p)||p.mount)continue;
    if(p.kind==='Gate'){
      gates.push({p,q:rotation(p).conjugate(),origin:vector(p.x,p.y,p.z)});
    }
    const b=createBody(world,p,parts.find(m=>m.mount===p.id),settings,values);
    all.set(p.id,b);
    if(b.mass)mobile.push(b);
    if(b.mass&&p.kind==='Cart'){
      b._tyreRadius=cartGeometry(p).radius*p.scale;
      b._wheelRate=b._treadSpeed=b._treadLoad=0;
      // A cart launched along a track starts rolling. On a frictionless
      // track its wheels retain that spin even if the chassis accelerates.
      if(p.speed&&!p.lift&&!p.roll&&!p.tilt&&(p.support||Math.abs(p.y)<1e-7))
        b._wheelRate=b.velocity.dot(b.quaternion.vmult(vector(1)))/b._tyreRadius;
      Object.defineProperty(p,'wheelTurn',{value:0,writable:true,configurable:true});
      carts.push(b)
    }
    if(p.kind==='Conveyor')belts.push(p);
  }
  enableRolling(world,mobile);
  const links=parts.filter(link);
  for(const p of links)connect(world,p,all.get(p.a),all.get(p.b),springs);
  const fields=startFields(all,values),water=startWater(all,values,gravity);
  syncLiquidLoads(water);
  return {world,mobile,gates,belts,carts,springs,all,links,fields,water,balances:startBalances(all,gravity),time:0,ended:false};
}
function read(p,b,offset){
  const q=b.quaternion;
  const local=vector(0,offset,0);
  if(b._anchor)local.vadd(b._anchor,local);
  const pos=b.position.vadd(q.vmult(local));
  p.x=pos.x;p.y=pos.y;p.z=pos.z;
  p.cx=b.position.x;p.cy=b.position.y;p.cz=b.position.z;
  p.quat=q.toArray();
  p.vx=b.velocity.x;p.vy=b.velocity.y;p.vz=b.velocity.z;
  p.wx=b.angularVelocity.x;p.wy=b.angularVelocity.y;p.wz=b.angularVelocity.z;
  p.velocity=b.velocity.length();
}
export function advance(sim,dt){
  const {world,mobile,springs,gates,belts}=sim;
  if(sim.ended)return false;
  let subdivisions=1;
  // Subdivide fast movement and stiff, light spring systems without
  // changing the 240 Hz sample clock.
  for(const b of mobile){
    const p=b._p,acceleration=(Math.hypot(p.force,p.sideForce,p.upForce)+
      (p.fieldForce?.length()||0)+(p.waterForce?.length()||0))*b.invMass;
    const spin=b._anchor?b.angularVelocity.length()*b.boundingRadius:0;
    subdivisions=Math.max(subdivisions,Math.ceil((b.velocity.length()+spin+dt*acceleration)*dt/b._maxTravel));
  }
  for(const s of springs){
    const invMass=s.bodyA.invMass+s.bodyB.invMass;
    subdivisions=Math.max(subdivisions,Math.ceil(dt*s.damping*invMass*1.15),
      Math.ceil(2*dt*Math.sqrt(s.stiffness*invMass)));
  }
  subdivisions=Math.min(8,subdivisions);
  const h=dt/subdivisions;
  for(let i=0;i<subdivisions&&dt>0;i++){
    for(const b of mobile){
      const p=b._p;
      const force=directed(b.quaternion,p.force,p.upForce,p.sideForce);
      force.addScaledVector((p.gravityScale-1)*b.mass,world.gravity,force);
      b.force.vadd(force,b.force);
    }
    for(const spring of springs)spring.applyForce();
    applyFields(sim.fields,h);
    applyWater(sim.water,h);
    if(sim.links.length)resolveLinkContacts(sim.links,sim.all,h);
    world.step(h);
    if(sim.carts.length)spinTyres(sim.carts,world.contacts,h);
    sampleBalances(sim.balances,world.contacts,h);
    sampleFields(sim.fields);
    sampleWater(sim.water,sim.time+h,h);
    syncLiquidLoads(sim.water);
    for(const b of mobile){
      const p=b._p;
      b.angularVelocity.vmul(b.angularFactor,b.angularVelocity);
      p.distance+=b.position.distanceTo(b.previousPosition);
      for(const g of gates)gateReading(g,b,sim.time,h);
      if(b.position.y < -3 || !Number.isFinite(b.position.lengthSquared())){
        p.outOfBounds=sim.ended=true;
      }
    }
    for(const p of belts)p.beltTravel+=h*p.speed;
    sim.time+=h;
    if(sim.ended)break;
  }
  for(const b of mobile){
    const p=b._p,m=b._payload;
    read(p,b,-p.height*p.scale/2-b._offset);
    if(m){
      read(m,b,p.height*p.scale/2-b._offset);
      m.distance=p.distance;
    }
  }
  return !sim.ended;
}
