// Service worker du Petit Globe : notifications push, et copie de secours des fichiers pour ouvrir l'app hors connexion.
// Les messages sont envoyés par le robot (scripts/push/robot.mjs) via Firebase Cloud Messaging,
// en « données » : c'est ce fichier qui affiche la notification (obligatoire sur iPhone).
//
// Hors connexion : le réseau passe TOUJOURS en premier (les mises à jour arrivent comme avant) ; la copie gardée
// ne sert que si le réseau ne répond pas (pas de connexion, ou plus de 6 s d'attente en montagne).
// Les données de la ligue ne passent pas par ici : l'app garde elle-même sa dernière copie (js/core/store.js).

const CACHE = 'lpg-app-v1';
const SDK = /^https:\/\/www\.gstatic\.com\/firebasejs\//;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('lpg-app-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !SDK.test(req.url)) return;            // Firebase (base, connexion), photos externes : réseau seul
  if (same && url.pathname.endsWith('/version.json')) return;
  e.respondWith(networkFirst(req, same && req.mode === 'navigate'));
});

async function networkFirst(req, isPage) {
  const cache = await caches.open(CACHE);
  const key = isPage ? 'lpg-page' : req;
  const net = fetch(req).then(res => {
    // Page d'accueil gardée sous une seule clé (son adresse change avec ?v=)
    if (res && res.ok && (res.type === 'basic' || res.type === 'cors')) cache.put(key, res.clone()).catch(() => {});
    return res;
  });
  const fromCache = async () => (await cache.match(key)) || (isPage ? null : await cache.match(req, { ignoreSearch: true }));
  try {
    return await Promise.race([net, new Promise((_, ko) => setTimeout(() => ko(new Error('lent')), 6000))]);
  } catch (err) {
    const hit = await fromCache();
    if (hit) return hit;
    return net;   // pas de copie : on attend quand même le réseau
  }
}

self.addEventListener('push', e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch { p = { data: { body: e.data && e.data.text() } }; }
  const d = { ...(p.notification || {}), ...(p.data || {}) };
  const title = d.title || 'Le Petit Globe';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: 'assets/icon-192.png',
    badge: 'assets/icon-192.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url || '#/accueil' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '#/accueil', self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope)) {
        // App déjà ouverte : elle change d'écran elle-même (pas de rechargement)
        c.postMessage({ type: 'open', url: target });
        try { await c.focus(); } catch { /* iPhone : l'app passe déjà au premier plan */ }
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
