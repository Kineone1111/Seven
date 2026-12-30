// There's no clock, against the computer or a person: nothing counts down, and a board waits as long as you like
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789ABCDEF0123', WHO = 'abcd1234abcd1234', DAY = 864e5;
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const open = async (size, path) => {
    const p = await (await b.newContext({ viewport: size, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.route('**/box', r => r.fulfill({ json: { got: {}, took: {}, kept: (r.request().postDataJSON().put || []).map(x => x.k) } }));
    await p.addInitScript(([ROOM, WHO]) => { window.arcs = 0; localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); localStorage.setItem('ft-people', JSON.stringify([{ name: 'Ann', room: ROOM, who: WHO, colour: 4 }])); }, [ROOM, WHO]);
    await p.goto(U + path); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 });
    await p.evaluate(() => { const was = agDayArc; agDayArc = (...a) => { arcs++; return was(...a); }; });
    return p;
  };
  // The clock and the words, a moment after it's your go with the middle row part filled
  const look = async p => {
    await p.evaluate(() => { const them = agOther() || person.who; ag = { ...ag, starter: them, turn: me, phase: 'place', stones: [{ x: 3, y: 3, who: them, c: 4 }, { x: 2, y: 3, who: them, c: 4 }] }; agDraft = []; agShowAll(); arcs = 0; });
    await p.waitForTimeout(500);
    return p.evaluate(() => ({ arcs, words: $('trail-note').textContent }));
  };
  for (const [name, size] of [['computer', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }], ['short phone', { width: 375, height: 667 }]]) {
    const p = await open(size, '/?bot'), d = await look(p);
    ok(`${name}: no clock against the computer`, d.arcs === 0 && !/left/.test(d.words) && /lights to place/.test(d.words) && /You/.test(d.words), d.words);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/bot-${name.replace(' ', '-')}.png` });
    if (name === 'computer') {
      // Put away for a month, half played and then finished
      for (const phase of ['place', 'done']) {
        const began = await p.evaluate(([phase, DAY]) => { const o = { ...ag, began: Date.now() - 30 * DAY, phase, winner: phase === 'done' ? me : undefined }; localStorage.setItem('ft-bot', JSON.stringify(o)); return o.began; }, [phase, DAY]);
        await p.reload(); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 });
        ok(`a month later the ${phase === 'done' ? 'result' : 'board'} is still there`, await p.evaluate(([n, ph]) => ag.began === n && ag.phase === ph && ag.stones.length === 2, [began, phase]));
      }
      ok('the lesson doesn’t mention seven days', await p.evaluate(() => !LESSON.some(s => /seven days/.test(s.text))));
    }
    await p.context().close();
    const q = await open(size, '/?go&room=' + ROOM), e = await look(q);
    ok(`${name}: nor with a person`, e.arcs === 0 && !/days? left/.test(e.words) && /lights to place/.test(e.words) && /You/.test(e.words), e.words);
    if (name === 'computer') ok('and their lesson says there’s no clock', await q.evaluate(() => LESSON.some(s => /no clock/.test(s.text)) && !LESSON.some(s => /seven days/.test(s.text))));
    if (process.env.SHOTS) await q.screenshot({ path: `${process.env.SHOTS}/person-${name.replace(' ', '-')}.png` });
    await q.context().close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
