// Positive object distance is on the incident side. Positive image distance
// is on the outgoing side, which changes for a mirror. Optical power is in D.
const rad=Math.PI/180, ink='#192532', slate='#536679', blue='#2454c6', teal='#147884';
const purple='#8844ac', amber='#c36314', lineGrey='#b6c6d3';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const fmt=x=>String(+x.toPrecision(4));
function line(c,x,y,X,Y,color=slate,width=1,dash=[]){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=width;
  c.setLineDash(dash);c.stroke();c.setLineDash([])
}
function label(c,s,x,y,{color=ink,align='center',size=12,bold=false,halo=false}={}){
  c.fillStyle=color;c.font=(bold?'600 ':'500 ')+size+'px Inter, sans-serif';
  c.textAlign=align;c.textBaseline='middle';
  if(halo){c.lineWidth=3;c.strokeStyle='#f9fbfd';c.strokeText(s,x,y)}
  c.fillText(s,x,y)
}
function dot(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
}
function arrow(c,x,y,X,Y,color,width=2,where=.58,head=7){
  const len=Math.hypot(X-x,Y-y);
  if(len<.01)return;
  line(c,x,y,X,Y,color,width);
  if(len<7&&where<1)return;
  const k=Math.min(head,len*.36)/len,u=(X-x)*k,v=(Y-y)*k;
  const a=x+(X-x)*where,b=y+(Y-y)*where;
  c.beginPath();c.moveTo(a,b);
  c.lineTo(a-u-.47*v,b-v+.47*u);c.lineTo(a-u+.47*v,b-v-.47*u);c.closePath();
  c.fillStyle=color;c.fill()
}
function arc(c,x,y,r,a,b,color,width=1){
  c.beginPath();c.arc(x,y,r,a,b);c.lineWidth=width;c.strokeStyle=color;c.stroke()
}
function begin(c,w,h){
  c.save();c.beginPath();c.rect(0,0,w,h);c.clip();
  c.lineCap='round';c.lineJoin='round';c.setLineDash([]);
  return w<460||h<300
}
function heading(c,w,first,last,small){
  const size=small?12:14;
  label(c,first,14,19,{align:'left',bold:true,size});
  label(c,last,w-14,19,{color:teal,align:'right',bold:true,size});
}
function gradient(c,x1,y1,x2,y2,colors){
  const g=c.createLinearGradient(x1,y1,x2,y2);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g
}
// Rail positions are fixed in the apparatus coordinate system. The pointer
// can grab a knob off-center without introducing a jump in the reading.
function rail(c,pin,v,key,hint,x,y,width,min,max,color,steps=0){
  line(c,x,y,x+width,y,'#e0e7ee',8);
  line(c,x,y,x+width,y,color,5);
  if(steps)for(let i=0;i<=steps;i++)dot(c,x+i*width/steps,y,2.6,slate);
  const px=x+width*(v[key]-min)/(max-min);
  dot(c,px,y,6,ink);dot(c,px,y,4,'white');
  pin?.({x:px,y,key,hint,r:19,map:({start,dx})=>({[key]:start[key]+dx*(max-min)/width})})
}
function spectrumRail(c,pin,v,x,y,width){
  const g=gradient(c,x,y,x+width,y,[390,445,500,550,590,640,720].map(n=>spectrum(n)));
  rail(c,pin,v,'wavelength','Drag to tune the wavelength',x,y,width,380,750,g)
}
function imaging({distance:p,height,power,curvature}){
  const P=power??2*curvature; // For a spherical mirror P = 2/R.
  const f=P===0?null:100/P, denom=P*p/100-1;
  if(Math.abs(denom)<1e-10)return {f,q:null,m:null,hi:null,P};
  const q=p/denom,m=-1/denom;
  return {f,q,m,hi:height*m,P}
}
function glass(c,x,y,r,mirror,P){
  // Icon thickness and curvature are exaggerated. Rays change direction
  // at the principal plane in this first-order image construction.
  const d=Math.min(18,r*.14),bend=P/20*d;
  c.save();c.translate(x,y);
  if(mirror){
    c.beginPath();c.moveTo(-bend,-r);
    c.quadraticCurveTo(bend,0,-bend,r);
    c.lineTo(6-bend,r);c.quadraticCurveTo(bend+6,0,6-bend,-r);
    c.closePath();c.fillStyle=gradient(c,0,-r,0,r,['#516479','#b3c5d5','#778d9e']);c.fill();
    c.lineWidth=1.2;c.strokeStyle='#3f5664';c.stroke();
    c.beginPath();c.moveTo(-bend,-r);c.quadraticCurveTo(bend,0,-bend,r);
    c.strokeStyle='#f3fdff';c.lineWidth=1.3;c.stroke()
  }else{
    const edge=3-Math.min(0,bend),center=3+Math.max(0,bend);
    c.beginPath();c.moveTo(-edge,-r);
    c.quadraticCurveTo(edge-2*center,0,-edge,r);c.lineTo(edge,r);
    c.quadraticCurveTo(2*center-edge,0,edge,-r);c.closePath();
    c.fillStyle=gradient(c,-d,0,d,0,['#8dcee3','#e4faff','#c2e8f5','#77b8d4']);c.fill();
    c.strokeStyle='#4889a8';c.lineWidth=1.2;c.stroke()
  }
  c.restore()
}
function bench(mirror){
  return (c,w,h,v,t,pin)=>{
    const compact=begin(c,w,h),{f,q,hi,m,P}=imaging(v);
    const type=mirror?(P>0?'Concave':P<0?'Convex':'Plane'):(P>0?'Converging':P<0?'Diverging':'Flat');
    heading(c,w,type+(mirror?' mirror':' lens'),q==null?'Parallel rays':m>0?'Virtual · upright':'Real · inverted',compact);
    const top=36,bottom=h-36,mid=(top+bottom)/2,R=(bottom-top)*.47;
    const p=v.distance,obj=v.height,dir=mirror?-1:1,position=v.position??0;
    const xImage=q===null?null:dir*q,xf=dir*f;
    // A fixed scale keeps the object attached to the cursor, even as the
    // image recedes to infinity. Distances on the rule are relative to the optic.
    const sx=(w-44)/220,x0=22+(130+position)*sx,sy=.88*R/15;
    const objectX=x0-p*sx,imageX=x0+xImage*sx;
    const visible=q!==null&&imageX>=12&&imageX<=w-12&&Math.abs(hi*sy)<R;
    const step=[.5,1,2,5,10,20,25,50,100,200,500].find(d=>d*sx>=50)||500;
    for(let i=Math.ceil((10-x0)/(step*sx));i<=(w-10-x0)/(step*sx);i++){
      const x=x0+i*step*sx;
      line(c,x,top,x,bottom,'#e0e8ef');
      line(c,x,bottom,x,bottom+5,slate);
      if(x>20&&x<w-43)label(c,String(i*step),x,bottom+16,{size:11,color:slate})
    }
    line(c,10,bottom,w-10,bottom,lineGrey);
    label(c,'cm',w-12,bottom+16,{size:11,color:slate,align:'right'});
    line(c,10,mid,w-10,mid,'#7f95a6',1,[6,4]);
    glass(c,x0,mid,R,mirror,P);
    c.save();c.beginPath();c.rect(8,top,w-16,bottom-top);c.clip();
    for(const [u,color] of [[obj,amber],[0,teal]]){
      const y=mid-sy*u, slope=(u-obj)/p-u*P/100;
      arrow(c,objectX,mid-obj*sy,x0,y,color,1.8,.56);
      // Extend the ray past the image, clipping at the diagram boundary.
      const z=Math.min((dir===1?w-9-x0:x0-9)/sx,
        Math.abs(slope)>1e-12?(slope>0?y-top:bottom-y)/Math.abs(sy*slope):Infinity);
      arrow(c,x0,y,x0+z*sx*dir,y-sy*slope*z,color,1.8,.61);
      if(q<0)line(c,x0,y,imageX,mid-hi*sy,color,1.3,[5,4])
    }
    c.restore();
    const Y=mid-obj*sy;
    if(f!==null){
      for(const [x,name] of [[x0+xf*sx,'F'],[x0+(mirror?2:-1)*xf*sx,mirror?'C':'F′']]){
        if(x<12||x>w-12)continue;
        dot(c,x,mid,3,slate);
        const blocked=Math.abs(x-imageX)<14&&visible&&hi<0;
        label(c,name,x+(blocked?10:0),mid+17,{color:slate,size:11})
      }
    }
    arrow(c,objectX,mid,objectX,Y,blue,P===0&&!mirror?7:3,1,11);
    if(visible)arrow(c,imageX,mid,imageX,mid-hi*sy,purple,3,1,11);
    const labelY=Y-17,objectText=compact?'O':'Object';
    const tooClose=visible&&Math.abs(imageX-objectX)<62&&hi>0;
    label(c,objectText,objectX,clamp(labelY,top+6,mid-10),{color:blue,bold:true,size:compact?11:12,halo:true});
    if(visible){
      const imageText=compact?'I':'Image',y=mid-hi*sy+(hi<0?12:-12);
      label(c,imageText,imageX,tooClose?mid+23:clamp(y,top+6,bottom-6),{color:purple,bold:true,size:compact?11:12,halo:true})
    }else if(q!==null)label(c,'Image beyond scale',w/2,bottom-17,{color:purple,bold:true,halo:true});
    // The two feet slide independently. Dragging the optic changes the
    // distance by exactly the same amount, leaving the object in place.
    for(const [x,color] of [[objectX,blue],[x0,slate]]){
      line(c,x,mid+2,x,bottom-6,color,1,[2,4]);
      line(c,x-6,bottom-4,x+6,bottom-4,color,5)
    }
    pin?.({x:objectX,y:bottom-4,key:'distance',hint:'Slide the object',r:17,
      map:({start,dx})=>({distance:start.distance-dx/sx})});
    pin?.({x:objectX,y:Y,key:'height',hint:'Move and stretch the object',r:22,
      map:({start,dx,dy})=>({distance:start.distance-dx/sx,height:start.height-dy/sy})});
    const move=({start,dx})=>{
      const pos=start.position??0;
      const d=clamp(dx/sx,Math.max(-30-pos,5-start.distance),Math.min(30-pos,100-start.distance));
      return {position:pos+d,distance:start.distance+d}
    };
    pin?.({x:x0,y:mid,key:'position',hint:mirror?'Slide the mirror':'Slide the lens',w:32,h:R*1.58,map:move});
    const key=mirror?'curvature':'power',limit=mirror?10:20;
    const width=Math.min(w*.21,126);
    // Keep the signed power dial accessible at zero power and beyond the
    // ends of the ruler, where there is no focal point to grab.
    rail(c,pin,v,key,mirror?'Bend the mirror':'Change lens power',x0-width/2,top+9,width,-limit,limit,'#8ba9bd');
    line(c,x0,top+15,x0,top+19,slate,1.5);
    c.restore()
  }
}
function imageLab(mirror){
  return {
    id:mirror?'mirror':'lens',title:mirror?'Curved mirrors':'Thin lenses',
    question:mirror?'When does the reflected image turn upright?':'How does object distance change image size?',
    kit:(mirror?'Mirror':'Lens')+' · Optical bench · Object arrow',
    optional:['position'],
    controls:[
      mirror?['curvature','Curvature','m⁻¹',-10,10,.25,2.5]:['power','Optical power','D',-20,20,.25,5],
      ['distance','Object distance','cm',5,100,1,50],['height','Object height','cm',1,15,.5,6],
      ['position','Bench shift','cm',-30,30,1,0]
    ],
    measure(v){
      const {f,q,m,hi}=imaging(v);
      return [['Focal length',f,'cm'],['Image distance',q,'cm'],['Magnification',m,'×'],['Image height',hi,'cm']]
    },
    draw:bench(mirror),
    guide:(mirror?'Positive curvature gives a concave mirror, zero a plane mirror and negative curvature a convex one. The focus is halfway to the center of curvature C.':
      'Positive power gives a converging lens. Negative power gives a diverging lens. Focal length in meters equals 1 divided by power in diopters.')+
      ' Drag the blue object tip to move or resize it. Slide the optic along the bench or tune its power using the control above it. Bench shift translates the entire setup. Move the object from 50 cm to the 20 cm focus, then closer. The purple image goes to infinity when the outgoing rays are parallel. Dashed extensions locate virtual images. Negative image distance means virtual, negative height means inverted. The diagram uses paraxial rays with an enlarged vertical scale.'
  }
}

