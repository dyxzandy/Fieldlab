import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runInNewContext} from 'node:vm';
import {installPlatform} from './install.js';
import {buildPwa} from './pwa-build.cjs';

test('Install hints cover touch iPads, iPhones, Android, Macs and desktop Chrome',()=>{
  assert.equal(installPlatform('Mozilla (Macintosh) Safari',5),'ios');
  assert.equal(installPlatform('Mozilla (iPhone) CriOS',1),'ios');
  assert.equal(installPlatform('Mozilla Android Chrome',1),'android');
  assert.equal(installPlatform('Macintosh Safari',0),'mac');
  assert.equal(installPlatform('Macintosh Chrome Safari',0),'desktop')
});

test('The PWA build contains all advertised icons, relative launcher URLs and versioned worker',()=>{
  const dir=mkdtempSync(join(tmpdir(),'fieldlab-test-'));
  try{
    const read=name=>readFileSync(join(dir,name));
    buildPwa('<html><head></head><body>lab</body></html>',dir);
    const index=String(read('index.html'));
    assert.match(index,/<meta name="application-name" content="Fieldlab">/);
    assert.match(index,/rel="manifest" href=".\/manifest.webmanifest"/);
    const info=JSON.parse(read('manifest.webmanifest'));
    assert.equal(info.display,'standalone');
    for(const field of ['id','scope','start_url'])assert.equal(info[field],'./');
    for(const item of info.shortcuts)assert.ok(item.url.startsWith('./#'));
    for(const item of [...info.icons,{src:'apple-touch-icon.png',sizes:'180x180'}]){
      const file=read(item.src);
      assert.equal(file.toString('ascii',1,4),'PNG');
      assert.equal(file.readUInt32BE(16)+'x'+file.readUInt32BE(20),item.sizes)
    }
    const first=String(read('sw.js'));
    assert.doesNotMatch(first,/__FIELDLAB_VERSION__/);
    buildPwa('<html><head></head><body>second lab</body></html>',dir);
    assert.notEqual(String(read('sw.js')),first)
  }finally{rmSync(dir,{recursive:true,force:true})}
});

async function simulate({cached=true,hosted=true,installed=false}={}){
  const source=readFileSync(new URL('install.js',import.meta.url),'utf8');
  const scope='https://example.test/app/';
  const elements={},events={};
  const $=key=>elements[key]??={dataset:{}};
  let registered=0,opened=0;
  const api={
    URL,URLSearchParams,setTimeout,clearTimeout,
    document:{querySelector:()=>hosted},
    navigator:{userAgent:'Android',onLine:true,serviceWorker:{
      register:async()=>{registered++},ready:Promise.resolve({scope})}},
    location:new URL(scope+'?install=1'),
    window:{isSecureContext:true,caches:{},matchMedia:()=>({matches:installed}),addEventListener:(k,fn)=>events[k]=fn},
    caches:{async keys(){return ['fieldlab-shell:'+encodeURIComponent(scope)+':v1']},
      async match(url){return cached&&url.href===scope+'index.html'}}
  };
  runInNewContext(source.replaceAll('export function ','function '),api);
  api.enableInstall({$,icon:()=>'',notify:()=>{},dialog:()=>{opened++}});
  await new Promise(done=>setImmediate(done));
  return {$,events,registered,opened};
}

test('Ready means a real cached lab exists, and retry is available after a storage miss',async()=>{
  const ready=await simulate();
  assert.equal(ready.opened,1);
  assert.equal(ready.$('#installState').dataset.state,'ready');
  const missing=await simulate({cached:false});
  assert.equal(missing.$('#installState').dataset.state,'failed');
  assert.equal(missing.$('#installRetry').hidden,false);
  const download=await simulate({hosted:false});
  assert.equal(download.registered,0);
  assert.equal(download.opened,0)
});

test('The install prompt requires a click, is consumed once and stays hidden in standalone mode',async()=>{
  const {$,events}=await simulate();
  let prompted=0;
  events.beforeinstallprompt({preventDefault(){},prompt:async()=>{prompted++},userChoice:Promise.resolve({outcome:'dismissed'})});
  assert.equal(prompted,0);
  assert.equal($('#installConfirm').hidden,false);
  await $('#installConfirm').onclick();
  await $('#installConfirm').onclick();
  assert.equal(prompted,1);
  assert.equal($('#installConfirm').hidden,true);
  events.appinstalled();
  assert.match($('#appInstall').innerHTML,/offline use/);
  const app=await simulate({installed:true});
  assert.equal(app.opened,0)
});
