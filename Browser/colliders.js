import {Body,Box,ConvexPolyhedron,Cylinder,Quaternion,Sphere,Vec3,World} from 'cannon-es';
import {addFixture,isFixture} from './fixture-parts.js';

const vector=(x=0,y=0,z=0)=>new Vec3(x,y,z);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
// Wheels respond chiefly to height, with a smaller wheelbase contribution.
// The tread, axle positions and deck clearance are shared by art and physics.
export function cartGeometry(p){
  const {length:l,width:w,height:h}=p;
  const sx=l/.16,sy=h/.078;
  const radius=Math.min(l*.184,h*.331,.022*Math.cbrt(sx*sy*sy));
  const tread=Math.min(w*.167,radius*.716);
  const axleX=l*.5-clamp(radius*1.12+l*.04,l*.12,l*.24);
  const axleZ=(w-tread)/2;
  const bottom=2.047*radius;
  const braceRadius=Math.min(.306*radius,.52*tread);
  const braceZ=w/2-tread-braceRadius*1.15;
  return {radius,tread,axleX,axleZ,bottom,axleRadius:radius*.14,deck:h-bottom,braceRadius,braceZ}
}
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
export function collider(b,p,m,values){
  if(isFixture(p))return addFixture(b,p,values);
  const s=p.scale,l=p.length*s,h=p.height*s,w=p.width*s;
  const add=(shape,x=0,y=0,z=0,q)=>b.addShape(shape,vector(x,y-b._offset,z),q);
  switch(p.kind){
    case 'Cart':{
      const {radius,tread,axleX,axleZ,bottom,axleRadius,deck,braceRadius,braceZ}=cartGeometry(p);
      add(box(l,deck*s,w),0,bottom*s/2);
      for(const side of [-1,1]){
        const x=side*axleX*s,y=radius*s-h/2;
        for(const z of [-1,1]){
          const tyre=new Cylinder(radius*s,radius*s,tread*s,32);
          tyre._tread=true;
          add(tyre,x,y,z*axleZ*s,axle);
        }
        add(new Cylinder(axleRadius*s,axleRadius*s,w-2*tread*s,12),x,y,0,axle);
        add(new Cylinder(braceRadius*s,braceRadius*s,2*axleX*s,16),
          0,(bottom-.8*braceRadius)*s-h/2,side*braceZ*s,rotZ(Math.PI/2));
      }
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

// Only check the real compound solids when the broad bounds overlap.
// A valid starting position inside a hollow object must remain usable.
let probe;
export function solidBody(bounds,values){
  if(bounds.solid)return bounds.solid;
  const b=new Body({position:bounds.c,quaternion:bounds.q});
  b._offset=0;
  collider(b,bounds.p,null,values);
  return bounds.solid=b
}
export function fixtureOverlap(A,B,values){
  if(!probe){
    probe=new World();
    probe.defaultContactMaterial.friction=0
  }
  const contacts=[];
  probe.narrowphase.getContacts([solidBody(A,values)],[solidBody(B,values)],probe,contacts,[],[],[]);
  return contacts.some(({bi,bj,ni,ri,rj})=>{
    const depth=bi.position.vadd(ri).vsub(bj.position.vadd(rj)).dot(ni);
    return depth>.00045
  })
}
