// Ideal classroom models. All lengths in the equations below use SI except
// the ripple tank, whose path lengths and wavelengths are both centimetres.
const ink='#192532',blue='#2454c6',teal='#147884',slate='#566e83',pale='#cedae5',red='#cb443e',gold='#b65c12';
const {sin,cos,PI,hypot,min,max,sqrt,abs}=Math, tau=2*PI;
const fmt=n=>String(+n.toPrecision(4));
function line(c,x,y,u,v,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
}
function disk(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
}
function box(c,x,y,w,h,color,r=3){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill()
}
function metal(c,x,y,w,h,up=false){
  const g=c.createLinearGradient(x,y,up?x:x+w,up?y+h:y);
  ['#667d91','#d9e9f5','#aabfcf','#495d76'].forEach((color,i)=>g.addColorStop([0,.27,.58,1][i],color));
  box(c,x,y,w,h,g,2)
}
function label(c,s,x,y,color=ink,size=13,align='center'){
  c.fillStyle=color;c.font='560 '+size+'px Inter, sans-serif';
  c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y)
}
function plot(c,a,b,n,y,color,width=2){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();
  for(let i=0;i<=n;i++)c.lineTo(a+(b-a)*i/n,y(i/n));
  c.stroke()
}
function dimension(c,x,y,len,text){
  line(c,x,y,x+len,y,slate);
  for(const u of [x,x+len])line(c,u,y-5,u,y+5,slate,1.4);
  label(c,text,x+len/2,y+15,slate,12)
}
function arrow(c,x,y,dx,dy,color,width=2,head=6){
  const len=hypot(dx,dy);if(!len)return;
  const k=min(head,len*.45)/len,ax=dx*k,ay=dy*k;
  line(c,x,y,x+dx-ax*.5,y+dy-ay*.5,color,width);
  c.fillStyle=color;c.beginPath();c.moveTo(x+dx,y+dy);
  c.lineTo(x+dx-ax+ay*.45,y+dy-ay-ax*.45);c.lineTo(x+dx-ax-ay*.45,y+dy-ay+ax*.45);
  c.fill()
}

// A calibrated gauge on the apparatus. Its scale stays fixed as the reading changes.
function gauge(c,pin,w,y,key,title,value,unit,low,high){
  const span=min(240,w*.42),x=(w-span)/2,px=x+span*(value-low)/(high-low);
  label(c,title,x-15,y,slate,12,'right');
  label(c,fmt(value)+' '+unit,x+span+15,y,teal,13,'left');
  box(c,x-4,y-4,span+8,8,pale,4);
  box(c,x-4,y-4,px-x+8,8,teal,4);
  for(let i=0;i<=10;i++)line(c,x+span*i/10,y-7,x+span*i/10,y-(i%5?10:14),slate);
  disk(c,px,y,8,'white');disk(c,px,y,6,teal);
  pin?.({x:px,y,key,r:19,hint:'Drag left or right to change '+title.toLowerCase(),
    map:({dx,start})=>({[key]:start[key]+dx*(high-low)/span})})
}

