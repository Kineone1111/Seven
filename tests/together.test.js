// Things that only went wrong when features met: a second game, a crowd that keeps changing, two invites at once, and what someone holding an open link can reach
const { launch, U } = require('./lib'), net = require('net'), crypto = require('crypto'), { Pool } = require('pg');
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const make = async (seed = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); for (const k in { 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', ...s }) localStorage.setItem(k, { 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', ...s }[k]); } }, seed); return p; };
  const until = async (p, f, ms = 12000, x) => { for (let i = 0; i < ms / 200; i++) { try { if (await p.evaluate(f, x)) return true; } catch (e) {} await p.waitForTimeout(200); } return false; };
  const hex = (n, c = 16) => Array.from({ length: n }, () => Math.floor(Math.random() * c).toString(16)).join(''), roomy = () => hex(26).toUpperCase();
  const post = async (where, body, ip) => { const r = await fetch(U + where, { method: 'POST', body: JSON.stringify(body), headers: ip ? { 'x-forwarded-for': ip } : {} }); return { status: r.status, ...(await r.json()) }; };
  const board = (room, o) => post('/box', { put: [{ k: ('game:' + room + ':outshine').padEnd(26, '.'), v: JSON.stringify({ g: 'outshine', lastAt: Date.now(), v: 1, bright: [], head: 2, middle: true, last: [], ...o }) }] });

  // A game has no time limit. One from two months ago is still there, can be played, and is kept for as long as someone opens Seven
  { const db = new Pool({ connectionString: process.env.TEST_DB }), room = roomy(), who = hex(32), mine = hex(32), id = crypto.createHash('sha256').update('seven-id ' + ('game:' + room + ':outshine').padEnd(26, '.')).digest('hex'), DAY = 864e5;
    const lasts = async () => { const { rows } = await db.query('SELECT expires_at FROM box WHERE id = $1', [id]); return rows.length ? Math.round((rows[0].expires_at - Date.now()) / DAY) : 0; };
    const old = { began: Date.now() - 60 * DAY, lastAt: Date.now() - 50 * DAY, starter: mine, turn: mine, phase: 'place', stones: [0, 1, 2, 3, 4].map(x => ({ x, y: 3, who: x > 1 ? who : mine, c: x > 1 ? 4 : 0 })) };
    await board(room, old); ok('a game is kept for a year', await lasts() === 365, await lasts());
    await db.query("UPDATE box SET expires_at = now() + interval '1 day' WHERE id = $1", [id]);   // one saved while boards still ran out
    const p = await make({ 'ft-name': 'Ana', 'ft-me': mine, 'ft-people': JSON.stringify([{ name: 'Bo', room, who, colour: 4 }]) }); await p.goto(U + '/');
    ok('two months on it’s still your go', await until(p, () => atHome && /Your go/.test($('orbs').innerText)) && !/last day/i.test(await p.evaluate(() => $('orbs').innerText))); ok('and opening Seven keeps it another year', await lasts() === 365, await lasts());
    await p.goto(U + '/?go&room=' + room); ok('it opens where you left it', await until(p, () => boardOn() && ag.stones.length === 5) && await p.evaluate(b => ag.began === b, old.began));
    await p.evaluate(() => { let d = []; for (let i = 0; i < agDue(); i++) { agDraft = d; const q = agOpen(agView())[0]; d = [...d, { x: q.x, y: q.y }]; } agDraft = d; confirmMove(); });
    ok('and your go is saved', await until(p, async () => { const a = await boxed([], [agKey()]), d = read(a.got[agKey()]); return d.stones.length === 8 && d.turn !== me; })); await p.context().close(); await db.end(); }

  // The end of a second game. The first screen used to go on saying "See who won" for good, because the new board still says how the one before it ended
  { const room = roomy(), who = hex(32), mine = hex(32), first = Date.now() - 5e6, began = Date.now() - 1e6, stones = Array.from({ length: 49 }, (_, i) => ({ x: i % 7, y: Math.floor(i / 7), who: i < 25 ? mine : who, c: i < 25 ? 0 : 4 }));
    await board(room, { began, starter: who, turn: who, phase: 'done', winner: mine, stones, before: { began: first, winner: who, points: [20, 45] } });
    const p = await make({ 'ft-name': 'Ana', 'ft-me': mine, 'ft-people': JSON.stringify([{ name: 'Bo', room, who, colour: 4 }]), ['ft-ended-' + room]: String(first) });
    await p.goto(U + '/'); ok('a second game that’s over says so', await until(p, () => /See who won/.test($('orbs').textContent)));
    await p.click('.orb:not(.me):not(.add)'); ok('its end is shown', await until(p, () => boardOn() && ag.phase === 'done')); await p.waitForTimeout(400); await p.click('#leave'); await until(p, () => atHome && goesKnown);
    ok('and once seen, it’s over', await until(p, () => /Start game/.test($('orbs').textContent)), await p.evaluate(() => $('orbs').textContent));
    await p.context().close(); }
  // Missing the end of one game still counts the win, and the next one's end is still news
  { const room = roomy(), who = hex(32), mine = hex(32), first = Date.now() - 5e6, began = Date.now() - 1e6;
    await board(room, { began, starter: mine, turn: mine, phase: 'place', stones: [], before: { began: first, winner: mine, points: [20, 45] } });
    const p = await make({ 'ft-name': 'Ana', 'ft-me': mine, 'ft-people': JSON.stringify([{ name: 'Bo', room, who, colour: 4 }]) });
    await p.goto(U + '/?go&room=' + room); ok('a win you missed is still told and still counts', await until(p, () => boardOn() && agWins() === 1 && /You won the last one, 45–20/.test($('trail-note').textContent)), await p.evaluate(() => $('trail-note').textContent));
    await p.context().close(); }

  // Sharing the result of a game they gave up while they were ahead
  { const room = roomy(), who = hex(32), mine = hex(32), stones = [0, 1, 2, 3, 4].map(x => ({ x, y: 3, who: x ? who : mine, c: x ? 4 : 0 }));
    const p = await make({ 'ft-name': 'Ana', 'ft-me': mine, 'ft-people': JSON.stringify([{ name: 'Bo', room, who, colour: 4 }]) }), words = o => p.evaluate(async o => { ag = { ...ag, ...o }; const all = [], was = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { all.push(t); }; await resultCard(); CanvasRenderingContext2D.prototype.fillText = was; agShowAll(); return { says: all[0], hidden: $('share-result').hidden }; }, o);
    await board(room, { began: Date.now() - 1e6, starter: who, turn: who, phase: 'done', winner: mine, gaveUp: who, stones }); await p.goto(U + '/?go&room=' + room); await until(p, () => boardOn());
    const won = await words({}); ok('the picture says you won when they gave up', /^I won$/.test(won.says) && !won.hidden, won); const lost = await words({ winner: who, gaveUp: mine }); ok('there’s no picture of giving up', lost.hidden, lost); await p.context().close(); }

  // Two invites at once: leaving one half made with the phone's own back button, then starting another
  { const p = await make({ 'ft-name': 'Ana', 'ft-people': JSON.stringify([{ name: 'Lib', room: roomy(), who: hex(32), colour: 4 }]) }), start = async name => { await p.evaluate(() => addSomeone()); await p.fill('#ask-name', name); await p.click('#ask-yes'); await until(p, () => boardOn() && inviteSetUp()); };
    await p.goto(U + '/'); await start('Bo'); await p.goto(U + '/'); await start('Cy'); await p.goto(U + '/'); await until(p, () => atHome && invites.length === 2);
    const first = await p.evaluate(() => invites.find(i => i.name === 'Bo').room); await p.locator('.orb', { hasText: 'Bo' }).click();
    ok('an invite is never sent before its first lights are down', await until(p, r => room === r && boardOn() && inviteSetUp() && agDue() === 2, 6000, first), await p.evaluate(() => $('ask-title').textContent));
    await p.context().close(); }

  // A host with a crowd
  const key = (/#host=([0-9a-f]{64})/.exec(await (await fetch(U + '/stats?key=test-key')).text()) || [])[1];
  const tom = await make({ 'ft-name': 'Tom' }); await tom.goto(U + '/#host=' + key); await until(tom, () => /Play lots/.test($('ask-title').textContent) && !$('ask').hidden); await tom.click('#ask-yes'); await until(tom, () => !!hosting() && !$('crowd').hidden);
  const host = await tom.evaluate(() => hosting()), come = (n, from) => Promise.all(Array.from({ length: n }, (_, i) => post('/open/join', { code: host.code, device: hex(32), v: JSON.stringify({ name: 'P' + (from + i), room: roomy(), who: hex(32), colour: i % 7 }) }, `10.${from}.0.${i}`)));
  await come(2, 1); await tom.evaluate(() => collectOpen());
  // Taps while the list is being redrawn, as it is whenever anyone comes or goes
  const at = await tom.evaluate(() => { const r = document.querySelector('#crowd-list .row').getBoundingClientRect(); return [r.left + 80, r.top + 20]; });
  await tom.mouse.move(...at); await tom.mouse.down(); await tom.evaluate(() => showHome()); await tom.mouse.up(); ok('a tap still opens their board while the list changes', await until(tom, () => !!room && !atHome, 2500), await tom.evaluate(() => $('ask').hidden ? 'nothing happened' : $('ask-title').textContent));
  await tom.goto(U + '/'); await until(tom, () => crowd().length === 2); await tom.evaluate(() => { $('ask').hidden = true; openCrowd(); });
  // Once it knows whose go each board is, and measured again, because "Play P1" can come in above the list and push it down
  await until(tom, () => goesKnown && crowdAt > 0); await tom.waitForTimeout(200);
  const now = await tom.evaluate(() => { const r = document.querySelector('#crowd-list .row').getBoundingClientRect(); return [r.left + 80, r.top + 20]; });
  await tom.mouse.move(...now); await tom.mouse.down(); await tom.mouse.move(now[0], now[1] + 3); await tom.waitForTimeout(700); await tom.mouse.up(); ok('holding still opens the sheet', await tom.evaluate(() => !$('ask').hidden && !$('ask-alt').hidden)); await tom.evaluate(() => { $('ask').hidden = true; });
  ok('and the list catches up afterwards', await tom.evaluate(async () => { people[0].called = 'Zoe'; showHome(); await new Promise(r => setTimeout(r, 50)); return /Zoe/.test($('crowd-list').textContent); }));
  // Changing the link while the list is on its way
  await tom.evaluate(async () => { const real = gifting; gifting = async (w, b) => { const a = await real(w, b); if (w === '/open/joins') store.set('ft-host', JSON.stringify({ ...hosting(), hello: 1 })); return a; }; await collectOpen(); gifting = real; }); ok('a drawing added meanwhile isn’t forgotten', await tom.evaluate(() => hosting().hello === 1));
  // Hundreds joined since last time, and the page goes before they've all been fetched
  for (let i = 0; i < 13; i++) await come(20, 10 + i);
  await tom.evaluate(async () => { const real = gifting; let n = 0; gifting = (w, b) => w === '/open/joins' && n++ ? new Promise(() => {}) : real(w, b); collectOpen(); await new Promise(r => setTimeout(r, 1200)); }); await tom.goto(U + '/');
  ok('nobody who joined is lost if you leave while they arrive', await until(tom, () => crowd().length === 262, 6000), await tom.evaluate(() => crowd().length));

  // Everyone with the link knows its code, so the code alone mustn't be enough to change where the host's notifications go
  const lamp = async () => (await post('/box', { get: ['lamp:' + host.code] })).got['lamp:' + host.code]; await tom.evaluate(() => syncCards()); const was = await lamp();
  await post('/box', { put: [{ k: 'lamp:' + host.code, v: JSON.stringify({ name: 'Mallory' }) }] }); ok('nobody with the link can pose as the host', !!was && await lamp() === was, await lamp());
  await tom.evaluate(() => { store.set('ft-name', 'Tommy'); store.del('ft-crowd-at'); return syncCards(); }); ok('the host still can change it', /Tommy/.test(await lamp()), await lamp());
  // Making a link on one device and then bringing a saved Seven onto it
  { const p = await make({ 'ft-name': 'Tom', 'ft-host': JSON.stringify(host) }); await p.goto(U + '/'); await p.evaluate(() => { people = []; gotIn({ token: 'a'.repeat(64), saved: JSON.stringify([['ft-me', 'b'.repeat(32)], ['ft-people', JSON.stringify([{ name: 'Lib', room: 'ABCDEF0123456789ABCDEF0123', who: 'x' }])]]) }, 't@x'); });
    ok('signing in never drops an open link without asking', await until(p, () => !$('ask').hidden && /Which one/.test($('ask-title').textContent) && /open link/.test($('ask-text').textContent), 3000), await p.evaluate(() => $('ask-text').textContent)); await p.context().close(); }

  // A name with an accent, split in two on its way to the server
  { const u = new URL(U), k = 'join:' + roomy() + 'accent', body = Buffer.from(JSON.stringify({ put: [{ k, v: 'Zoë' }] })), cut = body.indexOf(Buffer.from('ë')) + 1;
    await new Promise(done => { const s = net.connect(u.port, u.hostname, () => { s.setNoDelay(true); s.write(`POST /box HTTP/1.1\r\nHost: x\r\nConnection: close\r\nContent-Length: ${body.length}\r\n\r\n`); s.write(body.subarray(0, cut)); setTimeout(() => s.write(body.subarray(cut)), 300); }); s.on('data', () => {}); s.on('close', done); s.on('error', done); });
    ok('accents survive the journey', (await post('/box', { get: [k] })).got[k] === 'Zoë', (await post('/box', { get: [k] })).got[k]); }
  // The address Cloudflare vouches for is the one that counts, because anyone can write the other one
  { let last; for (let i = 0; i < 62; i++) last = await (await fetch(U + '/health', { headers: { 'cf-connecting-ip': '198.51.100.9', 'x-forwarded-for': '10.9.9.' + i } })).text(); ok('limits can’t be dodged by making up an address', /too often/.test(last), last); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
