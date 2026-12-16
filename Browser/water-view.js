// Physical distances in the vessel frame. The same shaded, indexed surfaces
// are rasterized by WebGL and the software renderer. The solver owns time.
import {Color,BufferGeometry,Float32BufferAttribute,DynamicDrawUsage,DoubleSide,FrontSide,
  Group,Mesh,MeshBasicMaterial,MeshStandardMaterial,Quaternion,SphereGeometry,Vector3} from 'three';

const {abs,cos,sin,sqrt,exp,PI,min,max,hypot}=Math;
const tau=2*PI,clamp=(x,a,b)=>max(a,min(b,x));
const noop=()=>{};
function waterMesh(parent,name,geometry,color,opacity,basic=false){
  const style={color,transparent:true,opacity,side:DoubleSide,depthWrite:false};
  const material=basic?new MeshBasicMaterial(style):new MeshStandardMaterial({...style,roughness:.19});
  // The fluid, stream and splash sheets share one evolving tint. Keep
  // their highlights and individual spray droplets independently shaded.
  if(color.isColor&&name!=='Water droplet')material.color=color;
  material.userData.local=true;
  // Thin wave sheets need no separate back-face pass.
  material.forceSinglePass=true;
  const mesh=new Mesh(geometry,material);
  mesh.name=name;
  mesh.raycast=noop; // A splash must never intercept picks on apparatus behind it.
  parent.add(mesh);
  return mesh
}
function sheet(parent,name,n,indices,color,opacity,basic){
  const g=new BufferGeometry();
  const pos=new Float32BufferAttribute(n*3,3).setUsage(DynamicDrawUsage);
  g.setAttribute('position',pos);g.setIndex(indices);
  const mesh=waterMesh(parent,name,g,color,opacity,basic);
  return {pos,mesh,update(){
    pos.needsUpdate=true;
    if(!basic)g.computeVertexNormals();
    g.computeBoundingSphere()
  }}
}
function strip(parent,name,n,color,opacity,basic=false){
  const idx=[];
  for(let a=0;a<2*n;a+=2){
    const b=(a+2)%(2*n);
    idx.push(a,b,a+1,b,b+1,a+1)
  }
  return sheet(parent,name,n*2,idx,color,opacity,basic)
}

const depthAt=(s,x,z)=>s.level+x*s.slopeX+z*s.slopeZ-s.bottom;
function wave(packet,x,z){
  const dx=x-packet.e.x,dz=z-packet.e.z,d=sqrt(dx*dx+dz*dz);
  const u=(d-packet.front)/packet.lambda;
  return abs(u)>2?0:packet.amp*cos(tau*u)*exp(-u*u)
}
function elevation(s,x,z,packets){
  let d=depthAt(s,x,z);
  if(d<=0)return s.bottom-.0001; // Dry portion is hidden below the opaque vessel floor.
  for(const p of packets)d+=wave(p,x,z);
  return min(s.rim,s.bottom+max(0,d))
}
function surface(parent,{round},color){
  const nx=round?22:36,nz=22,n=nx+1;
  const vertices=[],indices=[],edge=[];
  // A square-to-disc map avoids a polar singularity at the point of impact.
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=2*i/nx-1,z=2*j/nz-1,a=j*n+i;
    vertices.push(round?[x*sqrt(1-.5*z*z),z*sqrt(1-.5*x*x)]:[x,z]);
    if(j<nz&&i<nx)indices.push(a,a+n,a+1,a+1,a+n,a+n+1)
  }
  for(let i=0;i<nx;i++)edge.push(i);
  for(let j=0;j<nz;j++)edge.push(j*n+nx);
  for(let i=nx;i>0;i--)edge.push(nz*n+i);
  for(let j=nz;j>0;j--)edge.push(j*n);
  const wall=strip(parent,'Water column',edge.length,color,.43);
  const top=sheet(parent,'Water surface',vertices.length,indices,color,round ? .53 : .84);
  const rim=strip(parent,'Meniscus',edge.length,'#c1f8ff',.73,true);
  return (s,packets)=>{
    for(let i=0;i<vertices.length;i++){
      const [u,v]=vertices[i],x=u*s.halfX,z=v*s.halfZ;
      top.pos.setXYZ(i,x,elevation(s,x,z,packets),z)
    }
    for(let i=0;i<edge.length;i++){
      const j=edge[i],x=top.pos.getX(j),y=top.pos.getY(j),z=top.pos.getZ(j);
      const lip=y>s.bottom?min(s.rim,y+min(.0016,s.bottom*.25)):y;
      wall.pos.setXYZ(i*2,x,lip,z);wall.pos.setXYZ(i*2+1,x,s.bottom,z);
      rim.pos.setXYZ(i*2,x,lip,z);rim.pos.setXYZ(i*2+1,x*.985,y,z*.985)
    }
    wall.update();top.update();rim.update()
  }
}

