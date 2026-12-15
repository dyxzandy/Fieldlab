// Thermal and fluid experiments. SI calculations use the same state as the
// live instrument drawings, including the energy absorbed by the vessel.
const gravity=9.81, waterHeat=4.184, R=8.314462618, argonMass=.039948;
const ink='#192532', muted='#52667b', blue='#2454c6', teal='#147884', warm='#c44524';
const format=(n,digits=2)=>Number(n.toFixed(digits)).toString();

function mix({coldMass,hotMass,coldTemp,hotTemp,capacity}){
  const total=coldMass+hotMass;
  const rise=waterHeat*hotMass*(hotTemp-coldTemp)/(waterHeat*total+capacity);
  const temp=coldTemp+rise;
  return {total,temp,hot:hotMass*waterHeat*(hotTemp-temp),cold:coldMass*waterHeat*rise,cup:capacity*rise}
}
function argon({temperature,volume,amount}){
  // mmol / mL has the same numerical value as mol / L.
  const product=amount*R*temperature/1000;
  return {pressure:product*1000/volume,product,density:amount/volume,
    speed:Math.sqrt(3*R*temperature/argonMass),energy:1.5*product}
}
function immerse({mass,volume,density,submerged}){
  const displacement=volume*submerged/100;
  const weight=mass*gravity/1000,upthrust=displacement*density*gravity/1e6;
  return {displacement,weight,upthrust,tension:weight-upthrust,level:450+displacement}
}
function press({inputArea,outputArea,force,stroke}){
  const gain=outputArea/inputArea;
  return {gain,pressure:10*force/inputArea,lift:stroke/gain,output:force*gain,work:force*stroke/100}
}

export const matter=[
  {
    id:'calorimetry',title:'Mixing water',question:'How much does the calorimeter change the final temperature?',
    kit:'Beakers · Calorimeter · Thermometer · Balance',
    controls:[['coldMass','Cool water','g',50,300,5,200],['coldTemp','Cool temperature','°C',0,45,1,18],
      ['hotMass','Hot water','g',50,300,5,100],['hotTemp','Hot temperature','°C',50,95,1,78],
      ['capacity','Cup heat capacity','J/K',0,200,5,0]],
    measure(v){
      const m=mix(v);
      return [['Final temperature',m.temp,'°C'],['Heat lost by hot water',m.hot/1000,'kJ'],
        ['Heat gained by cool water',m.cold/1000,'kJ'],['Heat gained by cup',m.cup/1000,'kJ'],['Water mass',m.total,'g']]
    },
    draw:scene(drawCalorimeter),
    guide:'Mix two weighed portions of water in an insulated cup. The cup starts at the cooler temperature. Increase its heat capacity and check that the heat lost by hot water equals the heat gained by the cooler water and cup together. The model uses 4.184 J/(g·K) for water and ignores evaporation.'
  },
  {
    id:'idealgas',title:'Ideal gas law',question:'How do volume and temperature affect gas pressure?',
    kit:'Gas syringe · Pressure gauge · Temperature sensor',
    controls:[['volume','Gas volume','mL',50,250,5,100],['temperature','Temperature','K',200,500,5,300],
      ['amount','Argon','mmol',1,10,.1,4]],
    measure(v){
      const g=argon(v);
      return [['Absolute pressure',g.pressure,'kPa'],['Pressure × volume',g.product,'J'],
        ['Molar density',g.density,'mol/L'],['RMS speed',g.speed,'m/s'],['Thermal energy',g.energy,'J']]
    },
    animated:true,draw:scene(drawGas),
    guide:'Keep the amount of argon and its temperature fixed. Halve the volume and compare the pressure and the product PV. Then hold volume fixed and vary the temperature in kelvins. The gauge reads absolute pressure from PV = nRT. Dots illustrate molecular motion at equilibrium. The monatomic gas has thermal energy 3nRT/2.'
  },
  {
    id:'buoyancy',title:'Buoyancy',question:'How does the volume of displaced liquid change the scale reading?',
    kit:'Spring balance · Graduated beaker · Test block · Retort stand',
    controls:[['submerged','Submerged volume','%',0,100,1,65],['volume','Block volume','cm³',50,160,5,120],
      ['mass','Block mass','g',250,1000,5,400],['density','Liquid density','kg/m³',600,1400,10,1000]],
    measure(v){
      const b=immerse(v);
      return [['Spring reading',b.tension,'N'],['Buoyant force',b.upthrust,'N'],['Weight',b.weight,'N'],
        ['Displaced liquid',b.displacement,'mL'],['Beaker reading',b.level,'mL']]
    },
    draw:scene(drawBuoyancy),
    guide:'Start with the block out of the liquid. Lower it in steps and compare the drop in tension with the weight of displaced liquid, ρgV. The beaker starts at 450 mL. The block is always denser than the liquid, so the balance stays in tension. The model neglects air buoyancy and the mass of the cord.'
  },
  {
    id:'hydraulics',title:'Hydraulic lift',question:'How much travel does a larger output piston trade for force?',
    kit:'Connected cylinders · Pistons · Force gauges',
    controls:[['force','Input force','N',10,100,1,60],['inputArea','Input area','cm²',2,10,.5,5],
      ['outputArea','Output area','cm²',10,50,1,25],['stroke','Input travel','cm',0,20,.5,10]],
    measure(v){
      const p=press(v);
      return [['Output force',p.output,'N'],['Added pressure',p.pressure,'kPa'],['Force ratio',p.gain,'×'],
        ['Output travel',p.lift,'cm'],['Work transferred',p.work,'J']]
    },
    draw:scene(drawPress),
    guide:'Change the output area while keeping the input force and travel fixed. The pressure increase F/A is the same under both pistons. Check that both cylinders displace the same volume and that input and output work match. The liquid is incompressible. The model neglects friction, piston mass and changes in hydrostatic head.'
  }
];

