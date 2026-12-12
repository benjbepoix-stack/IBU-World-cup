// Service worker du Petit Globe : notifications push, et copie de secours des fichiers pour ouvrir l'app hors connexion.
// Les messages sont envoyés par le robot (scripts/push/robot.mjs) via Firebase Cloud Messaging,
// en « données » : c'est ce fichier qui affiche la notification (obligatoire sur iPhone).
//
// Hors connexion : pour la page, le réseau passe TOUJOURS en premier (les mises à jour arrivent comme avant) ; la copie
// gardée ne sert que si le réseau ne répond pas (pas de connexion, ou plus de 6 s d'attente en montagne).
// Les fichiers versionnés (?v=…), le SDK Firebase et les photos sont servis depuis la copie gardée (voir plus bas).
// Les données de la ligue ne passent pas par ici : l'app garde elle-même sa dernière copie (js/core/store.js).

const CACHE = 'lpg-app-v1';
const SDK = /^https:\/\/www\.gstatic\.com\/firebasejs\//;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('lpg-app-') && k !== CACHE) await caches.delete(k);
  // Anciennes copies de season.json gardées une par minute par les versions précédentes de ce fichier
  const c = await caches.open(CACHE);
  for (const r of await c.keys()) if (/\/season\.json\?/.test(r.url)) await c.delete(r);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !SDK.test(req.url)) return;            // Firebase (base, connexion), photos externes : réseau seul
  if (same && url.pathname.endsWith('/version.json')) return;
  // Fichiers dont l'adresse change à chaque version (?v=…) et SDK Firebase (version dans l'adresse) : leur contenu
  // ne change jamais, la copie gardée sert directement, sans attendre le réseau (lancement bien plus rapide).
  if (SDK.test(req.url) || (same && url.searchParams.has('v') && /\.(js|css)$/.test(url.pathname))) { e.respondWith(cacheFirst(req)); return; }
  // Photos de l'app : copie gardée tout de suite, mise à jour en arrière-plan pour la prochaine ouverture
  if (same && url.pathname.includes('/assets/photos/')) { e.respondWith(staleWhileRevalidate(req, e)); return; }
  e.respondWith(networkFirst(req, same && req.mode === 'navigate'));
});

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  let res;
  try { res = await fetch(req); }
  catch (err) { const old = await cache.match(req, { ignoreSearch: true }); if (old) return old; throw err; }   // hors connexion : version précédente
  if (res && res.ok && (res.type === 'basic' || res.type === 'cors')) {
    await cache.put(req, res.clone()).catch(() => {});
    pruneOld(cache, req.url).catch(() => {});
  }
  return res;
}
// Une seule version gardée par fichier : les copies des versions précédentes sont effacées
async function pruneOld(cache, url) {
  const u = new URL(url);
  if (!u.searchParams.has('v')) return;
  for (const k of await cache.keys()) {
    const o = new URL(k.url);
    if (o.origin === u.origin && o.pathname === u.pathname && o.search !== u.search) await cache.delete(k);
  }
}

async function staleWhileRevalidate(req, e) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => {
    if (res && res.ok && res.type === 'basic') return cache.put(req, res.clone()).then(() => res, () => res);
    return res;
  });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  return net;
}

async function networkFirst(req, isPage) {
  const cache = await caches.open(CACHE);
  // season.json est demandé avec ?t=<minute> : une seule copie gardée (sinon une par minute s'accumule)
  const key = isPage ? 'lpg-page' : /\/data\/ibu\/season\.json$/.test(new URL(req.url).pathname) ? req.url.split('?')[0] : req;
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
