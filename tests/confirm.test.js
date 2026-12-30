// The tick that sends your go shows, and works, as soon as your last light is down
const { launch, U } = require('./lib');
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const one = async (name, width, height, touch) => {
    const c = await b.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, serviceWorkers: 'block' }), p = await c.newPage(), cdp = await c.newCDPSession(p); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(() => { localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); });
    await p.goto(U + '/?bot'); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 });
    await p.evaluate(() => { botGo = () => {}; ag = { ...ag, turn: me, phase: 'place' }; agDraft = []; agShowAll(); });
    // A real finger stays down for a few frames. Playwright's own tap lifts before the game has drawn one
    const down = q => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q.x, y: q.y }] }) : p.mouse.move(q.x, q.y).then(() => p.mouse.down());
    const up = () => touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : p.mouse.up();
    const tap = async q => { await down(q); await p.waitForTimeout(80); await up(); };
    const open = () => p.evaluate(() => { const o = agOpen(agView()), q = o[Math.floor(o.length / 2)]; return agCentre(agGeom(), q.x, q.y); });
    const quiet = () => p.evaluate(() => document.body.classList.contains('quiet'));
    // How long after the last light lands until the tick is in full view and can be pressed, for good
    const watch = () => p.evaluate(() => { window.took = new Promise(done => { const o = new MutationObserver(() => { if ($('confirm').hidden) return; o.disconnect(); const t0 = performance.now(); let late = 0;
      const look = () => { const t = performance.now() - t0; if (+getComputedStyle($('reachbar')).opacity < 0.95 || getComputedStyle($('confirm')).pointerEvents !== 'auto') late = t; t < 3000 ? requestAnimationFrame(look) : done(Math.round(late)); }; look(); }); o.observe($('confirm'), { attributes: true }); }); });
    const due = await p.evaluate(() => agDue()); let last;
    for (let i = 0; i < due; i++) {
      last = await open(); if (i === due - 1) await watch();
      await down(last); await p.waitForTimeout(80); if (i === 0 && due > 1) ok(name + ': the buttons step aside for your finger', await quiet());
      await up(); if (i < due - 1) await p.waitForTimeout(700);
    }
    const ms = await p.evaluate(() => took); ok(name + ': the tick is there straight away', ms < 500, ms + 'ms');
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/tick-${name.replace(' ', '-')}.png` });
    await tap(last); ok(name + ': taking a light back takes the tick away', await p.evaluate(() => $('confirm').hidden && agDraft.length === agDue() - 1));
    await tap(last); await p.waitForTimeout(300); const at = await p.evaluate(() => { const r = $('confirm').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await tap(at); ok(name + ': pressed at once, it sends your go', await p.evaluate(() => !agMyTurn() && !agDraft.length));
    await c.close();
  };
  await Promise.all([one('phone', 390, 844, true), one('short phone', 375, 553, true), one('computer', 1440, 900, false)]);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