// The time scale for high frequency modes is normalized so each mode
// remains visible on a normal display. Period readouts use physical time.
const phase=t=>tau*t*.65;
function stringState({length,tension,density,mode}){
  const speed=sqrt(tension/(density*.001)),lambda=2*length/mode;
  return {speed,lambda,f:speed/lambda}
}
const string={
  id:'string',title:'Vibrating string',animated:true,
  question:'How do tension and mass per metre change the resonant frequency?',
  kit:'String · Vibrator · Tension gauge',
  controls:[['length','Length','m',.5,2.5,.01,1.2],['tension','Tension','N',5,80,1,40],
    ['density','Linear density','g/m',1,10,.1,4],['mode','Harmonic','',1,7,1,3]],
  measure(v){
    const {speed,lambda,f}=stringState(v);
    return [['Wave speed',speed,'m/s'],['Wavelength',lambda,'m'],['Frequency',f,'Hz'],['Period',1000/f,'ms'],['Nodes',v.mode+1,'']]
  },
  guide:'Slide the right clamp to change the length. Drag the middle of the string up or down to change its linear density. Move the driver up or down to choose a harmonic, or adjust the tension gauge. Both ends are nodes. The wave speed is √(T/μ) and the nth harmonic fits n half-wavelengths into the string. Quadruple the tension and compare the frequencies. The animation slows every mode to the same visible rate. The period reading gives the actual cycle time.',
  draw(c,w,h,v,t=0,pin){
    const {mode,length}=v,{f}=stringState(v);
    const pad=min(62,w*.105),scale=(w-2*pad)/2.5,len=length*scale,right=pad+len;
    const mid=h*.416,amp=min(h*.175,w*.14),foot=mid+amp+12,r=min(pad*.29,13);
    label(c,'Harmonic '+mode+'   ·   '+fmt(f)+' Hz   ·   slow motion',w/2,max(14,h*.085),ink,w<420?12:14);
    metal(c,pad-1.8*r,foot,scale*2.5+3.6*r,7,true);
    for(let i=0;i<=25;i++){
      const x=pad+i*scale*.1;line(c,x,foot+7,x,foot+(i%5?10:14),slate)
    }
    for(const x of [pad,right]){
      metal(c,x-5,mid-amp-5,10,amp*2+17);
      metal(c,x-r*1.85,foot-3,r*3.7,9,true);
      box(c,x-r,mid-11,2*r,22,'#425c75');
      disk(c,x,mid,6,'#bfd0df')
    }
    const envelope=u=>amp*sin(PI*mode*u);
    c.setLineDash([5,5]);
    line(c,pad,mid,right,mid,'#95aabc',1.3);
    for(const s of [1,-1])plot(c,pad,right,320,u=>mid+s*envelope(u),'#75a7b6',1.4);
    c.setLineDash([]);
    const y=u=>mid-cos(phase(t))*envelope(u);
    plot(c,pad,right,320,y,blue,1.2+Math.sqrt(v.density));
    for(let i=0;i<=mode;i++){
      const x=pad+len*i/mode;disk(c,x,mid,5.3,'white');disk(c,x,mid,3.8,ink)
    }
    // A material point stays at a fixed horizontal position.
    const m=.5/mode;
    disk(c,pad+len*m,y(m),6.5,'white');disk(c,pad+len*m,y(m),5,teal);
    dimension(c,pad,min(h-46,foot+max(17,h*.06)),len,fmt(length)+' m');
    if(h>228){
      label(c,'Driver',pad,mid-amp-21,slate,12);
      label(c,'Clamp',right,mid-amp-21,slate,12)
    }
    pin?.({x:pad,y:mid,key:'mode',w:2*r+18,h:2*amp+12,hint:'Drag up or down to change harmonic',
      map:({dy,start})=>({mode:start.mode-dy/26})});
    pin?.({x:right,y:mid,key:'length',w:2*r+18,h:2*amp+12,hint:'Slide the clamp to change string length',
      map:({dx,start})=>({length:start.length+dx/scale})});
    pin?.({x:pad+len/2,y:y(.5),key:'density',r:20,hint:'Drag down for a denser string',
      map:({dy,start})=>({density:start.density+dy/14})});
    gauge(c,pin,w,h-min(43,h*.09),'tension','Tension',v.tension,'N',5,80)
  }
};

