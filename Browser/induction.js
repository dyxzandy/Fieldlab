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
  return (c,w,h,v,t=0)=>{
    const scale=min(w/600,h/340,1.8);
    c.save();c.translate((w-600*scale)/2,(h-340*scale)/2);c.scale(scale,scale);
    c.lineCap=c.lineJoin='round';draw(c,v,t);c.restore()
  }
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
  guide:'The angle θ is between the coil normal and a uniform field. The flux per turn is BA cos θ. Faraday’s law gives a peak EMF of 2πfNBA. Double the turns and compare peak current. The model ignores self-inductance. The center-zero meter auto-ranges and the coil rotates at one quarter of the physical rate.',
  draw:scene((c,v,t)=>{
    const g=generator(v),a=tau*v.rate*t/4,dx=88*sqrt(v.area/200)*sin(a),dy=65*sqrt(v.area/200);
    label(c,'Rotating coil   ·   ¼ speed',188,21,ink,21);
    label(c,'Galvanometer',475,21,ink,21);
    for(const y of [81,120,159,198])if(v.field){
      line(c,66,y,307,y,'#a0cbcd',2);
      for(const x of [105,284])arrow(c,x,y,teal)
    }
    for(const [x,l,color] of [[16,'N',red],[308,'S',blue]]){
      rect(c,x,56,50,169,color);rect(c,x+4,62,42,4,'#ffffff55');
      label(c,l,x+25,140,'white',26)
    }
    line(c,187,45,187,234,slate,7);line(c,187,45,187,234,'#a8bfce',3);
    if(v.field)label(c,fmt(v.field)+' mT',128,53,teal,17);
    // The projected area vanishes when the coil normal is parallel to B.
    rect(c,187-abs(dx)-4,140-dy-4,8+abs(dx)*2,8+2*dy,'#e69d3915');
    c.strokeStyle=copper;c.lineWidth=7;c.stroke();
    line(c,187+dx,140-dy,187+dx,140+dy,'#ffba61',4);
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
    const wave=u=>292-(g.peak?29*sin(a+tau*u):0);
    line(c,27,292,568,292,'#b5c7d5',2);
    for(let i=1;i<=160;i++)line(c,27+(i-1)*3.38,wave((i-1)/160),27+i*3.38,wave(i/160),blue,3);
    circle(c,568,wave(1),5,red)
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
  guide:'Set both windings to 200 turns. Halve the secondary turns and compare the two voltages. This ideal AC transformer has V₂/V₁ = N₂/N₁ and transfers equal power between windings. Voltages and currents are RMS values. The winding count is schematic. Moving dashes represent alternating core flux in slow motion.',
  draw:scene((c,v,t)=>{
    const {ratio,output}=transformerState(v);
    label(c,ratio>1?'Step-up transformer':ratio<1?'Step-down transformer':'One-to-one transformer',300,22,ink,22);
    rect(c,161,55,278,224,'#35475e',15);rect(c,170,64,260,206,'#758b9c',9);rect(c,212,103,176,128,'#f9fbfd',6);
    c.save();c.setLineDash([10,14]);c.lineDashOffset=24*sin(tau*t*.55);
    c.beginPath();c.roundRect(186,79,228,176,9);c.strokeStyle='#c6f4ff';c.lineWidth=3;c.stroke();c.restore();
    for(const [x,outer,n] of [[186,72,v.primary],[414,527,v.secondary]]){
      const count=3+Math.round(n/34);
      for(const y of [113,222])line(c,x,y,outer,y);
      line(c,outer,113,outer,222);
      for(let i=0;i<count;i++){
        const y=111+i*110/(count-1);
        line(c,x-32,y+4,x+32,y-4,'#823f20',min(13,104/count));
        line(c,x-32,y+2,x+32,y-6,'#f2a14d',min(7,52/count))
      }
      label(c,n+' turns',x,304,ink,20)
    }
    circle(c,72,166,36,ink);circle(c,72,166,32,'white');for(let i=0;i<32;i++)
      line(c,51+i*1.31,166-12*sin(tau*i/32),51+(i+1)*1.31,166-12*sin(tau*(i+1)/32),blue,3);
    label(c,'AC source',72,77,slate);
    label(c,v.voltage+' V',72,251,blue,21);
    rect(c,511,130,32,74,ink,2);rect(c,514,133,26,68,'#fff8e5',1);
    label(c,'R',527,166,ink,19);
    label(c,v.load+' Ω',527,251,ink);
    line(c,473,113,473,222);circle(c,473,166,23,teal);circle(c,473,166,20,'white');label(c,'V',473,166,teal,21);
    label(c,fmt(output)+' V',520,77,teal,22);
    label(c,'N2 / N1',300,146,slate,20);label(c,fmt(ratio),300,184,ink,26)
  })
};
const hc=1239.841984; // eV nm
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
  guide:'Increase the retarding voltage until current reaches zero. Repeat at twice the photon rate and then at a shorter wavelength. Above threshold, maximum kinetic energy is hc/λ minus the work function. This model assumes 1% emission efficiency and a cosine angular distribution. Dots show representative electrons in slow motion. Ultraviolet is shown in violet.',
  draw:scene((c,v,t)=>{
    const {current,k}=photo(v);
    const light='hsl('+max(0,min(275,275-(v.wavelength-395)*.92))+' 84% 46%)';
    label(c,(v.wavelength<380?'UV   ·   ':'')+v.wavelength+' nm',107,26,light,21);
    label(c,k<=0?'Below threshold':current===0?'Electrons stopped':'Electrons collected',372,26,ink,21);
    rect(c,128,62,365,151,'#acd1dc',48);rect(c,132,66,357,143,'#ecf7fb',44);
    rect(c,168,83,15,109,'#75889c');rect(c,438,83,15,109,'#435b70');
    rect(c,53,55,65,32,ink,7);rect(c,111,57,11,28,light,2);
    for(let j=0;j<3;j++){
      c.globalAlpha=.38+v.photons*.03;
      for(let i=1;i<=50;i++){
        const y=u=>65+6*j+u*(35+25*j)+3*sin(tau*(u*1900/v.wavelength-2*t));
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
    label(c,'Emitter  +',185,232,slate,18);label(c,'Collector  −',436,232,slate,18);
    for(const [x,x2] of [[174,91],[446,543]]){
      line(c,x,174,x2,174);line(c,x2,174,x2,288);line(c,x2,288,300,288)
    }
    rect(c,137,258,122,59,ink);label(c,fmt(v.bias)+' V',198,288,'#fff',21);
    rect(c,354,258,124,59,teal);label(c,fmt(current)+' nA',416,288,'#fff',21,110)
  })
};
export const induction=[faraday,transformer,photoelectric];