// Radius along a ray from the impact to a rectangular or elliptical wall.
function reach(s,e,u,v){
  const x=e.x/s.halfX,z=e.z/s.halfZ,dx=u/s.halfX,dz=v/s.halfZ;
  if(!s.round)return min(dx?(Math.sign(dx)-x)/dx:Infinity,dz?(Math.sign(dz)-z)/dz:Infinity);
  const a=dx*dx+dz*dz,b=x*dx+z*dz;
  return (sqrt(max(0,b*b+a*(1-x*x-z*z)))-b)/a
}
const segments=48;
function ripple(parent){
  const {pos,mesh,update}=strip(parent,'Wave crest',segments,'#ebfcff',.8,true);
  function draw(s,p,packets,r,alpha){
    mesh.visible=true;mesh.material.opacity=alpha;
    const width=min(.004,p.lambda*.05);
    for(let i=0;i<segments;i++){
      const a=tau*i/segments,u=cos(a),v=sin(a),limit=max(0,reach(s,p.e,u,v));
      for(let k=0;k<2;k++){
        const distance=min(limit,r+(k-.5)*width);
        const x=p.e.x+distance*u,z=p.e.z+distance*v;
        const y=elevation(s,x,z,packets);
        pos.setXYZ(i*2+k,x,y>s.bottom?y+.001:y,z)
      }
    }
    update()
  }
  return {mesh,draw}
}

function splash(parent,color){
  const mesh=new Group();
  parent.add(mesh);
  const sheet=strip(mesh,'Splash crown',segments,color,.7);
  const edge=strip(mesh,'Splash lip',segments,'#d5f7ff',.82,true);
  function draw(s,p,packets,phase){
    mesh.visible=true;
    const lift=.065*p.power*4*phase*(1-phase);
    const radius=p.e.radius*(.8+.5*phase);
    sheet.mesh.material.opacity=.74*(1-phase**3);
    edge.mesh.material.opacity=.82*(1-phase**3);
    for(let i=0;i<segments;i++){
      const a=tau*i/segments,u=cos(a),v=sin(a),limit=max(0,reach(s,p.e,u,v));
      const finger=.77+.18*sin(8*a+3*p.e.time)+.13*cos(13*a);
      const outer=min(limit,radius*(1+.28*finger)),inner=min(limit,radius*.65);
      const h=lift*finger*clamp(limit/radius-1,0,1);
      const x=p.e.x+outer*u,z=p.e.z+outer*v;
      const x0=p.e.x+inner*u,z0=p.e.z+inner*v;
      const y=elevation(s,x,z,packets);
      const yTop=y>s.bottom?y+h:y;
      sheet.pos.setXYZ(i*2,x0,elevation(s,x0,z0,packets)-.001,z0);
      sheet.pos.setXYZ(i*2+1,x,yTop,z);
      edge.pos.setXYZ(i*2,x-.0014*u,yTop-.001,z-.0014*v);
      edge.pos.setXYZ(i*2+1,x+.0014*u,yTop+.001,z+.0014*v)
    }
    sheet.update();edge.update()
  }
  return {mesh,draw}
}

function disturbances(s){
  const packets=[];
  for(let i=s.events.length-1;i>=0&&packets.length<6;i--){
    const e=s.events[i],age=s.time-e.time;
    if(e.type==='spill'||age<0||age>1.8||e.speed<=0)continue;
    const depth=depthAt(s,e.x,e.z);
    if(depth<.0002)continue;
    // Finite-depth capillary-gravity waves in water, with a characteristic
    // wavelength set by the size of the striking object.
    const lambda=clamp(2.3*e.radius,.035,.15),k=tau/lambda;
    const speed=sqrt((s.gravity/k+.000073*k)*Math.tanh(k*depth));
    const power=clamp(e.speed*sqrt(e.radius/.04)*.45,0,1.5)*(e.type==='exit' ? .42 : 1);
    const amp=power*min(.011,.44*depth)*exp(-2.3*age);
    const front=e.radius*.72+age*speed;
    if(front-2*lambda<2*hypot(s.halfX,s.halfZ))packets.push({e,age,power,amp,lambda,front});
    // A radial pulse reflects back towards the centre in a cylindrical cup.
    // Away from the axis, or in a stretched cup, no circular focus is assumed.
    if(s.round&&abs(s.halfX-s.halfZ)<.04*s.halfX&&hypot(e.x,e.z)<.1*s.halfX){
      const back=2*s.halfX-front;
      if(back>0&&back<s.halfX)packets.push({e,age,power:0,amp:.56*amp,lambda,front:back})
    }
  }
  return packets
}

