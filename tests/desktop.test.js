// On a computer the words sit beside the board: whose go it is on the left, the score on the right, and both on the right once it's over.
// Phones keep them above
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789ABCDEF0123', WHO = 'abcd1234abcd1234';
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
  await p.route('**/box', r => r.fulfill({ json: { got: {}, took: {}, kept: (r.request().postDataJSON().put || []).map(x => x.k) } }));
  await p.addInitScript(([ROOM, WHO]) => { localStorage.setItem('ft-people', JSON.stringify([{ name: 'Bartholomew Smithson', room: ROOM, who: WHO, colour: 4 }])); localStorage.setItem('ft-outshine-seen3', '1'); localStorage.setItem('ft-tally-' + ROOM, JSON.stringify({ [WHO]: 1 })); sessionStorage.setItem('ft-intro', '1'); }, [ROOM, WHO]);
  await p.goto(U + '/?go&room=' + ROOM); await p.waitForTimeout(3500);
  const set = o => p.evaluate(o => { ag = { ...ag, starter: person.who, turn: o.theirs ? person.who : me, phase: o.done ? 'done' : 'place', winner: o.done ? me : null, stones: [{ x: 3, y: 3, who: person.who, c: 4 }, { x: 2, y: 3, who: person.who, c: 4 }] }; agDraft = o.ready ? [{ x: 4, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 3 }] : []; agShowAll(); }, o);
  const look = () => p.evaluate(() => { const g = agGeom(), r = q => { const e = document.querySelector('#trail-note ' + q); return e && e.getBoundingClientRect(); }, a = r('.words'), t = r('.tally');
    return { beside: document.body.classList.contains('beside'), clear: !!a && !!t && (ag.phase === 'done' ? a.left >= t.left && a.right <= t.right && a.bottom <= r('.players').top && t.top >= 0 && t.bottom <= innerHeight && $('trail-note').scrollWidth <= innerWidth : a.left >= 0 && a.right < g.left) && t.left > g.left + g.cell * 7 && t.right <= innerWidth, tall: g.cell * 7 / innerHeight, fits: g.top >= 40 && g.top + g.cell * 7 < $('reachbar').querySelector('.sym:not([hidden])').getBoundingClientRect().top, words: a && $('trail-note').querySelector('.words').textContent, tally: t && $('trail-note').querySelector('.tally').textContent, above: $('trail-note').getBoundingClientRect().bottom <= g.top }; });
  for (const [w, h] of [[2560, 1300], [1920, 912], [1680, 963], [1366, 768], [1000, 640]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForFunction(([W, H]) => w === W && h === H, [w, h]);   // the page hears about it a moment later
    for (const [name, o, says] of [['ready', { ready: 1 }, /^Your goHappy with that\?/], ['placing', {}, /^Your go3 lights to place/], ['theirs', { theirs: 1 }, /^Waiting for/], ['over', { done: 1 }, /^You won/]]) {
      await set(o); const d = await look(); ok(`${w}x${h} ${name}: beside the board and clear of it`, d.beside && d.clear && says.test(d.words) && /You.*Bartholomew/.test(d.tally), d.words + ' | ' + d.tally); if (name === 'ready') ok(`${w}x${h}: a big board that stays clear of the buttons`, d.tall > 0.7 && d.fits, d.tall.toFixed(2)); }
  }
  await set({ done: 1 }); await p.waitForFunction(() => agEnd && agEnd.began === ag.began && T > agEnd.at, null, { timeout: 15000 }).then(() => ok('the winner’s lights flare', true), () => ok('the winner’s lights flare', false));
  ok('what’s in the corners is easy to read', await p.evaluate(() => { $('leave').hidden = false; return parseFloat(getComputedStyle($('leave')).fontSize) >= 18 && $('help').getBoundingClientRect().width >= 36; }));
  await set({ ready: 1 }); await p.setViewportSize({ width: 800, height: 900 }); await p.waitForTimeout(300); let d = await look(); ok('a narrow window puts them back above', !d.beside && d.words === null && d.above);
  await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(300); d = await look(); ok('and a wide one beside it again', d.beside && d.clear);
  await p.evaluate(() => { agDraft = []; startDraw(); }); await p.waitForTimeout(300); d = await look(); ok('drawing has the whole screen', !d.beside && d.words === null);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
