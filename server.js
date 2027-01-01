// Seven's server. Serves the app, passes finger positions between the
// two phones in a room, and forwards "I'm here" notifications.
// Each phone keeps its own people and keys. What waits here for the other phone is locked and runs out (see The box).
// Besides that: daily totals, and faults the app reports (see Stats, near the end). If what's kept changes, change privacy.html too.
const http = require('http');
const crypto = require('crypto');
const { statsPage } = require('./stats-page');
const pay = require('./pay');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const webpush = require('web-push');

const PORT = process.env.PORT || 3000;
const SITE = process.env.SITE_URL || 'https://feelseven.com';
const OLD = process.env.OLD_URL || 'https://seven-ophx.onrender.com';   // where Seven lived first

// Only these files are public. Anything else gets the game page.
const FILES = {
  '/sw.js': 'text/javascript; charset=utf-8',
  '/jost.woff2': 'font/woff2',
  '/icon-192.png': 'image/png',
  '/icon-432.png': 'image/png',
  '/favicon-32.png': 'image/png',
  '/favicon-64.png': 'image/png',
  '/icon-512.png': 'image/png',
  '/share.jpg': 'image/jpeg',
  '/badge-96.png': 'image/png',
  '/apple-touch-icon.png': 'image/png'
};
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

// Keeping your Seven safe with an email. It stays hidden until Render has a database, a key for sending email and a secret to lock copies with
const KEEP = !!(process.env.DATABASE_URL && process.env.RESEND_KEY && (process.env.KEEP_SECRET || '').length >= 32);

// Languages besides English. Each is a file in lang/, from the English to the words in that language, with its own name under _name.
// Adding a file adds a language
const WORDS = Object.fromEntries(fs.readdirSync(path.join(__dirname, 'lang')).filter(f => /^[a-z]{2}\.json$/.test(f)).map(f => [f.slice(0, 2), JSON.parse(fs.readFileSync(path.join(__dirname, 'lang', f), 'utf8'))]));
const WORDS_V = crypto.createHash('sha256').update(JSON.stringify(WORDS)).digest('hex').slice(0, 12);
const LANGS = JSON.stringify({ en: 'English', ...Object.fromEntries(Object.entries(WORDS).map(([l, w]) => [l, w._name])) });
const langOf = l => typeof l === 'string' && Object.hasOwn(WORDS, l) ? l : 'en';
const wordsIn = lang => (k, ...gaps) => ((WORDS[lang] || {})[k] || k).replace(/\{(\d)\}/g, (all, i) => gaps[i] ?? all);

// Lets an app that's been left open notice there's a newer version
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
// The version people see is the page's own. /health gives the server's too, so a change that's only here can be checked
const SERVER = crypto.createHash('sha256').update(['server.js', 'pay.js', 'stats-page.js', 'sw.js', 'privacy.html'].map(f => fs.readFileSync(path.join(__dirname, f))).join('')).digest('hex').slice(0, 12);
const PAY = KEEP ? pay.MODE : '';   // whether payments are real, and for whom. See pay.js
const VERSION = crypto.createHash('sha256').update(page + WORDS_V + (KEEP ? 'keep' : '') + (PAY && 'pay ' + PAY)).digest('hex').slice(0, 12);
const pageOut = page.replace('__VERSION__', VERSION).replace('__LANGS__', () => LANGS).replaceAll('__WORDS__', WORDS_V).replace('__OLD__', OLD).replace('__SITE__', SITE).replace('__KEEP__', KEEP ? 'on' : '').replace('__PAY__', PAY).replace('__PRICE__', pay.PRICE);

// The privacy page. CONTACT_EMAIL in Render replaces this address if it ever changes
const contact = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(process.env.CONTACT_EMAIL || '') ? process.env.CONTACT_EMAIL : 'kinone252@gmail.com';
// The parts about email only show once that's switched on
const privacyOut = fs.readFileSync(path.join(__dirname, 'privacy.html'), 'utf8').replace(/<!--(keep|nokeep|pay)-->([\s\S]*?)<!--end-->/g, (_, which, text) => (which === 'pay' ? PAY === 'on' : (which === 'keep') === KEEP) ? text : '').replace('__CONTACT__', () => `Write to <a href="mailto:${contact}">${contact}</a>.`);

/* Phones that started at the old address hold their own copy of the app, and their people.
   This page replaces that copy, and brings their things along to the new address. They travel
   after the # in the link, which browsers never send to a server. */
