// While you're both on the board, each light one lays out shows on the other's as it happens, and nothing counts until they confirm
const { launch, U } = require('./lib');
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const until = async (p, f, x, ms = 10000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.evaluate(f, x)) return true; } catch (e) {} await p.waitForTimeout(100); } return false; };
  const hex = n => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join(''), room = hex(26).toUpperCase(), A = hex(32), B = hex(32);
  const make = async (name, mine, colour, them) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); for (const k in s) localStorage.setItem(k, s[k]); } },
      { 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', 'ft-name': name, 'ft-me': mine, 'ft-colour': String(colour), 'ft-unlocked': JSON.stringify([0, colour]), 'ft-people': JSON.stringify([{ ...them, room }]) }); return p; };
  // Ana's light at the right-hand end of the middle row has one of Lib's beside it, so one more above turns it
  const at = (x, y, who, c) => ({ x, y, who, c }), row = [at(0, 3, A, 3), at(1, 3, A, 3), at(2, 3, A, 3), at(3, 3, B, 6), at(4, 3, B, 6), at(5, 3, B, 6), at(6, 3, A, 3), at(0, 0, A, 3)];
  await fetch(U + '/box', { method: 'POST', body: JSON.stringify({ put: [{ k: ('game:' + room + ':outshine').padEnd(26, '.'), v: JSON.stringify({ g: 'outshine', began: Date.now() - 1e6, lastAt: Date.now(), v: 1, starter: A, turn: B, phase: 'place', bright: ['6,2', '5,6'], head: 2, middle: true, last: ['0,0'], stones: row }) }] }) });
  const ana = await make('Ana', A, 3, { name: 'Lib', who: B, colour: 6 }), lib = await make('Lib', B, 6, { name: 'Ana', who: A, colour: 3 });
  const go = '/?go&room=' + room, sees = p => p.evaluate(() => ({ n: agView().length, saved: ag.stones.length, mine: agScore(agView()).mine, theirs: agScore(agView()).theirs, tally: [...document.querySelectorAll('#trail-note .player b')].map(e => e.textContent).join() }));
  const tap = async (p, x, y) => { const c = await p.evaluate(([x, y]) => agCentre(agGeom(), x, y), [x, y]); await p.touchscreen.tap(c.x, c.y); };
  await ana.goto(U + go); await lib.goto(U + go); ok('both on the board', await until(ana, () => together && boardOn() && !agMyTurn()) && await until(lib, () => together && boardOn() && agMyTurn()));
  const before = await sees(ana);

  await tap(lib, 6, 2); ok('a light shows before it’s confirmed', await until(ana, () => !!agAt(agView(), 6, 2)), await sees(ana));
  let now = await sees(ana); ok('it turns what it would turn, and the score follows', now.mine < before.mine && now.theirs > before.theirs && now.tally === now.mine + ',' + now.theirs && await ana.evaluate(A => agAt(agView(), 6, 3).who !== A, A), { before, now });
  ok('but nothing is saved', now.saved === 8); ok('both see the same', (l => l.mine === now.theirs && l.theirs === now.mine)(await sees(lib)));
  await tap(lib, 2, 5); ok('so does the second', await until(ana, () => agView().length === 10)); await ana.waitForTimeout(700); if (process.env.SHOTS) { await ana.waitForTimeout(4500); await ana.screenshot({ path: process.env.SHOTS + '/watching.png' }); await lib.screenshot({ path: process.env.SHOTS + '/playing.png' }); }
  await tap(lib, 6, 2); ok('taken back, it goes from both, and the turned light comes home', await until(ana, A => agView().length === 9 && agAt(agView(), 6, 3).who === A, A), await sees(ana));
  await tap(ana, 4, 5); await ana.waitForTimeout(200); ok('the one watching can’t play', (await sees(ana)).n === 9);

  // Coming and going halfway through a go
  await ana.reload(); ok('someone who arrives halfway sees what’s down so far', await until(ana, () => together && boardOn() && agView().length === 9), await ana.evaluate(() => agLive));
  await lib.evaluate(() => { const s = ws; ws = null; s.close(); }); ok('if they leave, their unfinished go leaves with them', await until(ana, () => !together && agView().length === 8));
  await lib.evaluate(() => connect()); ok('and comes back when they do', await until(ana, () => together && agView().length === 9));

  // Confirming: the lights must never blink out between the last one and the real go arriving
  await tap(lib, 6, 2); await tap(lib, 6, 5); await until(ana, () => agView().length === 11);
  await ana.evaluate(() => { window.low = 99; const was = drawAg; drawAg = () => { low = Math.min(low, agView().length); was(); }; });
  await lib.evaluate(() => { const was = boxed; boxed = async (...a) => { await new Promise(r => setTimeout(r, 600)); return was(...a); }; confirmMove(); });
  ok('confirmed, it’s your go', await until(ana, () => agMyTurn() && ag.stones.length === 11)); await ana.waitForTimeout(300); ok('and the lights never blinked', await ana.evaluate(() => low) === 11, await ana.evaluate(() => low));
  await tap(ana, 3, 5); ok('then it works the other way round', await until(lib, () => !agMyTurn() && agView().length === 12));

  // Nonsense from a tampered phone
  await ana.evaluate(() => { const o = { type: 'lights', began: ag.began, n: ag.stones.length }; for (const at of [[0], [3, 3], [99], ['x'], null]) ws.send(JSON.stringify({ ...o, at })); }); await lib.waitForTimeout(400);
  ok('nothing odd can be put on someone’s board', await lib.evaluate(() => agView().length === 11), await sees(lib));
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
