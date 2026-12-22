// Doplněk service workeru: systémová oznámení. Po klepnutí otevře konkrétní záznam.
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const n = event.data.json();
  event.waitUntil(self.registration.showNotification(n.title, { body: n.body, tag: n.id, icon: '/icon-192.png', silent: n.silent, data: { link: n.link } }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows[0];
      if (!open) return self.clients.openWindow(link);
      await open.focus();
      open.postMessage({ open: link });
    }),
  );
});