// All diagrams use a 600 × 380 drawing area. Instruments remain proportioned
// when the properties panel or the keyboard changes the available space.
function scene(draw){
  return (ctx,w,h,v,t=0,pin)=>{
    if(!(w>0&&h>0))return;
    const scale=Math.min(w/600,h/380);
    ctx.save();
    ctx.translate((w-600*scale)/2,(h-380*scale)/2);ctx.scale(scale,scale);
    ctx.lineJoin=ctx.lineCap='round';ctx.textBaseline='middle';
    draw(ctx,v,t,pin);
    ctx.restore()
  }
}
function text(c,s,x,y,size=17,color=ink,weight=500,align='center'){
  c.font=weight+' '+size+'px Inter, sans-serif';c.textAlign=align;c.fillStyle=color;c.fillText(s,x,y)
}
function gradient(c,x,y,w,h,...colors){
  const g=c.createLinearGradient(x,y,x+w,y+h);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  return g
}
function finish(c,fill,stroke,width=1.5){
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function box(c,x,y,w,h,r,fill,stroke,width){
  c.beginPath();c.roundRect(x,y,w,h,r);finish(c,fill,stroke,width)
}
function ellipse(c,x,y,rx,ry,fill,stroke,width){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);finish(c,fill,stroke,width)
}
function line(c,x,y,X,Y,color,width=1.6){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);finish(c,null,color,width)
}
function arrow(c,x,y,X,Y,color,width=3){
  const length=Math.hypot(Y-y,X-x);
  if(length<1)return;
  const a=Math.atan2(Y-y,X-x),d=Math.min(length,3*width);
  c.save();c.translate(x,y);c.rotate(a);
  if(length>d)line(c,0,0,length-d*.7,0,color,width);
  c.beginPath();c.moveTo(length,0);c.lineTo(length-d,-d*.56);c.lineTo(length-d,d*.56);c.closePath();
  finish(c,color);c.restore()
}
function steel(c,x,y,w,h,vertical=false){
  const g=gradient(c,x,y,vertical?w:0,vertical?0:h,'#adbfcd','#f8fbfe','#cad7e1','#8c9ead');
  box(c,x,y,w,h,Math.min(4,w/2,h/2),g,'#657a8d')
}
function display(c,x,y,w,label,sz=20){
  box(c,x-w/2,y-17,w,34,5,'#243847','#152b3e',1.5);
  text(c,label,x,y,sz,'#d6f8f3',600)
}
function glass(c,x,y,w,h,depth,hot=false){
  const left=x-w/2,right=x+w/2,base=y+h;
  box(c,left,y,w,h,6,'#e3edf580','#96aabd');
  const sy=base-depth-4;
  if(depth>0){
    box(c,left+4,sy,w-8,depth,4,gradient(c,0,sy,0,depth,...(hot?
      ['#ffdebb','#faa26e']:['#bce7fc','#79bfec'])));
    ellipse(c,x,sy,w/2-4,4,hot?'#ffe4c4':'#d2f2ff',hot?'#c8693e':'#469dce',1.3)
  }
  box(c,left+7,y+8,5,h-16,2,'#ffffff85');
  line(c,right-8,y+9,right-8,base-9,'#ffffff80',2);
  ellipse(c,x,y,w/2+2,4,'#eef5f9','#8ca5b7')
}

