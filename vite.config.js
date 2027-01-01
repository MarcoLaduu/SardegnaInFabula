import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Scrive sw.js con l'elenco dei file prodotti: il telefono li conserva e il sito si apre senza internet.
const offline = () => ({
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['./', './icona.svg', './manifest.webmanifest', ...Object.keys(bundle).filter((f) => f.startsWith('assets/')).map((f) => './' + f)];
    const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 10);
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const CACHE = 'fabula-${version}', FILES = ${JSON.stringify(files)};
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
` });
  },
});

// La build finisce in docs/, così GitHub Pages la pubblica dal ramo main.
export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
  build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