const moving = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="referrer" content="strict-origin">
<title>Seven</title><meta property="og:title" content="Two lights, one sky"><meta property="og:image" content="${SITE}/icon-512.png?v=3">
<style>body{background:#000;color:#c9a184;font:17px sans-serif;text-align:center;padding-top:40vh}a{color:inherit}</style>
<p><a href="${SITE}/">Seven now lives at feelseven.com</a>
<script>(async () => {
  const h = new URLSearchParams(location.hash.slice(1)), stay = ['ft-lamp', 'ft-lamp-no', 'ft-install-no', 'ft-was-installed', 'ft-tried', 'ft-room'];
  try {
    const mine = Object.keys(localStorage).filter(k => k.startsWith('ft-') && !stay.includes(k)).map(k => [k, localStorage[k]]);
    if (mine.some(([k, v]) => (k === 'ft-people' || k === 'ft-invites') && v !== '[]' || k === 'ft-paid')) {
      h.set('move', btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(mine)))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, ''));
    }
  } catch (e) {}
  location.replace('${SITE}/' + location.search + (String(h) ? '#' + h : ''));
})()</script>`;
const MOVED = crypto.createHash('sha256').update(moving).digest('hex').slice(0, 12);

// An address that can't be read, like //, used to stop the whole server
const addressOf = req => { try { return new URL(req.url, 'http://localhost'); } catch { return null; } };
const server = http.createServer((req, res) => {
  const url = addressOf(req);
  if (!url) { res.writeHead(400); return res.end(); }
  if (req.headers.host === new URL(OLD).host && req.method === 'GET' && !Object.hasOwn(FILES, url.pathname) && !['/health', '/manifest.json'].includes(url.pathname)) {
    if (url.pathname.startsWith('/i/')) { res.writeHead(302, { Location: SITE + url.pathname, 'Cache-Control': 'no-store' }); return res.end(); }
    // A different version number is what makes phones that are already open come and look
    res.writeHead(200, { 'Content-Type': url.pathname === '/version' ? 'text/plain' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(url.pathname === '/version' ? MOVED : moving);
  }
  if (url.pathname === '/reach' && req.method === 'POST') return reach(req, res);
  if (url.pathname === '/manifest.json') {
    // The home-screen icon opens straight into the room or invite it was added from
    const room = (url.searchParams.get('room') || '').slice(0, 32), invite = url.searchParams.get('i') || '';
    // On an iPhone it also carries the code that brings your people and games into the app (see the top of index.html)
    const carry = url.searchParams.get('carry') || '';
    const to = [/^[0-9a-f]{32}$/.test(carry) && 'carry=' + carry, /^[A-Za-z0-9_-]{1,1500}$/.test(invite) ? 'i=' + invite : room && 'home=' + encodeURIComponent(room)].filter(Boolean);
    const start = './' + (to.length ? '?' + to.join('&') : '');
    res.writeHead(200, { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ ...manifest, start_url: start, related_applications: [{ platform: 'webapp', url: SITE + '/manifest.json' }] }));
  }
  if (url.pathname === '/invite' && req.method === 'POST') return newInvite(req, res);
  if (url.pathname === '/box' && req.method === 'POST') return boxes(req, res);
  if (url.pathname === '/count' && req.method === 'POST') return addOne(req, res);
  if (url.pathname === '/problem' && req.method === 'POST') return addProblem(req, res);
  if (url.pathname === '/privacy') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(privacyOut); }
  if (req.method === 'POST' && Object.hasOwn(RANKS, url.pathname)) return RANKS[url.pathname](req, res);
  if (req.method === 'POST' && Object.hasOwn(OPEN, url.pathname)) return OPEN[url.pathname](req, res);
  if (url.pathname === '/gift' && req.method === 'POST') return newGift(req, res);
  if (url.pathname === '/gift/use' && req.method === 'POST') return useGift(req, res);
  if (PAY && req.method === 'POST' && Object.hasOwn(PAYING, url.pathname)) return PAYING[url.pathname](req, res);
  if (KEEP && req.method === 'POST' && Object.hasOwn(CODES, url.pathname)) return CODES[url.pathname](req, res);
  if (KEEP && req.method === 'POST' && Object.hasOwn(KEEPING, url.pathname)) return KEEPING[url.pathname](req, res);
  if (url.pathname === '/invite/done' && req.method === 'POST') return endInvite(req, res);
  if (url.pathname.startsWith('/i/')) return openInvite(req, res, url.pathname.slice(3));
  if (url.pathname === '/health') {
    // Says only whether short links work, never why not or where the database is
    const say = t => { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); res.end(`version ${VERSION}, server ${SERVER}, short links ${t}, at ${String(req.headers.host).slice(0, 60)}`); };
    if (!pool) return say('off: no database set');
    if (tooMany(req, 'health', 60)) return say('unknown: asked too often');
    return query('SELECT count(*) FROM invites').then(() => say('on'), () => say('off: database not reachable'));
  }
  const lang = (/^\/lang\/([a-z]{2})\.js$/.exec(url.pathname) || [])[1];
  if (lang && Object.hasOwn(WORDS, lang)) {
    // The page asks for the exact version it goes with, so that one never changes
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': url.searchParams.get('v') === WORDS_V ? 'public, max-age=31536000' : 'no-store' });
    return res.end('var WORDS = ' + JSON.stringify(WORDS[lang]));
  }
  if (url.pathname === '/stats' && req.method === 'GET') return stats(req, res);
  if (url.pathname === '/version') {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    return res.end(VERSION);
  }
  const known = Object.hasOwn(FILES, url.pathname);
  if (!known) {
    if (url.pathname === '/') count('visit');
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
  if (!ready) ready = pool.query('CREATE TABLE IF NOT EXISTS invites (id text PRIMARY KEY, sealed bytea NOT NULL, expires_at timestamptz NOT NULL); CREATE TABLE IF NOT EXISTS box (id text PRIMARY KEY, sealed bytea NOT NULL, expires_at timestamptz NOT NULL); CREATE TABLE IF NOT EXISTS gifts (id text PRIMARY KEY, made_at timestamptz NOT NULL DEFAULT now(), used_by text, used_at timestamptz); CREATE TABLE IF NOT EXISTS keeps (id text PRIMARY KEY, sealed bytea, token text, next text, saved_at timestamptz NOT NULL DEFAULT now()); CREATE TABLE IF NOT EXISTS keep_devices (token text PRIMARY KEY, keep text NOT NULL REFERENCES keeps(id) ON DELETE CASCADE, synced boolean NOT NULL DEFAULT false, seen_at timestamptz NOT NULL DEFAULT now()); CREATE INDEX IF NOT EXISTS keep_devices_keep ON keep_devices (keep); CREATE TABLE IF NOT EXISTS keep_codes (id text PRIMARY KEY, code text NOT NULL, tries integer NOT NULL DEFAULT 0, sent integer NOT NULL DEFAULT 1, since timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL); CREATE TABLE IF NOT EXISTS hosts (id text PRIMARY KEY, short text NOT NULL, token text NOT NULL, closed boolean NOT NULL DEFAULT false, expires_at timestamptz NOT NULL); CREATE TABLE IF NOT EXISTS joins (n serial PRIMARY KEY, host text NOT NULL REFERENCES hosts(id) ON DELETE CASCADE, device text NOT NULL, sealed bytea NOT NULL, gone boolean NOT NULL DEFAULT false, UNIQUE (host, device)); ALTER TABLE hosts ADD COLUMN IF NOT EXISTS hello bytea; CREATE TABLE IF NOT EXISTS daily_stats (day date NOT NULL, event text NOT NULL, n integer NOT NULL, PRIMARY KEY (day, event)); CREATE TABLE IF NOT EXISTS problems (day date NOT NULL, what text NOT NULL, phone text NOT NULL, version text NOT NULL, n integer NOT NULL, PRIMARY KEY (day, what, phone, version)); CREATE TABLE IF NOT EXISTS stars (id text PRIMARY KEY, name text NOT NULL, n integer NOT NULL, colour integer, won_at timestamptz NOT NULL DEFAULT now()); CREATE TABLE IF NOT EXISTS star_wins (star text NOT NULL REFERENCES stars(id) ON DELETE CASCADE, game bigint NOT NULL, saved_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (star, game))' + pay.TABLES).catch(e => { ready = null; throw e; });
  await ready;
  return pool.query(sql, values);
}

/* ---------- Counting ----------
   Only daily totals, such as how many live touches started on one day. Nothing about who, where
   or which room. Totals wait in memory and are saved about once a minute, so a restart can lose
   the last minute or so. */
const tally = new Map(); // "day event" -> count not yet saved
const today = () => new Date().toISOString().slice(0, 10);
function count(event, n = 1) {
  if (!pool) return;
  const k = today() + ' ' + event;
  tally.set(k, (tally.get(k) || 0) + n);
}
// Things only the app can see, like a board being finished. It sends the kind of thing and nothing else
const FROM_APP = ['board_started', 'go_played', 'board_finished', 'board_again', 'board_given_up', 'board_ran_out', 'dance_started', 'star_started', 'star_finished', 'nudge_sent', 'link_sent', 'link_opened', 'next_asked', 'next_yes', 'keep_asked', 'recap_shown', 'pay_shown', 'pay_yes',
  'invite_opened', 'colour_tapped', 'colour_invited', 'week_1', 'week_2', 'week_3', 'week_4', 'week_5',
  'open_opened', 'open_go', 'open_back', 'open_invited', 'open_friend'];   // the open_ ones are each once per person who came from an open link, except open_friend, which is once per friend they bring. week_ is someone's first go of their nth week with one person
function addOne(req, res) {
  readJson(req, res, async (d, answer) => {
    if (d && FROM_APP.includes(d.what) && !tooMany(req, 'count', 3000)) count(d.what);
    answer(200, {});
  }, 200);
}
/* Faults in the app: what went wrong, the kind of phone and the version, never who. Anything that looks like
   an address or a code is taken out. Kept for 30 days and shown on the stats page. */
const problems = new Map(); // "day what phone version" -> times not yet saved
const PHONES = ['iPhone app', 'iPhone browser', 'Android app', 'Android browser', 'Other app', 'Other browser'];
function addProblem(req, res) {
  readJson(req, res, async (d, answer) => {
    if (pool && d && typeof d.what === 'string' && d.what.trim() && !tooMany(req, 'problem', 100)) {
      const what = d.what.replace(/https?:\/\/\S+/g, '(link)').replace(/[\w-]*[0-9a-f]{12,}[\w-]*/gi, '(code)').replace(/\s+/g, ' ').trim().slice(0, 240);
      const k = JSON.stringify([today(), what, PHONES.includes(d.phone) ? d.phone : 'Other browser', /^[0-9a-f]{12}$/.test(d.version) ? d.version.slice(0, 4) : '?']);
      if (problems.has(k) || problems.size < 200) problems.set(k, (problems.get(k) || 0) + 1);
    }
    answer(200, {});
  }, 1000);
}
async function saveProblems() {
  if (!pool || !problems.size) return;
  const rows = [...problems];
  problems.clear();
  try {
    await query("DELETE FROM problems WHERE day < current_date - 30");
    for (const [k, n] of rows) await query('INSERT INTO problems (day, what, phone, version, n) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (day, what, phone, version) DO UPDATE SET n = problems.n + excluded.n', [...JSON.parse(k), n]);
  } catch (e) { console.log('Problems not saved:', e.message); }
}
async function saveTally() {
  if (!pool || !tally.size) return;
  const rows = [...tally];
  tally.clear();
  for (const [k, n] of rows) {
    const [day, event] = k.split(' ');
    try {
      await query('INSERT INTO daily_stats (day, event, n) VALUES ($1, $2, $3) ON CONFLICT (day, event) DO UPDATE SET n = daily_stats.n + excluded.n', [day, event, n]);
    } catch (e) {
      tally.set(k, (tally.get(k) || 0) + n);
      console.log('Stats not saved:', e.message);
    }
  }
}
setInterval(() => { saveTally(); saveProblems(); }, 60 * 1000).unref();
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0, O, 1, I or L
const newCode = () => Array.from({ length: 10 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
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
// Many phones can share one address, on a mobile network or an office's Wi-Fi, so these leave room for dozens of people at once.
// The ones for gifts stay low, because that's where guessing would pay
function tooMany(req, what, limit) {
  // Cloudflare, in front of Render, says who's really calling. Anyone can write the start of the other one
  const k = what + ' ' + (String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress);
  counts.set(k, (counts.get(k) || 0) + 1);
  return counts.get(k) > limit;
}
function readJson(req, res, then, most = 4000) {
  let body = '';
  const answer = (code, data) => { if (!res.writableEnded) { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); } };
  req.setEncoding('utf8');   // so a letter split between two pieces, like an accent in a name, comes out whole
  req.on('data', d => { body += d; if (body.length > most) { answer(413, {}); req.destroy(); } });
  req.on('end', async () => {
    try { await then(JSON.parse(body), answer); } catch (e) { console.log('Request problem:', e.message); answer(500, {}); }
  });
}
const kindOf = payload => { try { return JSON.parse(Buffer.from(payload, 'base64url').toString())[0]; } catch (e) { return 0; } };
function newInvite(req, res) {
  readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'make', 200)) return answer(429, {});
    if (!/^[A-Za-z0-9_-]{20,1500}$/.test(d.payload)) return answer(400, {});
    const code = newCode();
    await query('DELETE FROM invites WHERE expires_at < now()');
    await query("INSERT INTO invites (id, sealed, expires_at) VALUES ($1, $2, now() + interval '7 days')", [idOf(code), seal(code, d.payload)]);
    if (kindOf(d.payload) !== 2) count('invite_made');   // a link to a game that's already going isn't an invite
    answer(200, { code });
  });
}
function endInvite(req, res) {
  readJson(req, res, async (d, answer) => {
    const code = cleanCode(d.code);
    if (pool && code && !tooMany(req, 'end', 400)) { const q = await query('DELETE FROM invites WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM hosts WHERE short = $1)', [idOf(code)]); if (q.rowCount) count('invite_closed'); }   // a host's link is in many hands, so nobody can end it this way
    answer(200, {});
  });
}
/* ---------- Open links ----------
   For launching Seven. One link that lots of people can use, each getting a board of their own with whoever made it. Making one
   needs a key that's only on the stats page. A join is locked with the link's own code, like an invite. Reading the joins needs the
   host's token, so people with the link can't see each other. The link and its joins go after a year. */
const OPEN_MOST = 500;
const hostKey = () => process.env.STATS_KEY ? crypto.createHmac('sha256', process.env.STATS_KEY).update('host').digest('hex') : '';
const longCode = c => typeof c === 'string' && /^[0-9A-F]{26}$/.test(c), okToken = t => typeof t === 'string' && /^[0-9a-f]{64}$/.test(t);
const OPEN = {
  '/open/make': (req, res) => readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'open make', 20)) return answer(429, {});
    const want = Buffer.from(hostKey()), given = Buffer.from(String(d.key || ''));
    if (!want.length || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return answer(403, {});
    if (!longCode(d.code) || !okToken(d.token) || !/^[A-Za-z0-9_-]{20,1500}$/.test(d.payload)) return answer(400, {});
    const short = newCode();
    await query('DELETE FROM hosts WHERE expires_at < now()');
    await query("INSERT INTO hosts (id, short, token, expires_at) VALUES ($1, $2, $3, now() + interval '1 year')", [idOf(d.code), idOf(short), idOf(d.token)]);
    await query("INSERT INTO invites (id, sealed, expires_at) VALUES ($1, $2, now() + interval '1 year')", [idOf(short), seal(short, d.payload)]);
    answer(200, { short });
  }),
  '/open/join': (req, res) => readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'open join', 150)) return answer(429, {});
    const v = typeof d.v === 'string' && d.v.length < 400 ? JSON.parse(d.v) : null;
    if (!longCode(d.code) || typeof d.device !== 'string' || d.device.length < 16 || d.device.length > 64 || !v || !longCode(v.room) || typeof v.who !== 'string') return answer(400, {});
    const id = idOf(d.code), device = idOf(d.device);
    // Joining twice gives back the same board, in case the first answer got lost on the way
    const before = async () => { const { rows } = await query('SELECT sealed FROM joins WHERE host = $1 AND device = $2', [id, device]); return rows.length ? JSON.parse(unseal(d.code, rows[0].sealed)).room : null; };
    const mine = await before();
    if (mine) return answer(200, { state: 'in', room: mine });
    const { rows } = await query('SELECT closed, hello, (SELECT count(*)::int FROM joins WHERE host = $1 AND NOT gone) AS n FROM hosts WHERE id = $1 AND expires_at > now()', [id]);
    if (!rows.length || rows[0].closed) return answer(200, { state: 'closed' });
    if (rows[0].n >= OPEN_MOST) { count('open_full'); return answer(200, { state: 'full' }); }
    const q = await query('INSERT INTO joins (host, device, sealed) VALUES ($1, $2, $3) ON CONFLICT (host, device) DO NOTHING', [id, device, seal(d.code, JSON.stringify({ name: String(v.name || '').slice(0, 24), room: v.room, who: v.who.slice(0, 64), colour: colourOf(v.colour) }))]);
    if (q.rowCount) count('open_joined');
    answer(200, { state: 'in', room: q.rowCount ? v.room : await before(), ...(rows[0].hello ? { hello: unseal(d.code, rows[0].hello) } : {}) });
  }),
  '/open/joins': (req, res) => readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'open joins', 1000)) return answer(429, {});
    if (!longCode(d.code) || !okToken(d.token)) return answer(400, {});
    const { rows } = await query('SELECT closed FROM hosts WHERE id = $1 AND token = $2', [idOf(d.code), idOf(d.token)]);
    if (!rows.length) return answer(404, {});
    // Goes back over the last few, because two people joining at once can be saved out of order
    const most = 220, q = await query('SELECT n, sealed FROM joins WHERE host = $1 AND n > $2 AND NOT gone ORDER BY n LIMIT $3', [idOf(d.code), Math.max(0, Math.min(2147483647, Math.floor(Number(d.after)) || 0) - 20), most]);
    const gone = (await query('SELECT n FROM joins WHERE host = $1 AND gone', [idOf(d.code)])).rows.map(r => r.n);   // removed, perhaps on the host's other device
    answer(200, { closed: rows[0].closed, gone, more: q.rows.length === most, list: q.rows.map(r => ({ n: r.n, v: unseal(d.code, r.sealed) })) });
  }),
  '/open/set': (req, res) => readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'open set', 600)) return answer(429, {});
    if (!longCode(d.code) || !okToken(d.token)) return answer(400, {});
    const who = [idOf(d.code), idOf(d.token)];
    // The drawing everyone who joins sees once. Only the host can set it, because everyone with the link knows its code
    if (typeof d.hello === 'string') { const q = await query('UPDATE hosts SET hello = $3 WHERE id = $1 AND token = $2', [...who, d.hello ? seal(d.code, d.hello) : null]); return answer(200, { state: q.rowCount ? 'ok' : 'no' }); }
    const q = typeof d.closed === 'boolean' ? await query('UPDATE hosts SET closed = $3 WHERE id = $1 AND token = $2', [...who, d.closed])
      : Number.isInteger(d.gone) ? await query('UPDATE joins SET gone = true WHERE n = $3 AND host = (SELECT id FROM hosts WHERE id = $1 AND token = $2)', [...who, d.gone]) : { rowCount: 0 };
    answer(200, { state: q.rowCount ? 'ok' : 'no' });
  }, 7000)
};
/* ---------- The leaderboard ----------
   Who's won most games against the computer on expert. Only people who ask to be on it are, under their first name and a number, like a
   star. Each has a secret token, kept here as a fingerprint, so only they can add to theirs or take it off. The games are played on the
   phone, so the server has to take its word for a win. What it can do is count each game once, and only as many as anyone could really play. */
const RANKS_SHOWN = 10, WINS_A_DAY = 30, WIN_GAP = 40000, WINS_FROM = 30 * 864e5;
// The same as starName in index.html
const starName = v => ((String(v || '').normalize('NFC').trim().split(/\s+/)[0].match(/[\p{L}\p{M}'’-]/gu) || []).slice(0, 12).join('').replace(/^[^\p{L}]+|[^\p{L}\p{M}]+$/gu, '')) || 'Star';
async function ranked(id) {
  const { rows } = await query('WITH r AS (SELECT s.id, s.name, s.n, s.colour, count(*)::int AS wins, row_number() OVER (ORDER BY count(*) DESC, max(w.saved_at), s.id)::int AS place, count(*) OVER ()::int AS all FROM stars s JOIN star_wins w ON w.star = s.id GROUP BY s.id) SELECT * FROM r WHERE place <= $1 OR id = $2 ORDER BY place', [RANKS_SHOWN, id]);
  return { all: rows.length ? rows[0].all : 0, list: rows.map(r => ({ place: r.place, name: `${r.name}-${r.n}`, colour: r.colour, wins: r.wins, ...(r.id === id ? { me: true } : {}) })) };
}
const RANKS = {
  '/ranks': (req, res) => readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'ranks', 600)) return answer(429, {});
    answer(200, await ranked(okToken(d.token) ? idOf(d.token) : ''));
  }),
  '/ranks/me': (req, res) => readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'ranks me', 300)) return answer(429, {});
    if (!okToken(d.token) || !Number.isInteger(d.n) || d.n < 100 || d.n > 99999 || !Array.isArray(d.games)) return answer(400, {});
    const id = idOf(d.token), now = Date.now();
    await query("DELETE FROM stars WHERE won_at < now() - interval '1 year'");
    await query('INSERT INTO stars (id, name, n, colour) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET name = excluded.name, n = excluded.n, colour = excluded.colour', [id, starName(d.name), d.n, colourOf(d.colour)]);
    // A game is known by when it began, so sending it twice, or from two devices, counts once
    const had = (await query('SELECT game FROM star_wins WHERE star = $1', [id])).rows.map(r => Number(r.game)), day = t => Math.floor(t / 864e5), fresh = [];
    for (const g of d.games.slice(-50)) {
      if (!Number.isInteger(g) || g > now || g < now - WINS_FROM || had.some(t => Math.abs(t - g) < WIN_GAP) || had.filter(t => day(t) === day(g)).length >= WINS_A_DAY) continue;
      had.push(g); fresh.push(g);
    }
    if (fresh.length) {
      await query('INSERT INTO star_wins (star, game) SELECT $1, unnest($2::bigint[]) ON CONFLICT DO NOTHING', [id, fresh]);
      await query('UPDATE stars SET won_at = now() WHERE id = $1', [id]);
    }
    answer(200, await ranked(id));
  }),
  '/ranks/off': (req, res) => readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'ranks off', 60)) return answer(429, {});
    if (!okToken(d.token)) return answer(400, {});
    await query('DELETE FROM stars WHERE id = $1', [idOf(d.token)]);
    answer(200, await ranked(''));
  })
};
/* ---------- Gifts ----------
   Seven bought for someone else. Each code opens one phone, once. It's found by its fingerprint. Real payments make
   theirs in pay.js, once the money clears. /gift is the pretend payment, and stops when real ones open to everyone. */
function newGift(req, res) {
  readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (PAY === 'on') return answer(410, {});
    if (tooMany(req, 'gift', 10)) return answer(429, {});
    const code = newCode();
    await query('INSERT INTO gifts (id) VALUES ($1)', [idOf(code)]);
    count('gift_made');
    answer(200, { code });
  });
}
function useGift(req, res) {
  readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'open gift', 20)) return answer(429, {});
    const code = cleanCode(d.code);
    if (!code) return answer(200, { state: 'unknown' });
    if (typeof d.device !== 'string' || d.device.length < 16 || d.device.length > 64) return answer(400, {});
    // The same phone may ask twice, in case the first answer got lost on the way
    const q = await query('UPDATE gifts SET used_by = $2, used_at = coalesce(used_at, now()) WHERE id = $1 AND (used_by IS NULL AND NOT cancelled OR used_by = $2) AND (NOT test OR $3) RETURNING used_at = now() AS first, test', [idOf(code), idOf(d.device), PAY === 'test']);
    if (q.rowCount) { if (q.rows[0].first && !q.rows[0].test) count('gift_redeemed'); return answer(200, { state: 'yours' }); }
    const { rows } = await query('SELECT cancelled FROM gifts WHERE id = $1 AND (NOT test OR $2)', [idOf(code), PAY === 'test']);
    answer(200, { state: !rows.length ? 'unknown' : rows[0].cancelled ? 'cancelled' : 'used' });
  });
}
/* ---------- Keeping your Seven safe ----------
   A copy of someone's Seven, found again with their email and a six-digit code. The email itself is never stored, only a
   fingerprint made with KEEP_SECRET, which also locks the copy. So the database alone can't be used to read it, but unlike the
   box, this server can. If KEEP_SECRET is lost or changed, every saved copy is lost with it.
   Any number of devices can be signed in, and each one has its own token. A device says which copy it last had, and can only save
   over that one. If another device has saved since, it's handed the newer copy to blend with its own first (see blend in
   index.html), so nothing's overwritten unseen. The version of a copy is just a fingerprint of what's stored.
   keeps.token and keeps.next are from before 30 December 2026, when only one device could save. They still sign that device in. */
const secretly = (what, v) => crypto.createHmac('sha256', process.env.KEEP_SECRET).update(what + ' ' + v).digest('hex');
const emailOf = v => { const e = String(v || '').trim().toLowerCase(); return e.length <= 120 && /^[^\s@<>,;:"()]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e) ? e : null; };
const lockOf = id => 'keep ' + secretly('lock', id);
async function sendCode(email, code, lang) {
  const tr = wordsIn(lang), once = tr('It works once, for ten minutes. If you didn’t ask for it, you can ignore this email. Don’t share the code with anyone.');
  const r = await fetch(process.env.MAIL_URL || 'https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + process.env.RESEND_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM || 'Seven <hello@feelseven.com>', to: [email], subject: tr('{0} is your Seven code', code),
      text: `${tr('Your code for Seven is {0}', code)}\n\n${once}`,
      html: `<div style="background:#000;color:#e3cdb6;font:17px/1.5 sans-serif;text-align:center;padding:40px 20px"><p style="margin:0">${tr('Your code for Seven')}</p><p style="margin:14px 0;font-size:38px;letter-spacing:8px;color:#ffc460">${code}</p><p style="margin:0;font-size:15px">${once}</p></div>` }) });
  if (!r.ok) console.log('Code email not sent:', r.status);   // never who it was for
  return r.ok ? 'sent' : r.status === 429 ? 'busy' : 'failed';
}
const okKeep = t => typeof t === 'string' && /^[0-9a-f]{64}$/.test(t);
const keepOf = async token => { if (!okKeep(token)) return null; const { rows } = await query('SELECT keep AS id FROM keep_devices WHERE token = $1 UNION SELECT id FROM keeps WHERE token = $1 OR next = $1', [idOf(token)]); return rows.length ? rows[0].id : null; };
const KEEP_MOST = 20;   // devices signed in at once. After that, whichever's been away longest has to sign in again
// Tells this person's other open devices there's something newer. They fetch it themselves, so all this carries is which version
function tellDevices(device, rev) {
  if (typeof device !== 'string' || device.length < 16) return;
  for (const s of wss.clients) if (s.codes && s.device === device && s.readyState === 1) s.send(JSON.stringify({ type: 'keep', rev }));
}
const KEEPING = {
  // The answer is the same whether or not anything is saved under that email, so nobody can check who uses Seven
  '/keep/code': (req, res) => readJson(req, res, async (d, answer) => {
    const email = emailOf(d.email);
    if (!email) return answer(200, { state: 'email' });
    if (tooMany(req, 'keep code', 10)) return answer(429, {});
    await query("DELETE FROM keep_codes WHERE since < now() - interval '1 hour' AND expires_at < now()");
    await query("DELETE FROM keeps WHERE saved_at < now() - (CASE WHEN sealed IS NULL THEN interval '1 day' ELSE interval '2 years' END)");
    const id = secretly('email', email), code = String(crypto.randomInt(1e6)).padStart(6, '0');
    // At most five emails an hour to one address
    const q = await query(`INSERT INTO keep_codes (id, code, expires_at) VALUES ($1, $2, now() + interval '10 minutes') ON CONFLICT (id) DO UPDATE SET code = excluded.code, tries = 0, expires_at = excluded.expires_at,
      sent = CASE WHEN keep_codes.since < now() - interval '1 hour' THEN 1 ELSE keep_codes.sent + 1 END, since = CASE WHEN keep_codes.since < now() - interval '1 hour' THEN now() ELSE keep_codes.since END
      WHERE keep_codes.sent < 5 OR keep_codes.since < now() - interval '1 hour'`, [id, secretly('code ' + id, code)]);
    if (!q.rowCount) return answer(429, {});
    answer(200, { state: await sendCode(email, code, langOf(d.lang)) });
  }, 400),
  '/keep/open': (req, res) => readJson(req, res, async (d, answer) => {
    const email = emailOf(d.email), code = String(d.code || '');
    if (!email || !/^\d{6}$/.test(code)) return answer(200, { state: 'wrong' });
    if (tooMany(req, 'keep open', 40)) return answer(429, {});
    const id = secretly('email', email);
    const { rows } = await query('UPDATE keep_codes SET tries = tries + 1 WHERE id = $1 AND expires_at > now() AND tries < 5 RETURNING code', [id]);
    if (!rows.length) return answer(200, { state: 'old' });
    if (rows[0].code !== secretly('code ' + id, code)) return answer(200, { state: 'wrong' });
    const once = await query('DELETE FROM keep_codes WHERE id = $1 AND code = $2', [id, rows[0].code]);
    if (!once.rowCount) return answer(200, { state: 'old' });
    // A token does nothing until it saves, so backing out changes nothing for the devices already in use
    const token = crypto.randomBytes(32).toString('hex');
    await query('INSERT INTO keeps (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [id]);
    await query('INSERT INTO keep_devices (token, keep) VALUES ($1, $2)', [idOf(token), id]);
    const { sealed, rev } = (await query("SELECT sealed, coalesce(md5(sealed), '') AS rev FROM keeps WHERE id = $1", [id])).rows[0];
    answer(200, { state: 'in', token, rev, saved: sealed ? unseal(lockOf(id), sealed) : null });
  }, 400),
  // Keeps one device in step. rev is the copy it last had, and v is its own, sent only if something's changed there
  '/keep/sync': (req, res) => readJson(req, res, async (d, answer) => {
    if (tooMany(req, 'keep sync', 3000)) return answer(429, {});
    const v = d.v, rev = String(d.rev || '');
    if (!okKeep(d.token) || v !== undefined && (typeof v !== 'string' || !v || v.length > 64000)) return answer(400, {});
    const id = await keepOf(d.token), t = idOf(d.token);
    if (!id) return answer(200, { state: 'moved' });
    // Choosing this device's Seven over the saved one signs the others out, because theirs is someone else now
    if (d.replace === true && v) {
      await query('DELETE FROM keep_devices WHERE keep = $1 AND token <> $2', [id, t]);
      await query('UPDATE keeps SET token = NULL, next = NULL WHERE id = $1', [id]);
    }
    const seen = await query("INSERT INTO keep_devices (token, keep, synced) VALUES ($1, $2, true) ON CONFLICT (token) DO UPDATE SET synced = true, seen_at = now() WHERE NOT keep_devices.synced OR keep_devices.seen_at < now() - interval '1 day'", [t, id]);
    if (seen.rowCount) {
      await query('UPDATE keeps SET saved_at = now() WHERE id = $1', [id]);   // still in use, so the two years start again
      await query('DELETE FROM keep_devices WHERE token IN (SELECT token FROM keep_devices WHERE keep = $1 ORDER BY seen_at DESC OFFSET $2)', [id, KEEP_MOST]);
    }
    if (v) {
      const q = await query("UPDATE keeps k SET sealed = $2, saved_at = now() FROM (SELECT id, sealed IS NULL AS first FROM keeps WHERE id = $1) was WHERE k.id = was.id AND ($3 OR coalesce(md5(k.sealed), '') = $4) RETURNING md5(k.sealed) AS rev, was.first", [id, seal(lockOf(id), v), d.replace === true, rev]);
      if (q.rowCount) {
        if (q.rows[0].first) count('kept_safe');
        // The home-screen app on an iPhone starts with Safari's token, so it asks for one of its own. Signing out of one then leaves the other
        const fresh = d.fresh === true ? crypto.randomBytes(32).toString('hex') : null;
        if (fresh) await query('INSERT INTO keep_devices (token, keep, synced) VALUES ($1, $2, true)', [idOf(fresh), id]);
        tellDevices(d.device, q.rows[0].rev);
        return answer(200, { state: 'kept', rev: q.rows[0].rev, ...(fresh ? { token: fresh } : {}) });
      }
    }
    const { rows } = await query("SELECT sealed, coalesce(md5(sealed), '') AS rev FROM keeps WHERE id = $1", [id]);
    if (!rows.length) return answer(200, { state: 'moved' });
    if (rows[0].rev === rev) return answer(200, { state: 'same' });
    answer(200, { state: 'behind', rev: rows[0].rev, saved: rows[0].sealed ? unseal(lockOf(id), rows[0].sealed) : null });
  }, 200000),
  // For a page from before 30 December 2026, which saves without looking first. It only can while no newer page is keeping this copy, so it
  // can't undo anything. Any other answer makes it try again later, and by then it's loaded the newer page
  '/keep/save': (req, res) => readJson(req, res, async (d, answer) => {
    if (tooMany(req, 'keep save', 1000)) return answer(429, {});
    if (!okKeep(d.token) || typeof d.v !== 'string' || !d.v || d.v.length > 24000) return answer(400, {});
    const id = await keepOf(d.token), t = idOf(d.token);
    if (!id) return answer(200, { state: 'moved' });
    const q = await query('UPDATE keeps SET sealed = $2, saved_at = now(), token = $3, next = NULL WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM keep_devices WHERE keep = $1 AND synced)', [id, seal(lockOf(id), d.v), t]);
    if (!q.rowCount) return answer(200, { state: 'late' });
    await query('DELETE FROM keep_devices WHERE keep = $1 AND token <> $2 AND NOT synced', [id, t]);
    answer(200, { state: 'kept' });
  }, 60000),
  '/keep/out': (req, res) => readJson(req, res, async (d, answer) => {
    if (okKeep(d.token)) {
      const t = idOf(d.token);
      await query('DELETE FROM keep_devices WHERE token = $1', [t]);
      await query('UPDATE keeps SET token = nullif(token, $1), next = nullif(next, $1) WHERE token = $1 OR next = $1', [t]);
    }
    answer(200, { state: 'out' });
  }, 400),
  '/keep/forget': (req, res) => readJson(req, res, async (d, answer) => {
    const id = await keepOf(d.token), q = id ? await query('DELETE FROM keeps WHERE id = $1', [id]) : { rowCount: 0 };
    if (q.rowCount) tellDevices(d.device, '');
    answer(200, { state: q.rowCount ? 'gone' : 'moved' });
  }, 400)
};
const { PAYING, CODES, report } = pay.routes({ query, readJson, tooMany, count, idOf, seal, unseal, lockOf, keepOf, newCode, wordsIn, SITE });
/* ---------- The box ----------
   Somewhere for two phones to leave things for each other when they aren't both open: a yes
   to an invite, or a fresh lamp. Each thing is stored under a long secret only those two phones
   know, locked with that same secret, and thrown away if it isn't refreshed. */
// A first screen only needs to know whose go it is, not every light. For a host with hundreds of boards that's most of the download
function inBrief(k, v) {
  if (k.startsWith('touch:')) return '1';
  if (!k.startsWith('game:')) return v;
  try { const { began, turn, starter, phase, lastAt, stones } = JSON.parse(v); return JSON.stringify({ began, turn, starter, phase, lastAt, stones: Array.isArray(stones) ? stones.slice(0, 1) : stones }); } catch (e) { return v; }
}
function boxes(req, res) {
  readJson(req, res, async (d, answer) => {
    if (!pool) return answer(501, {});
    if (tooMany(req, 'box', 4000)) return answer(429, {});
    const okKey = k => typeof k === 'string' && k.length >= 26 && k.length <= 140;
    const sizeOf = k => k.startsWith('game:') ? 24000 : k.startsWith('touch:') ? 6000 : k.startsWith('piece:') || k.startsWith('carry:') ? 20000 : 1500;
    const put = (Array.isArray(d.put) ? d.put : []).slice(0, 40).filter(p => p && okKey(p.k) && typeof p.v === 'string' && p.v.length <= sizeOf(p.k));
    const get = (Array.isArray(d.get) ? d.get : []).slice(0, 200).filter(okKey), kept = [], got = {}, took = {};
    if (put.length) await query('DELETE FROM box WHERE expires_at < now()');
    for (const p of put) {
      // A piece expires at a fixed time, the end of its seventh day from its first line, so re-saving never extends it
      const piece = p.k.startsWith('piece:'), until = piece ? Number(p.until) : 0;
      if (piece && !(until > Date.now() && until <= Date.now() + 8 * 864e5)) continue;
      // Everyone with an open link knows its code, so where the host's notifications go needs the host's token too
      if (p.k.startsWith('lamp:') && longCode(p.k.slice(5))) { const { rows } = await query('SELECT token FROM hosts WHERE id = $1', [idOf(p.k.slice(5))]); if (rows.length && !(okToken(p.token) && idOf(p.token) === rows[0].token)) continue; }
      const days = p.k.startsWith('game:') ? 365 : p.k.startsWith('carry:') ? 30 : p.k.startsWith('touch:') ? 7 : p.once ? 9 : 90;
      const when = piece ? `$3::timestamptz` : `now() + $3 * interval '1 day'`;
      const q = await query(`INSERT INTO box (id, sealed, expires_at) VALUES ($1, $2, ${when}) ON CONFLICT (id) DO ${p.once ? 'NOTHING' : 'UPDATE SET sealed = excluded.sealed, expires_at = excluded.expires_at'}`, [idOf(p.k), seal(p.k, p.v), piece ? new Date(until) : days]);
      if (q.rowCount) { kept.push(p.k); if (p.k.startsWith('touch:')) count('touch_left'); if (p.k.startsWith('join:') && p.v !== 'cancelled') count('invite_accepted'); }
    }
    if (get.length) {
      const { rows } = await query('SELECT id, sealed FROM box WHERE id = ANY($1) AND expires_at > now()', [get.map(idOf)]);
      // A game has no time limit. It's only cleared away once neither of them has opened Seven for a year, so looking at one keeps it
      const games = get.filter(k => k.startsWith('game:')).map(idOf);
      if (games.length) await query("UPDATE box SET expires_at = now() + interval '365 days' WHERE id = ANY($1) AND expires_at > now() AND expires_at < now() + interval '335 days'", [games]);
      for (const k of get) { const row = rows.find(x => x.id === idOf(k)); if (row) got[k] = d.brief === true ? inBrief(k, unseal(k, row.sealed)) : unseal(k, row.sealed); }
    }
    // A touch that was left is handed over once, and deleted in the same moment
    for (const k of (Array.isArray(d.take) ? d.take : []).slice(0, 4).filter(k => okKey(k) && !k.startsWith('lamp:'))) {
      const { rows } = await query('DELETE FROM box WHERE id = $1 RETURNING sealed, expires_at > now() AS good', [idOf(k)]);
      if (rows.length && rows[0].good) took[k] = unseal(k, rows[0].sealed);
    }
    answer(200, { kept, got, took });
  }, 60000);
}
// What a chat app shows when an invite is sent: who it's from and what to do. A person's browser runs the script and goes straight
// on to the app. Chat apps only read the top, so making a preview doesn't count as opening the invite. Apple's runs scripts, so
// the known ones aren't given it
const PREVIEWS = /facebookexternalhit|facebot|twitterbot|whatsapp\/|slackbot|slack-img|discordbot|telegrambot|linkedinbot|skypeuripreview|googlebot|bingbot|applebot|redditbot|embedly|iframely|vkshare|line-poker|kakaotalk-scrap/i;
function inviteCard(payload, preview) {
  let name = '', played = false, open = false, going = false, lang = 'en';   // an open link's boards start with the host's first lights down, so it counts as played too
  try { const p = JSON.parse(Buffer.from(payload, 'base64url').toString()); name = String(p[1] || '').trim().slice(0, 24); going = p[0] === 2; if (going) lang = langOf(p[10]); else { open = !!p[11]; played = !!(p[10] || open); lang = langOf(p[12]); } } catch (e) {}
  const tr = wordsIn(lang), title = going ? name ? tr('{0} is waiting for your go', name) : tr('It’s your go in Seven.') : name ? tr('{0} wants to play', name) : tr('You’re invited to play'), text = going ? tr('Tap to carry on your game.') : tr(played ? 'They’ve gone first, so it’s your go.' : 'A game for two.') + ' ' + tr('Playing is free.'), to = /^[\w-]+$/.test(payload) ? '/#i=' + payload : '/?invite=gone';
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#000000">
<title>${safe(title)}</title><meta name="description" content="${safe(text)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Seven"><meta property="og:title" content="${safe(title)}"><meta property="og:description" content="${safe(text)}">
<meta property="og:image" content="${SITE}/share.jpg?v=2"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="The word Seven above a row of seven lights, four amber and three green, on black">
<meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/favicon-32.png?v=5" type="image/png">
<style>body{margin:0;background:#000;color:#c9a184;font:17px sans-serif;text-align:center;padding-top:40vh}a{color:inherit}</style></head><body>${preview ? `<a href="${to}">${tr('Open Seven')}</a>` : `<script>
try { fetch('/count', { method: 'POST', body: '{"what":"${going ? 'link_opened' : 'invite_opened'}"}', keepalive: true }).catch(function () {}); } catch (e) {}
${open ? `try { if (!localStorage.getItem('ft-open-seen') && !localStorage.getItem('ft-host')) { localStorage.setItem('ft-open-seen', '1'); fetch('/count', { method: 'POST', body: '{"what":"open_opened"}', keepalive: true }).catch(function () {}); } } catch (e) {}
` : ''}location.replace('${to}');
</script><noscript><a href="${to}">${tr('Open Seven')}</a></noscript>`}</body></html>`;
}
async function openInvite(req, res, raw) {
  const go = to => { res.writeHead(302, { Location: to, 'Cache-Control': 'no-store' }); res.end(); };
  const code = cleanCode(raw);
  if (!code) return go('/?invite=gone');
  if (!pool || tooMany(req, 'open', 600)) return go('/?invite=busy');
  try {
    const { rows } = await query('SELECT sealed FROM invites WHERE id = $1 AND expires_at > now()', [idOf(code)]);
    if (!rows.length) return go('/?invite=gone');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    res.end(inviteCard(unseal(code, rows[0].sealed), PREVIEWS.test(req.headers['user-agent'] || '')));
  } catch (e) { console.log('Invite problem:', e.message); go('/?invite=busy'); }
}

