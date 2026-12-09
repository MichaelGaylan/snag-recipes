// Snag phone app: works offline with the last copy it saw, and picks up updates when online.
const CACHE = 'snag-2026.12.09-2';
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
  // no-cache: always ask the server whether a file changed, so an update shows on the next open instead of up to 10 minutes later.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
// Reply alerts (RCP-026): the support desk pushes "Reply to SUP-0012" when Snag support answers a ticket.
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification('Snag support replied', { body: d.no ? `Tap to see the reply to ${d.no}.` : 'Tap to see the reply.', tag: d.no || 'snag-reply', icon: 'img/icon192.png', badge: 'img/icon192.png', data: d }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const no = (e.notification.data && e.notification.data.no) || '';
  const url = new URL('./' + (no ? '#ticket=' + encodeURIComponent(no) : '#tickets'), self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.startsWith(self.registration.scope));
    if (w) return w.navigate(url).then(c => (c || w).focus()).catch(() => w.focus());
    return clients.openWindow(url);
  }));
});
