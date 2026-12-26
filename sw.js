const CACHE_NAME = 'jigo-pos-offline-v2';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

const OPTIONAL_EXTERNAL_ASSETS = [
  'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // تخزين الملفات الأساسية إجبارياً
      await cache.addAll(CORE_ASSETS);
      // محاولة تخزين مكتبة الباركود في الكاش عند التثبيت دون إفشال التثبيت إذا انقطعت الشبكة
      await Promise.allSettled(
        OPTIONAL_EXTERNAL_ASSETS.map(async (url) => {
          try {
            const req = new Request(url, { mode: 'cors' });
            const res = await fetch(req);
            if (res && res.ok) {
              await cache.put(url, res);
            }
          } catch (_) {
            // تجاهل إذا تعذر الجلب أثناء التثبيت
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // استراتيجية Offline-First لتصفح الصفحات
  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cachedPage) => {
        if (cachedPage) {
          fetch(event.request)
            .then((networkRes) => {
              if (networkRes && networkRes.status === 200) {
                caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', networkRes.clone()));
              }
            })
            .catch(() => {});
          return cachedPage;
        }
        return fetch(event.request).catch(() => caches.match('./index.html'));
      })
    );
    return;
  }

  // استراتيجية Cache-First لباقي الملفات والمكتبات لضمان العمل السريع دون إنترنت
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
