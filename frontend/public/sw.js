const APP_CACHE = 'campusnav-app-v2';
const DATA_CACHE = 'campusnav-offline-v1';
const FLOOR_PLAN_CACHE = 'campusnav-floorplans-v1';
const APP_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/campusnav-icon.svg',
  '/assets/maps/rvu_campus_map.jpg'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await Promise.all(APP_SHELL.map(async path => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`Could not cache offline resource: ${path}`);
      await cache.put(path, response);
    }));

    const index = await cache.match('/');
    const html = await index.text();
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map(match => match[1]);
    await Promise.all(assets.map(async path => {
      const response = await fetch(path);
      if (response.ok) await cache.put(path, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('campusnav-') && ![APP_CACHE, DATA_CACHE, FLOOR_PLAN_CACHE].includes(key))
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  const url = new URL(request.url);
  if (url.pathname.startsWith('/offline-maps/')) {
    event.respondWith(caches.open(FLOOR_PLAN_CACHE).then(async cache => {
      const cached = await cache.match(request);
      return cached || new Response('This floor plan is not available offline.', { status: 404 });
    }));
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    if (
      url.pathname === '/api/health' ||
      url.pathname === '/api/floors' ||
      url.pathname.startsWith('/api/admin/') ||
      url.pathname.startsWith('/api/auth/')
    ) {
      event.respondWith(fetch(request));
      return;
    }
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(DATA_CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await caches.match(request);
        if (cached) {
          const headers = new Headers(cached.headers);
          headers.set('X-CampusNav-Stale-Cache', 'true');
          return new Response(cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers
          });
        }
        throw error;
      }
    })());
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cached = await caches.match('/');
      if (cached) return cached;
      throw new Error('CampusNav is offline and its app shell is not cached.');
    }));
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(async response => {
      if (response.ok) {
        const cache = await caches.open(APP_CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    })));
  }
});
