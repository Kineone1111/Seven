// Shows soft notifications, and safely keeps the details of anyone who accepts an invite
// until the app is next opened.
self.addEventListener('install', e => {
  self.skipWaiting();
  // Put a copy of the app on this phone from the very first visit
  e.waitUntil(caches.open('seven').then(async c => {
    const p = await fetch('/', { cache: 'no-store' });
    if (p.ok) await c.put('/', p);
    const f = await fetch('/jost.woff2');
    if (f.ok) await c.put('/jost.woff2', f);
  }).catch(() => {}));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// Open straight away from this phone's own copy, and fetch a fresh one behind the scenes.
// The page itself notices when the fresh copy is newer.
const keep = async (key, req) => {
  const r = await fetch(req);
  if (r.ok && !r.redirected) {
    const c = await caches.open('seven'); await c.put(key, r.clone());
    // Words from an older version aren't needed once newer ones are here
    if (key.startsWith('/lang/')) for (const old of await c.keys()) { const u = new URL(old.url); if (/^\/lang\/..\.js$/.test(u.pathname) && u.pathname + u.search !== key) await c.delete(old); }
  }
  return r;
};
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const page = e.request.mode === 'navigate' && u.pathname === '/';
  if (!page && !/^\/(jost\.woff2|icon-\d+\.png|favicon-\d+\.png|badge-\d+\.png|apple-touch-icon\.png|lang\/[a-z]{2}\.js)$/.test(u.pathname)) return;
  const key = page ? '/' : u.pathname + u.search;
  e.respondWith((async () => {
    const mine = await caches.match(key, { cacheName: 'seven' });
    const fresh = keep(key, page ? new Request('/', { cache: 'no-store' }) : e.request);
    if (!mine) return fresh;
    if (page) e.waitUntil(fresh.catch(() => {})); else fresh.catch(() => {});
    return mine;
  })());
});

const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('ft', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('joins'); r.result.createObjectStore('blocked'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (store, mode, fn) => {
  const d = await db();
  return new Promise((ok, no) => { const q = fn(d.transaction(store, mode).objectStore(store)); q.onsuccess = () => ok(q.result); q.onerror = e => { e.preventDefault(); no(q.error); }; });
};
// The words in the language this phone uses, left here by the page. None means English. The same as tr in index.html
let words = {};
const tr = (s, ...gaps) => { const k = typeof s === 'string' ? s : s.reduce((all, part, i) => all + '{' + (i - 1) + '}' + part); return (words[k] || k).replace(/\{(\d)\}/g, (all, i) => i in gaps ? gaps[i] : all); };
const learn = async () => { try { const r = await caches.match('/lang/now', { cacheName: 'seven' }); words = r ? await r.json() : {}; } catch (e) {} };
// Someone playing lots of people (see Open links in server.js) would get hundreds of these. Once seven people are waiting they
// become one that counts up quietly. With six places, nobody else ever reaches seven
const MANY = 7;
async function show(title, body, room, extra) {
  if (room && !extra) try {
    const old = await self.registration.getNotifications(), rooms = new Set([room, ...old.flatMap(n => n.data && (n.data.rooms || [n.data.room]) || [])].filter(Boolean));
    if (rooms.size >= MANY) {
      const first = !old.some(n => n.tag === 'seven-many');
      await self.registration.showNotification(tr`${rooms.size} people are waiting`, { body: tr('Tap to see whose go it is'), badge: 'badge-96.png?v=1', tag: 'seven-many', silent: !first, renotify: false, data: { room: '', rooms: [...rooms] } });
      for (const n of old) if (n.tag !== 'seven-many') n.close();
      return;
    }
  } catch (e) {}
  return single(title, body, room, extra);
}
const single = (title, body, room, extra) => self.registration.showNotification(title, {
  body, badge: 'badge-96.png?v=1', tag: 'seven-' + room, vibrate: [12, 80, 12], renotify: true, data: { room }, ...extra   // renotify: replacing an unread one still buzzes
});

async function arrived(d) {
  const room = d.room || '';
  await learn();
  if (d.join) {
    // An invite works once: the first person to accept it gets the place
    try { await run('joins', 'readwrite', s => s.add({ ...d.join, name: d.name, room }, d.join.code)); }
    catch (err) { return show(tr('An old invite was opened'), tr('It had already been used, so nobody was added.'), ''); }
    for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ joined: true });
    return show(tr`${d.name || tr('Someone')}’s in`, tr('You’re connected. Tap to see their light.'), room);
  }
  let blocked = false;
  try { blocked = await run('blocked', 'readonly', s => s.get(room)); } catch (err) {}
  if (blocked) {   // someone you removed: phones insist something is shown, so it appears silently and goes
    await show('Seven', '', room, { silent: true, vibrate: undefined, renotify: false });
    for (const n of await self.registration.getNotifications({ tag: 'seven-' + room })) n.close();
    return;
  }
  if (d.game) {
    for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ touched: true });   // an open first screen catches up
    const who = d.name || tr('Your person');
    const [title, body] = {
      light: [tr('Your go'), tr`${who}’s played, and drew you something`],
      over: [tr`${who}’s finished the board`, tr('See who won')],
      again: [tr`${who} wants another game`, tr('You go first')],
      gaveup: [tr`${who} gave up`, tr('You win this one')],
      nudge: d.touch ? [tr`${who} drew you something`, tr('It’s waiting, and so is your go')] : [tr`${who}’s waiting for your go`, tr('Tap to see the board')]
    }[d.game] || [tr('Your go'), tr`${who}’s played`];
    return show(title, body, room);
  }
  if (d.touch) {
    for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ touched: true });
    return show(tr`${d.name || tr('Your person')} drew you something`, tr('Tap to see it'), room);
  }
  return show(tr`${d.name || tr('Your person')} is here`, tr('Tap to join them'), room);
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
