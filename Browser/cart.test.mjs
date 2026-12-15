import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Scene,Vector3} from 'three';
import {cartGeometry,make} from './catalog.js';
import {start} from './dynamics.js';
import {layout} from './model.js';
import {View} from './view.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const designs=[[.16,.105,.078],[.42,.105,.078],[.48,.0525,.039],[.08,.315,.234],[.48,.315,.234]];

test('Resized cart decks clear the tyres and the four tyre contacts follow both axles',()=>{
  for(const [length,width,height] of designs){
    const p={...make('Cart',1),length,width,height,scale:1.8};
    const {radius,tread,axleX,axleZ,bottom,deck}=cartGeometry(p);
    assert.ok(bottom>2*radius&&axleX>radius&&axleX+radius<length/2);
    const {mobile:[cart]}=start(layout([p]),{gravity:9.81,friction:.2,bounce:.1});
    close(cart.shapes[0].halfExtents.y*2,deck*p.scale);
    const contacts=[];
    cart.shapes.forEach((shape,i)=>{
      if(!shape.radiusTop||Math.abs(shape.radiusTop-radius*p.scale)>1e-6)return;
      const {x,y,z}=cart.shapeOffsets[i];
      close(Math.abs(x),axleX*p.scale);close(Math.abs(z),axleZ*p.scale);
      close(y+cart.position.y,radius*p.scale);
      close(shape.height,tread*p.scale);
      contacts.push(Math.sign(x)+','+Math.sign(z))
    });
    assert.equal(new Set(contacts).size,4)
  }
});

test('Cart labels retain their printed proportions and rotating wheel meshes stay circular',t=>{
  const documentBefore=globalThis.document;
  const ctx={beginPath(){},roundRect(){},fill(){},fillText(){}};
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(documentBefore)globalThis.document=documentBefore;else delete globalThis.document});
  const view=Object.assign(Object.create(View.prototype),{
    scene:new Scene(),models:new Map(),renderer:{shadowMap:{}},draw(){},home(){},frame(){}
  });
  t.after(()=>view.sync([],null));
  const p=make('Cart',1);
  for(const [length,width,height] of designs){
    Object.assign(p,{length,width,height});
    view.sync([p],null);
    const model=view.models.get(p.id),{radius,axleX,axleZ}=cartGeometry(p);
    model.updateMatrixWorld(true);
    const labels=[];
    model.traverseVisible(m=>{
      if(m.material?.map&&!m.userData.contact)labels.push(m)
    });
    assert.equal(labels.length,2);
    for(const mesh of labels){
      const size=new Box3().setFromObject(mesh,true).getSize(new Vector3());
      close(size.x/size.y,3.1);
      assert.ok(size.x<=length&&size.y<=height)
    }
    assert.equal(model.userData.wheels.length,4);
    for(const wheel of model.userData.wheels){
      wheel.rotation.z=Math.PI/4;
      const bounds=new Box3().setFromObject(wheel,true);
      const pos=wheel.getWorldPosition(new Vector3()),size=bounds.getSize(new Vector3());
      close(Math.abs(pos.x),axleX);close(Math.abs(pos.z),axleZ);
      close(Math.max(bounds.max.z,-bounds.min.z),width/2);
      close(size.x,2*radius);close(size.y,2*radius);close(bounds.min.y,0)
    }
  }
});
