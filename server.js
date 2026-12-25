// Finger Trails server. Serves the app, passes finger positions between the
// two phones in a room, and forwards "I'm here" notifications.
// Nothing is stored: each phone keeps its own keys and its person's details.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const webpush = require('web-push');

const PORT = process.env.PORT || 3000;
const SITE = process.env.RENDER_EXTERNAL_URL || 'https://seven-ophx.onrender.com';

// Only these files are public. Anything else gets the game page.
const FILES = {
  '/sw.js': 'text/javascript; charset=utf-8',
  '/jost.woff2': 'font/woff2',
  '/icon-192.png': 'image/png',
  '/icon-512.png': 'image/png',
  '/apple-touch-icon.png': 'image/png',
  '/solo-chords.html': 'text/html; charset=utf-8'
};
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// Lets an app that's been left open notice there's a newer version
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const VERSION = crypto.createHash('sha256').update(page).digest('hex').slice(0, 12);
const pageOut = page.replace('__VERSION__', VERSION);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/reach' && req.method === 'POST') return reach(req, res);
  if (url.pathname === '/manifest.json') {
    // The home-screen icon opens straight into the room or invite it was added from
    const room = (url.searchParams.get('room') || '').slice(0, 32), invite = url.searchParams.get('i') || '';
    const start = /^[A-Za-z0-9_-]{1,1500}$/.test(invite) ? './?i=' + invite : room ? './?home=' + encodeURIComponent(room) : './';
    res.writeHead(200, { 'Content-Type': 'application/manifest+json' });
    return res.end(JSON.stringify({ ...manifest, start_url: start, related_applications: [{ platform: 'webapp', url: SITE + '/manifest.json' }] }));
  }
  if (url.pathname === '/invite' && req.method === 'POST') return newInvite(req, res);
  if (url.pathname === '/box' && req.method === 'POST') return boxes(req, res);
  if (url.pathname === '/invite/done' && req.method === 'POST') return endInvite(req, res);
  if (url.pathname.startsWith('/i/')) return openInvite(req, res, url.pathname.slice(3));
  if (url.pathname === '/health') {
    // Says only whether short links work, never why not or where the database is
    const say = t => { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end(`version ${VERSION}, short links ${t}`); };
    if (!pool) return say('off: no database set');
    if (tooMany(req, 'health', 60)) return say('unknown: asked too often');
    return query('SELECT count(*) FROM invites').then(() => say('on'), () => say('off: database not reachable'));
  }
  if (url.pathname === '/version') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    return res.end(VERSION);
  }
  const known = Object.hasOwn(FILES, url.pathname);
  if (!known) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(pageOut);
  }
  fs.readFile(path.join(__dirname, url.pathname.slice(1)), (err, data) => {
    if (err) {
      res.writeHead(500);
      return res.end('Could not load the page.');
    }
    res.writeHead(200, { 'Content-Type': FILES[url.pathname], 'Cache-Control': url.pathname === '/jost.woff2' ? 'public, max-age=31536000' : 'no-cache' });
    res.end(data);
  });
});

/* ---------- Short invite links ----------
   Needs DATABASE_URL (set in Render, never in the code). Without it the app falls back to
   long links. What's stored is locked with the invite's own code, so the database alone
   can't be used to read it. Invites are deleted when used, cancelled, or after seven days. */