function airState({length,temp,mode}){
  const harmonic=2*mode-1,speed=331.3*sqrt((273.15+temp)/273.15);
  const lambda=4*(length/100)/harmonic;
  return {speed,lambda,harmonic,f:speed/lambda}
}
const resonance={
  id:'resonance',title:'Resonance tube',animated:true,
  question:'Which frequencies resonate in a tube closed at one end?',
  kit:'Tuning fork · Air column · Adjustable piston',
  controls:[['length','Air column','cm',10,100,.5,50],['temp','Air temperature','°C',0,40,1,20],['mode','Resonance number','',1,5,1,2]],
  measure(v){
    const {speed,lambda,harmonic,f}=airState(v);
    return [['Sound speed',speed,'m/s'],['Wavelength',lambda,'m'],['Fork frequency',f,'Hz'],['Harmonic',harmonic,'']]
  },
  guide:'Slide the piston to change the length. Drag the fork up or down to tune it to a different resonance. Air displacement is greatest at the open end and zero at the piston. The tube holds an odd number of quarter-wavelengths. Compare the first three resonances. The dots show exaggerated air motion at a reduced rate. End corrections are omitted.',
  draw(c,w,h,v,t=0,pin){
    const {harmonic,f}=airState(v),ph=phase(t);
    const left=w*.21,end=w*.9,cy=h*.43,scale=(end-left)/100,len=v.length*scale,right=left+len;
    const half=min(h*.156,w*.1),wall=min(9,half*.17),x=w*.105;
    label(c,fmt(f)+' Hz   ·   harmonic '+harmonic+'   ·   slow motion',w*.5,max(14,h*.085),ink,w<420?12:14);
    // Fork prongs move in opposite directions.
    const prong=half*.64,d=min(8,w*.016),shift=d*.48*cos(ph);
    for(const s of [-1,1]){
      c.lineCap='round';
      line(c,x+s*d,cy+prong*.3,x+s*(d+shift),cy-prong,slate,d*.7);
      line(c,x+s*d,cy+prong*.3,x,cy+prong*.55,slate,d*.7)
    }
    line(c,x,cy+prong*.55,x,cy+prong,slate,d*.7);c.lineCap='butt';
    box(c,left,cy-half,end-left,2*half,'#edf0f5',0);
    box(c,left,cy-half,len,2*half,'#e3f4fa',0);
    const columns=max(harmonic*8,Math.ceil(len/10)),packet=min(7,len/harmonic*.19);
    const nodes=u=>cos(harmonic*PI*u*.5);
    for(let j=0;j<=columns;j++){
      const u=j/columns,px=left+u*len+nodes(u)*packet*cos(ph);
      for(let k=-3;k<=3;k++)disk(c,px,cy+k*half/4,min(2.6,len/columns*.27),'#298699')
    }
    for(const s of [-1,1])metal(c,left,cy+s*half-wall/2,end-left+wall*2,wall,true);
    metal(c,right,cy-half,wall*1.8,2*half);
    metal(c,right+wall*1.8,cy-wall/2,w-right-2*wall,wall,true);
    label(c,'Open end',left-6,cy-half-17,slate,12,'right');
    label(c,'Piston',right+wall,cy-half-17,slate,12);
    for(let i=1;i<=harmonic;i+=2){
      const u=left+len*i/harmonic;
      line(c,u,cy-half+wall,u,cy+half-wall,blue,1.7)
    }
    dimension(c,left,min(h-46,cy+half+max(h*.085,16)),len,v.length+' cm');
    pin?.({x,y:cy,key:'mode',w:44,h:prong*2+30,hint:'Drag the fork up or down to tune to another resonance',
      map:({dy,start})=>({mode:start.mode-dy/28})});
    pin?.({x:right+wall*.9,y:cy,key:'length',w:42,h:2*half+12,hint:'Slide the piston to change air column length',
      map:({dx,start})=>({length:start.length+dx/scale})});
    gauge(c,pin,w,h-min(43,h*.09),'temp','Air',v.temp,'°C',0,40)
  }
};