const up=new Vector3(0,1,0);
// Join consecutive parcels into one falling strand. Cross sections narrow
// as the liquid picks up speed. Discontinuous releases remain separate.
function stream(parent,color){
  const pool=[],inverse=new Quaternion(),turn=new Quaternion();
  const pos=new Vector3(),tail=new Vector3(),base=new Vector3(),axis=new Vector3();
  const normal=new Vector3(),left=new Vector3(),cross=new Vector3(),point=new Vector3();
  const sides=16,idx=[];
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides;
    idx.push(i,i+sides,j,j,i+sides,j+sides)
  }
  const width=(p,s)=>min(.015,Math.cbrt(p.volume)*.53,s.halfX*.3,s.halfZ*.3)/
    sqrt(1+.68*p.velocity.length());
  function ring(t,offset,dir,r,y,h){
    normal.copy(dir).applyQuaternion(inverse).normalize();
    left.set(0,0,1);
    if(abs(normal.z)>.95)left.set(1,0,0);
    left.cross(normal).normalize();cross.crossVectors(normal,left);
    for(let i=0;i<sides;i++){
      const a=i*tau/sides;
      point.copy(left).multiplyScalar(r*cos(a)).addScaledVector(cross,r*sin(a)).applyQuaternion(turn);
      t.pos.setXYZ(i+offset,point.x,y+point.y/h,point.z)
    }
  }
  return s=>{
    let used=0;
    if(s?.pours?.length){
      inverse.fromArray(s.quat).invert();
      base.fromArray(s.pos);
      for(let i=0;i<s.pours.length;i++){
        const p=s.pours[i],next=s.pours[i+1],age=s.time-p.born;
        if(age<=0)continue;
        const connected=next&&next.born<s.time&&next.born-p.born<.026&&
          next.position.distanceTo(p.position)<.018+p.velocity.length()*.032;
        pos.copy(p.position);
        if(connected)tail.copy(next.position);
        // The physics ray begins clear of the glass. Draw the short bridge
        // back to the lip while a parcel is still emerging.
        else if(p.lip&&age<=1/60)tail.copy(p.lip);
        else{
          const dt=min(age,1/60);
          tail.copy(pos).addScaledVector(p.velocity,-dt);
          if(s.gravityVector)tail.addScaledVector(axis.fromArray(s.gravityVector),.5*dt*dt)
        }
        pos.sub(base).applyQuaternion(inverse);
        tail.sub(base).applyQuaternion(inverse);
        const h=pos.distanceTo(tail)*.5;
        if(h<1e-7)continue;
        let t=pool[used++];
        if(!t){
          t=sheet(parent,'Pour stream',2*sides,idx,color,.70);
          t.mesh.material.side=FrontSide;
          pool.push(t)
        }
        const d=t.mesh;
        d.visible=true;d.position.lerpVectors(pos,tail,.5);d.scale.set(1,h,1);
        axis.subVectors(pos,tail).normalize();
        d.quaternion.setFromUnitVectors(up,axis);
        turn.copy(d.quaternion).invert();
        ring(t,0,p.velocity,width(p,s),1,h);
        const last=connected?next:p;
        ring(t,sides,last.velocity,width(last,s),-1,h);
        t.update()
      }
    }
    for(let i=used;i<pool.length;i++)pool[i].mesh.visible=false
  }
}
function spray(parent,color){
  // Build the pool only on the first impact. The same event and timestamp
  // always give the same trajectories, including when pausing and stepping.
  const drops=[];
  const start=new Quaternion(),inverse=new Quaternion();
  const offset=new Vector3(),pos=new Vector3(),vel=new Vector3(),sourceVelocity=new Vector3();
  const gravity=new Vector3(),localGravity=new Vector3();
  return s=>{
    let used=0;
    if(s){
      inverse.fromArray(s.quat).invert();
      if(s.gravityVector)gravity.fromArray(s.gravityVector);
      else gravity.set(0,-s.gravity,0);
      localGravity.copy(gravity).applyQuaternion(inverse);
      for(let index=s.events.length-1;index>=0&&used<48;index--){
        const e=s.events[index],t=s.time-e.time,spill=e.type==='spill';
        if((spill&&s.pours)||t<0||t>1.25||e.type==='wake'||(!spill&&e.speed<.22))continue;
        const strength=min(1.65,e.speed*(e.type==='exit' ? .26 : .58));
        const n=spill?6:min(19,Math.ceil(6+strength*7));
        start.fromArray(e.quat);
        sourceVelocity.fromArray(e.velocity);
        offset.fromArray(e.pos).sub(pos.fromArray(s.pos));
        for(let i=0;i<n&&used<48;i++){
          const a=i*2.39996+13*e.time;
          const u=cos(a),v=sin(a),f=.5+.5*sin(5.137*i+7*e.time);
          const speed=spill ? .12+.14*f : strength*(.22+.21*f);
          const wall=max(0,reach(s,e,u,v)),r=spill?0:min(.86*e.radius,wall*.92);
          const rise=spill ? .1 : strength*(.66+.67*(.5+.5*cos(2.74*i+e.time)));
          // Discard spray caught inside a stationary vessel by its sidewall.
          if(!spill&&offset.lengthSq()<1e-10&&abs(s.slopeX)+abs(s.slopeZ)<.01&&r+t*speed>=wall){
            const hit=(wall-r)/speed;
            if(e.y+hit*(rise+.5*localGravity.y*hit)<s.rim)continue
          }
          pos.set(e.x+u*r,e.y,e.z+v*r).applyQuaternion(start).add(offset);
          vel.set(u*speed,rise,v*speed).applyQuaternion(start).add(sourceVelocity);
          pos.addScaledVector(vel,t).addScaledVector(gravity,.5*t*t);
          if(pos.y+s.pos[1]<=0)continue;
          vel.addScaledVector(gravity,t);
          pos.applyQuaternion(inverse);vel.applyQuaternion(inverse);
          const inside=s.round?(pos.x/s.halfX)**2+(pos.z/s.halfZ)**2<1:
            abs(pos.x)<s.halfX&&abs(pos.z)<s.halfZ;
          if(inside&&vel.y<0&&pos.y<=s.bottom+max(0,depthAt(s,pos.x,pos.z)))continue;
          const radius=clamp(e.radius*.105,.001,.005)*(.5+.7*f)*min(1,(1.25-t)*7);
          let d=drops[used++];
          if(!d){
            d=waterMesh(parent,'Water droplet',new SphereGeometry(1,8,6),color,.94);
            d.material.side=FrontSide;
            drops.push(d)
          }
          d.material.color.copy(color).multiplyScalar(used%3===0?1.65:.71);
          d.visible=true;d.position.copy(pos);
          d.scale.set(radius,radius*(1+min(.85,vel.length()*.44)),radius);
          d.quaternion.setFromUnitVectors(up,vel.normalize())
        }
      }
    }
    for(let i=used;i<drops.length;i++)drops[i].visible=false
  }
}

