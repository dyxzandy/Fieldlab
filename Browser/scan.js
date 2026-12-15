import {chart} from './field-sweep.js';

const show=(v,unit)=>Number.isFinite(v)?String(+v.toPrecision(5))+' '+unit:'—';
export const axisControl=(id,label,choices,icon)=>'<label>'+label+'<span><select id="'+id+'">'+
  choices.map(([k,name])=>'<option value="'+k+'">'+name+'</option>').join('')+'</select>'+icon('ChevronDown')+'</span></label>';

// Additional experiment graphs use the same field map cursor and axis rules.
export function scanDialog({dialog,icon,download},heading,inputs,filename){
  dialog(heading,inputs+
    '<p id="scanError" role="alert" hidden></p>'+
    '<div id="fieldScanValues"><div><span id="scanX"></span><strong id="scanXVal"></strong></div>'+
    '<div><span id="scanY"></span><strong id="fieldScanOutput"></strong></div></div>'+
    '<div class="sweepPlot"><div id="fieldScanGraph" role="img"></div><span class="sweepAxis"></span></div>'+
    '<div class="fieldScanCursor"><input type="range" id="scanPoint" min="0" step="1"><button id="scanStart" class="soft"></button></div>'+
    '<div class="fieldScanActions"><p id="scanNote"></p><button class="primary" id="scanCSV">'+icon('FileDown')+'Export CSV</button></div>',
    'sweepDialog fieldSweep');
  const $=q=>document.querySelector('.fieldSweep '+q),slider=$('#scanPoint'),start=$('#scanStart');
  return ({points,label,unit,xlabel,xunit,note='',index=0,initial=index,onInspect,rows,error,reset='Original'})=>{
    $('#scanError').hidden=!error;$('#scanError').textContent=error||'';
    for(const sel of ['#fieldScanValues','.sweepPlot','.fieldScanCursor','.fieldScanActions'])$(sel).hidden=!!error;
    if(error)return;
    const axis={min:points[0].value,max:points.at(-1).value,label:xlabel,scale:1,unit:xunit};
    $('#scanX').textContent=xlabel;$('#scanY').textContent=label;
    $('#scanNote').textContent=note;
    $('.sweepAxis').textContent=xlabel+(xunit?' ('+xunit+')':'');
    slider.max=points.length-1;slider.setAttribute('aria-label','Inspect '+xlabel);
    function inspect(i){
      const p=points[i],x=show(p.value,xunit),y=show(p.reading,unit);
      $('#scanXVal').textContent=x;$('#fieldScanOutput').textContent=y;
      slider.value=i;slider.style.setProperty('--value',100*i/(points.length-1)+'%');
      slider.setAttribute('aria-valuetext',x+', '+label+' '+y);
      start.disabled=i===index;mark(p);onInspect?.(i)
    }
    const mark=chart($('#fieldScanGraph'),{axis,points},'reading',inspect,label+' '+unit);
    slider.oninput=()=>inspect(+slider.value);
    start.textContent=reset;start.onclick=()=>inspect(index);
    $('#scanCSV').onclick=()=>download(rows(),filename);
    inspect(initial)
  }
}