// Complex superposition from equal-amplitude, coherent point sources.
// The real and imaginary parts are cached, so playback only mixes two
// precomputed arrays instead of tracing every wavefront on every frame.
function paths(v,x,y){
  const a=hypot(x+v.spacing/2,y),b=hypot(x-v.spacing/2,y);
  return {a,b,delta:tau*((b-a)/v.lambda+v.phase/360)}
}
const gain=delta=>abs(cos(delta/2))<1e-12?0:2*abs(cos(delta/2));
// Several tanks can coexist on the canvas. Keep a small cache so they
// don't redo the full trigonometry pass each time the other tank draws.
const tanks=new Map();
function water(c,v,left,top,width,height,scale,y0,ph){
  const nx=min(350,Math.ceil(width)),ny=max(1,Math.round(nx*height/width));
  const key=[nx,ny,width,height,y0,v.lambda,v.spacing,v.phase].join('/');
  let cache=tanks.get(key);
  if(!cache){
    const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(nx,ny):c.canvas.ownerDocument.createElement('canvas');
    canvas.width=nx;canvas.height=ny;
    const g=canvas.getContext('2d'),image=g.createImageData(nx,ny);
    const a=new Float32Array(nx*ny),b=new Float32Array(nx*ny);
    for(let i=0;i<ny;i++)for(let j=0;j<nx;j++){
      const x=((j+.5)*width/nx-width/2)/scale,y=((i+.5)*height/ny-y0)/scale;
      const r=paths(v,x,y),q=tau*r.a/v.lambda,k=i*nx+j;
      a[k]=(cos(q)+cos(q+r.delta))/2;b[k]=(sin(q)+sin(q+r.delta))/2
    }
    cache={canvas,g,image,a,b}
  }
  tanks.delete(key);tanks.set(key,cache);
  if(tanks.size>6)tanks.delete(tanks.keys().next().value);
  const {image,canvas,g,a,b}=cache,cp=cos(ph),sp=sin(ph),pixels=image.data;
  for(let i=0;i<a.length;i++){
    const z=a[i]*cp+b[i]*sp,j=i*4;
    pixels[j]=129+112*z;pixels[j+1]=191+59*z;pixels[j+2]=215+40*z;pixels[j+3]=255
  }
  g.putImageData(image,0,0);c.drawImage(canvas,left,top,width,height)
}
const ripple={
  id:'ripple',title:'Ripple tank',animated:true,
  question:'Where do waves from two sources cancel?',
  kit:'Ripple tank · Two synchronized dippers · Probe',
  controls:[['lambda','Wavelength','cm',3,16,.1,7],['spacing','Source spacing','cm',6,36,.5,21],
    ['phase','Phase offset','°',0,360,5,0],['x','Probe X','cm',-22,22,.1,4],
    ['y','Probe Y','cm',2,21,.1,15]],
  optional:['y'],
  measure(v){
    const {a,b,delta}=paths(v,v.x,v.y??15);
    return [['Path A',a,'cm'],['Path B',b,'cm'],['Path B − A',b-a,'cm'],['Relative amplitude',gain(delta),'×']]
  },
  guide:'Drag the probe across the tank. X is measured from the centre and Y down from the sources. Slide either dipper to change their spacing. The trace shows amplitude along the probe row relative to one dipper. For in-phase sources, a half-wavelength path difference produces a node. Try 180° at X = 0. Color shows instantaneous displacement in slow motion. The model omits spreading, damping and reflections.',
  draw(c,w,h,v,t=0,pin){
    const scale=min((w-44)/52,(h-72)/30),width=52*scale,height=30*scale;
    const row=v.y??15,left=(w-width)/2,top=(h-height-56)/2,source=top+7*scale,probe=source+row*scale;
    const x=w/2+v.x*scale;
    box(c,left-4,top-4,width+8,height+8,'#647f93',5);
    water(c,v,left,top,width,height,scale,7*scale,phase(t));
    // One wavelength in the same scale as the tank and a phase dial for dipper B.
    const ax=left+1.5*scale,ay=top+2.1*scale,bx=ax+v.lambda*scale;
    const knob=left+width-2.8*scale;
    box(c,ax-8,ay-11,bx-ax+93,22,'#ffffffe6',4);
    line(c,ax,ay,bx,ay,ink,1.8);
    line(c,ax,ay-5,ax,ay+5,ink,1.8);
    label(c,'λ '+fmt(v.lambda)+' cm',bx+12,ay,ink,12,'left');
    pin?.({x:bx,y:ay,key:'lambda',r:16,hint:'Stretch one wavelength along the ruler',
      map:({dx,start})=>({lambda:start.lambda+dx/scale})});
    box(c,knob-63,ay-11,75,22,'#ffffffe6',4);
    label(c,'B '+v.phase+'°',knob-13,ay,ink,12,'right');
    pin?.({x:knob,y:ay,key:'phase',r:17,hint:'Drag left to increase phase delay',
      map:({dx,start})=>({phase:start.phase-dx*2})});
    line(c,left,probe,left+width,probe,'#ffffffbb',1);
    for(const s of [-1,1]){
      const px=w/2+s*v.spacing*scale/2;
      c.setLineDash([4,4]);line(c,px,source,x,probe,'#1a425b',1.2);c.setLineDash([]);
      disk(c,px,source,11,'white');disk(c,px,source,10,ink);
      label(c,s<0?'A':'B',px+s*18,source,ink,11);
      pin?.({x:px,y:source,key:'spacing',r:18,hint:'Slide the dipper to change source spacing',
        map:({dx,start})=>({spacing:start.spacing+s*dx*2/scale})})
    }
    disk(c,x,probe,10,'white');disk(c,x,probe,9,gold);
    pin?.({x,y:probe,key:'x',r:19,hint:'Drag to measure both paths at a new point',
      map:({dx,dy,start})=>({x:start.x+dx/scale,y:(start.y??15)+dy/scale})});
    const bottom=top+height+34;
    const heightAt=u=>bottom-11*gain(paths(v,(u-.5)*52,row).delta);
    line(c,left,bottom,left+width,bottom,pale);
    line(c,x,probe+8,x,bottom,gold,1.2);
    plot(c,left,left+width,450,heightAt,blue,2);
    disk(c,x,heightAt(.5+v.x/52),4.2,gold);
    label(c,'Amplitude at probe   '+fmt(gain(paths(v,v.x,row).delta))+'×',w/2,bottom+15,ink,12)
  }
};

