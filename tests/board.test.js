// Colours, the Dance star and the words above the board, on a normal and a small phone
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789ABCDEF0123', WHO = 'abcd1234abcd1234';
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const make = async (w, h, extra) => { const box = {}, ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await ctx.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.route('**/box', async r => { const q = r.request().postDataJSON(), got = {}, kept = []; for (const x of q.put || []) { box[x.k] = x.v; kept.push(x.k); } for (const k of q.get || []) if (box[k]) got[k] = box[k]; await r.fulfill({ json: { got, took: {}, kept } }); });
    await p.addInitScript(([ROOM, WHO, extra]) => { if (localStorage.getItem('seed')) return; localStorage.setItem('seed', 1); localStorage.setItem('ft-people', JSON.stringify([{ name: 'Lib', room: ROOM, who: WHO, colour: 4 }])); localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); for (const k in extra) localStorage.setItem(k, extra[k]); }, [ROOM, WHO, extra]);
    await p.goto(U + '/?go&room=' + ROOM); await p.waitForTimeout(3500); return p; };
  let p = await make(390, 844, { 'ft-gomoku-wins': '1' });
  ok('existing winner keeps their colour', await p.evaluate(() => COLOURS[agColour()]) === 'Coral');
  await p.evaluate(() => agWon(123)); 
  let r = await p.evaluate(() => ({ t: $('ask-text').textContent, a: COLOURS[agColour()], m: COLOURS[myColour] }));
  ok('win card names the real colour', r.t.includes(r.a) && r.a === r.m && r.a !== 'Coral', r.a);
  await p.evaluate(() => { $('ask-alt').click(); $('me-colours').children[6].click(); });
  ok('chosen colour is the board colour', await p.evaluate(() => COLOURS[agColour()]) === 'Moss');
  ok('ring moves to it', await p.evaluate(() => $('me-colours').children[6].getAttribute('aria-pressed')) === 'true');
  await p.reload(); await p.waitForTimeout(3000); ok('kept after a reload', await p.evaluate(() => COLOURS[agColour()]) === 'Moss');
  const seen = await p.evaluate(() => { const s = new Set(); for (let i = 0; i < 12; i++) { agWon(1000 + i); s.add(COLOURS[myColour]); } $('ask').hidden = true; return [...s]; }); ok('every win gives a different colour, never theirs', seen.length === 6 && !seen.includes('Blue'), seen.join());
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
