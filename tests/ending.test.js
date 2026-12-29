// How a game ends: a clear result, nothing over it, and the questions saved for the first screen, one at a time
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS;
const ROOM = 'EEEEEE0123456789ABCDEF0' + String(Date.now()).slice(-3), WHO = 'abcd1234abcd1234';
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : JSON.stringify(x)); if (!v) bad++; };
  const make = async (w, h, seed = {}) => { const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(([ROOM, WHO, seed]) => { sessionStorage.setItem('ft-intro', '1'); if (localStorage.getItem('zz')) return; localStorage.setItem('zz', 1); for (const [k, v] of Object.entries({ 'ft-name': 'Tom', 'ft-outshine-seen3': '1', 'ft-me': 'e'.repeat(32), 'ft-people': JSON.stringify([{ name: 'Libby', room: ROOM, who: WHO, colour: 1 }]), ...seed })) localStorage.setItem(k, v); }, [ROOM, WHO, seed]); return p; };
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/end-${n}.png` }); };
  const finish = (p, won, began) => p.evaluate(async ([won, began, WHO]) => { const rows = ['1111000', '1110000', '1111001', '1111011', '0111111', '0011110', '0011100']; const stones = rows.flatMap((r, y) => [...r].map((v, x) => ({ x, y, who: (v === '1') === won ? me : WHO, c: 0 }))); const d = { g: 'outshine', began, starter: me, turn: me, phase: 'done', head: 2, middle: true, stones, last: [], bright: ['2,2', '5,1', '0,1', '5,4', '1,5', '4,6', '3,0'], winner: won ? me : WHO, lastAt: Date.now(), tally: null };
    await boxed([{ k: agKey(), v: JSON.stringify({ ...d, v: 1 + (ag && ag.v || 0) }), until: began + AG_MS }]); ag = null; await loadAg(); }, [won, began, WHO]);
  // The space between the words and the board: above it on a phone, either side of it on a computer
  const words = p => p.evaluate(() => { const e = $('trail-note'), r = e.getBoundingClientRect(), g = agGeom(), [a, t] = ['.words', '.tally'].map(q => e.querySelector(q)?.getBoundingClientRect()); return { text: [...e.childNodes].map(n => n.textContent), size: parseFloat(getComputedStyle(e).fontSize), gap: Math.round(a && t ? Math.min(g.left - a.right, t.left - g.left - g.cell * 7) : g.top - r.bottom), wide: e.scrollWidth <= innerWidth, ask: !$('ask').hidden, again: !$('stars').hidden && $('stars').textContent }; });
  const home = async p => { await p.evaluate(() => $('leave').click()); await p.waitForTimeout(5000); return p.evaluate(() => $('ask').hidden ? '' : $('ask-title').textContent); };
  const board = async p => { await p.goto(U + '/?room=' + ROOM); await p.waitForTimeout(2000); }, later = p => p.evaluate(() => { $('ask').hidden = true; store.set('ft-asked-at', '0'); });

  const p = await make(390, 844); await board(p); await finish(p, true, Date.now() - 1000); await p.waitForTimeout(6500); let r = await words(p); await shot(p, 'won');
  ok('a win says so, with the score and the colour', r.text[0] === 'You won' && /^You \d+ · Libby \d+$/.test(r.text[1]) && r.text[2] === 'You’ve earned Rose' && r.size >= 34, r); ok('nothing covers it, and Play again is there', !r.ask && r.again === 'Play again' && r.gap > 0, r); ok('your colour doesn’t change by itself', await p.evaluate(() => myColour) === 0);
  ok('the colour is offered on the first screen', await home(p) === 'You’ve earned Rose'); await shot(p, 'colour'); await p.click('#ask-no'); await p.waitForTimeout(4500); ok('one question a visit', await p.evaluate(() => $('ask').hidden));
  await later(p); await p.waitForTimeout(4500); ok('then who’s next', await p.evaluate(() => $('ask-title').textContent) === 'Who would you play next?'); await later(p); await p.waitForTimeout(4500); ok('one game isn’t enough to ask about keeping it', await p.evaluate(() => $('ask').hidden));
  await board(p); await finish(p, false, Date.now() - 500); await p.waitForTimeout(5500); r = await words(p); await shot(p, 'lost'); ok('losing says who won, with nothing over it', r.text[0] === 'Libby won' && !r.ask && !/earned/.test(r.text.join()), r);
  ok('after the second, keep it safe', await home(p) === 'Keep your Seven safe?'); await shot(p, 'keep'); await p.click('#ask-yes'); ok('and yes goes to the email', await p.evaluate(() => $('ask-name').placeholder) === 'Your email'); await later(p);
  await board(p); await finish(p, false, Date.now() - 200); ok('never asked twice', await home(p) === '');
  // It fits every size of phone, with long names
  for (const [w, h] of [[320, 568], [360, 640], [375, 667], [360, 720], [360, 760], [412, 915], [1280, 720]]) { const q = await make(w, h); await board(q); await finish(q, true, Date.now() - 1000); await q.evaluate(() => { person.name = 'Christopher'; }); await q.waitForTimeout(1500); r = await words(q); await shot(q, `${w}x${h}`); ok(`fits ${w} by ${h}`, r.gap >= 0 && r.wide, r); await q.context().close(); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
