// Shows the soft "someone is here" notification, and opens the room when it's tapped.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (err) {}
  e.waitUntil(self.registration.showNotification(`${d.name || 'Your person'} is here`, {
    body: 'Touch the screen together',
    icon: 'icon-192.png?v=2', tag: 'reach', vibrate: [12, 80, 12], data: { room: d.room || '' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./?from=reach&room=' + encodeURIComponent(e.notification.data.room), self.registration.scope).href;
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!open.length) return self.clients.openWindow(url);
    const c = open[0];
    try { await c.focus(); } catch (err) {}
    try { await c.navigate(url); } catch (err) { c.postMessage({ go: url }); }
  })());
});
