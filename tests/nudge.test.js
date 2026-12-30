// While you wait for someone's go, the board says when you can nudge them, and then the button takes over
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS, H = 36e5;
(async () => {
  const b = await launch(); let bad = 0, n = 0; const ok = (t, v, x) => { console.log(v ? 'PASS' : 'FAIL', t, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const WHO = 'abcd1234abcd1234abcd1234abcd1234', ME = 'eeee1234abcd1234abcd1234abcd1234', sub = { endpoint: 'https://fcm.googleapis.com/x', p256dh: 'p', auth: 'a' };
  // ago: hours since your go. nudged: hours since you last nudged. reach: whether they have notifications on
  const make = async ({ ago = 3, nudged, reach = true, mine = false, size = { width: 412, height: 732 }, lang = 'en', name = 'Libby' }) => {
    const ROOM = 'BEEF' + Date.now().toString(16).toUpperCase().padStart(16, '0') + String(100000 + n++), at = Date.now() - ago * H;
    const c = await b.newContext({ viewport: size, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: size.width < 800, hasTouch: size.width < 800, serviceWorkers: 'block', locale: 'en-GB' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    const seed = { 'ft-me': ME, 'ft-name': 'Tom', 'ft-lang': lang, 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-people': JSON.stringify([{ name, room: ROOM, who: WHO, colour: 4, ...(reach ? { sub, key: 'k' } : {}) }]), ...(nudged === undefined ? {} : { ['ft-nudge-' + ROOM]: String(Date.now() - nudged * H) }) };
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); for (const k in s) localStorage.setItem(k, s[k]); }, seed);
    const stones = [[3, 3, WHO], [2, 3, WHO], [4, 3, ME], [1, 3, ME], [5, 3, ME]].map(([x, y, who]) => ({ x, y, who, c: who === ME ? 0 : 4 }));
    await fetch(U + '/box', { method: 'POST', body: JSON.stringify({ put: [{ k: ('game:' + ROOM + ':outshine').padEnd(26, '.'), v: JSON.stringify({ g: 'outshine', v: 2, began: at - H, lastAt: at, starter: WHO, turn: mine ? ME : WHO, phase: 'place', head: 2, middle: true, stones, last: [], bright: [] }) }] }) });
    await p.goto(U + '/?room=' + ROOM); for (let i = 0; i < 50 && !await p.evaluate(() => boardOn() && !!ag.stones.length).catch(() => false); i++) await p.waitForTimeout(200); await p.waitForTimeout(300); return p; };
  const see = p => p.evaluate(() => { const t = $('trail-note'), g = agGeom(), q = document.createRange(); q.selectNodeContents(t); const beside = wordsBeside(); return { words: t.innerText, button: !$('nudge').hidden, clear: beside || [...q.getClientRects()].every(r => r.bottom <= g.top + 2) && t.scrollWidth <= innerWidth }; });
  const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/nudge-${name}.png` }); } };
  let p, s;
  for (const [ago, says] of [[0.01, 'Nudge in 24 hours'], [19, 'Nudge in 5 hours'], [22.8, 'Nudge in 1 hour'], [23.5, 'Nudge in less than an hour']]) { p = await make({ ago }); s = await see(p); ok(`${ago} hours after your go: ${says}`, s.words.split('\n').includes(says) && !s.button && s.clear, s); if (ago === 19) await shot(p, 'phone'); await p.context().close(); }
  p = await make({ ago: 25 }); s = await see(p); ok('after a day, the button instead', s.button && !/Nudge/.test(s.words), s); await shot(p, 'ready');
  await p.evaluate(() => { notify = async () => 'sent'; return sendNudge(); }); await p.waitForTimeout(300); s = await see(p); ok('once sent, it counts down again', /Nudge in 24 hours/.test(s.words) && !s.button, s); await p.context().close();
  p = await make({ ago: 23.9999 }); s = await see(p); await p.waitForTimeout(1500); await p.evaluate(() => { ag.lastAt = Date.now() - 864e5 - 5; }); await p.waitForTimeout(1500); s = await see(p); ok('the button arrives while you’re looking', s.button && !/Nudge/.test(s.words), s); await p.context().close();
  p = await make({ ago: 50, nudged: 20 }); s = await see(p); ok('counted from the last nudge too', /Nudge in 4 hours/.test(s.words) && !s.button, s); await p.context().close();
  p = await make({ reach: false }); s = await see(p); ok('nothing promised if a nudge can’t reach them', !/Nudge/.test(s.words) && !s.button, s); await p.context().close();
  p = await make({ mine: true }); s = await see(p); ok('nothing on your own go', !/Nudge/.test(s.words), s); await p.context().close();
  p = await make({}); await p.evaluate(() => { online.add(roomKey); agShowAll(); }); s = await see(p); ok('nor while they have Seven open', !/Nudge/.test(s.words), s); await p.context().close();
  for (const [w, h] of [[320, 460], [375, 553], [390, 615]]) { p = await make({ ago: 19, size: { width: w, height: h } }); s = await see(p); ok(`left out where there’s no room, ${w}×${h}`, !/Nudge/.test(s.words) && s.clear, s); await p.context().close(); }
  for (const [w, h] of [[320, 568], [360, 600], [360, 640], [412, 915], [1440, 900]]) { p = await make({ ago: 19, size: { width: w, height: h }, name: 'Maximiliana Rose' }); s = await see(p); ok(`fits ${w}×${h}`, /Nudge in 5 hours/.test(s.words) && s.clear, s); if (w === 1440) await shot(p, 'computer'); await p.context().close(); }
  for (const lang of ['de', 'es', 'fr', 'pt']) { p = await make({ ago: 23.5, size: { width: 320, height: 568 }, lang }); s = await see(p); ok(`fits a small phone in ${lang}`, s.clear && s.words.includes(await p.evaluate(() => tr('Nudge in less than an hour'))), s); await p.context().close(); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
