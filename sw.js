/* Web Tech service worker — push notifications only.
   There is deliberately NO fetch handler and NO cache: the page always comes from
   the network, so a new deploy can never be trapped behind an old cached shell.
   Push still works, because that only needs the registration and the push events. */
self.addEventListener('install', function(){ self.skipWaiting(); });

/* الصفحة بتتجاب من الشبكة في كل فتحة، بتخطّي كاش المتصفح (max-age) —
   عشان أي تحديث يبان على طول، ومفيش أي حاجة بتتخزن فمفيش قشرة قديمة تعلق. */
self.addEventListener('fetch', function(e){
  if (e.request.mode !== 'navigate') return;
  e.respondWith(
    fetch(e.request, { cache: 'reload' }).catch(function(){ return fetch(e.request); })
  );
});

self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

/* ---- web push: shown even when the site is closed ---- */
self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || 'ويب تك';
  var body = d.body || '';
  var url = d.url || './#orders';
  e.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: './assets/pwa-192.png',
    badge: './assets/webtik-mark-32.png',
    dir: 'rtl',
    lang: 'ar',
    tag: d.orderId ? ('order-' + d.orderId) : 'wibtik',
    renotify: true,
    data: { url: url }
  }));
});

self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || './#orders';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(self.registration.scope) === 0) {
        try { list[i].navigate(target); } catch (err) {}
        return list[i].focus();
      }
    }
    return clients.openWindow(target);
  }));
});
