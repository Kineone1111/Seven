// Asking people to buy without nagging: when drawing is offered, one line on the free week's last day, and a dimmed button after it
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS, DAY = 864e5;
const D = JSON.stringify({ c: 4, s: [[0, Array.from({ length: 40 }, (_, i) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmn'[i] + 'AgA').join('')]] });
(async () => {
  const b = await launch(); let bad = 0, n = 0, last;
  const ok = (t, v, x) => { console.log(v ? 'PASS' : 'FAIL', t, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const until = async (p, f, ms = 12000) => { for (let i = 0; i < ms / 200; i++) { if (await p.evaluate(f).catch(() => false)) return true; await p.waitForTimeout(200); } return false; };
  const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/buying-${name}.png` }); } };
  // Tom, with Libby. daysIn is how far into the week he is; mine is whose go it is; drawn is whether she's left him a drawing
  const make = async ({ daysIn = 2, mine = true, drawn = false, went = false, seed = {}, view = { width: 390, height: 844 }, name = 'Libby' }) => {
    const ROOM = 'B0B0' + Date.now().toString(16).toUpperCase().padStart(16, '0') + String(100000 + n++), WHO = 'abcd1234abcd1234abcd1234abcd1234', ME = 'eeee1234abcd1234abcd1234abcd1234', at = Date.now() - 36e5;
    if (last) await last.close();   // one phone at a time, or the ones already finished with slow the rest down
    const c = last = await b.newContext({ viewport: view, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: view.width < 800, hasTouch: view.width < 800, serviceWorkers: 'block', locale: 'en-GB' }), p = await c.newPage();
    p.on('pageerror', e => ok('page error ' + e.message, false));
    const all = { 'ft-me': ME, 'ft-name': 'Tom', 'ft-people': JSON.stringify([{ name, room: ROOM, who: WHO, colour: 4 }]), 'ft-week': String(Date.now() - daysIn * DAY), 'ft-outshine-seen3': '1', ...seed };
    await p.addInitScript(all => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', '1'); for (const k in all) localStorage.setItem(k, all[k]); } }, all);
    await p.goto(U + '/privacy'); if (went) await p.evaluate(r => sessionStorage.setItem('ft-went', r + ' ' + Date.now()), ROOM);   // as if his go was a moment ago
    const stones = [[3, 3, ME], [2, 3, ME], [4, 3, WHO], [1, 3, WHO], [5, 3, WHO]].slice(0, mine ? 5 : 2).map(([x, y, who]) => ({ x, y, who, c: who === ME ? 0 : 4 }));
    const put = [{ k: ('game:' + ROOM + ':outshine').padEnd(26, '.'), v: JSON.stringify({ v: 2, began: at, lastAt: at, starter: ME, turn: mine ? ME : WHO, phase: 'place', shape: null, stones, last: [], bright: [] }), until: at + 7 * DAY }];
    if (drawn) put.push({ k: `touch:${ROOM}:${WHO}`, v: D });
    const r = await fetch(U + '/box', { method: 'POST', body: JSON.stringify({ put }) }).then(r => r.json()); if (r.kept.length !== put.length) ok('set up', false, r);
    await p.goto(U + '/'); await p.waitForTimeout(1200); p.board = () => p.goto(U + '/?room=' + ROOM); p.touch = async () => (await fetch(U + '/box', { method: 'POST', body: JSON.stringify({ get: [`touch:${ROOM}:${ME}`] }) }).then(r => r.json())).got[`touch:${ROOM}:${ME}`];
    return p;
  };
  const see = p => p.evaluate(() => { const d = $('draw'), r = d.getBoundingClientRect(), shown = !!r.width && !$('reachbar').hidden; const mv = $('your-move'); return { move: mv.getBoundingClientRect().width && !$('reachbar').hidden ? mv.textContent : '', draw: shown ? d.textContent : '', spent: d.classList.contains('spent'), ask: $('ask').hidden ? '' : $('ask-title').textContent + ' | ' + $('ask-text').textContent, sky: !!drawing, board: boardOn(), home: atHome, say: $('label').classList.contains('on') ? $('label').textContent : '' }; });
  const ink = async p => { await p.mouse.move(120, 400); await p.mouse.down(); for (let i = 0; i < 12; i++) await p.mouse.move(120 + i * 12, 400 + i * 6); await p.mouse.up(); await until(p, () => drawing && drawing.preview, 15000); await p.click('#send'); await until(p, () => !drawing); };
  const go = p => p.evaluate(() => { agDraft = agOpen(ag.stones).slice(0, agDue()).map(({ x, y }) => ({ x, y })); agDraft = []; while (agDraft.length < agDue()) { const o = agOpen(agView())[0]; agDraft = [...agDraft, { x: o.x, y: o.y }]; } agCommit(); });
  let s;

  // They went and drew something: once it's played it says it's your move, and drawing waits until that's down
  let p = await make({ drawn: true }); await p.board(); await until(p, () => !!playing); s = await see(p);
  ok('nothing over the drawing while it plays', !s.draw && !s.move, s); await until(p, () => playing && playing.hold); s = await see(p); ok('then it says it’s your move', s.move === 'Your move' && !s.draw, s); await shot(p, 'move');
  await until(p, () => boardOn()); s = await see(p); ok('which stays on the board, with nothing to draw', s.move === 'Your move' && !s.draw && !/already gone/.test(s.say), s); await shot(p, 'move-board');
  await p.evaluate(() => { const o = agOpen(agView())[0]; agTap({ x: o.x, y: o.y }); }); s = await see(p); ok('until your first light is down', !s.move && !s.draw, s); await p.evaluate(() => { agDraft = []; agShowAll(); });
  await go(p); await until(p, () => !!drawing); s = await see(p); ok('then the sky opens', s.sky && !s.move && await p.evaluate(() => /^Draw something for Libby/.test($('trail-note').textContent)), s);
  await ink(p); await until(p, () => atHome); s = await see(p); ok('and it’s waiting for them', s.home && s.say === 'Your light drawing is waiting for Libby' && !!await p.touch(), s);
  for (const lang of ['de', 'es', 'fr', 'pt']) { const q = await make({ drawn: true, view: { width: 320, height: 568 }, seed: { 'ft-lang': lang } }); await q.board(); await until(q, () => boardOn() && !$('your-move').hidden);
    const t = await q.evaluate(() => { const a = $('your-move').getBoundingClientRect(), g = agGeom(); return { gap: Math.min($('more').getBoundingClientRect().left - a.right, a.top - g.top - 7 * g.cell), words: $('your-move').textContent }; }); ok(`it fits a small phone (${lang})`, t.gap >= 0 && t.words !== 'Your move', t); }

  // The smallest phones, where the flag is on the same line
  for (const lang of ['en', 'de', 'pt']) { const q = await make({ mine: false, went: true, name: 'Christopher', view: { width: 320, height: 568 }, seed: { 'ft-lang': lang } }); await q.board(); await until(q, () => boardOn() && !$('draw').hidden);
    const gap = await q.evaluate(() => $('more').getBoundingClientRect().left - $('draw').getBoundingClientRect().right); ok(`drawing is clear of the dots on a small phone (${lang})`, gap >= 0, gap); }

  // After the week, with today's gone
  const spent = { 'ft-recap-shown': '1', 'ft-pay-try': 'x' }, use = p => p.evaluate(() => countUse('draw'));
  p = await make({ daysIn: 9, drawn: true, seed: spent }); await use(p); await p.board(); await until(p, () => playing && playing.hold); s = await see(p); ok('after the week you still see theirs, then it’s your move', s.move === 'Your move' && !s.draw, s); await until(p, () => boardOn());
  await go(p); await p.waitForTimeout(2500); s = await see(p); ok('a go with none left asks nothing, and the button’s dimmed', !s.ask && !s.sky && s.board && s.draw === 'Draw for Libby' && s.spent && !s.move, s); await shot(p, 'after-go');
  await p.click('#draw'); s = await see(p); ok('tapping it shows the offer, as a gift for two', /^Draw for Libby\? \| .*\$7 for you and Libby, once\. You both get unlimited light drawing/s.test(s.ask), s); await shot(p, 'offer');
  await p.click('#ask-no'); s = await see(p); ok('closing it goes back to the board', s.board && !s.ask && s.draw, s); await p.waitForTimeout(2500); ok('and it stays closed', !(await see(p)).ask);
  // Before paying is switched on there's no price, and a gift code still works
  await p.evaluate(() => { store.del('ft-pay-try'); agShowAll(); }); await p.click('#draw'); s = await see(p); ok('with paying off it only says when the next one is', /^Draw for Libby\? \| You’ve had today’s free light drawing, and there’s another tomorrow\.$/.test(s.ask) && await p.evaluate(() => $('ask-yes').textContent === 'Wait until tomorrow' && $('ask-no').hidden), s); await shot(p, 'off');
  await p.click('#ask-yes'); s = await see(p); ok('and closes', s.board && !s.ask && !await p.evaluate(() => isPaid()), s);
  const { code } = await (await fetch(U + '/gift', { method: 'POST', body: '{}' })).json(); await p.click('#draw'); await p.click('#ask-alt'); await p.fill('#ask-name', code); await p.click('#ask-yes'); await until(p, () => $('ask-title').textContent === 'It’s yours'); await p.click('#ask-yes'); s = await see(p); ok('a gift code opens the sky', s.sky && !s.ask, s);
  p = await make({ daysIn: 9, seed: { ...spent } }); await p.evaluate(() => { countUse('draw'); countUse('asked'); }); await p.board(); await until(p, () => boardOn()); await go(p); ok('later goes that day end at home, as before', await until(p, () => atHome) && !(await see(p)).ask);
  p = await make({ daysIn: 9, seed: spent }); await p.board(); await until(p, () => boardOn()); await go(p); await p.waitForTimeout(800); ok('with one left, the sky still opens after a go', (await see(p)).sky);

  // Only straight after your go, never later while you wait for theirs
  p = await make({ mine: false }); await p.board(); await until(p, () => boardOn()); s = await see(p); ok('opening the board while you wait doesn’t offer it', s.board && !s.draw, s); await shot(p, 'waiting');
  p = await make({}); await p.board(); await until(p, () => boardOn()); ok('nor does your own go, before it’s down', !(await see(p)).draw); await go(p); await until(p, () => !!drawing); ok('the sky opens as soon as it is', (await see(p)).sky); await shot(p, 'sky');
  await p.click('#skip'); await until(p, () => atHome); await p.board(); await until(p, () => boardOn()); s = await see(p); ok('once skipped it isn’t offered again', s.board && !s.draw, s);
  p = await make({ daysIn: 9, seed: spent }); await use(p); await p.board(); await until(p, () => boardOn()); await go(p); await p.waitForTimeout(1500); s = await see(p); ok('with none left the dimmed button is there after your go', s.board && s.draw === 'Draw for Libby' && s.spent, s);
  await p.click('#leave'); await until(p, () => atHome); await p.board(); await until(p, () => boardOn()); s = await see(p); ok('and gone once you’ve left the board', s.board && !s.draw, s);
  p = await make({ mine: false, went: true }); await p.board(); await until(p, () => boardOn()); ok('it’s still there after a trip to pay', (await see(p)).draw === 'Draw for Libby');
  await p.evaluate(() => { people[0].left = Date.now(); agShowAll(); }); ok('but not over one they haven’t seen', !(await see(p)).draw);
  p = await make({ mine: false, went: true, name: 'Bartholomew Longname' }); await p.board(); await until(p, () => boardOn()); s = await see(p); ok('a long name fits', s.draw === 'Draw something', s);

  // The last day
  p = await make({ daysIn: 6.5, seed: { 'ft-pay-try': 'x', 'ft-lamp-no': String(Date.now()) } }); await p.waitForTimeout(2500); ok('nothing pops up before the week ends', !(await see(p)).ask); await p.board(); await until(p, () => boardOn()); await go(p); await until(p, () => !!drawing); await ink(p); await p.waitForTimeout(500); s = await see(p);
  ok('one line on the last day', /^Your light drawing is waiting for Libby\nYour free week ends (today|tomorrow)\. Seven for two is \$7, once\.$/.test(s.say) && s.home && !s.ask, s); await shot(p, 'last-day'); await p.waitForTimeout(3000);
  await p.evaluate(d => { store.set('ft-week', String(Date.now() - d)); store.set('ft-recap', '{"games":[1],"draws":2,"dances":0}'); }, 8 * DAY); await p.goto(U + '/'); await p.waitForTimeout(3500); s = { ...await see(p), shown: await p.evaluate(() => store.get('ft-recap-shown')) }; ok('and never again', s.shown === '1' && !/free week/i.test(s.ask + s.say), s);
  p = await make({ daysIn: 8, seed: { 'ft-recap': '{"games":[1],"draws":2,"dances":0}' } }); await p.waitForTimeout(3000); s = await see(p); ok('anyone who missed the line hears once, after', /Your week with Libby \| .*Your free week has ended\./s.test(s.ask), s); await shot(p, 'recap');
  p = await make({ daysIn: 6.5 }); ok('no price on it while paying is off', await p.evaluate(() => /^\nYour free week ends (today|tomorrow)\.$/.test(lastDay())));
  p = await make({ daysIn: 6.5, seed: { 'ft-paid': 'gift' } }); ok('nobody who has Seven hears it', await p.evaluate(() => lastDay() === ''));

  // Other sizes: clear of the board and the other buttons
  for (const [w, h] of [[320, 568], [375, 667], [1440, 900]]) { p = await make({ mine: false, went: true, view: { width: w, height: h } }); await p.board(); await until(p, () => boardOn()); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const a = $('draw').getBoundingClientRect(), g = agGeom(); return { on: a.width > 0, clear: a.top >= g.top + 7 * g.cell, hits: [...document.querySelectorAll('#reachbar button:not([hidden]), #install')].filter(e => e.id !== 'draw').filter(e => { const q = e.getBoundingClientRect(); return q.width && q.left < a.right && q.right > a.left && q.top < a.bottom && q.bottom > a.top; }).map(e => e.id) }; });
    ok(`fits ${w}×${h}`, r.on && r.clear && !r.hits.length, r); await shot(p, `${w}`); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