/* ---------- Reaching someone ----------
   The sender's phone supplies the address and key its person gave it.
   Only the real notification services can be contacted. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
const recent = new Map(); // address -> time of last reach
// While a phone's off, a newer notification replaces an older one on the same topic. One topic per person, so people never replace each other
const topicOf = (kind, room) => crypto.createHash('sha256').update(`${kind} ${String(room).slice(0, 32)}`).digest('base64url').slice(0, 32);

function reach(req, res) {
  let body = '';
  const done = (code, state) => {
    if (res.writableEnded) return;
    if (['sent', 'off', 'wait', 'failed'].includes(state)) count('reach_' + state);
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ state }));
  };
  req.setEncoding('utf8');
  req.on('data', d => {
    body += d;
    if (body.length > 6000) { done(413, 'bad'); req.destroy(); }
  });
  req.on('end', async () => {
    try {
      const { card, name, room, join, touch, game } = JSON.parse(body);
      const to = new URL(card.sub.endpoint);
      if (to.protocol !== 'https:' || to.port || !PUSH_HOSTS.test(to.hostname)) return done(400, 'bad');
      const now = Date.now();
      for (const [k, t] of recent) if (now - t > 15000) recent.delete(k);
      // One notification per connection every 15 seconds, so nobody can be pestered. Goes on a board can come quicker, so theirs is 3
      const once = to.href + ' ' + String(join ? join.code : room).slice(0, 40) + (touch ? ' touch' : '') + (game ? ' game ' + String(game).slice(0, 12) : '');
      if (now - (recent.get(once) || 0) < (game ? 3000 : 15000)) return done(429, 'wait');
      recent.set(once, now);
      const text = (v, n) => String(v || '').slice(0, n);
      const out = { name: text(name, 24), room: text(room, 32) };
      if (touch) out.touch = true;
      if (game) out.game = text(game, 12);
      // Accepting an invite carries the new person's own details to the inviter's phone
      if (join) out.join = { colour: colourOf(join.colour), code: text(join.code, 40), who: text(join.who, 64), key: text(join.key, 60),
        sub: join.sub ? { endpoint: text(join.sub.endpoint, 1000), p256dh: text(join.sub.p256dh, 100), auth: text(join.sub.auth, 40) } : undefined };
      const ecdh = crypto.createECDH('prime256v1');
      ecdh.setPrivateKey(Buffer.from(String(card.key), 'base64url'));
      await webpush.sendNotification(
        { endpoint: to.href, keys: { p256dh: String(card.sub.p256dh), auth: String(card.sub.auth) } },
        JSON.stringify(out),
        { vapidDetails: { subject: SITE, publicKey: ecdh.getPublicKey().toString('base64url'), privateKey: String(card.key) },
          TTL: join || touch || game ? 7 * 86400 : 120, urgency: 'high', timeout: 8000, ...(join ? {} : { topic: topicOf(game ? 'game' : touch ? 'touch' : 'reach', room) }) }
      );
      if (touch && !game || game === 'light') count('touch_notified');
      done(200, 'sent');
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) return done(200, 'off');
      console.log('Reach failed:', e.statusCode || e.message);
      done(502, 'failed');
    }
  });
}

/* ---------- Rooms ---------- */
const wss = new WebSocketServer({ server, maxPayload: 24576 });
const rooms = new Map(); // room code -> Set of connected phones