const k=8.9875517923e9;
const radians=PI/180;
function pair(v){
  const angle=(v.angle??0)*radians;
  // Keep components on the axes exactly zero at multiples of 90°.
  const project=n=>abs(n)<1e-14?0:.5*v.distance*n;
  const x=project(cos(angle)),y=project(sin(angle));
  return [{x:-x,y:-y,q:v.first},{x,y,q:v.second}]
}
function coulomb(v){
  const d=v.distance*.01,q=v.first*1e-9,p=v.second*1e-9,K=k/v.epsilon;
  const interaction={force:K*q*p/d**2,energy:K*q*p/d};
  let ex=0,ey=0,potential=0;
  for(const point of pair(v)){
    if(!point.q)continue;
    const dx=((v.x??0)-point.x)*.01,dy=((v.y??0)-point.y)*.01,r=hypot(dx,dy);
    // A point charge has no finite field or potential at its own location.
    if(r<1e-12)return {...interaction,ex:null,ey:null,potential:null};
    const voltage=K*point.q*1e-9/r;
    potential+=voltage;ex+=voltage*dx/r**2;ey+=voltage*dy/r**2
  }
  return {...interaction,ex,ey,potential}
}
const charges={
  id:'charges',title:'Point charges',animated:false,
  question:'How does separation affect the force on two charges?',
  kit:'Charged spheres · Electric field probe · Force gauge',
  controls:[['first','Charge A','nC',-10,10,.5,5],['second','Charge B','nC',-10,10,.5,-5],
    ['distance','Separation','cm',10,50,.5,25],['epsilon','Relative permittivity','',1,10,.1,1],
    ['angle','Pair angle','°',-180,180,1,0],['x','Probe X','cm',-25,25,.1,0],['y','Probe Y','cm',-25,25,.1,0]],
  optional:['angle','x','y'],
  measure(v){
    const a=coulomb(v);
    return [['Force on B',a.force*1e6,'µN'],['Pair energy',a.energy*1e9,'nJ'],['Probe field X',a.ex,'N/C'],['Probe potential',a.potential,'V'],
      ['Probe field Y',a.ey,'N/C'],['Field strength',a.ex===null?null:hypot(a.ex,a.ey),'N/C']]
  },
  guide:'Drag either sphere to turn the pair or change its separation. The angle runs counterclockwise from +X toward B. Drag a charge label up or down to change the charge. Orange arrows show the forces. Positive force on B means repulsion. Drag the teal probe to measure the electric field and potential, with +Y upward. At the centre X and Y are zero. At a point charge the field and potential are undefined. Arrow lengths are compressed for visibility.',
  draw(c,w,h,v,t,pin){
    const {force,ex,ey}=coulomb(v);
    const mid=h*.5,scale=min((w-110)/50,(h-128)/50),delta=scale*v.distance/2;
    const r=min(18,scale*2.4),heading=force===0?'No force':force<0?'Attraction':'Repulsion';
    const centres=pair(v).map(a=>({x:w/2+a.x*scale,y:mid-a.y*scale,q:a.q}));
    const px=w/2+(v.x??0)*scale,py=mid-(v.y??0)*scale;
    const d=min(41,max(24,w/21)),angle=(v.angle??0)*radians;
    const ux=cos(angle),uy=-sin(angle);
    for(let x=w/2-Math.floor((w/2-12)/d)*d;x<w-10;x+=d){
      for(let y=mid-Math.floor((mid-38)/d)*d;y<h-38;y+=d){
        if(hypot(px-x,py-y)<23||centres.some(a=>hypot(a.x-x,a.y-y)<r+12))continue;
        if(abs((x-w/2)*uy-(y-mid)*ux)<10&&hypot(x-w/2,y-mid)<delta+r+50)continue;
        let fx=0,fy=0;
        for(const a of centres){
          const dx=x-a.x,dy=y-a.y,f=a.q/hypot(dx,dy)**3;
          fx+=dx*f;fy+=dy*f
        }
        const m=hypot(fx,fy);
        if(m<1e-13)continue;
        const l=min(d*.34,4+Math.log1p(m*delta*delta)*2.2)/m;
        arrow(c,x-fx*l,y-fy*l,fx*2*l,fy*2*l,'#729aaa',1.25,5)
      }
    }
    const short=w<440;
    const title=fmt(abs(force)*1e6)+' µN';
    label(c,short?title:heading+'   ·   '+title,w/2,17,force===0?slate:gold,14);
    line(c,centres[0].x,centres[0].y,centres[1].x,centres[1].y,pale);
    // The probe stays reachable even if it coincides exactly with a charge.
    pin?.({x:px,y:py,key:'x',r:14,hint:'Drag the probe to measure the field',
      map:({dx,dy,start})=>({x:(start.x??0)+dx/scale,y:(start.y??0)-dy/scale})});
    for(let i=0;i<2;i++){
      const {x,y,q}=centres[i],tone=q>0?red:q<0?blue:slate;
      const s=i?1:-1,letter=i?'B':'A',key=i?'second':'first',tagX=i?w-53:53;
      box(c,tagX-47,4,94,25,tone+'12',5);
      label(c,letter+'   '+(q>0?'+':'')+q+' nC',tagX+8,17,tone,12);
      pin?.({x:tagX-36,y:17,key,w:158,h:27,hint:'Drag up or down to change charge '+letter,
        map:({dy,start})=>({[key]:start[key]-dy/8})});
      if(force){
        const dx=(x-w/2)/delta*Math.sign(force),dy=(y-mid)/delta*Math.sign(force);
        const edge=min((w/2-8)/max(abs(dx),.001),(mid-32)/max(abs(dy),.001));
        const len=min((force<0?delta-9:edge-delta)-r-3,17+8*Math.log1p(abs(force)*1e6));
        if(force<0&&len<11){
          // The midpoint probe leaves no room between closely spaced charges.
          const side=r+6,short=delta*.74;
          arrow(c,x-uy*side,y+ux*side,dx*short,dy*short,gold,2.5,7)
        }else if(len>3)arrow(c,x+dx*(r+3),y+dy*(r+3),dx*len,dy*len,gold,3,9)
      }
      disk(c,x,y,r+2,'white');disk(c,x,y,r,tone);
      const tx=x+(r+12)*uy,ty=y-(r+12)*ux;
      box(c,tx-12,ty-9,24,18,'#f9fbfdf4');
      label(c,letter+(q>0?'+':q<0?'−':'0'),tx,ty,tone,12);
      pin?.({x,y,key:'distance',r:r+6,hint:'Drag to rotate or separate the charges',
        map:({dx,dy,start})=>{
          const a=(start.angle??0)*radians;
          const X=start.distance*cos(a)+2*s*dx/scale,Y=start.distance*sin(a)-2*s*dy/scale;
          return {distance:hypot(X,Y),angle:X||Y?Math.atan2(Y,X)/radians:start.angle??0}
        }})
    }
    if(ex!==null){
      const strength=hypot(ex,ey);
      if(strength){
        const n=min(22,max(15,Math.log1p(strength)*4))/strength;
        arrow(c,px,py,ex*n,-ey*n,teal,2.5,7)
      }
    }
    disk(c,px,py,10,'white');disk(c,px,py,9,teal);
    label(c,'Separation '+fmt(v.distance)+' cm    ·    '+(v.angle??0)+'°',12,h-15,slate,12,'left');
    const span=min(160,w*.21),x=w-span-15,peg=x+(v.epsilon-1)*span/9;
    label(c,'εᵣ = '+fmt(v.epsilon),x-16,h-15,teal,12,'right');
    line(c,x,h-15,x+span,h-15,pale,5);line(c,x,h-15,peg,h-15,teal,5);
    pin?.({x:peg,y:h-15,key:'epsilon',r:17,hint:'Slide to change relative permittivity',
      map:({dx,start})=>({epsilon:start.epsilon+9*dx/span})})
  }
};

