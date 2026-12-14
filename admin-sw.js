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
