// Software path for browsers without WebGL 2. Rasterize the actual lab meshes
// so a pick, a length measurement and the displayed apparatus agree even in
// an oblique view. Depth is reciprocal camera distance (larger is closer).
import {Matrix3,Matrix4,Vector3,Mesh,PlaneGeometry,MeshBasicMaterial,RepeatWrapping} from 'three';

const buffers=new WeakMap(), textures=new WeakMap();
function getSurface(view,w,h){
  const scale=Math.min(2,Math.sqrt(1800000/(w*h)));
  const width=Math.ceil(w*scale),height=Math.ceil(h*scale);
  let s=buffers.get(view);
  if(s&&s.width===width&&s.height===height)return s;
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  s={canvas,ctx,width,height,image:ctx.createImageData(width,height),
    depth:new Float32Array(width*height),vertices:new Float32Array(0),
    vp:new Matrix4(),mvp:new Matrix4(),normal:new Matrix3(),half:new Vector3(),
    eye:new Vector3()};
  buffers.set(view,s);
  return s;
}

function texture(map){
  if(!map)return null;
  let tex=textures.get(map);
  if(!tex||tex.version!==map.version){
    const {image}=map;
    const pixels=image.getContext('2d').getImageData(0,0,image.width,image.height);
    tex={pixels,version:map.version};textures.set(map,tex);
  }
  return tex.pixels;
}

// Soft ambient shadows under loose equipment. Contact decals on the models
// themselves provide the sharp edges where their feet touch the work plane.
function shadow(ctx,project,model){
  const {part:p,center,link}=model.userData;
  if(!p||link)return;
  const origin=center.clone().setY(0),o=project(origin);
  if(o.z<=-1||o.z>=1)return;
  const scale=p.scale||1;
  const gap=Math.max(0,center.y-p.height*scale/2);
  const yaw=Math.atan2(2*(model.quaternion.w*model.quaternion.y+model.quaternion.x*model.quaternion.z),
    1-2*(model.quaternion.y**2+model.quaternion.z**2));
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const rx=p.length*scale*.88+.05*gap,rz=p.width*scale*.88+.05*gap;
  const x=project(new Vector3(origin.x+c*rx,0,origin.z-s*rx));
  const z=project(new Vector3(origin.x+s*rz,0,origin.z+c*rz));
  if(x.z<=-1||z.z<=-1)return;
  ctx.save();
  ctx.transform(x.x-o.x,x.y-o.y,z.x-o.x,z.y-o.y,o.x,o.y);
  const fade=ctx.createRadialGradient(0,0,0,0,0,1);
  fade.addColorStop(0,'#18344e');fade.addColorStop(1,'#18344e00');
  ctx.fillStyle=fade;ctx.globalAlpha=.26/(1+gap*3);
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

// Raised decks obscure the floor shadow. Place a fading spot on the actual
// supporting plane and depth-test it against all bodies and their selection.
const spot=new Mesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),
  new MeshBasicMaterial({color:'#0a2945',transparent:true,depthWrite:false}));
function deckShadow(s,model,deck){
  const {part:p,center}=model.userData;
  const d=deck.userData.part;
  const point=deck.worldToLocal(center.clone());
  if(Math.abs(point.x)>d.length/2||Math.abs(point.z)>d.width/2)return;
  const slope=d.kind==='Ramp'?d.angle*Math.PI/180:0;
  const y=slope?d.height*(.5-point.x/d.length):d.height;
  const gap=Math.max(0,(point.y-y)*deck.scale.x-p.height*model.scale.x*.5);
  const size=model.scale.x*1.55;
  spot.position.copy(deck.localToWorld(point.setY(y+.0006)));
  spot.quaternion.copy(deck.quaternion);
  spot.rotateZ(-slope);
  spot.scale.set(p.length*size+.07*gap,1,p.width*size+.07*gap);
  spot.material.opacity=.39/(1+gap*2.5);
  spot.updateMatrixWorld();
  drawMesh(s,spot);
}

