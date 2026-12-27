const CACHE = 'boletas-cache-v2';
const LIBS = [
  'lib/tesseract.min.js',
  'lib/zxing.js',
  'lib/worker.min.js',
  'lib/tesseract-core-simd-lstm.wasm.js',
  'lib/spa.json',
  'lib/zxing.json'
];
const APP = ['./', 'index.html', 'app.js', 'lector.js', 'imagen.js', 'motor.js', 'nativo.js', 'manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([...APP, ...LIBS]).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const esLib = url.pathname.includes('/lib/');
  if (esLib) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return res; // no guardar errores
    })));
  } else {
    e.respondWith(fetch(e.request).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return res; // no guardar errores
    }).catch(() => caches.match(e.request)));
  }
});
