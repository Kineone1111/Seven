// It's always clear who's playing: each player beside their own light, in the colour and shape it has on the board, and whoever's go it is glows
const { launch, U } = require('./lib');
const WHO = 'abcd1234abcd1234';
(async () => {
  const b = await launch(); let bad = 0, n = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  for (const [size, w, h] of [['phone', 390, 844], ['short phone', 375, 553], ['smallest', 320, 460], ['computer', 1440, 900], ['small window', 1000, 640]]) for (const bot of [true, false]) {
    const name = size + (bot ? ', computer player' : ', long name'), room = 'ABCDEF0123456789ABCDEF1' + (100 + ++n);
    const p = await (await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.route('**/box', r => r.fulfill({ json: { got: {}, took: {}, kept: (r.request().postDataJSON().put || []).map(x => x.k) } }));
    await p.addInitScript(([room, WHO]) => { localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); localStorage.setItem('ft-people', JSON.stringify([{ name: 'Bartholomew Smithson-Jones', room, who: WHO, colour: 1 }])); }, [room, WHO]);   // coral against your amber, so the board shows them in another colour
    await p.goto(U + (bot ? '/?bot' : '/?go&room=' + room)); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 });
    const look = o => p.evaluate(async o => {
      botGo = () => {}; const them = agOther() || person.who, at = (x, y, who, c) => ({ x, y, who, c });
      ag = { ...ag, starter: them, turn: o.theirs ? them : me, phase: o.won === undefined ? 'place' : 'done', winner: o.won === undefined ? undefined : o.won ? me : them, stones: [at(3, 3, them, theirColour), at(2, 3, them, theirColour), at(4, 3, me, myColour)] };
      agDraft = []; agShowAll(); await new Promise(r => setTimeout(r, 200));
      const g = agGeom(), all = [...document.querySelectorAll('#trail-note .player')], beside = document.body.classList.contains('beside');
      return { on: all.map(e => e.classList.contains('on')).join(), text: all.map(e => e.textContent).join(' | '), names: all[0].textContent.includes('You') && all[1].textContent.includes(shownName()),
        colours: all[0].style.getPropertyValue('--p1') === RAMPS[agColour()][1].join() && all[1].style.getPropertyValue('--p1') === RAMPS[agTheirs(theirColour)][1].join() && agColour() !== agTheirs(theirColour),
        points: all.map(e => +e.querySelector('b').textContent).join() === Object.values((({ mine, theirs }) => [mine, theirs])(agScore(agView()))).join(),
        fits: all.every(e => [...e.children].every(c => { const r = c.getBoundingClientRect(); return r.width > 5 && r.left >= 0 && r.right <= innerWidth && (beside ? r.left > g.left + g.cell * 7 : r.bottom <= g.top + 3); })) };
    }, o);
    let d = await look({}); ok(name + ': your go, so you glow', d.on === 'true,false' && d.names && d.colours && d.points && d.fits, JSON.stringify(d));
    d = await look({ theirs: 1 }); ok(name + ': their go, so they do', d.on === 'false,true' && d.fits, d.text);
    d = await look({ won: true }); const e = await look({ won: false }); ok(name + ': at the end, whoever won', d.on === 'true,false' && e.on === 'false,true' && d.fits, d.text);
    await p.context().close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