function atwood({left,right,gravity,drop}){
  const a=(right-left)/(right+left)*gravity,s=drop/100;
  const tension=.002*left*right*gravity/(left+right);
  return {a,tension,time:a?sqrt(2*s/abs(a)):null,speed:sqrt(2*abs(a)*s)}
}
const pulley={
  id:'pulley',title:'Atwood machine',animated:true,
  question:'How does changing the mass difference affect acceleration?',
  kit:'Pulley · String · Hanging masses · Ruler',
  controls:[['left','Left mass','g',50,500,5,150],['right','Right mass','g',50,500,5,200],
    ['gravity','Gravity','m/s²',0,20,.01,9.81],['drop','Travel','cm',10,100,1,50]],
  measure(v){
    const {a,tension,time,speed}=atwood(v);
    return [['Right acceleration',a,'m/s²'],['String tension',tension,'N'],['Travel time',time,'s'],['Final speed',speed,'m/s']]
  },
  guide:'Drag a mass down to increase it or up to reduce it. Slide the ruler stop to set the travel. The string and pulley are massless and frictionless. Downward is positive for the right mass. Starting from rest, the heavier mass falls the selected distance. The animation freezes briefly and repeats the release. Match the masses to balance them, then shift 10 g from one side to the other without changing total mass.',
  draw(c,w,h,v,t=0,pin){
    const {a,time}=atwood(v),cx=w/2;
    const radius=min(h*.13,w*.168),cy=radius+max(16,h*.08),th=min(46,max(20,h*.081));
    const baseline=(cy+radius+h-28)/2,track=(h-28-cy-radius-th-14)/2,run=track*v.drop/100;
    const elapsed=time?min(time,t%(time+1)):0;
    const delta=time?Math.sign(a)*(elapsed/time)**2*run:0;
    box(c,cx-radius*.47,cy-radius-12,radius*.94,9,slate);
    metal(c,cx-5,cy-radius-10,10,radius+10);
    disk(c,cx,cy,radius,ink);disk(c,cx,cy,radius-2,'#7794ab');disk(c,cx,cy,radius*.84,'#dce8f1');
    for(let i=0;i<6;i++){
      const q=delta/radius+tau*i/6;
      line(c,cx,cy,cx+radius*.87*cos(q),cy+radius*.87*sin(q),'#7895ac',max(3,radius*.105))
    }
    disk(c,cx,cy,radius*.22,slate);disk(c,cx,cy,radius*.113,'#f9fbfd');
    pin?.({x:cx,y:cy,key:'gravity',r:radius*.72,hint:'Drag down to increase gravity',
      map:({dy,start})=>({gravity:start.gravity+dy*.1})});
    line(c,cx,baseline-track,cx,baseline+track,pale,2);
    line(c,cx,baseline-run,cx,baseline+run,teal,2);
    for(let i=-5;i<=5;i++){
      const y=baseline+i*track/5,len=i%5&&i?3:7;
      line(c,cx-len,y,cx+len,y,i%5&&i?'#a3b6c6':ink)
    }
    box(c,cx-8,baseline-run-2,16,4,teal);
    box(c,cx-11,baseline+run-5,22,10,teal);
    pin?.({x:cx,y:baseline+run,key:'drop',r:19,hint:'Slide the ruler stop to set travel',
      map:({dy,start})=>({drop:start.drop+100*dy/track})});
    for(const s of [-1,1]){
      const x=cx+s*radius,y=baseline+s*delta,m=s<0?v.left:v.right;
      const color=s<0?blue:teal,bw=min(84,radius*1.26)*(.56+m*.00088),bh=th*(.62+m*.00076);
      line(c,x,cy,x,y,ink,2);
      metal(c,x-bw*.26,y-bh*.5-4,bw*.52,8,true);
      box(c,x-bw*.5,y-bh*.5,bw,bh,color,4);
      line(c,x-bw*.43,y-bh*.36,x+bw*.43,y-bh*.36,'#ffffff65',1.6);
      label(c,m+' g',x+s*(bw*.5+9),y,color,12,s<0?'right':'left');
      const key=s<0?'left':'right';
      pin?.({x,y,key,w:max(28,bw+8),h:bh+15,hint:'Drag down to add mass or up to remove it',
        map:({dy,start})=>({[key]:start[key]+dy*2.5})});
      if(a){
        const dir=Math.sign(a)*s;
        arrow(c,x+s*(bw*.5+16),y+dir*10,0,dir*min(18,track*.4),gold,2.2,7)
      }
    }
    const progress=time?'Drop '+v.drop+' cm    ·    '+elapsed.toFixed(2)+' s':'Balanced    ·    0 m/s²';
    label(c,progress+'    ·    g = '+fmt(v.gravity)+' m/s²',cx,h-10,ink,12)
  }
};

// Preserve the surrounding canvas state. Very short windows still show the
// complete apparatus while a bottom sheet is open on a phone.
export const waves=[string,resonance,ripple,charges,pulley].map(lab=>({
  ...lab,
  draw(c,w,h,v,t,pin){
    if(!(w>0&&h>0))return;
    const fit=lab===charges?min(1,w/380,h/344):lab===ripple?min(1,w/360,h/245):min(1,w/300,h/180);
    c.save();c.scale(fit,fit);c.lineJoin='round';c.setLineDash([]);
    lab.draw(c,w/fit,h/fit,v,t,pin);
    c.restore()
  }
}));
