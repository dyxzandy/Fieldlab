// Cannon supplies collision manifolds and the 6-DOF Jacobians. Resolve them
// with projected sequential impulses. Each contact has its own friction disk
// whose radius is mu times the ACTUAL normal impulse. This prevents a box
// resting on four points receiving four times the intended friction.
import {Solver,ContactEquation,FrictionEquation} from 'cannon-es';
import {setupTyre,rollingFactor} from './cart-traction.js';

function prepare(eq,dt,extra=0){
  eq._rhs=eq.computeB(dt)+extra;
  eq._inv=1/eq.computeC();
  eq._lambda=0;
}
function trial(eq){
  return eq._lambda+(eq._rhs-eq.computeGWlambda()-eq.eps*eq._lambda)*eq._inv;
}
function restrict(b){
  if(!b._lockedAxes)return;
  b.vlambda.vmul(b.linearFactor,b.vlambda);
  b.wlambda.vmul(b.angularFactor,b.wlambda);
}
function apply(eq,value){
  const delta=value-eq._lambda;
  eq._lambda=value;
  if(delta!==0){
    eq.addToWlambda(delta);
    restrict(eq.bi);restrict(eq.bj);
  }
  return Math.abs(delta);
}
function setupContact(e,h){
  const a=e.bi,b=e.bj;
  const speed=e.getImpactVelocityAlongNormal();
  const rebound=speed>.12 ? Math.max(a._bounce,b._bounce)*speed : 0;
  e.restitution=0;
  e.setSpookParams(1e9,4,h);
  // A closing impact gets a restitution impulse once. Slow contacts use
  // a penetration bias to prevent growing residual interpenetration.
  e.a=speed>.12 ? 0 : .14/h;
  e.b=1;
  prepare(e,h,rebound);
  e._tyre=null;
  e._mu=a._mu*b._mu;
  if(!e._mu)return;
  const pair=e._pair??=[new FrictionEquation(a,b,0),new FrictionEquation(a,b,0)];
  e._tyre=setupTyre(e,pair[0].t,pair[1].t);
  if(!e._tyre)e.ni.tangents(pair[0].t,pair[1].t);
  for(const f of pair){
    f.bi=a; f.bj=b;f.ri.copy(e.ri);f.rj.copy(e.rj);f.t.normalize();
    f.setSpookParams(1e8,3,h);f.b=1;
    const belt=(a._belt?f.t.dot(a._belt):0)-(b._belt?f.t.dot(b._belt):0);
    prepare(f,h,belt);
  }
}
export class ContactSolver extends Solver {
  solve(dt,world){
    if(!this.equations.length)return 0;
    for(const b of world.bodies){
      if(b._lockedAxes){
        b.force.vmul(b.linearFactor,b.force);
        b.torque.vmul(b.angularFactor,b.torque);
      }
      b.updateSolveMassProperties();b.vlambda.setZero();b.wlambda.setZero();
    }
    for(const e of this.equations){
      if(e instanceof ContactEquation && e.minForce===0)setupContact(e,dt);
      else {
        e.setSpookParams(1e8,6,dt);
        // Correct mismatched starting lengths progressively instead of
        // applying a large first-frame impulse to the endpoints.
        if(e._spanError)e.a=Math.min(e.a,2.5/e._spanError);
        e._mu=0;prepare(e,dt);
      }
    }
    let iteration=0;
    for(;iteration<22;iteration++){
      let largest=0;
      for(const e of this.equations){
        const n=Math.max(e.minForce,Math.min(e.maxForce,trial(e)));
        largest=Math.max(largest,apply(e,n));
        if(!e._mu)continue;
        const [f,g]=e._pair, x=trial(f),y=trial(g);
        const cap=e._mu*n;
        if(e._tyre){
          // Rolling resistance along the tread is small, while the axle
          // resists skidding. Both impulses share one Coulomb limit.
          const roll=rollingFactor*cap;
          const longitudinal=Math.max(-roll,Math.min(roll,x));
          const side=Math.sqrt(Math.max(0,cap*cap-longitudinal*longitudinal));
          largest=Math.max(largest,apply(f,longitudinal),apply(g,Math.max(-side,Math.min(side,y))));
          continue
        }
        const magnitude=Math.sqrt(x*x+y*y);
        const s=magnitude>cap?cap/magnitude:1;
        largest=Math.max(largest,apply(f,s*x),apply(g,s*y));
      }
      if(largest<1e-8)break;
    }
    for(const b of world.bodies){
      b.velocity.vadd(b.vlambda,b.velocity);b.angularVelocity.vadd(b.wlambda,b.angularVelocity);
    }
    for(const e of this.equations)e.multiplier=e._lambda/dt;
    return iteration+1;
  }
}
