// Starting the app: the 7 draws itself, its corner flares and becomes your star, which glides to the middle while the rest fades in
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789ABCDEF0123', WHO = 'abcd1234abcd1234';
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const open = async (size, { people = true, ...o } = {}) => {
    const c = await b.newContext({ viewport: size, serviceWorkers: 'block', ...o }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.route('**/box', r => r.fulfill({ json: { got: {}, took: {}, kept: (r.request().postDataJSON().put || []).map(x => x.k) } }));
    await p.addInitScript(([ROOM, WHO, people]) => { localStorage.setItem('ft-name', 'Tim'); if (people) localStorage.setItem('ft-people', JSON.stringify([{ name: 'Lib', room: ROOM, who: WHO, colour: 4 }])); }, [ROOM, WHO, people]);
    await p.clock.install(); await p.goto(U + '/'); await p.waitForFunction(() => typeof playIntro === 'function' && ready);
    // Hold the clock, then start again from the first moment, so every check lands exactly where it says
    await p.clock.pauseAt(Date.now() + 60000); await p.evaluate(() => { intro = false; $('home').classList.remove('intro'); comets.clear(); logoStart = 0; met = false; sessionStorage.removeItem('ft-intro'); playIntro(); });
    return p;
  };
  const step = async (p, ms) => { for (let i = 0; i < ms; i += 32) await p.clock.runFor(32); };
  const until = async (p, t) => { for (let i = 0; i < 400 && await p.evaluate(t => intro && !(logoStart && T - logoStart >= t), t); i++) await p.clock.runFor(16); };
  const look = p => p.evaluate(() => { const q = s => document.querySelector(s), op = s => +getComputedStyle(q(s)).opacity, r = q('.orb.me i').getBoundingClientRect(), L = comets.get('Llogo');
    return { intro, x: r.x + r.width / 2, y: r.y + r.height / 2, star: op('.orb.me i'), name: op('.orb.me span'), them: op('.orb:not(.me)'), bot: op('#bot'), corner: L && [L.x, L.y], lines: L ? L.dim : 0, mid: [innerWidth / 2, innerHeight * 0.47 - 14] }; });
  const near = (d, [x, y], by = 2) => Math.hypot(d.x - x, d.y - y) < by;
  for (const size of [{ width: 390, height: 844 }, { width: 1680, height: 963 }]) {
    const p = await open(size), at = size.width + ': ';
    await until(p, 1); let d = await look(p); ok(at + 'the 7 draws alone', d.intro && !d.star && !d.name && !d.them && !d.bot && d.lines === 1);
    await until(p, 1.95); d = await look(p); ok(at + 'your star is born at its corner', d.star === 1 && near(d, d.corner) && !d.name && !d.them);
    await until(p, 2.55); const m = await look(p); ok(at + 'it glides as the lines fade', !near(m, m.corner, 15) && !near(m, m.mid, 15) && m.lines < 0.7 && m.lines > 0.1 && !m.them);
    await until(p, 3.02); d = await look(p); ok(at + 'it arrives before anyone else appears', near(d, d.mid) && d.lines < 0.01 && d.them < 0.05 && d.name > 0);
    await until(p, 9); await p.waitForTimeout(800); d = await look(p); ok(at + 'then everyone is there', !d.intro && near(d, d.mid) && d.star === 1 && d.name === 1 && d.them === 1 && d.bot > 0.99, JSON.stringify(d));
    await p.evaluate(() => showHome()); const e = await look(p); ok(at + 'and nothing jumps afterwards', near(e, [d.x, d.y], 0.5));
    await p.context().close();
  }
  let p = await open({ width: 390, height: 844 }); await until(p, 2.3); await p.evaluate(() => showHome()); let d = await look(p); ok('news about your people mid-glide doesn’t break it', d.intro && d.star === 1 && !d.them);
  await p.mouse.click(200, 700); await step(p, 700); await p.waitForTimeout(600); d = await look(p); ok('a tap skips it', !d.intro && d.star === 1 && d.them === 1 && near(d, d.mid) && await p.evaluate(() => $('ask').hidden && $('me').hidden));
  await p.context().close();
  p = await open({ width: 390, height: 844 }, { reducedMotion: 'reduce' }); d = await look(p); ok('less motion: straight to your people', !d.intro && d.them === 1); await p.context().close();
  p = await open({ width: 390, height: 844 }, { people: false }); await step(p, 4000); ok('with no one yet, the 7 stays', await p.evaluate(() => !intro && !$('gate').hidden && comets.has('Llogo') && comets.get('Llogo').dim > 0.9)); await p.context().close();
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
