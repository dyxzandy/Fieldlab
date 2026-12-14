# Optional browser source

A prebuilt copy is included at ../Fieldlab.html. Open it in a modern browser. Fieldlab uses WebGL 2 when available and falls back to Canvas 2D. All its assets are embedded.

To modify it, use Node 22 or later in this directory. Run `npm ci`, `npm test`, then `npm run build`. The browser experiment model and renderer are independent of Unity. The build creates both ../Fieldlab.html and the ../PWA directory. The install option is available when the PWA is served from HTTPS or localhost. Keep all files in PWA together and publish an updated sw.js whenever you change the lab. The browser keeps named designs on this device and origin.
