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
  guide:'Each end stays fixed. Count the half-waves between the clamps. The wave speed is √(T/μ) and the nth harmonic fits n half-wavelengths into the string. Quadruple the tension and compare the frequencies. The animation slows every mode to the same visible rate. The period reading gives the actual cycle time.',
  draw(c,w,h,v,t=0){
    const {mode,length}=v,{f}=stringState(v);
    const pad=min(62,w*.095),len=w-2*pad,mid=h*.48,amp=min(h*.22,w*.162);
    const foot=mid+amp+12,r=min(pad*.29,13);
    label(c,'Harmonic '+mode+'   ·   '+fmt(f)+' Hz   ·   slow motion',w/2,max(15,mid-amp-min(65,h*.18)),ink,w<420?12:14);
    for(const x of [pad,w-pad]){
      metal(c,x-5,mid-amp-5,10,amp*2+17);
      metal(c,x-r*1.85,foot-3,r*3.7,9,true);
      box(c,x-r,mid-11,2*r,22,'#425c75');
      disk(c,x,mid,6,'#bfd0df')
    }
    const envelope=u=>amp*sin(PI*mode*u);
    c.setLineDash([5,5]);
    line(c,pad,mid,w-pad,mid,'#95aabc',1.3);
    for(const s of [1,-1])plot(c,pad,w-pad,320,u=>mid+s*envelope(u),'#75a7b6',1.4);
    c.setLineDash([]);
    const y=u=>mid-cos(phase(t))*envelope(u);
    plot(c,pad,w-pad,320,y,blue,3.2);
    for(let i=0;i<=mode;i++){
      const x=pad+len*i/mode;disk(c,x,mid,5.3,'white');disk(c,x,mid,3.8,ink)
    }
    // A material point stays at a fixed horizontal position.
    const m=.5/mode;
    disk(c,pad+len*m,y(m),6.5,'white');disk(c,pad+len*m,y(m),5,teal);
    dimension(c,pad,min(h-27,foot+max(12,h*.07)),len,fmt(length)+' m')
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
  guide:'The fork is tuned to the selected resonance. Air displacement is greatest at the open end and zero at the piston. The tube holds an odd number of quarter-wavelengths. Change the length and compare the first three resonances. The dots show exaggerated air motion at a reduced rate. End corrections are omitted.',
  draw(c,w,h,v,t=0){
    const {harmonic,f}=airState(v),ph=phase(t);
    const left=w*.21,right=w*.9,cy=h*.48,len=right-left;
    const half=min(h*.19,w*.1),wall=min(9,half*.17),x=w*.113;
    label(c,fmt(f)+' Hz   ·   harmonic '+harmonic+'   ·   slow motion',w*.5,max(16,cy-half-min(82,h*.21)),ink,w<420?12:14);
    // Fork prongs move in opposite directions.
    const prong=half*.64,d=min(8,w*.016),shift=d*.48*cos(ph);
    for(const s of [-1,1]){
      c.lineCap='round';
      line(c,x+s*d,cy+prong*.3,x+s*(d+shift),cy-prong,slate,d*.7);
      line(c,x+s*d,cy+prong*.3,x,cy+prong*.55,slate,d*.7)
    }
    line(c,x,cy+prong*.55,x,cy+prong,slate,d*.7);c.lineCap='butt';
    box(c,left,cy-half,len,2*half,'#e3f4fa',0);
    const columns=max(harmonic*8,Math.ceil(len/10)),packet=min(7,len/harmonic*.19);
    const nodes=u=>cos(harmonic*PI*u*.5);
    for(let j=0;j<=columns;j++){
      const u=j/columns,px=left+u*len+nodes(u)*packet*cos(ph);
      for(let k=-3;k<=3;k++)disk(c,px,cy+k*half/4,min(2.6,len/columns*.27),'#298699')
    }
    for(const s of [-1,1])metal(c,left,cy+s*half-wall/2,len+wall*2,wall,true);
    metal(c,right,cy-half,wall*1.8,2*half);
    metal(c,right+wall*1.8,cy-wall/2,w-right-2*wall,wall,true);
    label(c,'Open end',left+8,cy-half-17,slate,12);
    label(c,'Piston',right,cy-half-17,slate,12);
    for(let i=1;i<=harmonic;i+=2){
      const u=left+len*i/harmonic;
      line(c,u,cy-half+wall,u,cy+half-wall,blue,1.7)
    }
    dimension(c,left,min(h-27,cy+half+max(h*.085,16)),len,v.length+' cm')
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
let cache;
function water(c,v,left,top,width,height,scale,y0,ph){
  const nx=min(350,Math.ceil(width)),ny=max(1,Math.round(nx*height/width));
  const key=[nx,ny,width,height,y0,v.lambda,v.spacing,v.phase].join('/');
  if(cache?.key!==key){
    const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(nx,ny):c.canvas.ownerDocument.createElement('canvas');
    canvas.width=nx;canvas.height=ny;
    const g=canvas.getContext('2d'),image=g.createImageData(nx,ny);
    const a=new Float32Array(nx*ny),b=new Float32Array(nx*ny);
    for(let i=0;i<ny;i++)for(let j=0;j<nx;j++){
      const x=((j+.5)*width/nx-width/2)/scale,y=((i+.5)*height/ny-y0)/scale;
      const r=paths(v,x,y),q=tau*r.a/v.lambda,k=i*nx+j;
      a[k]=(cos(q)+cos(q+r.delta))/2;b[k]=(sin(q)+sin(q+r.delta))/2
    }
    cache={key,canvas,g,image,a,b}
  }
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
    ['phase','Phase offset','°',0,360,5,0],['x','Probe X','cm',-22,22,.1,4]],
  measure(v){
    const {a,b,delta}=paths(v,v.x,15);
    return [['Path A',a,'cm'],['Path B',b,'cm'],['Path B − A',b-a,'cm'],['Relative amplitude',gain(delta),'×']]
  },
  guide:'The probe moves along a line 15 cm below two equal sources. The lower trace shows the combined amplitude relative to one dipper. For in-phase sources, a half-wavelength path difference produces a node. Try 180° at X = 0. Color shows instantaneous displacement in slow motion. The model omits spreading, damping and reflections.',
  draw(c,w,h,v,t=0){
    const scale=min((w-44)/52,(h-72)/30),width=52*scale,height=30*scale;
    const left=(w-width)/2,top=(h-height-56)/2,source=top+7*scale,probe=source+15*scale;
    const x=w/2+v.x*scale;
    box(c,left-4,top-4,width+8,height+8,'#647f93',5);
    water(c,v,left,top,width,height,scale,7*scale,phase(t));
    line(c,left,probe,left+width,probe,'#ffffffbb',1);
    for(const s of [-1,1]){
      const px=w/2+s*v.spacing*scale/2;
      c.setLineDash([4,4]);line(c,px,source,x,probe,'#1a425b',1.2);c.setLineDash([]);
      disk(c,px,source,10,'white');disk(c,px,source,9,ink);label(c,s<0?'A':'B',px,source,'white',11)
    }
    disk(c,x,probe,7,'white');disk(c,x,probe,5,gold);
    const bottom=top+height+34;
    const heightAt=u=>bottom-11*gain(paths(v,(u-.5)*52,15).delta);
    line(c,left,bottom,left+width,bottom,pale);
    line(c,x,probe+8,x,bottom,gold,1.2);
    plot(c,left,left+width,450,heightAt,blue,2);
    disk(c,x,heightAt(.5+v.x/52),4.2,gold);
    label(c,'Amplitude at probe   '+fmt(gain(paths(v,v.x,15).delta))+'×',w/2,bottom+15,ink,12)
  }
};

const k=8.9875517923e9;
function coulomb(v){
  const d=v.distance*.01,q=v.first*1e-9,p=v.second*1e-9,K=k/v.epsilon;
  return {force:K*q*p/d**2,energy:K*q*p/d,field:K*(q-p)/(d/2)**2,potential:K*(q+p)/(d/2)}
}
const charges={
  id:'charges',title:'Point charges',animated:false,
  question:'How does separation affect the force on two charges?',
  kit:'Charged spheres · Electric field probe · Force gauge',
  controls:[['first','Left charge','nC',-10,10,.5,5],['second','Right charge','nC',-10,10,.5,-5],
    ['distance','Separation','cm',10,50,.5,25],['epsilon','Relative permittivity','',1,10,.1,1]],
  measure(v){
    const a=coulomb(v);
    return [['Force on right',a.force*1e6,'µN'],['Pair energy',a.energy*1e9,'nJ'],['Midpoint field X',a.field,'N/C'],['Midpoint potential',a.potential,'V']]
  },
  guide:'Positive force on the right charge means repulsion. The orange arrows show the equal and opposite forces. Small arrows follow the electric field experienced by a positive test charge. Arrow lengths are compressed for visibility. The midpoint probe reads the field and potential from both charges. Double their separation with both charges fixed and compare the force.',
  draw(c,w,h,v){
    const {force}=coulomb(v);
    const mid=h*.5,delta=max(44,w*v.distance/170),r=min(23,w*.039,h*.09);
    const color=force===0?slate:gold;
    const heading=force===0?'No force':force<0?'Attraction':'Repulsion';
    const headingY=max(15,h*.08),dimensionY=min(h-29,mid+h*.32);
    label(c,heading+'   ·   '+fmt(abs(force)*1e6)+' µN',w/2,headingY,color,14);
    const d=min(41,max(24,w/21)),centres=[w/2-delta,w/2+delta],qs=[v.first,v.second];
    for(let x=w/2-Math.floor((w/2-12)/d)*d;x<w-10;x+=d){
      for(let y=mid-Math.floor((mid-34)/d)*d;y<h-34;y+=d){
        let ex=0,ey=0;
        if(abs(y-headingY)<21&&abs(x-w/2)<115)continue;
        if(y>=dimensionY-14&&y<dimensionY+31&&abs(x-w/2)<delta+14)continue;
        if(abs(mid-y)<3&&abs(x-w/2)<delta+r*3+48)continue;
        if(centres.some(cx=>hypot(cx-x,y-mid)<r+12))continue;
        for(let i=0;i<2;i++){
          const dx=x-centres[i],dy=y-mid;
          const a=qs[i]/hypot(dx,dy)**3;ex+=dx*a;ey+=dy*a
        }
        const m=hypot(ex,ey);
        if(m<1e-13)continue;
        const f=min(d*.34,4+Math.log1p(m*delta*delta)*2.2)/m;
        arrow(c,x-ex*f,y-ey*f,ex*2*f,ey*2*f,'#729aaa',1.25,5)
      }
    }
    for(let i=0;i<2;i++){
      const x=centres[i],q=qs[i],tone=q>0?red:q<0?blue:slate;
      const dir=(i?1:-1)*Math.sign(force);
      disk(c,x,mid,r+2,'white');disk(c,x,mid,r,tone);
      label(c,q>0?'+':q<0?'−':'0',x,mid,'white',r*1.25);
      box(c,x-33,mid-r-23,66,19,'#f9fbfdf0',4);
      label(c,(q>0?'+':'')+q+' nC',x,mid-r-13,tone,12);
      if(force){
        const len=min(delta-r-10,w/2-delta-r-12,14+8*Math.log1p(abs(force)*1e6));
        arrow(c,x+dir*(r+3),mid,dir*len,0,gold,3,9)
      }
    }
    disk(c,w/2,mid,5,'white');disk(c,w/2,mid,3.5,teal);
    dimension(c,centres[0],dimensionY,delta*2,fmt(v.distance)+' cm')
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
  guide:'The string and pulley are massless and frictionless. Downward is positive for the right mass. Starting from rest, the heavier mass falls the selected distance. The animation freezes briefly and repeats the release. Match the masses to balance them, then shift 10 g from one side to the other without changing total mass.',
  draw(c,w,h,v,t=0){
    const {a,time}=atwood(v),cx=w/2;
    const radius=min(h*.13,w*.168),cy=radius+max(16,h*.08),th=min(46,max(20,h*.081));
    const baseline=(cy+radius+h-28)/2,run=(h-28-cy-radius-th-14)/2;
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
    line(c,cx,baseline-run,cx,baseline+run,pale,2);
    for(let i=-5;i<=5;i++){
      const y=baseline+i*run/5,len=i%5?3:7;
      line(c,cx-len,y,cx+len,y,i%5?'#a3b6c6':ink)
    }
    for(const s of [-1,1]){
      const x=cx+s*radius,y=baseline+s*delta,m=s<0?v.left:v.right;
      const color=s<0?blue:teal,bw=min(74,radius*.98);
      line(c,x,cy,x,y,ink,2);
      metal(c,x-bw*.26,y-th*.5-4,bw*.52,8,true);
      box(c,x-bw*.5,y-th*.5,bw,th,color,4);
      line(c,x-bw*.43,y-th*.36,x+bw*.43,y-th*.36,'#ffffff65',1.6);
      label(c,m+' g',x+s*(bw*.5+9),y,color,12,s<0?'right':'left');
      if(a){
        const dir=Math.sign(a)*s;
        arrow(c,x+s*(bw*.5+16),y+dir*10,0,dir*min(18,run*.4),gold,2.2,7)
      }
    }
    label(c,time?'Drop '+v.drop+' cm    ·    '+elapsed.toFixed(2)+' s':'Balanced    ·    0 m/s²',cx,h-10,ink,12)
  }
};

// Preserve the surrounding canvas state. Very short windows still show the
// complete apparatus while a bottom sheet is open on a phone.
export const waves=[string,resonance,ripple,charges,pulley].map(lab=>({
  ...lab,
  draw(c,w,h,v,t){
    if(!(w>0&&h>0))return;
    const fit=min(1,w/300,h/180);
    c.save();c.scale(fit,fit);c.lineJoin='round';c.setLineDash([]);
    lab.draw(c,w/fit,h/fit,v,t);
    c.restore()
  }
}));
