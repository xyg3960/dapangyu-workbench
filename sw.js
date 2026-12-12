var CACHE_NAME = 'dapangyu-workbench-v16';
var ASSETS = [
  './',
  './index.html',
  './styles.css?v=16',
  './app.js?v=16',
  './api.js?v=16',
  './manifest.webmanifest',
  './icon-180.png?v=10',
  './icon-192.png?v=10',
  './icon-512.png?v=10'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('dapangyu-workbench-') === 0 && k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// 允许页面主动触发 skipWaiting（配合前端自动更新）
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  // 桥接 API 是跨域地址，不经过本 SW；页面静态资源才处理
  if (url.origin !== self.location.origin) return;

  // 页面 HTML 用「网络优先」，保证发布新版后立刻拿到新入口；离线时回退缓存
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html')) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put('./index.html', copy); });
        }
        return res;
      }).catch(function () { return caches.match('./index.html'); })
    );
    return;
  }

  // 带版本号的资源：cache-first 即可（版本号变了就是新 key，自动失效）
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return Response.error(); });
    })
  );
});
