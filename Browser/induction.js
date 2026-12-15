// Ideal field and energy conversions. The schematics use a deliberately
// slowed display clock. The instruments and exported values use SI time.
const {PI,cos,sin,sqrt,min,max,abs}=Math, tau=2*PI;
const ink='#192532',blue='#2454c6',teal='#147884',red='#cd4239',copper='#b35b20',slate='#556b81';
const fmt=n=>abs(n)<1e-10?'0':String(+n.toPrecision(4));
function label(c,s,x,y,color=ink,size=19,width=585){
  c.fillStyle=color;c.font='600 '+size+'px Inter, sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,width)
}
function line(c,x,y,u,v,color=slate,width=3){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
function rect(c,x,y,w,h,color,r=5){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill()
}
function circle(c,x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill()
}
function arrow(c,x,y,color,sign=1){
  line(c,x-sign*8,y-5,x,y,color);line(c,x-sign*8,y+5,x,y,color)
}
function scene(draw){
  return (c,w,h,v,t=0,pin)=>{
    const scale=min(w/600,h/340,1.8);
    c.save();c.translate((w-600*scale)/2,(h-340*scale)/2);c.scale(scale,scale);
    c.lineCap=c.lineJoin='round';draw(c,v,t,pin);c.restore()
  }
}
// The inverse motions use the initial value, so grabbing the edge of a
// winding or electrode leaves it in place until the pointer actually moves.
function drag(pin,key,x,y,w,h,hint,unitsX,unitsY=0){
  pin?.({key,x,y,w,h,hint,map:({dx,dy,start})=>({[key]:start[key]+dx*unitsX-dy*unitsY})})
}
function generator({field,area,turns,rate,resistance}){
  const flux=field*.001*area*.0001,peak=turns*flux*tau*rate;
  return {flux,peak,current:1000*peak/resistance}
}
const faraday={
  id:'faraday',title:'Faraday induction',animated:true,
  question:'How do area, turns and rotation rate change the induced voltage?',
  kit:'Rotating coil · Magnet · Galvanometer',
  controls:[['field','Field strength','mT',0,400,5,150],['area','Coil area','cm²',10,200,5,100],
    ['turns','Turns','',1,200,1,100],['rate','Rotation rate','Hz',0,5,.1,2],['resistance','Total resistance','Ω',50,500,5,200]],
  measure(v){
    const {flux,peak,current}=generator(v);
    return [['Peak flux per turn',flux*1000,'mWb'],['Peak EMF',peak,'V'],['RMS voltage',peak/sqrt(2),'V'],['Peak current',current,'mA']]
  },
  guide:'Drag the top of the coil sideways to change the turns or the bottom up and down to resize it. Adjust the field on the north pole and the rotation rate below the wire. The trace spans one second. For a coil normal at angle θ to the field, the flux per turn is BA cos θ and peak EMF is 2πfNBA. The model ignores self-inductance. The meter and trace auto-range and the coil rotates at one quarter of the physical rate.',
  draw:scene((c,v,t,pin)=>{
    const g=generator(v),a=tau*v.rate*t/4,dx=88*sqrt(v.area/200)*sin(a),dy=65*sqrt(v.area/200);
    label(c,'Rotating coil   ·   ¼ speed',188,21,ink,21);
    label(c,'Galvanometer',475,21,ink,21);
    const rows=Math.ceil(v.field/40);
    for(let i=0;i<rows;i++){
      const y=140+(i-(rows-1)/2)*152/rows;
      line(c,66,y,307,y,'#a0cbcd',2);
      for(const x of [105,284])arrow(c,x,y,teal)
    }
    for(const [x,l,color] of [[16,'N',red],[308,'S',blue]]){
      rect(c,x,56,50,169,color);rect(c,x+4,62,42,4,'#ffffff55');
      label(c,l,x+(l==='N'?17:25),140,'white',24)
    }
    const fieldY=205-130*v.field/400;
    line(c,54,75,54,205,'#8d2b28',6);line(c,54,fieldY,54,205,'#ffe7ce',5);
    drag(pin,'field',54,fieldY,76,44,'Drag up to strengthen the field',0,400/130);
    line(c,187,45,187,234,slate,7);line(c,187,45,187,234,'#a8bfce',3);
    label(c,fmt(v.field)+' mT',119,53,teal,17);
    label(c,v.turns+(v.turns===1?' turn':' turns'),255,53,copper,17);
    // The projected area vanishes when the coil normal is parallel to B.
    rect(c,187-abs(dx)-4,140-dy-4,8+abs(dx)*2,8+2*dy,'#e69d3915');
    c.strokeStyle=copper;c.lineWidth=4+v.turns*.04;c.stroke();
    line(c,187+dx,140-dy,187+dx,140+dy,'#ffba61',2+v.turns*.02);
    const gripHeight=min(42,dy*2);
    drag(pin,'turns',187,140-dy,2*abs(dx)+36,gripHeight,'Drag sideways to change the turns',1.5);
    pin?.({key:'area',x:187,y:140+dy,w:2*abs(dx)+36,h:gripHeight,hint:'Drag down to enlarge the coil',
      map:({dy,start})=>({area:200*max(0,sqrt(start.area/200)+dy/65)**2})});
    line(c,187,234,380,234);line(c,380,234,380,152);line(c,380,152,405,152);
    line(c,187,248,574,248);line(c,574,248,574,152);line(c,574,152,545,152);
    for(const y of [234,248])rect(c,171,y-5,32,10,copper);
    rect(c,394,62,162,155,ink,14);rect(c,401,69,148,141,'#fffefa',10);
    for(let i=-5;i<=5;i++){
      const k=i*.2;
      line(c,475+64*sin(k),155-64*cos(k),475+56*sin(k),155-56*cos(k),slate,2)
    }
    label(c,'−',417,138);label(c,'+',533,138);label(c,'0',475,80,slate,16);
    const k=g.peak?sin(a):0;
    line(c,475,155,475+57*sin(k),155-57*cos(k),red,4);circle(c,475,155,6,ink);
    label(c,fmt(g.current*k)+' mA',475,187,teal,20,134);
    // The return lead carries the total series resistance.
    rect(c,410,236,124,24,ink,4);rect(c,413,239,118,18,'#fff8e5',2);
    const rheostatX=422+(v.resistance-50)*100/450;
    rect(c,413,239,rheostatX-413,18,'#f9c581',2);
    line(c,rheostatX,239,rheostatX,257,copper,3);
    drag(pin,'resistance',rheostatX,248,54,38,'Drag right to raise resistance',4.5);
    const wave=u=>296-(g.peak?24*sin(a+tau*v.rate*(u-1)):0);
    line(c,209,296,568,296,'#b5c7d5',2);
    for(let i=1;i<=160;i++)line(c,209+(i-1)*359/160,wave((i-1)/160),209+i*359/160,wave(i/160),blue,3);
    circle(c,568,wave(1),5,red);
    label(c,fmt(v.rate)+' Hz',96,275,ink,18);
    line(c,24,304,168,304,'#b5c7d5',6);
    line(c,24,304,24+144*v.rate/5,304,blue,6);
    drag(pin,'rate',24+144*v.rate/5,304,54,40,'Drag right to spin faster',5/144)
  })
};
function transformerState({primary,secondary,voltage,load}){
  const ratio=secondary/primary,output=voltage*ratio,current=output/load;
  return {ratio,output,current,power:current*output}
}
const transformer={
  id:'transformer',title:'AC transformer',animated:true,
  question:'How does the turns ratio affect voltage and current?',
  kit:'AC source · Iron core · Coils · AC voltmeter · Load resistor',
  controls:[['primary','Primary turns','',50,500,10,200],['secondary','Secondary turns','',50,500,10,100],
    ['voltage','Input RMS','V',1,12,.1,6],['load','Load','Ω',50,500,5,100]],
  measure(v){
    const {ratio,output,current,power}=transformerState(v);
    return [['Turns ratio',ratio,''],['Output RMS',output,'V'],['Primary current',current*ratio,'A'],['Load current',current,'A'],['Load power',power,'W']]
  },
  guide:'Drag either winding upward to add turns. Adjust the AC source on the left and the load on the right. Set both windings to 200 turns, then halve the secondary turns and compare voltages. This ideal AC transformer has V₂/V₁ = N₂/N₁ and transfers equal power between windings. Voltages and currents are RMS values. The winding count is schematic. Moving dashes represent alternating core flux in slow motion.',
  draw:scene((c,v,t,pin)=>{
    const {ratio,output}=transformerState(v);
    label(c,ratio>1?'Step-up transformer':ratio<1?'Step-down transformer':'One-to-one transformer',300,22,ink,22);
    rect(c,161,55,278,224,'#35475e',15);rect(c,170,64,260,206,'#758b9c',9);rect(c,212,103,176,128,'#f9fbfd',6);
    c.save();c.setLineDash([10,14]);c.lineDashOffset=24*sin(tau*t*.55);
    c.beginPath();c.roundRect(186,79,228,176,9);c.strokeStyle='#c6f4ff';c.lineWidth=3;c.stroke();c.restore();
    for(const [x,outer,key] of [[186,72,'primary'],[414,527,'secondary']]){
      const n=v[key],count=2+Math.round(n/34),top=151-60*(n-50)/450;
      const side=x<300?-1:1;
      for(const y of [113,222])line(c,x+32*side,y,outer,y);
      line(c,outer,113,outer,222);line(c,x+32*side,113,x+32*side,top-4*side,copper,5);
      for(let i=0;i<count;i++){
        const y=top+i*(221-top)/(count-1);
        if(i>0){
          // Parts of each return winding emerge on either side of the core.
          const gap=(221-top)/(count-1);
          line(c,x-32,y+4,x-26,y+3-gap*.10,copper,6);
          line(c,x+32,y-gap-4,x+26,y-gap-3+gap*.10,copper,6)
        }
        line(c,x-32,y+4,x+32,y-4,'#823f20',min(13,(221-top)/count));
        line(c,x-32,y+2,x+32,y-6,'#f2a14d',min(7,(221-top)/count*.52))
      }
      drag(pin,key,x,top,86,96,'Drag up to add '+key+' turns',0,450/60);
      label(c,n+' turns',x,304,ink,20)
    }
    const amp=6+v.voltage;
    circle(c,72,166,36,ink);circle(c,72,166,32,'white');for(let i=0;i<32;i++)
      line(c,51+i*1.31,166-amp*sin(tau*i/32),51+(i+1)*1.31,166-amp*sin(tau*(i+1)/32),blue,3);
    drag(pin,'voltage',72,136,80,120,'Drag up to raise input voltage',0,.1);
    label(c,'AC source',72,77,slate);
    label(c,v.voltage+' V',72,251,blue,21);
    rect(c,511,130,32,74,ink,2);rect(c,514,133,26,68,'#fff8e5',1);
    const loadY=196-(v.load-50)*60/450;
    rect(c,514,loadY,26,201-loadY,'#f8c780',1);line(c,514,loadY,540,loadY,copper,3);
    drag(pin,'load',527,loadY,60,64,'Drag up to increase the load resistance',0,450/60);
    label(c,v.load+' Ω',527,251,ink);
    line(c,473,113,473,222);circle(c,473,166,23,teal);circle(c,473,166,20,'white');label(c,'V',473,166,teal,21);
    label(c,fmt(output)+' V',520,77,teal,22);
    label(c,'N2 / N1',300,146,slate,20);label(c,fmt(ratio),300,184,ink,26)
  })
};
const hc=1239.841984; // eV nm
const lightColor=nm=>'hsl('+max(0,min(275,275-(nm-395)*.92))+' 84% 46%)';
function photo({wavelength,work,photons,bias}){
  const energy=hc/wavelength,k=energy-work;
  // Cosine-weighted emission gives a uniform normal-energy fraction.
  const collected=k>0?max(0,1-bias/k):0;
  return {energy,k,threshold:hc/work,current:photons*1.602176634*collected}
}
const photoelectric={
  id:'photoelectric',title:'Photoelectric effect',animated:true,
  question:'Does changing light intensity change the stopping potential?',
  kit:'Monochromatic light · Photocell · Retarding supply · Nanoammeter',
  controls:[['wavelength','Wavelength','nm',250,750,5,405],['work','Work function','eV',1.5,5,.05,2.3],
    ['photons','Photon rate','10¹²/s',1,20,1,8],['bias','Retarding voltage','V',0,4,.01,.25]],
  measure(v){
    const {energy,k,threshold,current}=photo(v);
    return [['Photon energy',energy,'eV'],['Threshold wavelength',threshold,'nm'],['Max. kinetic energy',k>0?k:null,'eV'],
      ['Stopping potential',k>0?k:null,'V'],['Photocurrent',current,'nA']]
  },
  guide:'Drag across the spectrum to select a wavelength and pull the lamp control up to raise the photon rate. Adjust the work function on the emitter. Drag the supply control right until current reaches zero. Repeat at twice the photon rate and then at a shorter wavelength. Above threshold, maximum kinetic energy is hc/λ minus the work function. This model assumes 1% emission efficiency and a cosine angular distribution. Dots show representative electrons in slow motion. Ultraviolet is shown in violet.',
  draw:scene((c,v,t,pin)=>{
    const {current,k}=photo(v);
    const light=lightColor(v.wavelength);
    label(c,(v.wavelength<380?'UV   ·   ':'')+v.wavelength+' nm',100,16,light,19);
    for(let i=0;i<40;i++)rect(c,20+4*i,35,5,8,lightColor(250+12.5*i),1);
    const lambdaX=20+160*(v.wavelength-250)/500;
    line(c,lambdaX,31,lambdaX,47,ink,3);
    drag(pin,'wavelength',lambdaX,39,48,38,'Drag along the spectrum to change wavelength',500/160);
    label(c,k<=0?'Below threshold':current===0?'Electrons stopped':'Electrons collected',372,26,ink,21);
    rect(c,128,62,365,151,'#acd1dc',48);rect(c,132,66,357,143,'#ecf7fb',44);
    rect(c,168,83,15,109,'#75889c');rect(c,438,83,15,109,'#435b70');
    const workY=181-86*(v.work-1.5)/3.5;
    rect(c,168,workY,15,192-workY,copper,3);
    drag(pin,'work',175,workY,62,55,'Drag up to raise the work function',0,3.5/86);
    rect(c,24,66,94,38,ink,7);rect(c,111,70,11,30,light,2);
    const intensity=4+v.photons;
    for(let i=0;i<3;i++)rect(c,43+i*17,85-intensity/2,9,intensity,light,2);
    drag(pin,'photons',39,85,72,45,'Drag up to raise the photon rate',0,.2);
    for(let j=0;j<3;j++){
      c.globalAlpha=.38+v.photons*.03;
      for(let i=1;i<=50;i++){
        const y=u=>79+6*j+u*(26+25*j)+3*sin(tau*(u*1900/v.wavelength-2*t));
        line(c,116+i*1.4-1.4,y((i-1)/50),116+i*1.4,y(i/50),light,2.5)
      }
      c.globalAlpha=1
    }
    if(k>0)for(let i=0;i<min(20,3+v.photons);i++){
      const energy=k*(1-(i*7%19)/19),ratio=v.bias/energy,stop=ratio>=1;
      const f=(.76*t+i*.382)%1;
      const x=stop?4*f*(1-f)/ratio:(2*f-(1-sqrt(1-ratio))*f*f)/(1+sqrt(1-ratio));
      circle(c,187+247*x,92+((i*29)%91),4,blue)
    }
    label(c,'Emitter  +  ·  '+fmt(v.work)+' eV',201,232,slate,18);
    label(c,'Collector  −',436,232,slate,18);
    for(const [x,x2] of [[174,91],[446,543]]){
      line(c,x,174,x2,174);line(c,x2,174,x2,288);line(c,x2,288,300,288)
    }
    rect(c,137,256,122,64,ink);label(c,fmt(v.bias)+' V',198,276,'#fff',21);
    line(c,150,305,246,305,'#75889c',6);line(c,150,305,150+24*v.bias,305,'#b2dcf7',6);
    drag(pin,'bias',150+24*v.bias,305,52,43,'Drag right to raise retarding voltage',1/24);
    rect(c,354,258,124,59,teal);label(c,fmt(current)+' nA',416,288,'#fff',21,110)
  })
};
export const induction=[faraday,transformer,photoelectric];