function drawMesh(s,mesh){
  const geo=mesh.geometry,mat=mesh.material;
  const {position,normal,uv}=geo.attributes;
  const pos=position.array,norm=normal?.array,uvs=uv?.array;
  const index=geo.index?.array,count=index?index.length:position.count;
  const {width:w,height:h,depth,half,eye}=s;
  const data=s.image.data;
  const m=s.mvp.multiplyMatrices(s.vp,mesh.matrixWorld).elements;
  const n=s.normal.getNormalMatrix(mesh.matrixWorld).elements;
  const map=mat.map,tex=texture(map);
  const color=mat.color?.clone().convertLinearToSRGB();
  const red=(color?.r??.59)*255,green=(color?.g??.7)*255,blue=(color?.b??.78)*255;
  const opacity=mat.transparent?mat.opacity:1;
  const lit=norm&&!mat.isMeshBasicMaterial;
  const gloss=mat.roughness??.2;
  const bias=mat.polygonOffset?1e-5:0;
  if(s.vertices.length<position.count*5)s.vertices=new Float32Array(position.count*5);
  const v=s.vertices;
  // Screen position, reciprocal distance, diffuse and specular lighting.
  for(let i=0,j=0;i<pos.length;i+=3,j+=5){
    const x=pos[i],y=pos[i+1],z=pos[i+2];
    const q=1/(m[3]*x+m[7]*y+m[11]*z+m[15]);
    v[j]=(1+q*(m[0]*x+m[4]*y+m[8]*z+m[12]))*w*.5;
    v[j+1]=(1-q*(m[1]*x+m[5]*y+m[9]*z+m[13]))*h*.5;
    v[j+2]=q;
    if(!lit){v[j+3]=1;v[j+4]=0;continue}
    const a=norm[i],b=norm[i+1],c=norm[i+2];
    const nx=n[0]*a+n[3]*b+n[6]*c,ny=n[1]*a+n[4]*b+n[7]*c,nz=n[2]*a+n[5]*b+n[8]*c;
    const inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
    v[j+3]=.73+.105*ny*inv+.32*Math.max(0,(-.39*nx+.86*ny+.33*nz)*inv);
    const shine=Math.max(0,(nx*half.x+ny*half.y+nz*half.z)*inv);
    v[j+4]=shine**(52-30*gloss)*(102-87*gloss);
    if(mat.isShaderMaterial){
      // The chrome marble reflects a bright ceiling and pale workbench.
      const reflected=2*(nx*eye.x+ny*eye.y+nz*eye.z)*ny*inv*inv-eye.y;
      v[j+3]=.4+Math.min(.95,Math.abs(reflected)*1.14);
      if(reflected>.2&&reflected<.47)v[j+4]+=130;
    }
  }
  for(let t=0;t<count;t+=3){
    const ia=index?index[t]:t,ib=index?index[t+1]:t+1,ic=index?index[t+2]:t+2;
    const a=ia*5,b=ib*5,c=ic*5;
    const qa=v[a+2],qb=v[b+2],qc=v[c+2];
    if(qa<=0||qb<=0||qc<=0)continue;
    const ax=v[a],ay=v[a+1],bx=v[b],by=v[b+1],cx=v[c],cy=v[c+1];
    const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
    if(Math.abs(area)<1e-7||(!mat.side&&area>0))continue;
    const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),right=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
    const top=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),bottom=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
    if(left>right||top>bottom)continue;
    const dxB=(cy-ay)/area,dyB=(ax-cx)/area,dxC=(ay-by)/area,dyC=(bx-ax)/area;
    for(let y=top;y<=bottom;y++){
      let B=(left+.5-ax)*dxB+(y+.5-ay)*dyB;
      let C=(left+.5-ax)*dxC+(y+.5-ay)*dyC;
      for(let x=left,i=y*w+x;x<=right;x++,i++,B+=dxB,C+=dxC){
        const A=1-B-C;
        if(A< -1e-6||B< -1e-6||C< -1e-6)continue;
        const q=qa*A+qb*B+qc*C;
        if(mat.depthTest&&q+bias<depth[i])continue;
        const k=i*4;
        let alpha=opacity,r=red,g=green,bl=blue;
        if(tex||mesh===spot){
          // Perspective-correct UVs preserve tick spacing along sloping ramps.
          let u=(uvs[2*ia]*A*qa+uvs[2*ib]*B*qb+uvs[2*ic]*C*qc)/q;
          let v0=(uvs[2*ia+1]*A*qa+uvs[2*ib+1]*B*qb+uvs[2*ic+1]*C*qc)/q;
          if(mesh===spot){
            if(q-depth[i]>.012*q*q)continue;
            const falloff=1-4*((u-.5)**2+(v0-.5)**2);
            if(falloff<=0)continue;
            alpha*=falloff*falloff;
          }else{
            u=u*map.repeat.x+map.offset.x;
            if(map.wrapS===RepeatWrapping)u-=Math.floor(u);
            if(map.flipY)v0=1-v0;
            const tx=Math.min(tex.width-1,Math.max(0,Math.floor(u*tex.width)));
            const ty=Math.min(tex.height-1,Math.max(0,Math.floor(v0*tex.height)));
            const j=(ty*tex.width+tx)*4;
            alpha*=tex.data[j+3]/255;
            if(!alpha)continue;
            r*=tex.data[j]/255;g*=tex.data[j+1]/255;bl*=tex.data[j+2]/255;
          }
        }
        const light=v[a+3]*A+v[b+3]*B+v[c+3]*C;
        const spec=v[a+4]*A+v[b+4]*B+v[c+4]*C;
        const back=(1-alpha)*data[k+3]/255,total=alpha+back;
        data[k]=((r*light+spec)*alpha+data[k]*back)/total;
        data[k+1]=((g*light+spec)*alpha+data[k+1]*back)/total;
        data[k+2]=((bl*light+spec)*alpha+data[k+2]*back)/total;
        data[k+3]=total*255;
        if(mat.depthWrite)depth[i]=q+bias;
      }
    }
  }
}

