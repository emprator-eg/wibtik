/* Web Tech Admin — service worker with no caching at all.
   No fetch handler, no caches: admin.html always comes from the network so a
   deploy can never be trapped behind a stale cached page. */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

/* ---- web push: the admin gets the same alerts as the site ---- */
self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || 'ويب تك';
  var body = d.body || '';
  var url = d.url || 'https://admin.amrgta.tech/';
  e.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: './assets/admin-192.png',
    badge: './assets/webtik-mark-32.png',
    dir: 'rtl',
    lang: 'ar',
    tag: d.orderId ? ('order-' + d.orderId) : 'wibtik-admin',
    renotify: true,
    data: { url: url }
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || 'https://admin.amrgta.tech/';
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
