// Offline shell only: route requests, positions and map tiles are never cached here.
const SCOPE = self.registration.scope;
const PREFIX = `gameam:${SCOPE}:`;
const CACHE = PREFIX + '4.0';
const HOME = new URL('index.html', SCOPE).href;
const FILES = [
    'index.html', 'manifest.json?v=4.0', 'styles.css?v=4.0',
    'icon.svg', 'icon-192.png', 'icon-512.png',
    'app.js?v=4.0', 'navigation.js?v=4.0', 'city.js?v=4.0', 'speech.js?v=4.0',
    'voice-fa.js?v=4.0', 'amir-fa.js?v=4.0', 'greetings-fa.js?v=4.0',
    'vendor/leaflet/leaflet.css', 'vendor/leaflet/leaflet.js',
    'vendor/leaflet/images/marker-icon.png', 'vendor/leaflet/images/marker-icon-2x.png',
    'vendor/leaflet/images/marker-shadow.png', 'vendor/leaflet/images/layers.png',
    'vendor/leaflet/images/layers-2x.png', 'vendor/vector.min.js',
    'vendor/css/all.min.css', 'vendor/webfonts/fa-solid-900.woff2', 'vendor/webfonts/Vazirmatn.woff2'
].map(path => new URL(path, SCOPE).href);

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await cache.addAll(FILES.map(url => new Request(url, {cache:'reload'})));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        await self.clients.claim();
        for (const key of await caches.keys()) {
            if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
            // A GitHub Pages origin may also host unrelated applications.
            if (key.startsWith('location-game-')) {
                const legacy = await caches.open(key);
                if (await legacy.match(HOME) || await legacy.match(SCOPE)) await caches.delete(key);
            }
        }
    })());
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET' || !req.url.startsWith(SCOPE) || req.cache === 'no-store') return;
    const path = req.url.split('?')[0];
    if (req.mode === 'navigate' && (path === SCOPE || path === HOME)) {
        // Prefer fresh HTML so a previous installation cannot hide a new release.
        event.respondWith((async () => {
            try {
                const response = await fetch(req, {cache:'no-cache'});
                if (response.ok || response.status < 500) return response;
            } catch { /* No connection. */ }
            return (await caches.match(HOME, {cacheName:CACHE})) || Response.error();
        })());
    } else if (FILES.includes(req.url) && req.url !== HOME) {
        event.respondWith(caches.match(req, {cacheName:CACHE}).then(hit => hit || fetch(req)));
    }
});