const colourOf = v => Number.isInteger(v) && v >= 0 && v < 7 ? v : null;

/* ---------- Who's here ----------
   While the app is open, a phone says which connections it has. Two people see each
   other as here whenever they share a private connection and the app is open. */
const watching = new Map(); // connection code -> Set of phones

function tellWatchers(codes) {
  const phones = new Set();
  for (const c of codes) for (const s of watching.get(c) || []) phones.add(s);
  for (const s of phones) {
    if (s.readyState !== 1) continue;
    const looks = {};
    for (const c of s.codes) {
      const o = [...(watching.get(c) || [])].find(o => o.device !== s.device);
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
}
function watch(ws) {
  ws.codes = []; ws.lampOn = false; ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', msg => {
    try {
      const d = JSON.parse(msg);
      // Asking someone who has Seven open to come and dance. It only goes to the other phone on a connection you both have
      if (d.type === 'dance') {
        const code = String(d.room || '').slice(0, 32);
        if (!ws.codes.includes(code) || Date.now() - (ws.askedAt || 0) < 300) return;
        ws.askedAt = Date.now();
        for (const s of watching.get(code) || []) if (s.device !== ws.device && s.readyState === 1) s.send(JSON.stringify({ type: 'dance', room: code, act: String(d.act || '').slice(0, 8) }));
        // Answered on one of your devices, so your others stop asking
        if (d.act === 'yes' || d.act === 'no') for (const s of watching.get(code) || []) if (s !== ws && s.device && s.device === ws.device && s.readyState === 1) s.send(JSON.stringify({ type: 'dance', room: code, act: 'stop' }));
        return;
      }
      if (d.type !== 'watch' || !Array.isArray(d.rooms)) return;
      ws.lampOn = d.lamp === true; ws.name = String(d.name || '').slice(0, 24); ws.colour = colourOf(d.colour);
      setWatch(ws, [...new Set(d.rooms.slice(0, 600).map(c => String(c).slice(0, 32)))]);
    } catch {}
  });
  ws.on('close', () => setWatch(ws, []));
}

