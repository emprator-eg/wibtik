/* Web Tech Admin - service worker v2 (2026-12-18). */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
var ADMIN_URL = 'https://admin.amrgta.tech/';
self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || 'ويب تك';
  var body = d.body || '';
  e.waitUntil(self.registration.showNotification(title, {
    body: body,
    icon: './assets/admin-192.png',
    badge: './assets/webtik-mark-32.png',
    dir: 'rtl',
    lang: 'ar',
    tag: d.orderId ? ('order-' + d.orderId) : 'wibtik-admin',
    renotify: true,
    data: { url: ADMIN_URL }
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  e.waitUntil(clients.openWindow(ADMIN_URL).then(function(){
    if (self.registration.scope.indexOf('admin.amrgta.tech') < 0) {
      return self.registration.unregister();
    }
  }).catch(function(){}));
});
