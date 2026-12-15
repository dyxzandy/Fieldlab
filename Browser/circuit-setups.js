// Additional classroom circuits use stable lesson IDs after Blank circuit.
export function buildCircuit(c,id,device){
  const put=(kind,x,z,yaw=0,value)=>{
    const p=device(c.parts.length+1,kind,x,z,yaw);
    if(value!==undefined)p.value=value;
    c.parts.push(p);
    return p
  };
  const join=(...pins)=>{for(let i=1;i<pins.length;i++)c.wires.push({a:pins[i-1],b:pins[i]})};
  put('Battery',-.525,-.09,90,id===8?3:6);
  put('Resistor',.015,.245,0,({5:1000,6:10,7:330,8:1000,9:1000,10:50})[id]);
  put('Ammeter',.015,-.245,180);
  put('Voltmeter',.015,0);
  put('Switch',-.33,.245).closed=true;
  const kind=({5:'Capacitor',6:'Inductor',7:'LED',8:'Thermistor',9:'LDR',10:'Fuse'})[id];
  const p=put(kind,.49,0,90);
  if(id===6)p.value=1000;
  if(id===10)p.value=100;
  join(2,10);join(11,4);join(5,12);join(13,6);join(7,3);join(12,8);join(13,9);
  if(id===5||id===6){
    // A second switch bypasses the disconnected supply to close a discharge path.
    put('Switch',-.315,-.05,90);join(4,14);join(15,3)
  }
}