function drawCalorimeter(c,v,_,pin){
  const m=mix(v);
  for(const hot of [false,true]){
    const y=hot?221:42,grams=hot?v.hotMass:v.coldMass,t=hot?v.hotTemp:v.coldTemp;
    const col=hot?warm:blue;
    text(c,hot?'Hot water':'Cool water',98,y-19,18,col,600);
    glass(c,98,y,116,94,grams*.25,hot);
    for(let i=1;i<=6;i++)line(c,130,y+90-i*12.5,i%2?139:147,y+90-i*12.5,muted);
    text(c,grams+' g  ·  '+t+' °C',98,y+115,18,ink,600);
    arrow(c,174,y+45,249,180+(hot?20:-20),col,3.5);

    const mass=hot?'hotMass':'coldMass',temp=hot?'hotTemp':'coldTemp';
    pin?.({key:mass,x:98,y:y+90-grams*.25,w:110,h:40,hint:'Drag the water level to change mass',
      map:({dy,start})=>({[mass]:start[mass]-dy/.25})});
    // Both thermometers have the same 0–100 °C scale.
    const bulb=y+85,tip=bulb-.8*t;
    box(c,13,y,11,88,5,'#fff','#8495a8');
    for(let i=0;i<=10;i++)line(c,25,bulb-i*8,i%5?29:33,bulb-i*8,muted,1.2);
    line(c,18.5,bulb,18.5,tip,col,5);
    ellipse(c,18.5,bulb,7,7,col,'#fff');
    pin?.({key:temp,x:18.5,y:tip,w:33,h:42,hint:'Drag up or down to set the temperature',
      map:({dy,start})=>({[temp]:start[temp]-dy/.8})})
  }
  const x=387,y=285;
  ellipse(c,x,347,130,10,'#172c4010');
  steel(c,x-128,y+3,256,17);
  box(c,x-108,y+20,216,46,9,'#d6e0e9','#859aaf');
  display(c,x,y+43,111,m.total+' g');
  ellipse(c,x+81,y+43,9,9,'#f9fbfd','#8194a8');
  text(c,'Tare',x-77,y+43,14,muted);
  // Section through the insulated cup at equilibrium.
  const half=98+v.capacity/10;
  box(c,x-half,99,2*half,189,15,'#d0dce7','#7b90a4');
  box(c,x-88,107,176,168,9,'#ffffff','#a5b6c3');
  const depth=m.total*.235;
  box(c,x-86,272-depth,172,depth,7,gradient(c,0,272-depth,0,depth,'#c8edf0','#7ecdd8'));
  ellipse(c,x,272-depth,86,4,'#dcf7f8','#54aeb7');
  box(c,x-half-6,91,2*half+12,26,6,'#465d70','#293f55');
  line(c,x-half,107,x+half,107,'#8095a7',2);
  steel(c,x-7,58,14,206,true);
  box(c,x-66,15,132,52,9,'#627788','#364f62');display(c,x,41,112,format(m.temp,1)+' °C',21);
  // Double wall, shown in section.
  for(const side of [-1,1])line(c,x+side*(half-4),124,x+side*(half-4),270,'#f9fdff',3);
  line(c,x+half,144,545,144,muted,1.4);line(c,545,144,545,166,muted,1.4);
  text(c,'Insulated',546,185,16,muted);text(c,'cup',546,204,16,muted);
  text(c,v.capacity+' J/K',546,230,16,ink,600);
  pin?.({key:'capacity',x:x+half,y:193,w:32,h:142,hint:'Drag the wall outward to increase cup heat capacity',
    map:({dx,start})=>({capacity:start.capacity+dx*10})})
}

