// The inspector edits effective centimetres. The scene and design files use
// unscaled metres so that Pose > Scale remains a reversible, uniform change.
import {sizeFields,setSizeCm} from './catalog.js';

const rounded=n=>Number(n.toFixed(4));
export function cornerOption(keep=false){
  return '<label class="cornerOption"><input type="checkbox" id="keepProportions"'+(keep?' checked':'')+'>Keep proportions on corner drag</label>'
}
export function sizePanel(p,resetButton,keep){
  const fields=sizeFields(p).map(({key,label})=>`
    <div class="field">
      <div class="row"><label for="size-${key}">${label}</label>
        <div class="quantity"><input type="number" aria-label="Exact ${label}" data-dimension="${key}" step="any" inputmode="decimal">cm</div>
      </div>
      <input type="range" id="size-${key}" step="any" aria-label="${label}">
    </div>`).join('');
  return cornerOption(keep)+'<div id="shapeSize" class="fields">'+fields+'</div>'+
    '<div class="row sizeFooter"><span class="sizeHint"></span>'+resetButton+'</div>'
}

export function bindSize(root,p,{begin,apply,end}){
  const fields=new Map();
  for(const num of root.querySelectorAll('input[data-dimension]')){
    const key=num.dataset.dimension;
    const range=root.querySelector('#size-'+key);
    fields.set(key,{num,range});
    let dirty=false;
    function update(next){
      if(!Number.isFinite(next))return;
      if(!dirty)begin();
      dirty=true;
      setSizeCm(p,key,next);
      apply();refresh()
    }
    function finish(){
      if(dirty)end();
      dirty=false;
      refresh()
    }
    range.oninput=()=>update(rounded(range.valueAsNumber));
    range.onchange=finish;
    num.onfocus=()=>num.select();
    num.onkeydown=e=>{if(e.key==='Enter')num.blur()};
    num.onchange=()=>{update(num.valueAsNumber);finish()};
    num.onblur=refresh
  }
  function refresh(){
    for(const {key,min,max,value} of sizeFields(p)){
      const {num,range}=fields.get(key);
      range.min=num.min=rounded(min);
      range.max=num.max=rounded(max);
      range.value=num.value=rounded(value);
      range.setAttribute('aria-valuetext',num.value+' cm');
      range.style.setProperty('--value',Math.max(0,Math.min(100,100*(value-min)/(max-min)))+'%')
    }
    root.querySelector('.sizeHint').textContent=p.kind==='Ramp'?'Angle '+Number(p.angle.toFixed(2))+'°':
      ['HotBeaker','CoolBeaker','GraduatedBeaker','RippleTank'].includes(p.kind)?'Empty mass stays fixed. Liquid volume scales with size.':
      p.mass?'Mass stays fixed.':'Dimensions in cm'
  }
  refresh();
  return refresh
}
