import {isTool} from './tools.js';
// Six-degree-of-freedom model. Serialized equipment stays independent of
// the solver world so a trial can be reset to its exact original design.
import {
  World, Body, Vec3, Quaternion, Box, Sphere, Cylinder, ConvexPolyhedron, Plane,
  Spring, HingeConstraint, DistanceConstraint, SAPBroadphase
} from 'cannon-es';
import {ContactSolver} from './contact.js';
import {moving,link,center,rotation,launch,cartGeometry,DEG} from './catalog.js';

const vector=(x=0,y=0,z=0)=>new Vec3(x,y,z);
const rotZ=t=>new Quaternion().setFromAxisAngle(vector(0,0,1),t);
const box=(l,h,w)=>new Box(vector(l/2,h/2,w/2));
// Tyres spin about local Z. Narrow carts keep the correct track width.
const axle=new Quaternion().setFromEuler(Math.PI/2,0,0);
const shell=(l,h,w,peak)=>{
  // Local origin at the geometric midpoint. Side faces follow the right
  // hand rule. The ridge can be centred (wedge) or at -X (ramp).
  const x=peak*l/2;
  return new ConvexPolyhedron({vertices:[
    vector(-l/2,-h/2,-w/2),vector(l/2,-h/2,-w/2),vector(x,h/2,-w/2),
    vector(-l/2,-h/2,w/2),vector(l/2,-h/2,w/2),vector(x,h/2,w/2)
  ],faces:[[0,2,1],[3,4,5],[0,1,4,3],[0,3,5,2],[1,2,5,4]]});
};
function collider(b,p,m){
  const s=p.scale,l=p.length*s,h=p.height*s,w=p.width*s;
  const add=(shape,x=0,y=0,z=0,q)=>b.addShape(shape,vector(x,y-b._offset,z),q);
  switch(p.kind){
    case 'Cart':{
      const {sx,sz,radius,bottom}=cartGeometry(p);
      add(box(l,h-bottom*s,.096*sz*s),0,bottom*s/2);
      for(const x of [-1,1])for(const z of [-1,1])
        add(new Cylinder(radius*s,radius*s,.0155*sz*s,32),x*.049*sx*s,radius*s-h/2,z*.0445*sz*s,axle);
      break;
    }
    case 'Ramp':case 'Wedge':add(shell(l,h,w,p.kind==='Ramp'?-1:0));break;
    case 'Ball':case 'Marble':add(new Sphere(l/2));break;
    case 'Mass':case 'Puck':case 'Cylinder':case 'Post':
      add(new Cylinder(l/2,l/2,h,16));break;
    case 'Cone':add(new Cylinder(.09*l,l/2,h,16));break;
    case 'Wheel':add(new Cylinder(l/2,l/2,w,32),0,0,0,new Quaternion().setFromEuler(Math.PI/2,0,0));break;
    case 'Hoop':{
      const n=20, band=l*(.012/.185), r=(l-band)/2;
      for(let i=0;i<n;i++){
        const theta=2*Math.PI*i/n;
        add(box(band,2*r*Math.tan(Math.PI/n),w),r*Math.cos(theta),r*Math.sin(theta),0,rotZ(theta));
      }
      break;
    }
    case 'Steps':
      for(let i=0;i<4;i++)add(box(l/4,h*(4-i)/4,w),l*((i+.5)/4-.5),-h*i/8);
      break;
    default:add(box(l,h,w));
  }
  if(m){
    const r=m.length*m.scale/2;
    add(new Cylinder(r,r,m.height*m.scale,16),0,(h+m.height*m.scale)/2);
  }
  if(!b.mass)return;
  // Use local principal moments, independent of a body's initial rotation.
  const inertia=b.inertia, mass=p.mass, r=l/2;
  const cyl=mass*(3*r*r+h*h)/12;
  switch(p.kind){
    case 'Ball':case 'Marble':{
      const i=.4*mass*r*r;inertia.set(i,i,i);break;
    }
    case 'Mass':case 'Puck':case 'Cylinder':case 'Cone':
      inertia.set(cyl,.5*mass*r*r,cyl);break;
    case 'Wheel':case 'Hoop':{
      const i=mass*r*r*(p.kind==='Hoop'?.9:.5),j=i/2+mass*w*w/12;
      inertia.set(j,j,i);break;
    }
    default:inertia.set(mass*(h*h+w*w)/12,mass*(l*l+w*w)/12,mass*(l*l+h*h)/12);
  }
  if(m){
    const r=m.length*m.scale/2,th=m.height*m.scale;
    const a=b._offset, d=(h+th)/2-a;
    const I=mass*a*a+m.mass*(d*d+(3*r*r+th*th)/12);
    inertia.x+=I;inertia.y+=.5*m.mass*r*r;inertia.z+=I;
  }
  b.invInertia.set(1/inertia.x,1/inertia.y,1/inertia.z);
  b.updateInertiaWorld(true);
}