export function drawMechanics(ctx,view,project){
  const w=view.canvas.clientWidth,h=view.canvas.clientHeight;
  if(!w||!h||!view.models.size)return;
  const s=getSurface(view,w,h);
  s.depth.fill(0);s.image.data.fill(0);
  s.vp.multiplyMatrices(view.camera.projectionMatrix,view.camera.matrixWorldInverse);
  s.eye.set(0,0,1).applyQuaternion(view.camera.quaternion);
  s.half.set(-.39,.86,.33).add(s.eye).normalize();
  const translucent=[];
  const visit=mesh=>{
    if(!mesh.isMesh||!mesh.material.visible)return;
    if(mesh.material.transparent)translucent.push(mesh);
    else drawMesh(s,mesh);
  };
  for(const model of view.models.values()){
    if(!model.visible)continue;
    model.updateMatrixWorld(true);
    shadow(ctx,project,model);
    model.traverseVisible(visit);
  }
  if(view.toolLines?.visible){
    view.toolLines.updateMatrixWorld(true);
    view.toolLines.traverseVisible(visit)
  }
  if(view.arrow?.visible){
    view.arrow.updateMatrixWorld(true);
    view.arrow.traverseVisible(visit);
  }
  for(const mesh of translucent)drawMesh(s,mesh);
  for(const model of view.models.values()){
    const deck=view.models.get(model.userData.part?.support);
    if(deck?.visible&&model.visible)deckShadow(s,model,deck);
  }
  s.ctx.putImageData(s.image,0,0);
  ctx.drawImage(s.canvas,0,0,w,h);
}
