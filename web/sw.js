// Service worker de Norte Student: solo notificaciones (Web Push).
// No guarda nada en caché ni intercepta peticiones: la app siempre pide los datos al
// servidor, así que nunca enseña datos viejos. Lo registra src/client.tsx.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

// El servidor manda {title, body, tag, url} cifrado (src/lib/notifications.ts).
self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Norte Student', {
      body: data.body || '',
      tag: data.tag,
      lang: 'es',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: data.url || '/' },
    }),
  );
});

// Al tocar la notificación: a la app si ya está abierta; si no, se abre.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find(client => new URL(client.url).origin === self.location.origin);
      if (open) return open.focus();
      return self.clients.openWindow(url);
    })(),
  );
});

// Si el navegador renueva la suscripción (Firefox), se guarda la nueva en lugar de la vieja.
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil(
    (async () => {
      const old = event.oldSubscription;
      const subscription = event.newSubscription || (old && old.options ? await self.registration.pushManager.subscribe(old.options) : null);
      if (!subscription) return;
      await fetch('/api/workspace', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'push_subscribe', subscription: subscription.toJSON(), replaces: old ? old.endpoint : undefined }),
      });
    })(),
  );
});