// Approximate display hues only. All optics calculations use the selected
// wavelength, independently of the display's color gamut.
function spectrum(nm,l=45){
  const samples=[[380,275],[430,260],[460,220],[490,180],[530,138],[560,80],[580,48],[620,15],[700,0],[750,0]];
  const i=Math.max(1,samples.findIndex(([x])=>x>=nm)),[a,u]=samples[i-1],[b,v]=samples[i];
  return 'hsl('+Math.round(u+(nm-a)/(b-a)*(v-u))+' 84% '+l+'%)'
}
function snell({n1,n2,angle}){
  const i=angle*rad,si=n1*Math.sin(i)/n2;
  const critical=n1>n2?Math.asin(n2/n1)/rad:null;
  if(si>1+1e-12)return {critical,refracted:null,R:1};
  const r=Math.asin(Math.min(1,si)),ci=Math.cos(i),cr=Math.cos(r);
  // Fresnel power reflectance for unpolarized light at a lossless interface.
  const rs=(n1*ci-n2*cr)/(n1*ci+n2*cr),rp=(n1*cr-n2*ci)/(n1*cr+n2*ci);
  return {critical,refracted:r/rad,R:(rs*rs+rp*rp)*.5}
}
const refraction={
  id:'refraction',title:'Refraction',question:'When does the transmitted ray disappear?',
  kit:'Ray box · Optical media · Protractor',
  controls:[['angle','Incidence','°',0,89,1,45],['n1','Upper index','',1,2.5,.01,1],['n2','Lower index','',1,2.5,.01,1.5]],
  measure(v){
    const {refracted,critical,R}=snell(v);
    return [['Refracted angle',refracted,'°'],['Critical angle',critical,'°'],['Reflected power',100*R,'%'],['Transmitted power',100*(1-R),'%']]
  },
  draw(c,w,h,v,t,pin){
    const small=begin(c,w,h),{angle,n1,n2}=v,{refracted,critical,R}=snell(v);
    const cx=w/2,cy=h/2,r=Math.max(22,Math.min(w/2-25,h/2-32));
    const half=Math.PI/2,inc=angle*rad;
    const point=(a,d)=>[cx+d*Math.sin(a),cy-d*Math.cos(a)];
    for(const [n,y] of [[n1,0],[n2,cy]]){
      c.fillStyle='rgba(101,177,214,'+(.32*(n-1))+')';c.fillRect(0,y,w,cy)
    }
    arc(c,cx,cy,r,0,Math.PI*2,'#b4cad5');
    for(let i=0;i<360;i+=5){
      const a=i*rad,major=i%30===0;
      line(c,...point(a,r),...point(a,r-(major?9:4)),major?'#657e92':'#94acba');
      if(major&&i%90&&r>98){
        const [x,y]=point(a,r+15);
        if(x>w*.22+32||Math.min(y,h-y)>55)
          label(c,Math.min(i%180,180-i%180)+'°',x,y,{size:11,color:slate})
      }
    }
    line(c,0,cy,w,cy,'#7093a5',1.5);
    line(c,cx,cy-r-9,cx,cy+r+9,slate,1,[5,4]);
    if(critical!==null){
      // Tick marks above the interface show the two critical directions.
      for(const s of [-1,1])line(c,...point(s*critical*rad,r-7),...point(s*critical*rad,r+4),purple,3)
    }
    const beam='#d04336';
    const ray=(a,inward,power)=>{
      if(power<1e-10)return;
      const [x,y]=point(a,r*.94);
      c.save();c.globalAlpha=.08+.16*power;
      line(c,x,y,cx,cy,beam,9);c.restore();
      const endpoints=inward?[x,y,cx,cy]:[cx,cy,x,y];
      arrow(c,...endpoints,beam,1.2+2*power,.58,small?7:9)
    };
    ray(-inc,true,1);ray(inc,false,R);
    const [sx,sy]=point(-inc,.94*r);
    c.save();c.translate(sx,sy);c.rotate(-inc);
    c.fillStyle='#4a6076';c.fillRect(-9,-11,18,21);
    c.fillStyle='#93a9ba';c.fillRect(-7,-9,14,14);
    line(c,-5,10,5,10,beam,3);c.restore();
    pin?.({x:sx,y:sy,key:'angle',hint:'Rotate the ray box',r:26,
      map:({dx,dy})=>({angle:Math.atan2(Math.max(0,cx-sx-dx),Math.max(0,cy-sy-dy))/rad})});
    if(inc>.025)arc(c,cx,cy,.26*r,-half-inc,-half,amber,2);
    if(refracted!==null){
      const angle=refracted*rad;
      ray(Math.PI-angle,false,1-R);
      if(angle>.025)arc(c,cx,cy,.26*r,half-angle,half,teal,2)
    }
    dot(c,cx,cy,3.5,ink);
    const size=small?12:14,offset=small?13:18;
    for(const [key,y] of [['n1',19],['n2',h-19]]){
      label(c,'n = '+v[key].toFixed(2),offset,y,{size,align:'left',bold:true});
      const s=y+(key==='n1'?22:-22),width=Math.min(112,w*.22);
      rail(c,pin,v,key,key==='n1'?'Change the upper index':'Change the lower index',offset,s,width,1,2.5,
        gradient(c,offset,s,offset+width,s,['#e7f6ff','#327ba0']))
    }
    label(c,angle+'° in',w-offset,19,{size,color:amber,bold:true,align:'right'});
    const msg=refracted==null?(small?'TIR':'Total internal reflection'):fmt(refracted)+'° out';
    label(c,msg,w-offset,h-19,{size,color:teal,bold:true,align:'right'});
    if(r>82)label(c,'Normal',cx,17,{size:11,color:slate});
    c.restore()
  },
  guide:'Drag the ray box around the protractor. Use the two blue scales to set air (1.00) above glass (1.50). Measure angles from the dashed normal. Compare n₁ sin θ₁ with n₂ sin θ₂. Swap the indices and raise the angle past the purple critical mark. Total internal reflection (TIR) leaves no transmitted ray. Reflected and transmitted power assume unpolarized light and no absorption.'
};

