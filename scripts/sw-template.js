// 같은 주소의 다른 앱과 캐시 저장소를 같이 쓰므로 내 접두어 캐시만 지운다. 네트워크 우선.
// 작성 내용은 IndexedDB에만 있고 여기에는 화면 파일만 저장한다.
// 빌드할 때 vite.config.ts가 캐시 버전과 화면 파일 목록을 채워 dist/sw.js로 내보낸다.
const CACHE_PREFIX = 'research-room-v';
const CACHE = `${CACHE_PREFIX}__VERSION__`;
const CORE = ['./', './index.html', './manifest.webmanifest', './ys-install.js', './ys-qr.js', './qr.svg', './icons/icon-192.png', ...__ASSETS__];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
// 새 버전이 켜지면 이전 버전의 화면 파일 캐시를 지운다.
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return res; })
    // 정적 파일이라 Vary(Origin 등) 차이는 무시한다. 모듈 스크립트 요청에도 미리 저장한 파일을 쓴다.
    .catch(() => caches.match(req, { ignoreVary: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))));
});
