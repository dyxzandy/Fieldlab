import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
const origin = 'https://example.test';
const installFiles = ['index.html','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png','maskable-512.png'];
const shell = '<meta name="application-name" content="Fieldlab">';
const html = (text,status=200)=>new Response(text,{status,headers:{'Content-Type':'text/html; charset=utf-8'}});
const offline = ()=>{ throw new TypeError('Offline'); };

// Exercise the real worker handlers with isolated CacheStorage and network
// boundaries. Each VM represents a separate release or registration.
function worker(path='/Fieldlab/', version='one', stores=new Map()) {
  const scope=origin+path, handlers={}, calls=[];
  const api={
    stores, calls, scope, claimed:false, ready:false,
    serve(url) {
      if(url===scope)return html(shell+version);
      if(url===scope+'manifest.webmanifest')return Response.json({name:'Fieldlab'});
      if(url.endsWith('.png'))return new Response(Uint8Array.of(137,80,78,71,13,10,26,10));
      throw new Error('Unexpected request '+url);
    },
    event(type) {
      let lifetime;
      handlers[type]({waitUntil(promise){lifetime=promise}});
      assert.ok(lifetime);
      return lifetime;
    },
    request(path,mode='navigate',method='GET',headers={}) {
      let result;
      const request={url:new URL(path,scope).href,method,mode,headers:new Headers(headers)};
      handlers.fetch({request,respondWith(response){result=response}});
      return result;
    }
  };
  const caches={
    async open(name) {
      if(!stores.has(name))stores.set(name,new Map());
      return {async put(url,response){stores.get(name).set(url,response)}};
    },
    async match(url,{cacheName}) { return stores.get(cacheName)?.get(url)?.clone() },
    async keys(){return [...stores.keys()]},
    async delete(name){return stores.delete(name)}
  };
  const self={
    registration:{scope}, location:new URL('sw.js',scope),
    addEventListener(type,fn){handlers[type]=fn},
    async skipWaiting(){api.ready=true},
    clients:{async claim(){api.claimed=true}}
  };
  async function fetch(request,options) {
    const url=typeof request==='string'?request:request.url;
    calls.push({url,options});
    return api.serve(url);
  }
  runInNewContext(source.replace('__FIELDLAB_VERSION__',version),{self,URL,caches,fetch});
  return api;
}

for(const scope of ['/','/Fieldlab/']){
  test('Precache and offline navigation at '+scope,async()=>{
    const sw=worker(scope);
    await sw.event('install');
    assert.ok(sw.ready);
    const expected=installFiles.map(file=>sw.scope+file);
    assert.deepEqual(sw.calls.map(r=>r.url),[sw.scope,...expected.slice(1)]);
    assert.ok(sw.calls.every(r=>r.options.cache==='reload'&&r.options.redirect==='error'));
    assert.deepEqual([...sw.stores.values().next().value.keys()].sort(),expected.sort());
    await sw.event('activate');
    assert.ok(sw.claimed);
    sw.serve=offline;
    for(const path of ['./','./?start=1','index.html','index.html?lab=3#mechanics']){
      assert.equal(await (await sw.request(path)).text(),shell+'one');
    }
    const count=sw.calls.length;
    for(const path of installFiles.slice(1))assert.equal((await sw.request(path,'cors')).status,200);
    assert.equal(sw.calls.length,count);
  });
}

test('Only exact local app routes are intercepted',()=>{
  const sw=worker();
  for (const args of [
    ['https://other.test/Fieldlab/'], ['https://other.test/Fieldlab/icon-192.png','cors'],
    ['/'], ['/Fieldlab'], ['index.html/extra'], ['docs/'], ['sw.js','same-origin'],
    ['apple-touch-icon.png?v=other','no-cors'], ['preview.html'], ['icon-512.png','navigate'],
    ['index.html','cors'], ['?query','navigate','POST'], ['icon-192.png','cors','GET',{range:'bytes=0-2'}]
  ]) assert.equal(sw.request(...args),undefined,args.join(' '));
  assert.equal(sw.calls.length,0);
});

test('Navigations prefer the network, preserve auth and 4xx responses, and never persist query pages',async()=>{
  const sw=worker();
  await sw.event('install');
  for(const status of [200,401,403,404]){
    sw.serve=url=>html('Online page '+url,status);
    const response=await sw.request('./?active=1');
    assert.equal(response.status,status);
    assert.equal(await response.text(),'Online page '+sw.scope+'?active=1');
  }
  sw.serve=()=>html('Unavailable',503);
  assert.equal(await (await sw.request('./')).text(),shell+'one');
  sw.serve=offline;
  assert.equal(await (await sw.request('./?active=1')).text(),shell+'one');
  assert.equal(sw.stores.values().next().value.size,6);
});

test('Login pages and incomplete deployments cannot replace the active release',async()=>{
  const live=worker();
  await live.event('install');
  await live.event('activate');
  for(const invalid of ['/','icon-192.png','manifest.webmanifest']){
    const next=worker('/Fieldlab/','two',live.stores);
    const serve=next.serve;
    next.serve=url=>url.endsWith(invalid)?html('Sign in'):serve(url);
    await assert.rejects(next.event('install'));
    assert.equal(next.ready,false);
    assert.equal(live.stores.size,1);
  }
  live.serve=offline;
  assert.equal(await (await live.request('./')).text(),shell+'one');
});

test('Activation retires only this scope’s older versions without reloading pages',async()=>{
  const stores=new Map([['unrelated-cache',new Map()]]);
  const root=worker('/','one',stores);
  const old=worker('/Fieldlab/','one',stores);
  const next=worker('/Fieldlab/','two',stores);
  for(const sw of [root,old,next])await sw.event('install');
  assert.equal(stores.size,4);
  await next.event('activate');
  assert.equal(stores.size,3);
  assert.ok(stores.has('unrelated-cache'));
  next.serve=root.serve=offline;
  assert.equal(await (await next.request('./')).text(),shell+'two');
  assert.equal(await (await root.request('./')).text(),shell+'one');
});

test('Cache eviction leaves normal network loading and real failures intact',async()=>{
  const sw=worker();
  await sw.event('install');
  sw.stores.clear();
  sw.serve=()=>html('Unavailable',503);
  assert.equal((await sw.request('./')).status,503);
  sw.serve=()=>new Response('fresh icon');
  assert.equal(await (await sw.request('icon-512.png','no-cors')).text(),'fresh icon');
  sw.serve=offline;
  await assert.rejects(sw.request('index.html'),/Offline/);
});