// Normal incidence. λ/d is dimensionless. A grazing ray travels parallel
// to the screen, hence no finite screen position at exactly 90 degrees.
function maxima(ratio,order,distance){
  const z=ratio*order, maxOrder=Math.floor(1/ratio+1e-12);
  if(z>1+1e-12)return {maxOrder,angle:null,y:null};
  if(z>=1-1e-12)return {maxOrder,angle:90,y:null};
  return {maxOrder,angle:Math.asin(z)/rad,y:distance*z/Math.sqrt(1-z*z)}
}
const wavelength=['wavelength','Wavelength','nm',380,750,5,540];
function fringe({wavelength:λ,separation,order,distance}){
  const ratio=λ*1e-6/separation;
  return {...maxima(ratio,order,1000*distance),spacing:1000*distance*ratio,ratio}
}
const interference={
  id:'interference',title:'Double slit',question:'What determines the spacing of bright fringes?',
  kit:'Monochromatic light · Double slit · Screen',
  controls:[wavelength,['separation','Slit separation','mm',.05,1,.01,.3],['distance','Screen distance','m',.2,3,.05,1.5],['order','Bright order','',1,5,1,2]],
  measure(v){
    const {spacing,angle,y}=fringe(v);
    return [['Fringe spacing ≈',spacing,'mm'],['Bright position',y,'mm'],['Bright angle',angle,'°'],['Path difference',v.wavelength*v.order,'nm']]
  },
  draw(c,w,h,v,t,pin){
    const compact=begin(c,w,h),{ratio,y}=fringe(v),color=spectrum(v.wavelength,38);
    heading(c,w,'Double slit',v.wavelength+' nm',compact);
    spectrumRail(c,pin,v,w*.36,19,w*.30);
    // The optical path sketch separates the slits so both paths are visible.
    const mid=w/2,top=34,sy=top+.19*(h-62),bottom=h-36;
    const travel=.1*(h-62),plate=top+.4*(h-62)+(v.distance-.2)*travel;
    const gap=w*.13*(.5+v.separation),half=w/2-16;
    const L=v.distance*1000,range=5.6*ratio*L;
    const screenX=value=>mid+half*value/range;
    const selected=screenX(y);
    for(const offset of [-gap,0,gap]){
      const x=mid+offset;
      line(c,x,top+4,x,sy-6,color,1.4)
    }
    // The septum blocks the central incoming light.
    const thickness=clamp(gap*.18,3,6);
    line(c,16,sy,mid-gap-thickness,sy,ink,4);
    line(c,mid-gap+thickness,sy,mid+gap-thickness,sy,ink,4);
    line(c,mid+gap+thickness,sy,w-16,sy,ink,4);
    for(const x of [mid-gap,mid+gap]){
      c.save();c.globalAlpha=.075;c.fillStyle=color;
      c.beginPath();c.moveTo(x,sy);c.lineTo(16,plate);c.lineTo(w-16,plate);c.closePath();c.fill();
      c.restore();
      line(c,x,sy,selected,plate,color,2);
      dot(c,x,sy,2.8,color);
      pin?.({x,y:sy,key:'separation',hint:'Adjust slit separation',r:21,
        map:({start,dx})=>({separation:start.separation+Math.sign(x-mid)*dx/(.13*w)})})
    }
    line(c,mid,sy+4,mid,plate,slate,1,[4,4]);
    const stripHeight=Math.min(46,(bottom-plate)*.4),base=plate+stripHeight;
    c.fillStyle='#122033';c.fillRect(16,plate,w-32,stripHeight);
    // I/Imax = cos²(πd sinθ/λ), exact screen angle, equal narrow slits.
    c.beginPath();
    const glow=spectrum(v.wavelength,56);
    for(let x=16;x<=w-16;x++){
      const pos=(x-mid)*range/half,sin=pos/Math.hypot(pos,L);
      const intensity=Math.cos(Math.PI*sin/ratio)**2;
      c.globalAlpha=intensity;c.fillStyle=glow;c.fillRect(x,plate,1,stripHeight);
      c.globalAlpha=1;
      const py=bottom-intensity*(bottom-base-6);
      if(x===16)c.moveTo(x,py);else c.lineTo(x,py)
    }
    c.strokeStyle=teal;c.lineWidth=1.6;c.stroke();
    line(c,16,bottom,w-16,bottom,lineGrey);
    line(c,selected,plate-8,selected,bottom,ink,1,[3,3]);
    dot(c,selected,plate,4,ink);dot(c,selected,plate,2,'white');
    pin?.({x:selected,y:plate,key:'order',hint:'Select a bright fringe',r:19,
      map:({start,dx})=>({order:start.order+dx*5.6/half})});
    pin?.({x:mid,y:plate+stripHeight*.6,key:'distance',hint:'Move the screen up or down',w:half*1.8,h:stripHeight*.76,
      map:({start,dy})=>({distance:start.distance+dy/travel})});
    for(const m of [-4,-2,0,2,4]){
      const coord=maxima(ratio,m,L).y,x=screenX(coord);
      line(c,x,bottom,x,bottom+4,slate);
      label(c,fmt(coord),x,bottom+15,{size:compact?10:11,color:slate})
    }
    label(c,'mm',w-6,bottom+15,{align:'right',size:11,color:slate});
    if(!compact){
      label(c,'Slits · '+fmt(v.separation)+' mm',16,sy-14,{align:'left',color:slate});
      label(c,'Screen · '+fmt(v.distance)+' m',16,plate-15,{align:'left',color:slate});
      label(c,'m = '+v.order,clamp(selected+12,50,w-60),plate-15,{align:'left',color:ink,bold:true})
    }
    c.restore()
  },
  guide:'Slide either slit sideways, drag the screen vertically or tune the wavelength along the spectrum. Drag the marker on the screen edge to choose a bright fringe. Light reaches a bright fringe when the path difference is an integer number of wavelengths. Compare its position with mλL/d. The lower trace shows relative intensity for two identical narrow slits in the far field. The screen rescales in millimeters. The paths above it are schematic.'
};
function orders(v){
  const ratio=v.wavelength*v.density*1e-6;
  return {ratio,...maxima(ratio,v.order,v.distance)}
}
const grating={
  id:'grating',title:'Diffraction grating',question:'Why do higher orders disappear at some wavelengths?',
  kit:'Monochromatic light · Grating · Angle scale',
  controls:[[...wavelength],['density','Line density','lines/mm',250,1600,10,600],['order','Order','',1,5,1,1],['distance','Screen distance','cm',10,200,5,50]],
  measure(v){
    const {angle,y,maxOrder}=orders(v);
    return [['Line spacing',1000/v.density,'µm'],['Order angle',angle,'°'],['Screen position',y,'cm'],['Highest order',maxOrder,'']]
  },
  draw(c,w,h,v,t,pin){
    const small=begin(c,w,h),{angle,maxOrder,ratio,y:height}=orders(v);
    const cx=w/2,foot=clamp(h*.2,34,70),r=Math.max(20,Math.min(w/2-35,h-foot-55));
    const cy=(h-foot+55+r)/2;
    const point=(a,d)=>[cx+d*Math.sin(a),cy-d*Math.cos(a)];
    const color=spectrum(v.wavelength,36);
    heading(c,w,'Order '+v.order,angle===null?'No such order':angle===90?'Grazing ray':fmt(angle)+'°',small);
    rail(c,pin,v,'order','Select an order',w*.32,19,w*.31,1,5,'#8ea6bd',4);
    arc(c,cx,cy,r,Math.PI,Math.PI*2,lineGrey,1.5);
    for(let deg=-90;deg<=90;deg+=5){
      const a=deg*rad;
      line(c,...point(a,r),...point(a,r-(deg%30?4:9)),slate);
      if(!(deg%30)&&(deg!==-90||r*.92*v.distance/200>18))
        label(c,Math.abs(deg)+'°',...point(a,r+16),{size:11,color:slate})
    }
    line(c,12,cy,w-12,cy,lineGrey,1,[5,4]);
    if(angle!=null)arc(c,cx,cy,r*.38,-Math.PI/2,angle*rad-Math.PI/2,teal,2);
    for(let m=-maxOrder;m<=maxOrder;m++){
      const a=Math.asin(clamp(m*ratio,-1,1)),[x,y]=point(a,r),active=m===v.order;
      c.save();c.globalAlpha=active?1:.53;
      arrow(c,cx,cy,x,y,color,active?3:1.5,.72,active?9:6);
      dot(c,x,y,active?5.5:3,color);
      if(active)dot(c,x,y,2,'white');
      c.restore();
    }
    // Project screen positions with the same spatial scale in both axes.
    // A dashed line is an observation plane, leaving all orders visible.
    const scale=r*.92/200,screen=cy-scale*v.distance;
    line(c,15,screen,w-15,screen,teal,1.5,[5,4]);
    label(c,fmt(v.distance)+' cm',17,screen-16,{align:'left',size:12,bold:true,color:teal,halo:true});
    if(height!==null){
      const x=cx+height*scale;
      if(x<w-10){
        if(Math.hypot(x-cx,screen-cy)>r)line(c,...point(angle*rad,r),x,screen,color,2);
        dot(c,x,screen,5,teal);dot(c,x,screen,2,'white')
      }else label(c,'→',w-24,screen-13,{color:teal,bold:true})
    }
    pin?.({x:23,y:screen,key:'distance',hint:'Move the screen up or down',r:23,
      map:({start,dy})=>({distance:start.distance-dy/scale})});
    // The drawn strip contains a fixed count of grooves, so the apparent
    // width varies inversely with line density.
    const span=Math.min(.23*w,148)*250,width=span/v.density;
    line(c,cx-width,cy+8,cx+width,cy+8,ink,12);
    for(let i=-9;i<=9;i++){
      const x=cx+width*i/10;line(c,x,cy+4,x,cy+12,'#d2e6ed',1.2)
    }
    pin?.({x:cx+width,y:cy+8,key:'density',hint:'Stretch or compress the grating',r:22,
      map:({dx})=>({density:span/Math.max(1,width+dx)})});
    arrow(c,cx,cy+foot-5,cx,cy+15,color,3,.74,8);
    label(c,'Grating',cx-width-13,cy+11,{align:'right',color:slate,size:small?11:12});
    label(c,v.wavelength+' nm',cx+12,cy+(foot+17)/2,{align:'left',color, size:12,bold:true});
    spectrumRail(c,pin,v,w*.16,cy+(foot+17)/2,w*.27);
    c.restore()
  },
  guide:'Drag the right edge of the grating to vary groove spacing. Move the dashed screen to see where the chosen order lands. The incident beam is normal to the grating. Each principal maximum satisfies d sin θ = mλ. A selected order beyond 90° is absent. At exactly 90° the beam cannot reach the flat screen. Other beams show directions only.'
};

