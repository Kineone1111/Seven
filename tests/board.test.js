// Colours, the Dance star and the words above the board, on a normal and a small phone
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789ABCDEF0123', WHO = 'abcd1234abcd1234';
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  let last; const make = async (w, h, extra) => { if (last) await last.close(); const box = {}, ctx = last = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await ctx.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.route('**/box', async r => { const q = r.request().postDataJSON(), got = {}, kept = []; for (const x of q.put || []) { box[x.k] = x.v; kept.push(x.k); } for (const k of q.get || []) if (box[k]) got[k] = box[k]; await r.fulfill({ json: { got, took: {}, kept } }); });
    await p.addInitScript(([ROOM, WHO, extra]) => { if (localStorage.getItem('seed')) return; localStorage.setItem('seed', 1); localStorage.setItem('ft-people', JSON.stringify([{ name: 'Lib', room: ROOM, who: WHO, colour: 4 }])); localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); for (const k in extra) localStorage.setItem(k, extra[k]); }, [ROOM, WHO, extra]);
    await p.goto(U + '/?go&room=' + ROOM); await p.waitForTimeout(3500); return p; };
  // Colours are earned by winning
  const look = () => p.evaluate(() => { openMe(); const r = { colour: COLOURS[myColour], board: COLOURS[agColour()], earned: earned.map(n => COLOURS[n]).join(), open: document.querySelectorAll('#me-colours button:not(.locked)').length, locked: document.querySelectorAll('#me-colours .locked').length, says: $('me-earn').textContent }; $('me').hidden = true; return r; });
  let p = await make(390, 844, {}), r = await look();
  ok('a new player has one colour', r.colour === 'Amber' && r.open === 1 && r.locked === 6, r.says);
  await p.evaluate(() => { setColour(5); $('me-colours').children[5].click(); }); ok('a locked colour can’t be used', (await look()).colour === 'Amber');
  await p.evaluate(() => { agWon(123); agWon(123); }); r = await look();
  ok('a win earns one, once per board', r.earned === 'Amber,Coral' && r.colour === 'Coral' && r.board === 'Coral', await p.evaluate(() => $('ask-title').textContent + ' / ' + $('ask-text').textContent.replace(/\n+/g, ' ')));
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/won.png' });
  await p.evaluate(() => { $('ask-alt').click(); $('me-colours').children[0].click(); }); r = await look(); ok('earned ones can be swapped', r.board === 'Amber' && await p.evaluate(() => $('me-colours').children[0].getAttribute('aria-pressed')) === 'true');
  await p.reload(); await p.waitForTimeout(3000); r = await look(); ok('all kept after a reload', r.colour === 'Amber' && r.open === 2);
  if (process.env.SHOTS) { await p.evaluate(() => openMe()); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTS + '/earn.png' }); await p.evaluate(() => { $('me').hidden = true; }); }
  await p.evaluate(() => { for (let i = 0; i < 9; i++) agWon(1000 + i); $('ask').hidden = true; }); r = await look(); ok('seven at most, theirs last', r.open === 7 && r.earned.endsWith('Blue'), r.earned + ' / ' + r.says);
  p = await make(390, 844, { 'ft-colour': '1', 'ft-unlocked': '[1,2]' }); r = await look(); ok('anyone moved over without Amber gets it', r.earned === 'Amber,Coral,Rose' && r.board === 'Coral', r.says);
  p = await make(390, 844, { 'ft-colour': '1', 'ft-gomoku-wins': '1', 'ft-picked': '1' }); r = await look(); ok('a past winner has Amber, their colour and one more', r.open === 3 && r.earned.startsWith('Amber,Coral') && r.board === 'Coral', r.earned);
  p = await make(390, 844, { 'ft-colour': '6', 'ft-picked': '1' }); r = await look(); ok('someone who’d picked a colour keeps it', r.earned === 'Amber,Moss' && r.board === 'Moss', r.earned);
  // A board that won't load
  { await last.close(); last = null; const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), q = await c.newPage(); let down = true, asked = 0;
    await q.route('**/box', r => { asked++; return down ? r.fulfill({ status: 429, body: '{}' }) : r.fulfill({ json: { got: {}, took: {}, kept: (r.request().postDataJSON().put || []).map(x => x.k) } }); });
    await q.addInitScript(([ROOM, WHO]) => { localStorage.setItem('ft-people', JSON.stringify([{ name: 'Lib', room: ROOM, who: WHO, colour: 4 }])); localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); }, [ROOM, WHO]);
    await q.goto(U + '/?go&room=' + ROOM); await q.waitForTimeout(4500); const msg = await q.evaluate(() => $('label').classList.contains('on') ? $('label').textContent : ''); ok('a board that won’t load says so', /Trying again/.test(msg), msg);
    down = false; for (let i = 0; i < 24 && !(await q.evaluate(() => !!ag)); i++) await q.waitForTimeout(500); await q.waitForTimeout(300); ok('and loads by itself', await q.evaluate(() => !!ag && boardOn() && !/Trying/.test($('label').classList.contains('on') ? $('label').textContent : '')), asked + ' tries'); await c.close(); }
  p = await make(390, 844, {});
  ok('drawing screen is normal size', await p.evaluate(() => { $('trail-note').classList.add('mine'); drawing = { start: 0, now: new Map(), all: [], preview: false }; agPrompt(); const f = getComputedStyle($('trail-note')).fontSize; drawing = null; return f; }) === '18px');
  for (const [w, h] of [[390, 844], [320, 568]]) {
    p = await make(w, h, {});
    await p.evaluate(() => { ag = { ...ag, starter: person.who, turn: me, stones: [{ x: 3, y: 3, who: person.who, c: 4 }, { x: 2, y: 3, who: person.who, c: 4 }] }; store.set('ft-tally-' + room, JSON.stringify({ [me]: 2, [person.who]: 1 })); online.add(roomKey); agShowAll(); });
    const early = await p.evaluate(() => getComputedStyle($('dance')).visibility); await p.waitForTimeout(8000);
    const d = await p.evaluate(() => { const r = $('dance').getBoundingClientRect(), t = $('trail-note').getBoundingClientRect(), g = agGeom(); return { hid: $('dance').hidden, v: getComputedStyle($('dance')).visibility, l: Math.round(r.left), w: Math.round(r.width), noteBottom: Math.round(t.bottom), boardTop: Math.round(g.top) }; });
    ok(w + ' star hidden and unpressable at first, then shows', !d.hid && early === 'hidden' && d.v === 'visible', JSON.stringify(d)); ok(w + ' headline clear of the board', d.noteBottom <= d.boardTop);
    await p.evaluate(() => { asking = { until: Date.now() + 9e4 }; agShowAll(); }); const q = await p.evaluate(() => ({ t: $('dance').textContent, fits: $('dance').scrollWidth <= $('dance').clientWidth, o: getComputedStyle($('dance')).opacity })); ok(w + ' asking words fit', q.fits && +q.o > .8, q.t);
    ok(w + ' lights to place shown on a first go', await p.evaluate(() => { asking = null; ag = { ...ag, stones: [], starter: me, turn: me }; agPrompt(); return $('trail-note').textContent; }).then(t => /to place/.test(t)));
  }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
