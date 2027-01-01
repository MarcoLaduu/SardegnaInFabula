const CACHE = 'fabula-b3e66962dc', FILES = ["./","./icona.svg","./manifest.webmanifest","./assets/index-CmjTKtPH.js","./assets/alegreya-sans-latin-400-normal-CjhwPMrY.woff2","./assets/alegreya-sans-latin-500-normal-CI8wLRgG.woff2","./assets/alegreya-sans-latin-700-normal-CLfiacEI.woff2","./assets/almendra-latin-700-normal-DadPt8-H.woff2","./assets/index-Biaq3GVQ.css"];
addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('fabula-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(registration.scope)) return;
  const saved = () => caches.open(CACHE).then((c) => c.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true }));
  // La pagina arriva dalla rete, così gli aggiornamenti si vedono subito; dopo 3 secondi si usa la copia.
  if (r.mode === 'navigate') e.respondWith(fetch(r, { signal: AbortSignal.timeout(3000) }).catch(async () => (await saved()) || fetch(r)));
  else e.respondWith(saved().then((x) => x || fetch(r)));
});