function stop(world,half,x,y,z,mu){
  const b=new Body({shape:new Box(half),position:vector(x,y,z)});
  b._mu=mu;b._bounce=0;
  world.addBody(b);
}
function directed(q,x,y,z){
  const out=q.vmult(vector(x,0,z));out.y+=y;return out;
}
function createBody(world,p,payload,settings){
  const dynamic=moving(p)&&!p.locked;
  const mass=dynamic?p.mass+p.payload:0;
  const q=rotation(p);
  const offset=payload ? payload.mass/(p.mass+p.payload)*(p.height*p.scale+payload.height*payload.scale)/2 : 0;
  const b=new Body({mass,position:center(p).vadd(q.vmult(vector(0,offset))),quaternion:q,
    allowSleep:!(p.force||p.upForce||p.sideForce),sleepSpeedLimit:.004,sleepTimeLimit:.4,
    linearDamping:1-Math.exp(-p.drag),angularDamping:1-Math.exp(-p.drag-.012)});
  b._offset=offset;b._p=p;b._payload=payload;
  b._mu=moving(p)?(p.kind==='Cart'?.12:p.kind==='Puck'?.25:1):p.mu;
  b._bounce=p.bounce>=0?p.bounce:settings.bounce;
  if(p.kind==='Conveyor')b._belt=q.vmult(vector(p.speed));
  collider(b,p,payload);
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
  const pa=vector(0,-A._offset),pb=vector(0,-B._offset);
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
  const all=new Map(),mobile=[],springs=[],gates=[],belts=[];
  for(const p of parts){
    if(link(p)||p.mount||isTool(p))continue;
    if(p.kind==='Gate'){
      gates.push({p,q:rotation(p).conjugate(),origin:vector(p.x,p.y,p.z)});continue;
    }
    const b=createBody(world,p,parts.find(m=>m.mount===p.id),settings);
    all.set(p.id,b);
    if(b.mass)mobile.push(b);
    if(p.kind==='Conveyor')belts.push(p);
  }
  for(const p of parts)if(link(p))connect(world,p,all.get(p.a),all.get(p.b),springs);
  return {world,mobile,gates,belts,springs,time:0,ended:false};
}
function read(p,b,offset){
  const q=b.quaternion;
  const pos=b.position.vadd(q.vmult(vector(0,offset,0)));
  p.x=pos.x;p.y=pos.y;p.z=pos.z;
  p.cx=b.position.x;p.cy=b.position.y;p.cz=b.position.z;
  p.quat=q.toArray();
  p.vx=b.velocity.x;p.vy=b.velocity.y;p.vz=b.velocity.z;
  p.wx=b.angularVelocity.x;p.wy=b.angularVelocity.y;p.wz=b.angularVelocity.z;
  p.velocity=b.velocity.length();
}
function gate(g,b,t,h){
  const prev=g.q.vmult(b.previousPosition.vsub(g.origin));
  const now=g.q.vmult(b.position.vsub(g.origin));
  if(!(prev.x<0&&now.x>=0||prev.x>0&&now.x<=0))return;
  const f=prev.x/(prev.x-now.x),p=g.p;
  const z=prev.z+(now.z-prev.z)*f,y=prev.y+(now.y-prev.y)*f;
  if(Math.abs(z)>p.width*p.scale/2||y<0||y>p.height*p.scale)return;
  p.gateCount++;p.gateTime=t+f*h;p.gateSpeed=b.velocity.length();
}

export function advance(sim,dt){
  const {world,mobile,springs,gates,belts}=sim;
  if(sim.ended)return false;
  let subdivisions=1;
  // Subdivide fast movement and stiff, light spring systems without
  // changing the 240 Hz sample clock.
  for(const b of mobile){
    const p=b._p,acceleration=Math.hypot(p.force,p.sideForce,p.upForce)*b.invMass;
    subdivisions=Math.max(subdivisions,Math.ceil((b.velocity.length()+dt*acceleration)*dt/b._maxTravel));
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
    world.step(h);
    for(const b of mobile){
      const p=b._p;
      b.angularVelocity.vmul(b.angularFactor,b.angularVelocity);
      p.distance+=b.position.distanceTo(b.previousPosition);
      for(const g of gates)gate(g,b,sim.time,h);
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