let pool = null, ready = null;
if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4, connectionTimeoutMillis: 8000, idleTimeoutMillis: 20000 });
  pool.on('error', e => console.log('Database connection dropped:', e.message));
}
async function query(sql, values) {
  if (!ready) ready = pool.query('CREATE TABLE IF NOT EXISTS invites (id text PRIMARY KEY, sealed bytea NOT NULL, expires_at timestamptz NOT NULL); CREATE TABLE IF NOT EXISTS flags (device text, by text, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (device, by)); CREATE TABLE IF NOT EXISTS box (id text PRIMARY KEY, sealed bytea NOT NULL, expires_at timestamptz NOT NULL)').catch(e => { ready = null; throw e; });
  await ready;
  return pool.query(sql, values);
}
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0, O, 1, I or L
const cleanCode = c => { const v = String(c || '').toUpperCase(); return /^[A-HJKMNP-Z2-9]{10}$/.test(v) ? v : null; };
const idOf = code => crypto.createHash('sha256').update('seven-id ' + code).digest('hex');
const keyOf = code => crypto.createHash('sha256').update('seven-key ' + code).digest();
function seal(code, text) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', keyOf(code), iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
function unseal(code, b) {
  const d = crypto.createDecipheriv('aes-256-gcm', keyOf(code), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
// Slow down anyone making invites in bulk or guessing codes
const counts = new Map();
setInterval(() => counts.clear(), 10 * 60 * 1000).unref();
function tooMany(req, what, limit) {
  const k = what + ' ' + (String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress);
  counts.set(k, (counts.get(k) || 0) + 1);
  return counts.get(k) > limit;
}
function readJson(req, res, then, most = 4000) {
  let body = '';
  const answer = (code, data) => { if (!res.writableEnded) { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); } };
  req.on('data', d => { body += d; if (body.length > most) { answer(413, {}); req.destroy(); } });
  req.on('end', async () => {
    try { await then(JSON.parse(body), answer); } catch (e) { console.log('Request problem:', e.message); answer(500, {}); }
  });
}
function newInvite(req, res) {
  readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'make', 30)) return answer(429, {});
    if (!/^[A-Za-z0-9_-]{20,1500}$/.test(d.payload)) return answer(400, {});
    const code = Array.from({ length: 10 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
    await query('DELETE FROM invites WHERE expires_at < now()');
    await query("INSERT INTO invites (id, sealed, expires_at) VALUES ($1, $2, now() + interval '7 days')", [idOf(code), seal(code, d.payload)]);
    answer(200, { code });
  });
}
function endInvite(req, res) {
  readJson(req, res, async (d, answer) => {
    const code = cleanCode(d.code);
    if (pool && code && !tooMany(req, 'end', 60)) await query('DELETE FROM invites WHERE id = $1', [idOf(code)]);
    answer(200, {});
  });
}
/* ---------- The box ----------
   Somewhere for two phones to leave things for each other when they aren't both open: a yes
   to an invite, or a fresh lamp. Each thing is stored under a long secret only those two phones
   know, locked with that same secret, and thrown away if it isn't refreshed. */
