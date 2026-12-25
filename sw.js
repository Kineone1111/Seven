// Shows soft notifications, and safely keeps the details of anyone who accepts an invite
// until the app is next opened.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('ft', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('joins'); r.result.createObjectStore('blocked'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (store, mode, fn) => {
  const d = await db();
  return new Promise((ok, no) => { const q = fn(d.transaction(store, mode).objectStore(store)); q.onsuccess = () => ok(q.result); q.onerror = e => { e.preventDefault(); no(q.error); }; });
};
const show = (title, body, room, extra) => self.registration.showNotification(title, {
  body, icon: 'icon-192.png?v=2', tag: 'seven-' + room, vibrate: [12, 80, 12], data: { room }, ...extra
});

async function arrived(d) {
  const room = d.room || '';
  if (d.join) {
    // An invite works once: the first person to accept it gets the place
    try { await run('joins', 'readwrite', s => s.add({ ...d.join, name: d.name, room }, d.join.code)); }
    catch (err) { return show('An old invite was opened', 'It had already been used, so nobody was added.', ''); }
    for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ joined: true });
    return show(`${d.name || 'Someone'} said yes`, 'They’re one of your seven. Tap to touch the screen together.', room);
  }
  let blocked = false;
  try { blocked = await run('blocked', 'readonly', s => s.get(room)); } catch (err) {}
  if (blocked) {   // someone you removed: phones insist something is shown, so it appears silently and goes
    await show('Seven', '', room, { silent: true, vibrate: undefined });
    for (const n of await self.registration.getNotifications({ tag: 'seven-' + room })) n.close();
    return;
  }
  return show(`${d.name || 'Your person'} is here`, 'Touch the screen together', room);
}
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (err) {}
  e.waitUntil(arrived(d));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const room = e.notification.data.room;
  const url = new URL(room ? './?from=reach&room=' + encodeURIComponent(room) : './', self.registration.scope).href;
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!open.length) return self.clients.openWindow(url);
    const c = open[0];
    try { await c.focus(); } catch (err) {}
    try { await c.navigate(url); } catch (err) { c.postMessage({ go: url }); }
  })());
});
