// The tyres can roll about the axle. Resisting sideways scrub takes the
// full available surface friction. A deck, hub or axle is an ordinary solid.
import {Vec3} from 'cannon-es';

export const rollingFactor=.12;
const axle=new Vec3(0,0,1),axis=new Vec3();
const u=new Vec3(),v=new Vec3();

export function setupTyre(contact,forward,lateral){
  // Cannon may swap the shape order independently of the body order.
  const shape=contact.si?._tread?contact.si:contact.sj?._tread?contact.sj:null;
  if(!shape)return null;
  const cart=shape.body;
  cart.quaternion.vmult(axle,axis);
  contact.ni.cross(axis,forward);
  if(forward.normalize()<.2)return null; // tyre sidewall, no rolling
  if(cart===contact.bi)forward.negate(forward);
  contact.ni.cross(forward,lateral);
  return cart
}

// Accumulate relative contact speed, weighted by the load on each tyre.
// A belt moving under a stationary cart drives the wheels backwards.
// While airborne, the wheels coast at their last rotation rate.
export function spinTyres(carts,contacts,h){
  for(const e of contacts){
    const cart=e._tyre;
    if(!cart||!cart.mass||!(e.multiplier>0))continue;
    const other=cart===e.bi?e.bj:e.bi;
    cart.angularVelocity.cross(cart===e.bi?e.ri:e.rj,u);
    u.vadd(cart.velocity,u);
    other.angularVelocity.cross(cart===e.bi?e.rj:e.ri,v);
    v.vadd(other.velocity,v);
    if(other._belt)v.vadd(other._belt,v);
    u.vsub(v,u);
    cart._treadSpeed+=e.multiplier*u.dot(e._pair[0].t);
    cart._treadLoad+=e.multiplier
  }
  for(const b of carts){
    if(b._treadLoad)b._wheelRate=b._treadSpeed/b._treadLoad/b._tyreRadius;
    b._p.wheelTurn+=h*b._wheelRate;
    b._treadSpeed=b._treadLoad=0
  }
}