function boxes(req, res) {
  readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'box', 400)) return answer(429, {});
    const okKey = k => typeof k === 'string' && k.length >= 26 && k.length <= 140;
    const put = (Array.isArray(d.put) ? d.put : []).slice(0, 14).filter(p => p && okKey(p.k) && typeof p.v === 'string' && p.v.length <= 1500);
    const get = (Array.isArray(d.get) ? d.get : []).slice(0, 20).filter(okKey), kept = [], got = {};
    if (put.length) await query('DELETE FROM box WHERE expires_at < now()');
    for (const p of put) {
      const days = p.once ? 9 : 90;
      const q = await query(`INSERT INTO box (id, sealed, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day') ON CONFLICT (id) DO ${p.once ? 'NOTHING' : 'UPDATE SET sealed = excluded.sealed, expires_at = excluded.expires_at'}`, [idOf(p.k), seal(p.k, p.v), days]);
      if (q.rowCount) kept.push(p.k);
    }
    if (get.length) {
      const { rows } = await query('SELECT id, sealed FROM box WHERE id = ANY($1) AND expires_at > now()', [get.map(idOf)]);
      for (const k of get) { const row = rows.find(x => x.id === idOf(k)); if (row) got[k] = unseal(k, row.sealed); }
    }
    answer(200, { kept, got });
  }, 24000);
}
async function openInvite(req, res, raw) {
  const go = to => { res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' }); res.end(); };
  const code = cleanCode(raw);
  if (!code) return go('/?invite=gone');
  if (!pool || tooMany(req, 'open', 60)) return go('/?invite=busy');
  try {
    const { rows } = await query('SELECT sealed FROM invites WHERE id = $1 AND expires_at > now()', [idOf(code)]);
    go(rows.length ? '/#i=' + unseal(code, rows[0].sealed) : '/?invite=gone');
  } catch (e) { console.log('Invite problem:', e.message); go('/?invite=busy'); }
}

/* ---------- Reaching someone ----------
   The sender's phone supplies the address and key its person gave it.
   Only the real notification services can be contacted. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
const recent = new Map(); // address -> time of last reach

function reach(req, res) {
  let body = '';
  const done = (code, state) => {
    if (res.writableEnded) return;
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ state }));
  };
  req.on('data', d => {
    body += d;
    if (body.length > 6000) { done(413, 'bad'); req.destroy(); }
  });
  req.on('end', async () => {
    try {
      const { card, name, room, join } = JSON.parse(body);
      const to = new URL(card.sub.endpoint);
      if (to.protocol !== 'https:' || to.port || !PUSH_HOSTS.test(to.hostname)) return done(400, 'bad');
      const now = Date.now();
      for (const [k, t] of recent) if (now - t > 15000) recent.delete(k);
      // One notification per connection every 15 seconds, so nobody can be pestered
      const once = to.href + ' ' + String(join ? join.code : room).slice(0, 40);
      if (recent.has(once)) return done(429, 'wait');
      recent.set(once, now);
      const text = (v, n) => String(v || '').slice(0, n);
      const out = { name: text(name, 24), room: text(room, 32) };
      // Accepting an invite carries the new person's own details to the inviter's phone
      if (join) out.join = { colour: colourOf(join.colour), code: text(join.code, 40), who: text(join.who, 64), key: text(join.key, 60),
        sub: join.sub ? { endpoint: text(join.sub.endpoint, 1000), p256dh: text(join.sub.p256dh, 100), auth: text(join.sub.auth, 40) } : undefined };
      const ecdh = crypto.createECDH('prime256v1');
      ecdh.setPrivateKey(Buffer.from(String(card.key), 'base64url'));
      await webpush.sendNotification(
        { endpoint: to.href, keys: { p256dh: String(card.sub.p256dh), auth: String(card.sub.auth) } },
        JSON.stringify(out),
        { vapidDetails: { subject: SITE, publicKey: ecdh.getPublicKey().toString('base64url'), privateKey: String(card.key) },
          TTL: join ? 7 * 86400 : 120, urgency: 'high', timeout: 8000, ...(join ? {} : { topic: 'reach' }) }
      );
      done(200, 'sent');
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) return done(200, 'off');
      console.log('Reach failed:', e.statusCode || e.message);
      done(502, 'failed');
    }
  });
}

/* ---------- Rooms ---------- */
const wss = new WebSocketServer({ server, maxPayload: 4096 });
const rooms = new Map(); // room code -> Set of connected phones

const colourOf = v => Number.isInteger(v) && v >= 0 && v < 7 ? v : null;

/* ---------- Who's here ----------
   While the app is open, a phone says which connections it has. Two people see each
   other as here only if they share a private connection and the other's lamp is on. */
const watching = new Map(); // connection code -> Set of phones

function tellWatchers(codes) {
  const phones = new Set();
  for (const c of codes) for (const s of watching.get(c) || []) phones.add(s);
  for (const s of phones) {
    if (s.readyState !== 1) continue;
    const looks = {};
    for (const c of s.codes) {
      const o = [...(watching.get(c) || [])].find(o => o.device !== s.device && o.lampOn);
      if (o) looks[c] = { name: o.name, colour: o.colour };
    }
    s.send(JSON.stringify({ type: 'here', rooms: Object.keys(looks), looks }));
  }
}
function setWatch(ws, codes) {
  const before = ws.codes;
  for (const c of before) { const set = watching.get(c); if (set) { set.delete(ws); if (!set.size) watching.delete(c); } }
  ws.codes = codes;
  for (const c of codes) { if (!watching.has(c)) watching.set(c, new Set()); watching.get(c).add(ws); }
  tellWatchers(new Set([...before, ...codes]));
  tellDrifters();
}
function watch(ws) {
  ws.codes = []; ws.lampOn = false; ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', msg => {
    try {
      const d = JSON.parse(msg);
      if (d.type !== 'watch' || !Array.isArray(d.rooms)) return;
      ws.lampOn = d.lamp === true; ws.name = String(d.name || '').slice(0, 24); ws.colour = colourOf(d.colour);
      setWatch(ws, [...new Set(d.rooms.slice(0, 8).map(c => String(c).slice(0, 32)))]);
    } catch {}
  });
  ws.on('close', () => setWatch(ws, []));
}

/* ---------- Brushing past a stranger ----------
   Phones on the first screen are told only whether someone else is out there. Two people who
   both reach for the light are joined, with nothing passed between them but touch and colour.
   They're never matched twice, nor with someone already in their seven. */