function drawGas(c,v,t,pin){
  // One drawing unit per mL leaves room for the whole plunger stroke.
  const g=argon(v),x=62,y=170,piston=x+v.volume,handle=piston+250;
  const steelBlue='#5c768a';
  const dialX=117,dialY=83;
  line(c,45,225,25,225,steelBlue,12);line(c,25,225,25,dialY,steelBlue,12);
  line(c,25,dialY,dialX,dialY,steelBlue,12);
  line(c,25,225,25,dialY,'#bed0de',5);line(c,25,dialY,dialX,dialY,'#bed0de',5);
  ellipse(c,dialX,dialY,69,69,'#d5e0e8',steelBlue,2);
  ellipse(c,dialX,dialY,62,62,'#fff','#92aabe');
  for(let i=0;i<=25;i++){
    const a=(.75+1.5*i/25)*Math.PI;
    const u=Math.cos(a),b=Math.sin(a),r=i%5?52:47;
    line(c,dialX+r*u,dialY+r*b,dialX+57*u,dialY+57*b,muted,i%5?1.2:2);
  }
  const a=(.75+1.5*g.pressure/1000)*Math.PI;
  line(c,dialX,dialY,dialX+48*Math.cos(a),dialY+48*Math.sin(a),warm,3.5);
  ellipse(c,dialX,dialY,5,5,ink);
  text(c,'0',dialX-20,124,12,muted);
  text(c,'1000',dialX+16,124,12,muted);
  text(c,'kPa',dialX,105,15,ink,600);
  text(c,'Absolute pressure',230,55,17,muted,500,'left');
  text(c,format(g.pressure)+' kPa',230,87,25,ink,600,'left');
  text(c,'Argon · '+format(v.amount)+' mmol',500,55,17,muted);
  text(c,v.temperature+' K',500,87,23,teal,600);
  line(c,417,41,417,102,'#cdd9e3');
  const stem=440+.4*(v.temperature-200);
  box(c,434,116,134,13,6,'#fff','#8495a8');
  for(let i=0;i<=6;i++)line(c,440+20*i,130,440+20*i,i%2?134:138,muted,1.3);
  line(c,434,122.5,stem,122.5,warm,6);ellipse(c,434,122.5,8,8,warm,'#fff');
  pin?.({key:'temperature',x:stem,y:122.5,r:21,hint:'Drag right to raise the gas temperature',
    map:({dx,start})=>({temperature:start.temperature+dx/.4})});
  steel(c,34,211,29,30);
  box(c,x-5,y-5,280,120,8,'#e8f0f5','#839bac',2);
  box(c,x,y,piston-x,110,3,gradient(c,x,y,0,110,'#b9e0f5','#edf9ff','#c3e6fa'));
  // Reflect illustrative particles inside the piston. Speed scales as √T.
  const reflect=z=>1-Math.abs((z%2+2)%2-1);
  for(let i=0;i<Math.round(v.amount*7);i++){
    const angle=i*2.39996323,travel=t*54*Math.sqrt(v.temperature/300)*(1+.29*Math.cos(i*15));
    const px=reflect(.618*i+.23+travel*Math.cos(angle)/(piston-x-14));
    const py=reflect(.414*i+.61+travel*Math.sin(angle)/96);
    ellipse(c,x+7+px*(piston-x-14),y+7+py*96,3.5,3.5,blue);
  }
  pin?.({key:'amount',x:(x+piston)/2,y:225,w:piston-x-6,h:100,hint:'Drag up to add argon or down to remove it',
    map:({dy,start})=>({amount:start.amount-dy/12})});
  steel(c,piston+8,212,handle-piston-8,26);
  box(c,piston,169,18,112,4,'#31495e');
  line(c,piston+6,176,piston+6,274,'#6f8596',3);
  steel(c,331,152,12,144,true);steel(c,handle-9,183,18,83,true);
  for(const [cx,w,h] of [[piston+9,26,112],[handle,34,90]]){
    pin?.({key:'volume',x:cx,y:225,w,h,hint:'Push or pull the plunger to change gas volume',
      map:({dx,start})=>({volume:start.volume+dx})})
  }
  for(let i=0;i<=25;i++){
    const tx=x+i*10;
    line(c,tx,286,tx,i%5?293:301,muted);
    if(i%5===0)text(c,String(10*i),tx,317,16,muted)
  }
  text(c,'mL',355,317,16,muted);
  text(c,format(v.volume)+' mL',piston,351,20,blue,600)
}

