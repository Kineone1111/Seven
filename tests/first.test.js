// Someone new is offered a game before they're asked to invite anyone. Once they've finished one, inviting leads
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS;
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const until = async (p, f, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(200); } return false; };
  const look = p => p.evaluate(() => { const at = id => { const e = $(id), r = e.getBoundingClientRect(); return { words: e.textContent, big: e.classList.contains('primary'), top: r.top, seen: r.height > 40 && r.bottom <= innerHeight }; }; return { game: at('go-solo'), invite: at('invite-first') }; });
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/first-${n}.png` }); } };
  for (const [name, size] of [['phone', { width: 390, height: 844 }], ['computer', { width: 1366, height: 768 }]]) {
    const phone = name === 'phone', c = await b.newContext({ viewport: size, isMobile: phone, hasTouch: phone, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.goto(U + '/'); await until(p, () => !$('gate').hidden && !intro); let d = await look(p);
    ok(name + ': a game comes first for someone new', d.game.big && !d.invite.big && d.game.top < d.invite.top && d.game.seen && d.invite.seen && d.game.words === 'Try a game', d); await shot(p, name + '-new');
    await p.click('#go-solo'); ok('it opens a game, with the lesson', await until(p, () => bot && boardOn() && !!lesson)); await shot(p, name + '-lesson');
    await p.waitForTimeout(700); await p.click('#lesson-skip'); ok('and then it’s your go', await until(p, () => !lesson && agMyTurn())); const began = await p.evaluate(() => ag.began);
    await p.click('#leave'); await until(p, () => atHome && !$('gate').hidden); d = await look(p); ok('leaving halfway still offers the game first', d.game.big && d.game.top < d.invite.top, d);
    // Finish it: the last board is marked as done the way the app does it
    await p.click('#go-solo'); ok('which carries on', await until(p, () => bot && boardOn()) && await p.evaluate(() => ag.began) === began);
    await p.evaluate(() => { ag = { ...ag, phase: 'done', winner: me }; botGo(); }); await p.click('#leave'); await until(p, () => atHome && !$('gate').hidden); d = await look(p);
    ok('after a finished game, inviting leads', d.invite.big && !d.game.big && d.invite.top < d.game.top && d.game.words === 'Practise', d); await shot(p, name + '-played');
    ok('and they’re asked who to play', await until(p, () => !$('ask').hidden && $('ask-title').textContent === 'Now play someone you know')); await shot(p, name + '-asked');
    await p.click('#ask-no'); await p.click('#invite-first'); ok('inviting still works', await until(p, () => !$('ask').hidden && /What should they call you/.test($('ask-title').textContent)));
    await c.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
