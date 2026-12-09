const CACHE_NAME = 'an-gi-cung-duoc-pwa-v1';

// Danh sách tài nguyên cốt lõi cần lưu sẵn để mở app mượt mà cả khi Offline
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.svg',
  './icon-512.svg'
];

// Danh sách các CDN giao diện & thư viện cần cache động khi tải lần đầu
const CACHEABLE_HOSTS = [
  'cdn.tailwindcss.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdn.jsdelivr.net',
  'unpkg.com'
];

// 1. Cài đặt Service Worker & Pre-cache các file cục bộ
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS);
    })
  );
  self.skipWaiting();
});

// 2. Dọn dẹp các phiên bản cache cũ khi cập nhật ứng dụng
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// 3. Chiến lược xử lý mạng (Fetch Handler)
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Không cache các yêu cầu đồng bộ thời gian thực của Firebase / Google APIs
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('identitytoolkit.googleapis.com') ||
    url.hostname.includes('securetoken.googleapis.com') ||
    url.hostname.includes('firebaseio.com')
  ) {
    return;
  }

  // Điều hướng trang (Navigation requests): Network-First, fallback về index.html trong cache
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          const cloned = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', cloned));
          return networkResponse;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Tài nguyên cùng nguồn (Same-Origin) hoặc thư viện CDN đã khai báo: Stale-While-Revalidate / Cache-First
  const isSameOrigin = url.origin === self.location.origin;
  const isCacheableCdn = CACHEABLE_HOSTS.some((host) => url.hostname.includes(host));

  if (isSameOrigin || isCacheableCdn) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
              const cloned = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);

        return cachedResponse || fetchPromise;
      })
    );
  }
});