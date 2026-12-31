// When you're too far behind to come back, near the end, you can have the board filled in and go straight on to another game
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS, fs = require('fs');
const WHO = 'abcd1234abcd1234abcd1234abcd1234', ME = 'e'.repeat(32), hex = n => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('').toUpperCase();
const LOST = ['0010000', '0.11110', '0..001.', '0000011', '.....10', '1100.10', '.100110'], CLOSE = LOST.map(r => r.replace(/^00/, '11')), BRIGHT = ['5,0', '2,0', '4,2', '6,4', '6,5', '2,5', '3,6'];
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const open = async ({ w = 390, h = 844, bot = false, lang = 'en', name = 'Alex', room = hex(26) } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false)); p.room = room;
    await p.addInitScript(([room, WHO, ME, lang, name]) => { sessionStorage.setItem('ft-intro', '1'); if (localStorage.getItem('zz')) return; for (const [k, v] of Object.entries({ zz: '1', 'ft-name': 'Tom', 'ft-me': ME, 'ft-lang': lang, 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', 'ft-people': JSON.stringify([{ name, room, who: WHO, colour: 4 }]) })) localStorage.setItem(k, v); }, [room, WHO, ME, lang, name]);
    await p.goto(U + (bot ? '/?bot' : '/?go&room=' + room)); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 }); return p; };
  // Puts a board there and saves it, as if the other person had just had their go
  const set = (p, rows, o = {}) => p.evaluate(async ([rows, bright, o]) => { if (bot) botGo = (was => () => { if (ag.phase === 'done') was(); })(botGo); const them = agOther();
    ag = { g: 'outshine', name: ag.name, began: Date.now() - 1000, turn: me, phase: 'place', head: 2, middle: true, bright, last: [], ...o, starter: o.starter === 'me' ? me : them,
      stones: rows.flatMap((r, y) => [...r].map((v, x) => v === '.' ? null : { x, y, who: v === '1' ? me : them, c: v === '1' ? 0 : 4 }).filter(Boolean)) }; agDraft = []; await saveAg(ag); agShowAll(); return ag.began; }, [rows, BRIGHT, o]);
  const saved = p => p.evaluate(async () => { const a = await boxed([], [agKey()]); return read(a.got[agKey()]); }), offered = p => p.evaluate(() => !$('finish').hidden && $('finish').textContent);
  const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const done = p => p.waitForFunction(() => ag && ag.phase === 'done' && ag.stones.length === 49, null, { timeout: 25000, polling: 100 }).catch(async e => { throw new Error('never finished: ' + JSON.stringify(await p.evaluate(() => ({ phase: ag && ag.phase, n: ag && ag.stones.length, ask: !$('ask').hidden, title: $('ask-title').textContent, can: canFinish(), btn: !$('finish').hidden, on: boardOn(), w: innerWidth, h: innerHeight, LANG })))); });
  await Promise.all([
    (async () => { // When it's offered
      const p = await open(); await set(p, CLOSE); ok('not offered in a close game', !await offered(p));
      await set(p, LOST.map((r, y) => y === 4 || y === 6 ? '.......' : r)); ok('nor early on', !await offered(p));
      await set(p, LOST.map(r => r.replace(/[01]/g, v => 1 - v))); ok('nor to whoever’s winning', !await offered(p));
      await set(p, LOST, { turn: WHO }); ok('nor on their go', !await offered(p));
      await set(p, LOST); ok('offered when it’s lost, near the end', await offered(p) === 'Finish it and play again', await offered(p));
      await p.evaluate(() => { agDraft = [agOpen(ag.stones)[0]]; agShowAll(); }); ok('it steps aside once you start your go', !await offered(p)); await p.evaluate(() => { agDraft = []; agShowAll(); });
      await p.click('#finish'); ok('it asks first', /Alex wins this one/.test(await p.textContent('#ask-text'))); await p.click('#ask-no'); ok('and Not now changes nothing', (await saved(p)).phase === 'place' && !!await offered(p));
      // If it can't be saved, your go is still there
      await p.route('**/box', r => r.abort()); await p.click('#finish'); await p.click('#ask-yes'); await p.waitForTimeout(700); ok('with no connection it’s still your go', await p.evaluate(() => ag.phase === 'place' && agMyTurn() && ag.stones.length === 38) && !!await offered(p)); await p.context().close(); })(),
    (async () => { // Theirs to open next: the board's sent, and says how the last one ended
      const p = await open(), began = await set(p, LOST, { starter: 'me' }); if (SHOTS) await p.waitForTimeout(2500); await shot(p, '1-offer'); await p.click('#finish'); await shot(p, '2-ask'); await p.click('#ask-yes'); await p.waitForTimeout(1300); await shot(p, '3-filling');
      ok('it’s saved before it’s filled in', (await saved(p)).phase === 'done' && await p.evaluate(() => ag.phase === 'fill' && [...document.querySelectorAll('#reachbar button')].every(e => e.hidden || e.id === 'help'))); await done(p); await p.waitForTimeout(1800); await shot(p, '4-result');
      const s = await saved(p), at = await p.evaluate(() => ({ p: agScore(ag.stones), words: $('trail-note').textContent, again: !$('stars').hidden, lit: [...agSeen.values()].every(o => o.at <= T) }));
      ok('they win it, with a full board and nobody giving up', s.winner === WHO && s.stones.length === 49 && new Set(s.stones.map(q => q.x + ',' + q.y)).size === 49 && !s.gaveUp && at.p.theirs > at.p.mine && at.lit, at); ok('it says a new game’s coming', /Alex won/.test(at.words) && /New game soon/.test(at.words) && at.again, at);
      ok('then it starts by itself', await p.waitForFunction(b => ag.began !== b && !ag.stones.length, began, { timeout: 9000 }).then(() => true, () => false)); await p.waitForTimeout(500); await shot(p, '5-next');
      const n = await saved(p); ok('it’s theirs to open, and carries the last result', n.turn === WHO && n.before.began === began && n.before.winner === WHO && n.before.points[1] === at.p.theirs, n); ok('their win counts once', n.tally[WHO] === 1, n.tally); await p.context().close(); })(),
    (async () => { // Yours to open next: they can see how it ended until your first go is down
      const p = await open(), began = await set(p, LOST); await p.click('#finish'); await p.click('#ask-yes'); await done(p); await p.waitForFunction(b => ag.began !== b, began, { timeout: 9000 });
      ok('you open the next one', await p.evaluate(() => agMyTurn() && !ag.stones.length)); ok('and they can still see the last', (await saved(p)).began === began); await p.evaluate(() => { agDraft = [{ x: 2, y: 3 }]; return loadAg(); }); ok('coming back to it keeps your new game', await p.evaluate(b => ag.began !== b && agDraft.length === 1, began));
      await p.evaluate(() => { agDraft = [{ x: 2, y: 3 }, { x: 3, y: 3 }]; confirmMove(); }); await p.waitForTimeout(700); const n = await saved(p); ok('your first go sends it', n.began !== began && n.stones.length === 2 && n.before.winner === WHO, n); await p.context().close(); })(),
    (async () => { // Touching the screen means stay
      const p = await open(), began = await set(p, LOST); await p.click('#finish'); await p.click('#ask-yes'); await done(p); await p.mouse.click(200, 60); await p.waitForTimeout(6800); ok('a tap keeps the finished board there', await p.evaluate(b => ag.began === b && !$('stars').hidden && !/soon/.test($('trail-note').textContent), began));
      await p.click('#stars'); await p.waitForTimeout(500); ok('and Play again still works', await p.evaluate(b => ag.began !== b, began)); await p.context().close(); })(),
    (async () => { const p = await open({ bot: true }), began = await set(p, LOST); ok('offered against the computer too', !!await offered(p)); await p.click('#finish'); await p.click('#ask-yes'); await done(p); ok('and another star turns up', await p.waitForFunction(b => ag.began !== b && boardOn(), began, { timeout: 16000 }).then(() => true, () => false)); await p.context().close(); })(),
    (async () => { // Whoever's won and is watching
      const room = hex(26), p = await open({ room }); await set(p, LOST); const q = await open({ room: hex(26) });
      await q.evaluate(([room, WHO, ME]) => { localStorage.setItem('ft-me', WHO); localStorage.setItem('ft-people', JSON.stringify([{ name: 'Tom', room, who: ME, colour: 0 }])); }, [room, WHO, ME]); await q.goto(U + '/?go&room=' + room); await q.waitForFunction(() => ag && ag.stones.length === 38 && together, null, { timeout: 12000 }); await p.waitForFunction(() => together);
      await p.click('#finish'); await p.click('#ask-yes'); await q.waitForFunction(() => ag.phase === 'done', null, { timeout: 5000 }); await q.waitForTimeout(2500); ok('they see it fill in, and that they’ve won', /You won/.test(await q.textContent('#trail-note')) && await q.evaluate(() => ag.stones.length === 49)); await shot(q, '6-winner');
      ok('and both go on to the next', await q.waitForFunction(() => ag && ag.phase === 'place' || !ag, null, { timeout: 12000 }).then(() => true, () => false), await q.evaluate(() => [ag && ag.phase])); await p.context().close(); await q.context().close(); })()
  ]);
  // Big windows draw slowly without a graphics card, so they go one language at a time
  // It fits, in every language, clear of what's around it
  for (const [w, h, bot, only] of [[320, 460, false], [375, 553, true], [360, 640, false], [360, 740, true], [412, 915, false], [360, 800, true], ...['en', 'de'].map(l => [1440, 900, true, l])]) await Promise.all((only ? [only] : ['en', 'de', 'es', 'fr', 'pt']).map(async lang => { const p = await open({ w, h, lang, bot, name: 'Christopher' }); await set(p, LOST); await p.waitForTimeout(300);
    const look = () => p.evaluate(() => { const r = $('finish').getBoundingClientRect(), g = agGeom(), hit = [...document.querySelectorAll('#reachbar button, #leave, #fs')].filter(e => e.id !== 'finish' && !e.hidden && e.offsetWidth).filter(e => { const o = e.getBoundingClientRect(); return o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top; }).map(e => e.id); return { shown: !$('finish').hidden, l: r.left, r: innerWidth - r.right, gap: r.top - g.top - 7 * g.cell, hit }; });
    let l = await look(); const fits = l.shown && l.l >= 0 && l.r >= 0 && !l.hit.length && l.gap >= 0; await shot(p, `${w}x${h}-${lang}${bot ? '-bot' : ''}`);
    await p.evaluate(() => { startBoard = () => {}; }); await p.click('#finish'); await p.click('#ask-yes'); await done(p); await p.waitForTimeout(200); const e = await p.evaluate(() => { const r = $('trail-note').getBoundingClientRect(), g = agGeom(); return { gap: wordsBeside() ? 0 : g.top - r.bottom, wide: $('trail-note').scrollWidth <= innerWidth }; }); await shot(p, `${w}x${h}-${lang}${bot ? '-bot' : ''}-end`);
    if (!fits || e.gap < 0 || !e.wide || lang === 'en') ok(`fits ${w} by ${h} ${lang}${bot ? ', computer' : ''}`, fits && e.gap >= 0 && e.wide, { l, e }); await p.context().close(); }));
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
