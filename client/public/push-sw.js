// Doplněk service workeru: systémová oznámení. Po klepnutí otevře konkrétní záznam.
const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
// Safari odebere povolení aplikaci, která přijaté oznámení neukáže, proto se tam ukáže vždy.
const mustShow = /Safari/.test(self.navigator.userAgent) && !/Chrom(e|ium)|Android/.test(self.navigator.userAgent);

self.addEventListener('push', (event) => {
  if (!event.data) return;
  const n = event.data.json();
  event.waitUntil(
    windows().then((open) => {
      // Otevřená aplikace upozorní sama krátkou zprávou.
      if (!mustShow && open.some((w) => w.visibilityState === 'visible')) return;
      return self.registration.showNotification(n.title, { body: n.body, tag: n.tag, renotify: true, icon: '/icon-192.png', silent: n.silent, data: { link: n.link } });
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/';
  event.waitUntil(
    windows().then(async (all) => {
      const open = all[0];
      if (!open) return self.clients.openWindow(link);
      await open.focus();
      open.postMessage({ open: link });
    }),
  );
});