const cold=new Color('#369dda'),warm=new Color('#d65a33');
export function buildWater(art,rest,baseColor){
  const color=new Color(baseColor);
  const root=new Group(),volume=new Group();
  art.add(root);root.add(volume);
  const surfaceAt=surface(volume,rest,color),droplets=spray(root,color),pour=stream(root,color);
  const crowns=[],rings=[];
  let previous;
  art.userData.water=state=>{
    const s=state||rest,active=s.events?.length>0||s.pours?.length>0;
    if(previous&&previous.live===!!state&&previous.level===s.level&&
        previous.slopeX===s.slopeX&&previous.slopeZ===s.slopeZ&&
        previous.warmDye===s.warmDye&&previous.volume===s.volume&&(!previous.active&&!active||previous.time===s.time))return false;
    previous={live:!!state,level:s.level,slopeX:s.slopeX,slopeZ:s.slopeZ,
      volume:s.volume,time:s.time,warmDye:s.warmDye,active};
    if(s.received&&Number.isFinite(s.warmDye))color.lerpColors(cold,warm,s.warmDye);
    else color.set(baseColor);
    // The art's parent already scales the whole vessel. Work in SI units
    // beneath the inverse scale so even stretched trays make circular waves.
    root.scale.set(rest.halfX/s.halfX,rest.bottom/s.bottom,rest.halfZ/s.halfZ);
    volume.visible=s.volume!==0;
    const packets=active?disturbances(s):[];
    if(volume.visible)surfaceAt(s,packets);
    let nc=0,nr=0;
    for(const p of packets){
      const phase=p.age/.174;
      if(phase>0&&phase<1&&p.power>.12&&p.e.type!=='wake'){
        const crown=crowns[nc++]??=splash(volume,color);
        crown.draw(s,p,packets,phase)
      }
      for(let i=0;i<(p.power?2:1);i++){
        const r=p.front-i*p.lambda,alpha=min(.85,p.amp*95)*(i ? .47 : 1);
        if(r<.003||alpha<.05)continue;
        const ring=rings[nr++]??=ripple(volume);
        ring.draw(s,p,packets,r,alpha)
      }
    }
    for(let i=nc;i<crowns.length;i++)crowns[i].mesh.visible=false;
    for(let i=nr;i<rings.length;i++)rings[i].mesh.visible=false;
    droplets(active?s:null);pour(active?s:null);
    return true
  };
  art.userData.water()
}
