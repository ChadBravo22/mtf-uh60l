// Funciona sin señal: guarda la app en el dispositivo. La lectura de fotos sí necesita internet.
// Al publicar cambios, suba el número de VERSION para que los dispositivos tomen la nueva versión.
const VERSION = 'mtf-v29';
const FILES = ['./', 'index.html', 'config.js', 'web-bridge.js', 'data.js', 'core.js', 'overlay.js', 'pdf-lib.min.js',
  'formato.pdf', 'vista/pdf.min.js', 'vista/pdf.worker.min.js', 'vista/LiberationSans-Regular.ttf', 'vista/LiberationSans-Bold.ttf', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'bienvenida.js', 'vuelos.js', 'bienvenida/blackhawk-3d.min.js', 'bienvenida/blackhawk.bin', 'bienvenida/blackhawk-color.webp', 'bienvenida/blackhawk-orm.webp', 'bienvenida/blackhawk.png', 'bienvenida/fondo-rio.jpg', 'bienvenida/fondo-cola.jpg', 'bienvenida/fondo-curva.jpg', 'bienvenida/fondo-tarde.jpg', 'bienvenida/fondo-selva.jpg', 'bienvenida/escudo-bamav2.webp', 'bienvenida/escudo-canto.webp', 'fuentes/b612-400.woff2', 'fuentes/b612-700.woff2'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; // el proxy de fotos va directo a la red
  // Red primero; si no hay señal, usa la copia guardada. 'no-cache' pregunta siempre al servidor:
  // GitHub Pages deja que el navegador reutilice archivos 10 minutos, y tras publicar se veía la versión anterior.
  e.respondWith(fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return r; })
    .catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
});