// The first ideal filter passes half of the unpolarized incident power.
// Subsequent projections depend on successive differences in axis angle.
function malus(v){
  const pass=angle=>{
    const f=Math.cos(angle*rad)**2;
    return f<1e-14?0:f
  };
  const a=v.input*.5,b=a*pass(v.middle-v.first),c=b*pass(v.last-v.middle);
  return [a,b,c]
}
const polarizers={
  id:'polarizers',title:'Polarizers',question:'Can light pass between crossed polarizers?',
  kit:'Unpolarized lamp · Three polarizers · Light sensor',
  controls:[['input','Incident light','W/m²',10,500,5,100],['first','First angle','°',0,180,1,0],
    ['middle','Middle angle','°',0,180,1,45],['last','Final angle','°',0,180,1,90]],
  measure(v){
    const [a,b,c]=malus(v);
    return [['After first',a,'W/m²'],['After middle',b,'W/m²'],['After final',c,'W/m²'],['Transmission',100*c/v.input,'%']]
  },
  draw(c,w,h,v,t,pin){
    const small=begin(c,w,h),powers=malus(v),fraction=powers[2]/v.input;
    heading(c,w,fmt(v.input)+' W/m² in',fmt(100*fraction)+(w<370?'% out':'% transmitted'),small);
    rail(c,pin,v,'input','Adjust incident light',w*.31,19,w*.26,10,500,'#eab454');
    const spacing=clamp(.045*h,12,22);
    const bar=h>250,top=40+spacing,bottom=h-2*spacing-(bar?64:21);
    const cy=(top+bottom)/2,r=Math.max(11,Math.min(.13*w,(bottom-top)/2,116));
    for(let i=0;i<3;i++){
      const x=w*(1+2*i)/6,angle=[v.first,v.middle,v.last][i],out=powers[i];
      label(c,['First','Middle','Final'][i],x,cy-r-spacing-3,{color:slate,size:small?11:14});
      dot(c,x,cy,r+3,ink);dot(c,x,cy,r+1,'#8f9fb0');dot(c,x,cy,r,'#112436');
      // A display gamma is applied for visibility. The sensor values stay linear.
      const light=(out/250)**.45;
      c.save();c.translate(x,cy);c.rotate(-angle*rad);
      c.beginPath();c.arc(0,0,r-2,0,2*Math.PI);c.clip();
      c.globalAlpha=light;c.fillStyle='#fff4c4';c.fillRect(-r,-r,2*r,2*r);
      c.globalAlpha=.25;
      for(let j=-10;j<=10;j++)line(c,-r,r*j/10,r,r*j/10,light>.5?'#233141':'#cadbe1');
      c.globalAlpha=1;
      const tone=light>.45?'#133245':'#f6fafc';
      for(const sign of [-1,1])arrow(c,0,0,sign*.82*r,0,tone,2,1,7);
      c.restore();
      const key=['first','middle','last'][i];
      pin?.({x,y:cy,key,hint:'Drag around the filter to rotate it',r,
        map:({x:X,y:Y,start})=>{
          if(Math.hypot(X-x,Y-cy)<4)return {[key]:start[key]};
          // Both ends of a transmission axis represent the same setting.
          let degrees=Math.atan2(cy-Y,X-x)/rad;
          if(degrees<0)degrees+=180;
          return {[key]:degrees}
        }});
      label(c,angle+'°',x,cy+r+spacing+2,{color:blue,size:small?12:15,bold:true});
      label(c,fmt(out)+' W/m²',x,cy+r+spacing*2+8,{size:small?11:13,bold:true})
    }
    if(bar){
      const width=w-40,base=cy+r+spacing*2+38;
      line(c,20,base,20+width,base,'#dbe4eb',6);
      if(fraction>0)line(c,20,base,20+fraction*width,base,teal,6);
      label(c,'0%',20,base+17,{align:'left',color:slate,size:11});
      label(c,'100%',w-20,base+17,{align:'right',color:slate,size:11})
    }
    c.restore()
  },
  guide:'Drag around a filter to rotate its axis. Angles start at horizontal and increase counterclockwise. The first filter passes half the unpolarized light. Every later filter passes cos²(Δθ) of the light reaching it. With the first and final axes crossed, compare a middle angle of 0°, 45° and 90°. The sensor reports irradiance in watts per square meter.'
};
export const optics=[imageLab(false),imageLab(true),refraction,interference,grating,polarizers];
