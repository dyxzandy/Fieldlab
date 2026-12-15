// The downloadable single-file lab keeps working on file:// without fetching
// a web manifest, registering a worker or offering a browser installation.
export function installPlatform(ua, touchPoints) {
  if (/iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints>1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Safari/i.test(ua) && !/Chrom|Edg|Firefox/i.test(ua)) return 'mac';
  return 'desktop'
}

export function enableInstall({$,icon,dialog,notify}) {
  if (!document.querySelector('link[rel="manifest"]') || location.protocol==='file:') return;
  const menu=$('#appInstall'),zip=$('#unity');
  const standalone=window.matchMedia('(display-mode: standalone)');
  let installed=standalone.matches||navigator.standalone===true;
  const platform=installPlatform(navigator.userAgent,navigator.maxTouchPoints);
  const browserGuide={
    ios:'In Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>. Turn on <b>Open as Web App</b> if shown, then tap <b>Add</b>.',
    mac:'In Safari on macOS Sonoma or later, choose <b>File</b>, then <b>Add to Dock</b>. You can also use the install icon in Chrome or Edge.',
    android:'In Chrome, open the <b>⋮</b> menu and choose <b>Add to Home screen</b> or <b>Install app</b>. Confirm the installation.',
    desktop:'Open this page in Chrome or Edge. Select the install icon in the address bar, or look for <b>Install Fieldlab</b> or <b>Install page as app</b> in the browser menu.'
  };
  let offer=null, offline='pending', busy=false, retry=0;
  const online=()=>{
    zip.hidden=!navigator.onLine;
    if(offline==='failed'&&navigator.onLine)checkWorker()
  };
  function update(){
    menu.innerHTML=icon(installed?'CheckCircle2':'Download')+(installed?'App & offline use':'Install Fieldlab');
    const status=$('#installState');
    if(!status)return;
    $('#dialogtitle').textContent=installed?'Fieldlab app':'Install Fieldlab';
    const ready=offline==='ready';
    status.dataset.state=offline;
    status.textContent=ready?'Ready offline':offline==='pending'?'Preparing offline access…':'Offline access unavailable';
    $('#installHint').innerHTML=installed?'Open Fieldlab from your device’s app launcher.':
      offer?'Install the virtual lab to open it in its own window.':browserGuide[platform];
    $('#installNote').textContent=ready?'The lab and all built-in experiments are saved on this device. Export your designs before clearing site data.':
      offline==='failed'?'Use a regular browser window with an internet connection and allow site storage. You can still use the online lab.':
      'Keep this page open while the browser saves the lab for offline use.';
    $('#installConfirm').hidden=installed||!offer;
    $('#installConfirm').disabled=busy;
    $('#installRetry').hidden=offline!=='failed';
  }
  function open(){
    dialog('Install Fieldlab',
      '<div class="installBrand">'+icon('brand')+'<div><strong>Fieldlab</strong><span>Virtual physics lab</span></div></div>'+
      '<p id="installHint"></p><div class="offlinePanel"><b id="installState" role="status"></b><p id="installNote"></p></div>'+
      '<button class="primary" id="installConfirm" hidden>'+icon('Download')+'Install Fieldlab</button>'+
      '<button class="soft" id="installRetry" hidden>Try offline setup again</button>',
      'installDialog');
    $('#installRetry').onclick=checkWorker;
    $('#installConfirm').onclick=async()=>{
      const prompt=offer;
      if(!prompt||busy)return;
      busy=true;
      update();
      try {
        await prompt.prompt();
        const choice=await prompt.userChoice;
        if(choice.outcome==='accepted'&&!installed)notify('Installation requested.')
      } catch {notify('Use the install option in your browser menu.')}
      finally {if(offer===prompt)offer=null;busy=false;update()}
    };
    update()
  }
  async function checkWorker(){
    const attempt=++retry;
    offline='pending';update();
    // Give an interrupted first visit a retry button. A delayed successful
    // activation can still change the status without forcing a page reload.
    const timer=setTimeout(()=>{if(attempt===retry){offline='failed';update()}},18000);
    try {
      if(!window.isSecureContext||!navigator.serviceWorker||!window.caches)throw Error('Unsupported');
      await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
      const registration=await navigator.serviceWorker.ready;
      const scope=new URL('./',location.href).href;
      if(registration.scope!==scope)throw Error('Unexpected worker scope');
      const prefix='fieldlab-shell:'+encodeURIComponent(scope)+':';
      const cacheNames=(await caches.keys()).filter(k=>k.startsWith(prefix));
      const shell=new URL('index.html',scope);
      let cached=false;
      for(const cacheName of cacheNames)if(await caches.match(shell,{cacheName})){cached=true;break}
      if(attempt===retry)offline=cached?'ready':'failed'
    }catch{if(attempt===retry)offline='failed'}
    finally{clearTimeout(timer);update()}
  }
  menu.hidden=false;menu.onclick=open;
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();offer=event;update()});
  window.addEventListener('appinstalled',()=>{installed=true;offer=null;update()});
  standalone.addEventListener?.('change',e=>{installed=e.matches||!!navigator.standalone;update()});
  window.addEventListener('online',online);
  window.addEventListener('offline',online);
  window.addEventListener('pageshow',e=>{if(e.persisted)checkWorker()});
  online();checkWorker();
  if(new URLSearchParams(location.search).get('install')==='1'&&!installed)open()
}