function drawBuoyancy(c,v,_,pin){
  const b=immerse(v),x=291;
  // The 3:1 cross-section ratio determines both vertical scales. Raising
  // the meniscus by 0.2 px per mL keeps the submerged fraction exact.
  const surface=335-.2*b.level,blockH=.6*v.volume,top=surface-blockH*(1-v.submerged/100);
  ellipse(c,301,358,245,10,'#12274310');
  steel(c,59,343,460,14);
  steel(c,117,17,14,326,true);steel(c,93,19,239,13);
  box(c,111,12,26,27,4,'#466174','#2c4356');
  ellipse(c,124,25,5,5,'#b3c6d3');
  glass(c,x,183,260,156,b.level*.2);
  for(let i=0;i<=15;i++){
    const y=335-i*10;
    line(c,401,y,i%2?410:418,y,muted);
    if(i%2===0)text(c,String(i*50),429,y,15,muted,500,'left')
  }
  text(c,'mL',441,177,14,muted);
  // Spring extension is proportional to the load. The movable suspension
  // line keeps the block at the requested depth as the load changes.
  line(c,x,31,x,top,'#445c72',2);
  box(c,x-24,37,48,86,6,'#e2edf4','#728ba1',2);
  box(c,x-17,45,34,69,2,'#fbfdff','#adbecd');
  const end=70+b.tension*3.9;
  c.beginPath();c.moveTo(x,45);
  for(let i=1;i<=14;i++)c.lineTo(x+(i%2?10:-10),45+(end-45)*i/15);
  c.lineTo(x,end);finish(c,null,'#375876',2);
  line(c,x,end,x,123,'#425972',2);
  line(c,x-13,end,x+13,end,warm,3);
  text(c,'Spring balance',435,42,18,muted,500);
  display(c,435,77,133,format(b.tension,3)+' N',19);
  line(c,x+24,76,353,76,'#b3c3cf',1.5);
  box(c,x-42,top,84,blockH,4,gradient(c,x-42,top,84,0,'#ac7e42','#f8cc81','#c69154'),'#87612d',1.8);
  if(b.displacement>0){
    box(c,x-42,surface,84,.6*b.displacement,2,'#369fdf42');
    line(c,x-121,surface,x+121,surface,'#348abd',1.6)
  }
  const center=top+blockH/2;
  // Per unit of immersion the block moves by its height minus the rise
  // of the liquid. The top corner additionally accounts for changing size.
  pin?.({key:'submerged',x,y:center,w:75,h:blockH,hint:'Lower or raise the block in the liquid',
    map:({dy,start})=>({submerged:start.submerged+100*dy/(.4*start.volume)})});
  pin?.({key:'volume',x:x+42,y:top,r:17,hint:'Drag up to increase the block volume',
    map:({dy,start})=>({volume:start.volume-dy/(.6-.4*start.submerged/100)})});
  pin?.({key:'mass',x,y:end,w:42,h:48,hint:'Stretch the spring downward to add mass',
    map:({dy,start})=>({mass:start.mass+1000*dy/(3.9*gravity)})});
  text(c,v.density+'',205,304,16,ink,600);text(c,'kg/m³',205,321,14,ink);
  pin?.({key:'density',x:205,y:277,w:68,h:58,hint:'Drag up in the liquid to increase density',
    map:({dy,start})=>({density:start.density-dy*10})});
  for(const [offset,force,name,color,row,sign] of [
    [-25,b.tension,'Tension',teal,151,-1],[25,b.upthrust,'Buoyancy',blue,215,-1],[0,b.weight,'Weight',warm,279,1]
  ]){
    if(force>0)arrow(c,x+offset,center,x+offset,center+sign*force*67/b.weight,color,3.5);
    text(c,name,60,row,16,color,600);text(c,format(force,2)+' N',60,row+22,17,ink,600)
  }
}

