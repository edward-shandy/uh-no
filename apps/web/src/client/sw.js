// Service worker: menyimpan seluruh game di perangkat, supaya bisa dibuka dan main lawan bot tanpa internet.
// Kedua nilai ini diisi saat build oleh offline-plugin.ts.
const CACHE = `uh-no-${'__VERSION__'}`;
const FILES = ['__FILES__'];
/** Isi file tidak pernah bergantung pada header, sedangkan `Vary: Origin` membuat JS dan CSS yang tersimpan dianggap tidak cocok. */
const MATCH = { ignoreVary: true };
/** Sinyal lemah lebih menyebalkan daripada tidak ada sinyal, jadi halaman yang tersimpan dipakai kalau server terlalu lama. */
const PAGE_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'no-cache' })))));
});

// Versi baru sengaja menunggu sampai semua tab lama ditutup, supaya halaman yang sedang dibuka tidak kehilangan filenya.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) => key.startsWith('uh-no-') && key !== CACHE).map((key) => caches.delete(key)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else event.respondWith(caches.open(CACHE).then((cache) => cache.match(request, MATCH)).then((saved) => saved ?? fetch(request)));
});

/** Dari server kalau bisa, supaya versi baru langsung terpakai. Semua alamat memakai halaman yang sama. */
async function page(request) {
  const fresh = fetch(request);
  const late = new Promise((_, reject) => setTimeout(() => reject(new Error('Terlalu lama')), PAGE_TIMEOUT_MS));
  try {
    const response = await Promise.race([fresh, late]);
    if (response.status < 500) return response;
  } catch {
    // Tidak ada internet atau terlalu lama: pakai yang tersimpan.
  }
  const cache = await caches.open(CACHE);
  return (await cache.match('/', MATCH)) ?? fresh;
}
