// Snag phone app: works offline with the last copy it saw, and picks up updates when online.
const CACHE = 'snag-2026.12.07-1';
const KEEP = [CACHE, 'snag-share'];
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !KEEP.includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  // Android Share › Snag posts the shared link or text here. Keep it, then open the app to snag it.
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      const f = await e.request.formData().catch(() => null);
      const get = (k) => (f && typeof f.get(k) === 'string' ? f.get(k) : '');
      const c = await caches.open('snag-share');
      await c.put('shared', new Response(JSON.stringify({ title: get('title'), text: get('text'), url: get('url') })));
      return Response.redirect(new URL('./?shared=1', location.href).href, 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
