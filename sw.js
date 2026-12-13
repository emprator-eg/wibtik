/* Web Tech service worker — keeps the app shell loading on a flaky connection.
   The site's data still comes from the Apps Script backend: only same-origin GETs are cached. */
var CACHE = 'wibtik-shell-v3';
var SHELL = [
  './',
  './index.html',
  './admin.html',
  './manifest.json',
  './assets/webtik-logo.png',
  './assets/webtik-mark-32.png',
  './assets/webtik-mark-180.png',
  './assets/pwa-192.png',
  './assets/pwa-512.png'
];

self.addEventListener('install', function(e){
  e.waitUntil(
    caches.open(CACHE).then(function(c){
      return Promise.all(SHELL.map(function(u){
        return c.add(u).catch(function(){});
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(e){
  e.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){ return k === CACHE ? null : caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  // Pages: network first, cached copy when the connection is down.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function(r){
        var cp = r.clone();
        caches.open(CACHE).then(function(c){ c.put('./index.html', cp); });
        return r;
      }).catch(function(){
        return caches.match('./index.html').then(function(hit){ return hit || caches.match('./'); });
      })
    );
    return;
  }

  // Code (html/js/css/json): serve from cache but refresh it in the background,
  // so a new deploy reaches the next visit instead of sticking. Images: cache first.
  var isCode = /\.(html|js|css|json)$/i.test(url.pathname) || url.pathname.slice(-1) === '/';
  if (isCode) {
    e.respondWith(
      caches.match(req).then(function(hit){
        var net = fetch(req).then(function(r){
          if (r && r.ok && r.type === 'basic') {
            var cp = r.clone();
            caches.open(CACHE).then(function(c){ c.put(req, cp); });
          }
          return r;
        }).catch(function(){ return hit; });
        return hit || net;
      })
    );
    return;
  }

  // Other files: cache first, then network.
  e.respondWith(
    caches.match(req).then(function(hit){
      if (hit) return hit;
      return fetch(req).then(function(r){
        if (r && r.ok && r.type === 'basic') {
          var cp = r.clone();
          caches.open(CACHE).then(function(c){ c.put(req, cp); });
        }
        return r;
      }).catch(function(){ return hit; });
    })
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
