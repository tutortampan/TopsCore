// ─── AUTO-INVALIDATION: Bump BUILD_DATE any time you deploy changes ───────────
// Format: YYYYMMDD_vNNN  — This single change forces ALL student devices to
// automatically download the new Service Worker and clear the old cache.
// Students NEVER need to manually clear their browser cache.
const BUILD_DATE = '20261222_v370';
const CACHE_NAME = `topscore-cache-${BUILD_DATE}`;
const AVATAR_CACHE_NAME = 'topscore-avatar-photos-v1';
const ASSETS_TO_CACHE = [
  './',
  './cec.html',
  './top.html',
  './cec-gate.html',
  './top-gate.html',
  './cec-desk.html',
  './top-desk.html',
  './gate.html',
  './index.html',
  './lobby.html',
  './test.html',
  './result.html',
  './offline.html',
  './desk.html',
  './manifest.json',
  './manifest-tutor.json',
  './manifest-room.json',
  './manifest-cec-lobby.json',
  './manifest-top-lobby.json',
  './manifest-cec-desk.json',
  './manifest-top-desk.json',
  './icons/cec-logo.svg',
  './icons/top-logo.jpg',
  './icons/top-logo-white.png',
  './icons/cec-student-icon-192.png',
  './icons/cec-student-icon-512.png',
  './icons/cec-student-apple-touch-icon.png',
  './icons/cec-tutor-icon-192.png',
  './icons/cec-tutor-icon-512.png',
  './icons/cec-tutor-apple-touch-icon.png',
  './icons/top-student-icon-192.png',
  './icons/top-student-icon-512.png',
  './icons/top-student-apple-touch-icon.png',
  './icons/top-tutor-icon-192.png',
  './icons/top-tutor-icon-512.png',
  './icons/top-tutor-apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon.svg',
  './icons/tutor-icon-192.png',
  './icons/tutor-icon-512.png',
  './icons/tutor-apple-touch-icon.png',
  './icons/tutor-icon.svg',
  './css/style.min.css?v=20261222_v370',
  './css/dashboard.min.css?v=20261222_v370',
  './css/auth.min.css?v=20261222_v370',
  './css/test.min.css?v=20261222_v370',
  './css/result.min.css?v=20261222_v370',
  './css/tutor.min.css?v=20261222_v370',
  './css/dialogue.min.css?v=20261222_v370',
  './css/components/avatars.min.css?v=20261222_v370',
  './js/app.js?v=20261106_v160',
  './js/api.js?v=20261127_v689',
  './js/api.js',
  './js/auth.js?v=20261125_v680',
  './js/dashboard.js?v=20261222_v370',
  './js/tutor.js?v=20261222_v370',
  './js/test.js?v=20261222_v370',
  './js/result.js?v=20261222_v370',
  './js/session.js?v=20261106_v160',
  './js/sheets-sync.js',
  './js/supabase.js?v=20261106_v160',
  './js/supabase.js',
  './js/svg-icons.js?v=20261114_v487',
  './js/indonesia-regions.js?v=20261117_v547',
  './js/grading.js?v=20261222_v370',
  './js/grading.js',
  './js/vendor/supabase.js',
  './js/wake-lock.js?v=20261106_v160',
  './js/pwa.js?v=20261222_v370'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      // Resilient Pre-caching: Do not fail-stop if a single non-essential asset or slow network occurs
      const promises = ASSETS_TO_CACHE.map(async asset => {
        try {
          const res = await fetch(asset, { cache: 'no-cache' });
          if (res && res.status === 200) {
            await cache.put(asset, res);
          }
        } catch (err) {
          console.warn('[SW] Non-fatal precache failure for:', asset, err);
        }
      });
      await Promise.allSettled(promises);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      );
    }).then(() => {
      return self.clients.claim().catch(() => {});
    })
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING' || (event.data && event.data.type === 'SKIP_WAITING')) {
    self.skipWaiting();
  }
  if (event.data === 'PURGE_CACHE' || (event.data && event.data.type === 'PURGE_CACHE')) {
    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))).then(() => {
      if (event.ports && event.ports[0]) event.ports[0].postMessage({ done: true });
    });
  }
});

