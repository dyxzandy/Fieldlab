import {title,transient} from './circuit.js';
import {axisControl,scanDialog} from './scan.js';

const fields={voltage:['Voltage','V'],current:['Current','A'],power:['Power','W'],energy:['Stored energy','J'],charge:['Charge','C']};
const reactive=p=>['Capacitor','Inductor'].includes(p.kind);
export function openTimeGraph(c,id,api){
  const {icon}=api;
  const main=c.parts.find(p=>p.id===id&&reactive(p))||c.parts.find(reactive);
  const r=c.parts.find(p=>p.kind==='Resistor')?.value||100;
  const tau=main.kind==='Capacitor'?main.value*r/1e6:main.value/(1000*r);
  const options=[['zero','Energize from zero']];
  const switches=c.parts.filter(p=>p.kind==='Switch');
  const matched=[5,6].includes(c.lesson)&&switches.some(p=>p.id===5&&p.closed)&&switches.some(p=>p.id===7&&!p.closed);
  if(matched)options.push(['switch:5,7','Discharge through resistor']);
  for(const p of switches)options.push(['switch:'+p.id,(p.closed?'Open ':'Close ')+title(p)]);
  const draw=scanDialog(api,'Circuit time graph',
    '<div class="fieldAxes timeAxes">'+axisControl('timeStart','Start',options,icon)+
    axisControl('timeDevice','Component',c.parts.map(p=>[p.id,title(p)]),icon)+
    axisControl('timeMetric','Reading',[],icon)+
    '<label>Duration (s)<input id="timeDuration" type="number" min="0.0000001" max="10000" step="any" value="'+(+((5*tau).toPrecision(5)))+'"></label></div>',
    'Fieldlab-time-graph.csv');
  const $=q=>document.querySelector('.fieldSweep '+q);
  const mode=$('#timeStart'),device=$('#timeDevice'),metric=$('#timeMetric'),duration=$('#timeDuration');
  device.value=main.id;
  let data;
  function refresh(){
    if(data.error)return draw({error:data.error});
    const index=c.parts.findIndex(p=>p.id===+device.value),k=metric.value,[label,unit]=fields[k];
    const value=(p,key)=>(p.floating&&key!=='current')?null:p[key];
    const points=data.samples.map(s=>({value:s.t,reading:value(s.parts[index],k)}));
    const note=mode.value==='zero'?'Starts with no stored energy. The switches stay as drawn.':
      'Starts from steady DC, then switches at zero seconds. The circuit on the canvas stays unchanged.';
    draw({points,label,unit,xlabel:'Time',xunit:'s',index:0,reset:'Start',
      note:points.every(p=>p.reading==null)?'This branch has no shared voltage reference. Check the wires.':note,
      rows:()=>[['time_s','component','voltage_V','current_A','power_W','stored_energy_J','charge_C'],...data.samples.map(s=>{
        const p=s.parts[index];
        return [s.t,title(p),value(p,'voltage'),value(p,'current'),value(p,'power'),reactive(p)?value(p,'energy'):'',p.kind==='Capacitor'?value(p,'charge'):'']
      })]})
  }
  function updateDevice(){
    const p=c.parts.find(p=>p.id===+device.value);
    metric.replaceChildren();
    for(const [key,[label,unit]] of Object.entries(fields)){
      if(key==='charge'&&p.kind!=='Capacitor'||key==='energy'&&!reactive(p))continue;
      metric.add(new Option(label+' ('+unit+')',key))
    }
    metric.value=['Inductor','Ammeter'].includes(p.kind)?'current':'voltage';
    if(data)refresh()
  }
  function compute(){
    data=transient(c,duration.valueAsNumber,501,mode.value);refresh()
  }
  device.onchange=updateDevice;metric.onchange=refresh;duration.onchange=mode.onchange=compute;
  updateDevice();compute()
}