function drawPress(c,v,_,pin){
  const p=press(v);
  const oil=gradient(c,0,160,0,342,'#a6e3ea','#69c6d8','#329bb1');
  const left=134,right=453;
  // The indicated travel uses one common scale. Diameter scales with √area.
  const y1=169+3.5*v.stroke,y2=239-3.5*p.lift;
  ellipse(c,300,344,226,10,'#26344412');
  box(c,left-15,280,right-left+30,56,11,'#b8cfdf','#64849b',2);
  box(c,left,287,right-left,42,6,oil);
  line(c,left,293,right,293,'#d5faff',3);
  for(const [x,y,area,F,dist,sign,col,label] of [
    [left,y1,v.inputArea,v.force,v.stroke,1,blue,'Input'],
    [right,y2,v.outputArea,p.output,p.lift,-1,teal,'Output']
  ]){
    const r=14.5*Math.sqrt(area),top=112;
    text(c,label+' · '+format(area)+' cm²',x,28,18,muted,500);
    text(c,format(F)+' N',x,60,26,col,600);
    box(c,x-r-6,top,r*2+12,336-top,8,'#e5f0f5','#748fa1',2);
    box(c,x-r,y,r*2,329-y,3,oil);
    const port=sign===1?x:x-r-7;
    box(c,port,287,r+7,42,0,oil);
    line(c,x-r+4,y+8,x-r+4,315,'#d4f3fa',3);
    steel(c,x-10,y-43,20,34,true);
    box(c,x-r,y-15,r*2,15,3,'#375569','#233d52');
    line(c,x-r+2,y-7,x+r-2,y-7,'#8ea5b4',2);
    steel(c,x-r-6,y-49,2*r+12,12);
    if(sign===1){
      const tail=y-66-(F-10)/4;
      arrow(c,x,tail,x,y-54,col,5);
      pin?.({key:'force',x,y:tail,r:17,hint:'Drag the arrow up to increase the input force',
        map:({dy,start})=>({force:start.force-dy*4})})
    }else arrow(c,x,y-54,x,y-89,col,5);
    // The output travels oppositely with the inverse area ratio.
    pin?.({key:'stroke',x,y:y-25,w:r*2+12,h:52,hint:'Move either piston to drive the lift',
      map:({dy,start})=>({stroke:start.stroke+dy*(sign===1?1:-p.gain)/3.5})});
    const key=sign===1?'inputArea':'outputArea';
    pin?.({key,x:x-sign*(r+6),y:257,w:26,h:56,hint:'Drag the cylinder wall to change piston area',
      map:({dx})=>({[key]:(Math.max(0,r-sign*dx)/14.5)**2})});
    text(c,(sign===1?'↓ ':'↑ ')+format(dist)+' cm',x,357,18,col,600)
  }
  text(c,'Pressure rise',267,188,16,muted,500);
  display(c,267,220,130,format(p.pressure,1)+' kPa',18);
  line(c,267,238,267,279,'#7992a4',2.5);
  ellipse(c,267,279,5,5,'#446074');
  if(v.stroke>0)arrow(c,257,310,327,310,'#f1fcff',3.5)
}