const drifting = new Set(), waiting = new Set(), met = new Set(), flagged = new Map();
const pairKey = (a, b) => [a, b].sort().join(' ');
const friends = (a, b) => [...watching.values()].some(set => { let x = false, y = false; for (const s of set) { if (s.device === a) x = true; if (s.device === b) y = true; } return x && y; });
const canMeet = (a, b) => a.device !== b.device && !a.barred && !b.barred && !met.has(pairKey(a.device, b.device)) && !friends(a.device, b.device);
function tellDrifters() {
  for (const s of drifting) {
    const level = [...waiting].some(o => canMeet(s, o)) ? 2 : [...drifting].some(o => canMeet(s, o)) ? 1 : 0;
    if (level !== s.level && s.readyState === 1) { s.level = level; s.send(JSON.stringify({ type: 'drift', level })); }
  }
}
// Three different people saying it didn't feel right keeps a phone out for a week
async function isBarred(device) {
  try {
    if (pool) return Number((await query("SELECT count(*) AS n FROM flags WHERE device = $1 AND at > now() - interval '7 days'", [idOf(device)])).rows[0].n) >= 3;
  } catch {}
  return (flagged.get(device) || new Set()).size >= 3;
}
function flag(device, by) {
  if (!flagged.has(device)) flagged.set(device, new Set());
  flagged.get(device).add(by);
  if (pool) query('INSERT INTO flags (device, by) VALUES ($1, $2) ON CONFLICT (device, by) DO UPDATE SET at = now()', [idOf(device), idOf(by)]).catch(() => {});
}
async function drift(ws) {
  ws.alive = true; ws.on('pong', () => { ws.alive = true; });
  ws.on('close', () => { drifting.delete(ws); tellDrifters(); });
  ws.barred = await isBarred(ws.device);
  if (ws.readyState === 1) { drifting.add(ws); tellDrifters(); }
}
async function brush(ws, colour) {
  ws.alive = true; ws.colour = colour; ws.other = null;
  ws.on('pong', () => { ws.alive = true; });
  const part = () => { const o = ws.other; ws.other = null; if (o) { o.other = null; if (o.readyState === 1) o.send(JSON.stringify({ type: 'left' })); } return o; };
  ws.on('close', () => { waiting.delete(ws); part(); tellDrifters(); });
  ws.on('message', msg => {
    let d; try { d = JSON.parse(msg); } catch { return; }
    if (!d || !ws.other) return;
    if (d.type === 'down' || d.type === 'move' || d.type === 'up') {
      if (ws.other.readyState === 1) ws.other.send(JSON.stringify({ type: d.type, id: Number(d.id) || 0, x: Number(d.x) || 0, y: Number(d.y) || 0 }));
    } else if (d.type === 'flag') { flag(ws.other.device, ws.device); part(); }
  });
  ws.barred = await isBarred(ws.device);
  if (ws.readyState !== 1) return;
  for (const s of waiting) if (s.device === ws.device) { waiting.delete(s); s.close(); }
  const other = [...waiting].find(o => o.readyState === 1 && canMeet(ws, o));
  if (!other) { waiting.add(ws); return tellDrifters(); }
  waiting.delete(other); ws.other = other; other.other = ws;
  if (met.size > 50000) met.clear();
  met.add(pairKey(ws.device, other.device));
  ws.send(JSON.stringify({ type: 'met', colour: other.colour })); other.send(JSON.stringify({ type: 'met', colour: ws.colour }));
  tellDrifters();
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://localhost');
  const code = (url.searchParams.get('room') || '').slice(0, 32);
  ws.device = (url.searchParams.get('device') || '').slice(0, 40);
  ws.on('error', () => {});
  if (url.searchParams.has('watch')) return watch(ws);
  if (url.searchParams.has('drift') || url.searchParams.has('brush')) {
    if (ws.device.length < 16) return ws.close();
    return url.searchParams.has('drift') ? drift(ws) : brush(ws, colourOf(Number(url.searchParams.get('colour'))));
  }
  if (!code) return ws.close();

  if (!rooms.has(code)) rooms.set(code, new Set());
  const room = rooms.get(code);

  // The same phone coming back replaces its old connection
  if (ws.device) for (const s of room) if (s.device === ws.device) { room.delete(s); s.terminate(); }

  // Only two people per room
  if (room.size >= 2) {
    ws.send(JSON.stringify({ type: 'full' }));
    return ws.close();
  }

  room.add(ws);
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  for (const s of room) s.send(JSON.stringify({ type: 'joined', others: room.size - 1 }));

  const pass = out => { for (const s of room) if (s !== ws && s.readyState === 1) s.send(JSON.stringify(out)); };
  ws.on('message', msg => {
    let d;
    try { d = JSON.parse(msg); } catch { return; }
    if (!d || typeof d !== 'object') return;
    if (d.type === 'down' || d.type === 'move' || d.type === 'up') {
      pass({ type: d.type, id: Number(d.id) || 0, x: Number(d.x) || 0, y: Number(d.y) || 0 });
    } else if (d.type === 'hello') {
      pass({ type: 'hello', who: String(d.who || '').slice(0, 64), colour: colourOf(d.colour) });
    } else if (d.type === 'card') {
      pass({ type: 'card', card: d.card });
    }
  });

  ws.on('close', () => {
    if (!room.delete(ws)) return;
    if (!room.size) { if (rooms.get(code) === room) rooms.delete(code); }
    else for (const s of room) s.send(JSON.stringify({ type: 'left' }));
  });
});

// Drop phones that vanished without saying goodbye
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.alive === false) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 15000);

server.listen(PORT, () => {
  console.log(`Seven is running on port ${PORT}`);
  if (pool) query('SELECT 1').then(() => console.log('Short links: on'), e => console.log('Short links: database not reachable,', e.message));
  else console.log('Short links: off, DATABASE_URL is not set');
});
