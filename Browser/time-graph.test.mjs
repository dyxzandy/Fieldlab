import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preset,solve,add} from './circuit.js';
import {createTimeGraph,timeSettings,timeSeries,timeSamples,timePanel} from './time-graph.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,actual+' differs from '+expected);
const series=(c,state)=>timeSeries(timeSamples(c,state),state);

test('A blank circuit stays empty. DC graphs follow the selected branch and retain steady readings',()=>{
  assert.equal(timeSettings(preset(4)),null);
  const c=preset(0),state=timeSettings(c,2),first=series(c,state);
  assert.equal(state.metric,'current');
  assert.equal(state.dynamic,false);
  assert.equal(first.points.length,501);
  for(const point of first.points)near(point.reading,.060);
  const voltage=timeSettings(c,4,state);
  assert.equal(voltage.metric,'voltage');
  near(series(c,voltage).points.at(-1).reading,6);
  c.parts[1].value=200;solve(c);
  near(series(c,state).points.at(-1).reading,.030);
  assert.equal(first.rows().at(-1)[3],.06);
  c.parts[4].closed=false;solve(c);
  near(series(c,state).points.at(-1).reading,0)
});

test('RC graph and CSV agree as the supply changes, and discharge never edits the live design',()=>{
  const c=preset(5),state=timeSettings(c,6);
  assert.equal(state.duration,5);
  assert.equal(state.metric,'voltage');
  const graph=series(c,state);
  near(graph.points[graph.initial].reading,6*(1-Math.exp(-1)));
  const discharge={...state,mode:'switch:5,7',metric:'charge'};
  const original=structuredClone(c);
  const q=series(c,discharge);
  assert.deepEqual(c,original);
  near(q.points[100].reading,.006*Math.exp(-1));
  const rows=q.rows();
  assert.equal(rows.length,502);
  assert.equal(rows[101][0],1);
  assert.equal(rows[101][1],'Capacitor 06');
  assert.equal(rows[101][6],q.points[100].reading);
  c.parts[0].value=9;solve(c);
  const adjusted=timeSettings(c,1,discharge);
  assert.equal(adjusted.metric,'charge');
  assert.equal(adjusted.device,6);
  near(series(c,adjusted).points[100].reading,.009*Math.exp(-1));
  c.parts[4].closed=false;solve(c);
  assert.equal(timeSettings(c,5,adjusted).mode,'zero')
});

test('Choosing a different circuit or adding energy storage updates the graph defaults',()=>{
  const c=preset(0),dc=timeSettings(c,2);
  const capacitor=add(c,'Capacitor');
  const rc=timeSettings(c,capacitor.id,dc);
  assert.equal(rc.metric,'voltage');
  assert.equal(rc.device,capacitor.id);
  const rlCircuit=preset(6),rl=timeSettings(rlCircuit,6,rc);
  assert.equal(rl.duration,.5);
  assert.equal(rl.metric,'current');
  near(series(rlCircuit,rl).points[100].reading,.6*(1-Math.exp(-1)));
  const manual={...rl,metric:'energy',duration:1,cursor:83};
  const edited=timeSettings(rlCircuit,2,manual);
  assert.equal(edited.duration,1);
  assert.equal(edited.cursor,83);
  assert.equal(edited.metric,'energy');
  const next=add(rlCircuit,'Capacitor');
  assert.equal(timeSettings(rlCircuit,next.id,edited).device,next.id)
});

test('Missing reference voltages, short circuits and invalid durations have explicit graph states',()=>{
  const c=preset(4),meter=add(c,'Voltmeter');
  solve(c);
  const floating=series(c,timeSettings(c,meter.id));
  assert.equal(floating.missing,true);
  assert.equal(floating.points[0].reading,null);
  const invalid=preset(0);
  invalid.wires.push({a:2,b:3});solve(invalid);
  assert.equal(invalid.fault,true);
  assert.equal(series(invalid,timeSettings(invalid,2)).error,invalid.status);
  assert.match(series(c,{...timeSettings(c,meter.id),duration:0}).error,/duration/)
});

// Exercise the graph controller using inert nodes, including the existing
// shared scan dialog. There is no dependency on layout or a screenshot.
test('Sidebar and expanded graph share components, units, sampling cursor and CSV after edits',t=>{
  const before=globalThis.document,nodes=new Map(),downloads=[];
  const $=selector=>{
    const key=selector.replace(/^\.fieldSweep /,'');
    if(!nodes.has(key))nodes.set(key,{
      style:{setProperty(){}},setAttribute(k,v){this[k]=v},querySelector:s=>$(key+' '+s),
      checkValidity:()=>true,get valueAsNumber(){return Number(this.value)}
    });
    return nodes.get(key)
  };
  globalThis.document={querySelector:$};
  t.after(()=>{if(before===undefined)delete globalThis.document;else globalThis.document=before});
  const icon=()=>'',graph=createTimeGraph({$,icon,dialog(){},download(rows){downloads.push(rows)}});
  assert.match(timePanel(icon),/id="dcTracePlot"/);
  const c=preset(5);
  graph.update(c,6);
  assert.equal($('#dcTime').hidden,false);
  assert.equal($('#dcTraceValue').textContent,'3.7927 V');
  $('#dcTracePlot').onkeydown({key:'End',preventDefault(){},stopPropagation(){}});
  assert.equal($('#dcTraceTime').textContent,'5 s');
  $('#timeGraph').onclick();
  assert.equal($('#scanPoint').value,500);
  $('#scanPoint').value=100;$('#scanPoint').oninput();
  assert.equal($('#dcTraceTime').textContent,'1 s');
  $('#timeStart').value='switch:5,7';$('#timeStart').onchange();
  assert.equal($('#dcTraceValue').textContent,'2.2073 V');
  assert.equal($('#fieldScanOutput').textContent,$('#dcTraceValue').textContent);
  $('#timeMetric').value='energy';$('#timeMetric').onchange();
  assert.equal($('#dcTraceMetric').value,'energy');
  $('#dcTraceCsv').onclick();$('#scanCSV').onclick();
  assert.deepEqual(downloads[0],downloads[1]);
  $('#dcTraceDuration').value='2';$('#dcTraceDuration').onchange();
  assert.equal($('#dcTraceTime').textContent,'0.4 s');
  $('#dcTraceDevice').value='3';$('#dcTraceDevice').onchange();
  assert.equal($('#dcTraceMetric').value,'current');
  assert.doesNotMatch($('#dcTraceMetric').innerHTML,/energy/);
  const current=$('#dcTraceValue').textContent;
  c.parts[0].value=3;solve(c);graph.update(c,1);
  assert.equal($('#dcTraceDevice').value,3);
  assert.notEqual($('#dcTraceValue').textContent,current);
  graph.update(preset(4));
  assert.equal($('#dcTime').hidden,true)
});
