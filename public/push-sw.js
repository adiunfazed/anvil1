/* Training reminders: shown when ANVIL's server sends an (empty) push on a training day.
   Imported into the app's service worker. The day's workout name comes from a small file the
   app keeps in the cache, so the push itself carries no data. */
self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let title = 'Training day';
      let body = 'Your session is ready. Tap to start.';
      try {
        const cache = await caches.open('anvil-meta');
        const res = await cache.match('/__anvil/reminder.json');
        if (res) {
          const plan = await res.json();
          const name = Array.isArray(plan.week) ? plan.week[(new Date().getDay() + 6) % 7] : null;
          if (typeof name === 'string' && name) {
            title = `${name} today`;
            body = 'Time to train. Tap to start your warm-up.';
          }
        }
      } catch (e) {}
      await self.registration.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', tag: 'anvil-reminder', data: { url: '/' } });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c);
      return open ? open.focus() : self.clients.openWindow('/');
    }),
  );
});
