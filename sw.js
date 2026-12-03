// 리뷰 글공방 서비스 워커: 앱 화면만 캐시 (데이터·AI 요청은 항상 네트워크)
const CACHE = 'blog-studio-v1';
const SHELL = ['./', 'index.html', 'style.css?v=1', 'config.js?v=1', 'app.js?v=1', 'manifest.json', 'icon.svg', 'icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 화면 파일: 네트워크 먼저, 안 되면 캐시 (오프라인에서도 열리게)
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then((m) => m || caches.match('index.html'))));
});
