/* Web Tech Admin — its own service worker, separate from the customer app's sw.js.
   Scope is the folder this file sits in, so it works on
   emprator-eg.github.io/wibtik/ and on webtik.pages.dev without hard-coded paths.
   Only same-origin GETs are touched; the backend on script.google.com is never cached. */

var CACHE = "wibtik-admin-v1";
var SHELL = ["./admin.html", "./admin-manifest.json",
  "./assets/admin-192.png", "./assets/admin-512.png", "./assets/webtik-mark-v6.png"];

self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: "reload" })).catch(function () {});
    }));
  }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) {
      if (k !== CACHE && k.indexOf("wibtik-admin") === 0) return caches.delete(k);
      return null;
    }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put("./admin.html", copy); }).catch(function () {});
      return res;
    }).catch(function () {
      return caches.match("./admin.html");
    }));
    return;
  }

  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) {
      fetch(req).then(function (res) {
        if (res && res.ok) caches.open(CACHE).then(function (c) { c.put(req, res.clone()); }).catch(function () {});
      }).catch(function () {});
      return hit;
    }
    return fetch(req);
  }));
});
