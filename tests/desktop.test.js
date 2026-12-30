// On a computer the words sit beside the board: whose go it is on the left, the score on the right. Phones keep them above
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
    return { beside: document.body.classList.contains('beside'), clear: !!a && !!t && a.left >= 0 && a.right < g.left && t.left > g.left + g.cell * 7 && t.right <= innerWidth, words: a && $('trail-note').querySelector('.words').textContent, tally: t && $('trail-note').querySelector('.tally').textContent, above: $('trail-note').getBoundingClientRect().bottom <= g.top }; });
  for (const [w, h] of [[1920, 912], [1366, 768], [1000, 640]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForFunction(([W, H]) => w === W && h === H, [w, h]);   // the page hears about it a moment later
    for (const [name, o, says] of [['ready', { ready: 1 }, /^Your goHappy with that\?/], ['placing', {}, /^Your go3 lights to place/], ['theirs', { theirs: 1 }, /^Waiting for/], ['over', { done: 1 }, /^You won/]]) {
      await set(o); const d = await look(); ok(`${w}x${h} ${name}: beside the board and clear of it`, d.beside && d.clear && says.test(d.words) && /You.*Bartholomew/.test(d.tally), d.words + ' | ' + d.tally); }
  }
  await set({ ready: 1 }); await p.setViewportSize({ width: 800, height: 900 }); await p.waitForTimeout(300); let d = await look(); ok('a narrow window puts them back above', !d.beside && d.words === null && d.above);
  await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(300); d = await look(); ok('and a wide one beside it again', d.beside && d.clear);
  await p.evaluate(() => { agDraft = []; startDraw(); }); await p.waitForTimeout(300); d = await look(); ok('drawing has the whole screen', !d.beside && d.words === null);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
