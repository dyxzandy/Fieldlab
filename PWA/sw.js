// Fieldlab's executable code and experiment assets live inside index.html.
// A deployment either installs this entire set or leaves the active worker alone.
const scope = self.registration.scope;
const prefix = 'fieldlab-shell:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + 'b57c361e1fc9406075eb';
const local = path => new URL(path, scope).href;
const index = local('./index.html');
const root = local('./');
const manifest = local('./manifest.webmanifest');
const assets = new Set([
  manifest,
  local('./icon-192.png'),
  local('./icon-512.png'),
  local('./apple-touch-icon.png'),
  local('./maskable-512.png')
]);

async function precache(url) {
  // Static hosts can redirect index.html to the directory. Fetch the
  // canonical directory directly and store it under one stable index key.
  const response = await fetch(url === index ? root : url, {
    cache: 'reload', redirect: 'error', mode: 'same-origin'
  });
  if (response.status !== 200 || response.redirected) throw new Error('Unavailable asset: ' + url);
  // A login page or hosting error may return 200 at every path. Never
  // persist those responses. Validate content even on generic static hosts.
  const copy = response.clone();
  if (url === index) {
    if (!/^text\/html\b/i.test(response.headers.get('content-type') || '') ||
        !(await copy.text()).includes('<meta name="application-name" content="Fieldlab">')) {
      throw new Error('Unexpected Fieldlab document');
    }
  } else if (url === manifest) {
    const data = await copy.json();
    if (!(data?.name || data?.short_name)) throw new Error('Invalid manifest');
  } else {
    const png = new Uint8Array(await copy.arrayBuffer());
    if (![137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => png[i] === byte)) {
      throw new Error('Invalid icon: ' + url);
    }
  }
  return [url, response];
}

async function install() {
  const entries = await Promise.all([index, ...assets].map(precache));
  const cache = await caches.open(cacheName);
  for (const [url, response] of entries) await cache.put(url, response);
  // Running trials keep their in-memory document. Never navigate open tabs.
  await self.skipWaiting();
}

self.addEventListener('install', event => event.waitUntil(install()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
                         .map(name => caches.delete(name)));
  await self.clients.claim();
})()));

async function cached(url) {
  try { return await caches.match(url, { cacheName }); }
  catch { return undefined; } // Cache storage may be disabled or evicted.
}

async function navigate(request) {
  // Query values are not part of the offline document. Store only the
  // validated shell from installation, never session-specific network pages.
  let response;
  try { response = await fetch(request); }
  catch (error) {
    const fallback = await cached(index);
    if (!fallback) throw error;
    return fallback;
  }
  if (response.status >= 500) return (await cached(index)) || response;
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  url.hash = '';
  if (request.mode === 'navigate') {
    url.search = '';
    if (url.href === root || url.href === index) event.respondWith(navigate(request));
  } else if (assets.has(url.href)) {
    event.respondWith(cached(url.href).then(hit => hit || fetch(request)));
  }
});
