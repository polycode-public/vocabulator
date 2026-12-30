// The way back puts this at /sw.js when the restored release has no service worker of its own. Without it, a device that
// met a later release would show that one for good. It deletes the stored app and ends itself. The lesson files stay.
addEventListener('message', event => { if (event.data === 'change') skipWaiting(); });
addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('vocabulator-app-')) await caches.delete(name);
  await registration.unregister();
})()));