wss.on('connection', (ws, req) => {
  ws.on('error', () => {});
  const url = addressOf(req);
  if (!url) return ws.close();
  const code = (url.searchParams.get('room') || '').slice(0, 32);
  ws.device = (url.searchParams.get('device') || '').slice(0, 40);
  if (url.searchParams.has('watch')) return watch(ws);
  if (!code) return ws.close();

  if (!rooms.has(code)) rooms.set(code, new Set());
  const room = rooms.get(code);

  // The same phone coming back replaces its old connection. So does the same person on another device, and 4001 tells the first not to fight for it
  if (ws.device) for (const s of room) if (s.device === ws.device) { room.delete(s); s.close(4001, 'elsewhere'); setTimeout(() => s.terminate(), 2000).unref(); }

  // Only two people per room
  if (room.size >= 2) {
    count('room_full');
    ws.send(JSON.stringify({ type: 'full' }));
    return ws.close();
  }

  room.add(ws);
  count('phone_joined');
  if (room.size === 2) count('room_paired');
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  for (const s of room) s.send(JSON.stringify({ type: 'joined', others: room.size - 1 }));

  const pass = out => { for (const s of room) if (s !== ws && s.readyState === 1) s.send(JSON.stringify(out)); };
  ws.on('message', msg => {
    let d;
    if (msg.length > 4096) return;   // only a host's list of people is ever longer, and that's not sent here
    try { d = JSON.parse(msg); } catch { return; }
    if (!d || typeof d !== 'object') return;
    if (d.type === 'down') count('live_touch_started');
    if (d.type === 'down' || d.type === 'move' || d.type === 'up') {
      pass({ type: d.type, id: Number(d.id) || 0, x: Number(d.x) || 0, y: Number(d.y) || 0 });
    } else if (d.type === 'hello') {
      pass({ type: 'hello', who: String(d.who || '').slice(0, 64), colour: colourOf(d.colour) });
    } else if (d.type === 'game') {
      // Tells the other phone the board has changed. Only two short names are passed on
      pass({ type: 'game', g: String(d.g || '').slice(0, 8), act: String(d.act || '').slice(0, 8) });
    } else if (d.type === 'lights') {
      // The lights someone's laid out but not confirmed, as squares from 0 to 48. Never more than a go's worth
      const at = Array.isArray(d.at) ? d.at.slice(0, 3) : [];
      if (at.every(n => Number.isInteger(n) && n >= 0 && n < 49)) pass({ type: 'lights', began: Number(d.began) || 0, n: Number(d.n) || 0, at });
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

/* ---------- Stats ----------
   Daily totals, for learning how Seven is used and what to improve. Open /stats?key=... once
   STATS_KEY is set in Render. Without the key, or without a database, the page isn't there at all.
   Add &format=json for the raw numbers. What it looks like is in stats-page.js. */
const safe = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
async function stats(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const want = Buffer.from(process.env.STATS_KEY || ''), given = Buffer.from(url.searchParams.get('key') || '');
  const right = pool && want.length && given.length === want.length && crypto.timingSafeEqual(given, want);
  if (!right || tooMany(req, 'stats', 300)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  try {
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const { rows } = await query('SELECT day::text AS day, event, n FROM daily_stats WHERE day >= $1', [since]);
    const ever = Object.fromEntries((await query("SELECT event, sum(n)::int AS n FROM daily_stats WHERE event LIKE 'week\\_%' OR event LIKE 'open\\_%' GROUP BY event")).rows.map(r => [r.event, r.n]));
    const faults = (await query('SELECT what, phone, max(day)::text AS last, string_agg(DISTINCT version, \', \') AS versions, sum(n)::int AS n FROM problems WHERE day >= $1 GROUP BY what, phone ORDER BY max(day) DESC, sum(n) DESC LIMIT 50', [since])).rows;
    const byDay = {};
    for (const r of rows) (byDay[r.day] ||= {})[r.event] = r.n;
    const only = p => Object.fromEntries(Object.entries(ever).filter(([e]) => e.startsWith(p)));
    if (url.searchParams.get('format') === 'json') {
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ days: byDay, weeks: only('week_'), open: only('open_'), problems: faults }));
    }
    const codes = await report(KEEP);
    res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(statsPage({ days: byDay, ever, faults, today: today(), host: hostKey(), codes }));
  } catch (e) {
    console.log('Stats problem:', e.message);
    res.writeHead(500, { ...headers, 'Content-Type': 'text/plain' });
    res.end('Could not load the stats.');
  }
}
// On a restart or deploy, save what's waiting first (but never hang the shutdown for long)
process.on('SIGTERM', () => {
  Promise.race([Promise.all([saveTally(), saveProblems()]), new Promise(r => setTimeout(r, 5000))]).finally(() => process.exit(0));
});

server.listen(PORT, () => {
  console.log(`Seven is running on port ${PORT}`);
  if (pool) query('SELECT 1').then(() => console.log('Short links: on'), e => console.log('Short links: database not reachable,', e.message));
  else console.log('Short links: off, DATABASE_URL is not set');
  console.log('Payments:', { '': 'pretend', test: 'pretend cards, on your phone only', try: 'real cards, on your phone only', on: 'real, for everyone' }[PAY], pay.missing ? '(STRIPE_KEY is set, but STRIPE_HOOK or STATS_KEY is missing or wrong)' : '');
});
