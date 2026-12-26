/*
 * Damit das Spiel nach dem ersten Besuch auch ohne Netz startet.
 * Immer gilt: Netz zuerst, damit neue Fassungen sofort ankommen, sonst die zuletzt geladene.
 * Alle Pfade sind relativ, das Spiel darf also auch in einem Unterordner liegen.
 */
const CACHE = 'endanflug-1';
const PAGE = './';
const FILES = [PAGE, './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
/** So lange darf das Netz brauchen, bevor die gespeicherte Seite einspringt */
const PATIENCE = 4000;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Unter derselben Adresse können noch andere Seiten liegen, deren Speicher bleibt.
    const old = (await caches.keys()).filter((name) => name.startsWith('endanflug-') && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

/** Name im Speicher, oder null für alles, was nicht zum Spiel gehört */
function keyOf(request) {
  const url = new URL(request.url);
  const root = new URL(PAGE, self.location);
  if (request.method !== 'GET' || url.origin !== root.origin) return null;
  // ?seed=123 und Ähnliches wertet erst das Spiel aus, die Seite ist immer dieselbe.
  url.search = '';
  url.hash = '';
  if (url.href === root.href || url.href === `${root.href}index.html`) return root.href;
  return FILES.some((file) => new URL(file, self.location).href === url.href) ? url.href : null;
}

self.addEventListener('fetch', (event) => {
  const key = keyOf(event.request);
  if (!key) return;
  const fresh = (async () => {
    // „no-cache“ fragt immer beim Server nach, statt eine alte Kopie des Browsers zu nehmen.
    const response = await fetch(new Request(event.request, { cache: 'no-cache' }));
    if (response.ok) await (await caches.open(CACHE)).put(key, response.clone());
    return response;
  })();
  // Auch wenn das Netz zu langsam war, landet die neue Fassung noch im Speicher.
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(key);
    if (!saved) return fresh;
    const late = new Promise((resolve) => setTimeout(resolve, PATIENCE, saved));
    return Promise.race([fresh.then((response) => (response.status >= 500 ? saved : response), () => saved), late]);
  })());
});
