// Service worker du Petit Globe : uniquement pour les notifications push (aucune mise en cache).
// Les messages sont envoyés par le robot (scripts/push/robot.mjs) via Firebase Cloud Messaging,
// en « données » : c'est ce fichier qui affiche la notification (obligatoire sur iPhone).

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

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
