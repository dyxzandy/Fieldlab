import {clearBalances} from './balance-load.js';
import {clearWater} from './water.js';
import {previewFields} from './spatial-fields.js';
import {make,arrange,attach} from './catalog.js';
import {start,advance} from './dynamics.js';
export {make,moving,link,stretch,attach,normalize,center,orientation,WORLD_LIMIT} from './catalog.js';

const worlds=new WeakMap();

export function layout(parts,edited=0){
  worlds.delete(parts);
  clearWater(parts);
  clearBalances(parts);
  arrange(parts,edited);
  previewFields(parts);
  return parts;
}

export function tick(parts,dt,settings){
  let sim=worlds.get(parts);
  if(!sim){sim=start(parts,settings);worlds.set(parts,sim);}
  return advance(sim,dt);
}

export function preset(index) {
  const p = [];
  const add = (kind,x,z,props={}) => p.push({...make(kind,p.length+1,x,z),...props});
  switch (index) {
    case 0:
      add('Cart',-.595,-.025);
      add('Ramp',-.425,-.025);
      add('Mat',.12,-.025);
      add('Block',.505,-.025);
      add('Mass',.215,.225);
      break;
    case 1:
      for (const z of [-.16,.16]) add('Block',-.52,z,{speed:1.35});
      for (const z of [-.16,.16]) add('Mat',-.16,z,{length:.86,mu:z<0 ? .14 : .56});
      break;
    case 2:
      add('Cart',-.48,0,{speed:1});
      add('Cart',.18,0,{speed:-.4});
      break;
    case 3:
      for (const z of [-.16,.16]) add('Cart',-.55,z,{force:.8});
      add('Mass',-.55,.16);
      break;
    case 5:
      for(let i=0;i<12;i++)add('Domino',-.54+.096*i,0,i?{}:{tilt:-14,spinZ:-165});
      break;
    case 6:
      for(const [x,bounce] of [[-.34,.25],[0,.55],[.34,.9]])add('Ball',x,0,{bounce,lift:.52});
      break;
    case 7:
      add('Block',.20,0);
      add('Ice',.015,0,{length:1.22,mu:0});
      add('Anchor',-.65,0);
      p.push({...attach(layout(p),'Spring',4,1,3),length:.55,damping:.35});
      break;
    case 8:
      add('Ball',.35,0,{lift:.36});
      add('Anchor',0,0,{lift:.56});
      p.push(attach(layout(p),'Rod',3,1,2));
      break;
    case 9:
      add('Beam',0,0,{free:true,lift:.239});
      add('Post',0,0);
      add('Ball',.205,0,{mass:.6,lift:.54});
      add('Block',-.18,0,{mass:.1,free:true,lift:.279});
      p.push(attach(layout(p),'Hinge',5,1,2));
      break;
    case 10:
      add('Crate',-.45,0);
      add('Conveyor',-.05,0,{length:1.1,mu:.6});
      add('Gate',.25,0);
      break;
    case 11:
      add('Wheel',-.585,-.16);add('Ball',-.585,.16);
      for(const z of [-.16,.16])add('Ramp',-.395,z,{length:.62,mu:.55});
      for(const z of [-.16,.16])add('Gate',.04,z);
      break;
    case 12:
      add('Ball',-.62,0);add('Ramp',-.45,0,{angle:22});add('Gate',-.08,0);
      for(let i=0;i<8;i++)add('Domino',.02+.085*i,0);
      break;
    case 13:
      add('Ball',-.15,0,{mass:.1,lift:.55,bounce:.15});
      add('Ball',.15,0,{mass:.5,lift:.55,bounce:.15});
      add('Platform',0,0,{length:.6});
      break;
    case 14:
      add('Ball',-.32,-.13,{lift:.55,speed:2,bounce:.1});
      add('Ball',-.32,.13,{lift:.55,bounce:.1});
      add('Gate',.28,-.13,{height:.5});
      break;
    case 15:
      add('Cart',-.49,0);
      add('Ramp',-.23,0,{length:.78});
      add('Gate',.35,0);
      break;
    case 16:
      add('Beam',0,0,{free:true,lift:.239});
      add('Post',0,0);
      add('Block',-.18,0,{mass:.2,free:true,lift:.279});
      add('Block',.09,0,{mass:.4,free:true,lift:.279});
      p.push(attach(layout(p),'Hinge',5,1,2));
      break;
    case 17:
      add('Cart',-.45,0,{force:.8});
      add('Gate',-.25,0);add('Gate',.35,0);
      break;
    case 18:
      add('Puck',-.43,-.024,{speed:1,bounce:.9});
      add('Puck',.05,.028,{bounce:.9});
      break;
  }
  return layout(p);
}
