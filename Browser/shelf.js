// Use a single scrollport and preserve the position of each workspace.
// Rebuilding the inspector or adding an object shouldn't reset the palette.
const positions=new Map();
export function setupShelf(key,title,count,tools,footer,showList,showAll){
  const root=document.querySelector('#tools');
  const previous=root.dataset.shelf;
  if(previous)positions.set(previous,root.scrollTop);
  root.dataset.shelf=key;
  root.classList.toggle('run',key==='tracking');
  root.setAttribute('aria-label',title);
  const next='<div class="toolhead"><button type="button" id="list" class="small" title="Select a placed item">'+
    count+'</button></div>'+tools+footer;
  // Keep focus, scroll and any touch momentum during an inspector update.
  if(root.dataset.structure!==key||root._shelfHTML!==next){
    root.innerHTML=next;root._shelfHTML=next;root.dataset.structure=key;
    root.scrollTop=positions.get(key)||0;
  }
  root.querySelector('#list').onclick=showList;
  const more=root.querySelector('#browse');if(more)more.onclick=showAll;
  return root;
}