self.addEventListener('fetch', event => {
  // Only cache GET requests
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith('http://') && !event.request.url.startsWith('https://')) {
    return; // Bypass chrome-extension:// and other non-HTTP schemes
  }
  // Skip caching API/Supabase calls
  if (event.request.url.includes('supabase.co')) return;

  const url = new URL(event.request.url);
  // Cache-First for Google Drive student/tutor portrait photos (no-cors <img> requests only to avoid opaque-on-cors error)
  if (url.hostname === 'lh3.googleusercontent.com' && event.request.mode === 'no-cors') {
    event.respondWith(
      caches.open(AVATAR_CACHE_NAME).then(cache =>
        cache.match(event.request).then(cached => {
          if (cached) return cached;
          return fetch(event.request).then(response => {
            if (response && (response.status === 200 || response.type === 'opaque')) {
              cache.put(event.request, response.clone());
            }
            return response;
          }).catch(() => cached);
        })
      )
    );
    return;
  }
  // Bypass other third-party origins (Google Fonts, CDNs) so browser loads them natively via <link> without Service Worker connect-src CSP restrictions
  if (url.origin !== self.location.origin) return;

  // Bypass Service Worker cache on local dev servers (Five Server / Live Server) so edits reflect immediately
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return;

  // Bypass Service Worker for Admin console to ensure zero-stale admin ops;
  // Tutor Desk uses Network-First below so it stays fresh online & works offline.
  if (url.pathname.includes('admin') || url.pathname.includes('/admin/') || url.pathname.includes('room.html')) return;

  const isManifest = url.pathname.endsWith('.json') && url.pathname.includes('manifest');
  if (isManifest) {
    // Network-First for Web App Manifests so icon/name/start_url updates propagate immediately
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then(response => {
          if (response && response.status === 200 && response.type === 'basic') {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseToCache));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  const isDoc = event.request.destination === 'document' || url.pathname.endsWith('.html');
  const isScript = event.request.destination === 'script' || url.pathname.endsWith('.js');
  const isStyle = event.request.destination === 'style' || url.pathname.endsWith('.css');
  const isCodeOrDoc = isDoc || isScript || isStyle;

  if (isScript || isStyle) {
    // Stale-While-Revalidate for versioned JS & CSS assets: instant 0ms cache hit + background update
    event.respondWith(
      caches.match(event.request).then(cached => {
        const networkFetch = fetch(event.request).then(response => {
          if (response && response.status === 200 && response.type === 'basic' && event.request.url.startsWith('http')) {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseToCache));
          }
          return response;
        }).catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  if (isDoc) {
    // Network-First with Fast Timeout (1500ms) for HTML documents
    event.respondWith(
      new Promise(resolve => {
        let timedOut = false;
        const timer = setTimeout(async () => {
          timedOut = true;
          const cached = await caches.match(event.request);
          if (cached) return resolve(cached);
          const offlineResp = await caches.match('./offline.html');
          if (offlineResp) return resolve(offlineResp);
          resolve(new Response('', { status: 408, statusText: 'Network Timeout' }));
        }, 1500);

        fetch(event.request, { cache: 'no-cache' })
          .then(response => {
            if (!timedOut) {
              clearTimeout(timer);
              if (response && response.status === 200 && response.type === 'basic' && event.request.url.startsWith('http')) {
                const responseToCache = response.clone();
                caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseToCache));
              }
              resolve(response);
            }
          })
          .catch(async () => {
            if (!timedOut) {
              clearTimeout(timer);
              const cached = await caches.match(event.request);
              if (cached) return resolve(cached);
              const offlineResp = await caches.match('./offline.html');
              if (offlineResp) return resolve(offlineResp);
              resolve(new Response('', { status: 408, statusText: 'Network Failed or Offline' }));
            }
          });
      })
    );
    return;
  }

  // Cache-first for other static assets (images, fonts, static css)
  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request).then(response => {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }
        const responseToCache = response.clone();
        caches.open(CACHE_NAME).then(cache => {
          cache.put(event.request, responseToCache);
        });
        return response;
      });
    }).catch(() => {
      return new Response('', { status: 404, statusText: 'Not Found' });
    })
  );
});
