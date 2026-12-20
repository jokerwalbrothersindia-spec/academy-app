// Offline support + daily fee-reminder alert.
const CACHE = 'academy-v6';
const DATA = 'academy-data'; // small schedule the app saves: how many reminders are due on each day
const FILES = ['./', './index.html', './pay.html', './qrcode.js', './firebase-config.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== DATA).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Firebase & fonts go straight to the internet
  // Always try the newest version first (no stale copies); use the saved copy only when offline
  const net = e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request.url, { cache: 'no-cache' });
  e.respondWith(net.then(r => { if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});

// ---- Daily alert (Android, installed app): runs about once a day in the background ----
const pad = n => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

async function checkReminders() {
  const c = await caches.open(DATA);
  const r = await c.match('./__due.json');
  if (!r) return;
  let d; try { d = await r.json(); } catch (e) { return; }
  const t = todayISO();
  if (d.last === t) return;                      // already alerted today
  const n = (d.days || {})[t] || 0;
  if (n > 0) {
    await self.registration.showNotification(d.title || 'Academy', {
      body: `${n} fee reminder${n > 1 ? 's' : ''} to send today. Tap to start.`,
      icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'fee-reminders', data: { url: './#reminders' }
    });
    d.last = t;
    await c.put('./__due.json', new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json' } }));
  }
}
self.addEventListener('periodicsync', e => { if (e.tag === 'fee-reminders') e.waitUntil(checkReminders()); });

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './#reminders', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const w of list) { if (w.url.startsWith(self.registration.scope)) { w.navigate(url).catch(() => {}); return w.focus(); } }
    return self.clients.openWindow(url);
  }));
});
