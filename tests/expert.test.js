// The computer keeps the game moving. It plays its very best from your second game on, and the feather and crown, bottom left, switch between that and an easier game
const { launch, U } = require('./lib');
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const open = async (size, before = () => {}) => {
    const p = await (await b.newContext({ viewport: size, serviceWorkers: 'block', deviceScaleFactor: process.env.SHOTS ? 2 : 1 })).newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(() => { localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); }); await p.addInitScript(before);
    await p.goto(U + '/?bot'); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 });
    await p.evaluate(() => { window.dull = 0; const was = botThink; botThink = (...a) => { dull++; return was(...a); }; });
    return p;
  };
  // Plays random goes for you to the end, timing each of the computer's lights. Says who won and whether every board was fair
  const play = p => p.evaluate(async () => {
    const first = [], next = [], w = ms => new Promise(r => setTimeout(r, ms)); let fair = true;
    ag = { ...ag, stones: [], last: [], starter: me, turn: me, phase: 'place', began: Date.now(), expert: undefined };
    while (ag.phase !== 'done') {
      agDraft = []; const due = agDue(); while (agDraft.length < due) { const o = agOpen(agView()); agDraft.push(o[Math.random() * o.length | 0]); }
      const n = ag.stones.length + due; agCommit(); let seen = n, at = performance.now();
      while (ag.phase !== 'done' && ag.turn !== me) { await w(5); if (ag.stones.length > seen) { (seen === n ? first : next).push(performance.now() - at); if (ag.stones.length !== seen + 1 && ag.stones.length < 46) fair = false; seen = ag.stones.length; at = performance.now(); } }
      if (new Set(ag.stones.map(s => s.x + ',' + s.y)).size !== ag.stones.length || ag.stones.length < 7 && ag.stones.some(s => s.y !== 3)) fair = false;
    }
    await w(100); return { won: ag.winner !== me, fair, first: Math.round(Math.max(...first)), next: Math.round(Math.max(...next)), full: ag.stones.length, expert: !!ag.expert };
  });
  await Promise.all([['phone', { width: 390, height: 844 }], ['short phone', { width: 375, height: 553 }], ['smallest', { width: 320, height: 460 }], ['computer', { width: 1440, height: 900 }]].map(async ([name, size]) => {
    const p = await open(size);
    const look = () => p.evaluate(() => { const r = $('expert').getBoundingClientRect(), g = agGeom(), hits = e => { const o = $(e).getBoundingClientRect(); return !$(e).hidden && o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top; };
      return { corner: r.left >= 0 && r.left < 30 && r.bottom <= innerHeight && innerHeight - r.bottom < 60, clear: r.top >= g.top + 7 * g.cell || r.right <= g.left, clash: ['confirm', 'help', 'retire', 'stars'].filter(hits).join(), says: $('expert').ariaLabel, up: getComputedStyle($('expert').querySelector('.up')).display !== 'none', down: getComputedStyle($('expert').querySelector('.down')).display !== 'none', crown: [...document.querySelectorAll('.player span')].some(e => getComputedStyle(e, '::before').content !== 'none') }; });
    const shot = async n => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name.replace(' ', '-')}-${n}.png` }); };
    await p.evaluate(() => { const L = 'bot', C = theirColour, s = (x, y, who) => ({ x, y, who, c: who === me ? myColour : C }); window.botWas = botGo; botGo = () => {};
      ag = { ...ag, starter: L, turn: me, phase: 'place', stones: [s(0, 3, me), s(1, 3, me), s(2, 3, L), s(3, 3, me), s(4, 3, L), s(5, 3, L), s(6, 3, L), s(3, 2, me)] }; agDraft = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 5, y: 1 }]; agShowAll(); });
    let l = await look(); ok(`${name}: a crown in the corner, clear of everything`, l.corner && l.clear && !l.clash && l.up && !l.down && l.says === 'Expert game' && !l.crown, JSON.stringify(l)); await p.waitForTimeout(700); await shot('easier');
    await p.click('#expert'); l = await look(); ok(`${name}: tapping it makes it expert`, l.corner && !l.clash && !l.up && l.down && l.says === 'Easier game' && !l.crown, JSON.stringify(l)); ok(`${name}: and says so`, /very best/.test(await p.textContent('#label'))); await p.waitForTimeout(3600); await shot('expert');
    ok(`${name}: the go you were laying out is still there`, await p.evaluate(() => agDraft.length === 3));
    await p.click('#expert'); l = await look(); ok(`${name}: tapping again goes back`, l.up && !l.down);
    if (name === 'phone') {
      await p.evaluate(() => { botGo = botWas; store.set('ft-bot-strength', '10000'); });
      let r = await play(p); ok('the easier computer keeps the game moving', r.fair && r.full === 49 && r.first < 1300 && r.next < 1000 && !r.expert, JSON.stringify(r)); ok('and that game counts towards your level', await p.evaluate(() => botLevel() === 10000 || botLevel() === 5000));
      await p.evaluate(() => { store.set('ft-bot-strength', '500'); dull = 0; }); await p.click('#expert');
      r = await play(p); ok('expert keeps it moving too, and beats someone guessing', r.fair && r.full === 49 && r.first < 1700 && r.next < 1000 && r.expert && r.won, JSON.stringify(r));
      ok('every go was expert’s own', await p.evaluate(() => dull) === 0); ok('and it leaves your level alone', await p.evaluate(() => botLevel()) === 500);
      await p.reload(); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 }); ok('it’s still expert next time', (await look()).says === 'Easier game');
    }
    await p.context().close();
  }));
  // Expert's what you get, apart from your first game, until you pick
  for (const [name, size] of [['phone', { width: 390, height: 844 }], ['computer', { width: 1440, height: 900 }]]) {
    const p = await open(size), on = () => p.evaluate(() => { agShowAll(); return $('expert').classList.contains('on') && expertOn(); });
    const next = async () => { await p.evaluate(() => { store.del('ft-bot'); }); await p.reload(); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 }); };
    ok(`${name}: your first game is the easier one`, !await on()); await p.evaluate(() => { const o = agOpen([]).slice(0, 2); ag = { ...ag, stones: o.map(q => ({ ...q, who: 'bot', c: theirColour })), easy: true, phase: 'done', winner: 'bot' }; botGo(); }); ok(`${name}: and stays so once it’s over`, !await on());
    await next(); ok(`${name}: the next is expert without asking`, await on()); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}-second-game.png` });
    await p.evaluate(() => { ag = { ...ag, stones: [], starter: 'bot', turn: 'bot', phase: 'place' }; botBusy = false; botGo(); }); ok(`${name}: and the computer plays it that way`, await p.evaluate(() => ag.expert && !ag.easy));
    ok(`${name}: an easier game already under way isn’t changed`, await p.evaluate(() => { const was = ag; ag = { ...ag, expert: undefined, easy: undefined, stones: [{ x: 3, y: 3, who: 'bot', c: 0 }] }; const v = expertOn(); ag = was; return !v; }));
    await p.click('#expert'); ok(`${name}: the feather takes you back`, !await on()); await next(); ok(`${name}: and that’s remembered`, !await on());
    await p.click('#expert'); await next(); ok(`${name}: so is the crown`, await on()); await p.context().close();
  }
  // Where a worker can't run, the usual computer at full strength steps in
  for (const [how, before] of [['no workers', () => { window.Worker = function () { throw new Error('no'); }; }], ['a broken one', () => { const W = Worker; window.Worker = function () { return new W(URL.createObjectURL(new Blob(['throw new Error("no")']))); }; }]]) {
    const p = await open({ width: 390, height: 844 }, before); await p.evaluate(() => { store.set('ft-bot-expert', '1'); dull = 0; }); const r = await play(p); ok(`with ${how} it still plays on`, r.full === 49 && r.fair && await p.evaluate(() => dull) > 10, JSON.stringify(r)); await p.context().close();
  }
  // Against the usual computer at the level most people meet
  const p = await open({ width: 390, height: 844 });
  const r = await p.evaluate(async () => { expertWake(); agShowAll = () => {}; let won = 0; const games = 4;
    for (let g = 0; g < games; g++) { ag = { ...ag, stones: [], starter: g & 1 ? 'bot' : me, bright: agPickBright(), head: AG_HEAD }; let st = [];
      while (st.length < 49) { const hard = (botOwner(st.length) === 0) === (ag.starter === 'bot'), who = hard ? 'bot' : me; ag.stones = st; const due = agDue(), think = hard ? expertGo(st, due) : (s, d) => botThink(s, d, 500);
        for (let i = 0; i < due; i++) { const sq = await new Promise(ok => think(st, ok)); st = agLay(st.map(({ t, ...s }) => s), sq, who, 0); } }
      if (agWinner(st) !== me) won++; }
    return { won, games }; });
  ok('expert beats the usual computer', r.won >= 3, JSON.stringify(r));
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
