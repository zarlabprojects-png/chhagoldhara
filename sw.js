
const VERSION = 'bd00a5e1e';
const CACHE = 'chagoldhara-' + VERSION;
const SHELL = [
  './', './index.html', './config.js', './manifest.webmanifest',
  './assets/app.24cb0a9158.css', './assets/boot.bc0a0353f1.js', './assets/devmode.2a2c8bff3c.js', './assets/late.4efc255970.js', './assets/main.626ede8a3a.js', './assets/splash.651d30bf5b.js',
  './icons/apple-touch-icon.png', './icons/creator.jpg', './icons/footer-bg.jpg', './icons/hero-bird.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/icon.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).then(() => c.add('./audio/welcome.mp3').catch(() => { }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('chagoldhara-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  
  if (url.origin !== self.location.origin) {
    if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
      event.respondWith(
        caches.open(CACHE).then(cache =>
          cache.match(req).then(hit => {
            const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; });
            return hit || net;
          })
        ).catch(() => fetch(req))
      );
    }
    return;
  }

  
  if (url.pathname.startsWith('/api/')) return;

  
  if (req.headers.has('range')) {
    
    if (/\/audio\//.test(url.pathname)) event.respondWith(audioRange(req));
    return;
  }

  
  const key = req.mode === 'navigate' ? './index.html' : req;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.status === 200) cache.put(key, res.clone()).catch(() => { }); return res; }).catch(() => null);
    if (hit) { event.waitUntil(net); return hit; }
    return (await net) || (await cache.match('./index.html')) || Response.error();
  })());
});



self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { try { d = { body: event.data.text() }; } catch (_) { } }
  const title = d.title || 'ছাগলধরা গ্রাম';
  event.waitUntil(self.registration.showNotification(title, {
    body: d.body || 'নতুন আপডেট এসেছে — দেখতে ট্যাপ করুন',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: d.tag || 'chh-update',
    renotify: true,
    lang: 'bn',
    vibrate: [120, 60, 120],
    timestamp: d.t || Date.now(),
    data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === new URL(target).origin) {
        try { await c.focus(); if ('navigate' in c) await c.navigate(target); return; } catch (e) { }
      }
    }
    await self.clients.openWindow(target);
  })());
});


self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    try {
      const k = await (await fetch('/api/push/key', { cache: 'no-store' })).json();
      if (!k || !k.key) return;
      const pad = '='.repeat((4 - k.key.length % 4) % 4);
      const raw = atob((k.key + pad).replace(/-/g, '+').replace(/_/g, '/'));
      const key = Uint8Array.from(raw, ch => ch.charCodeAt(0));
      const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: sub.toJSON() }) });
    } catch (e) { }
  })());
});


async function audioRange(req) {
  try {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req.url, { ignoreSearch: true });
    if (hit) {
      const blob = await hit.blob(), size = blob.size;
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
      let a = m && m[1] ? parseInt(m[1], 10) : 0;
      let b = m && m[2] ? parseInt(m[2], 10) : size - 1;
      if (m && !m[1] && m[2]) { a = Math.max(0, size - parseInt(m[2], 10)); b = size - 1; }
      b = Math.min(b, size - 1);
      if (a > b) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
      return new Response(blob.slice(a, b + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + a + '-' + b + '/' + size, 'Content-Length': String(b - a + 1) } });
    }
  } catch (e) { }
  
  try { caches.open(CACHE).then(c => c.add('./audio/welcome.mp3')).catch(() => { }); } catch (e) { }
  return fetch(req);
}
