// The picture is as sharp as the screen allows: one dot drawn for each dot on the screen, and it only softens when that makes a slow phone smoother
const { launch, U } = require('./lib');
(async () => {
  let b, bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const open = async view => { const p = await (await b.newContext({ ...view, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => ok('page error ' + e.message, false)); p.on('console', m => m.type() === 'error' && /ERROR:/.test(m.text()) && ok('graphics ' + m.text(), false));
    await p.addInitScript(() => { sessionStorage.setItem('ft-intro', '1'); }); await p.goto(U + '/?solo'); await p.waitForTimeout(700); return p; };
  // The browser itself is scaled, as Windows does it. Playwright's own scaling doesn't tell the page about real dots
  for (const [size, d] of [['1101,731', 1.25], ['1279,605', 1.5], ['1745,829', 1.1], ['1441,877', 1.75], ['1920,912', 1]]) {
    b = await launch('--force-device-scale-factor=' + d, '--window-size=' + size); const p = await open({ viewport: null });
    const r = await p.evaluate(() => new Promise(f => new ResizeObserver(l => { const x = l[0].devicePixelContentBoxSize[0]; f({ at: devicePixelRatio, screen: [x.inlineSize, x.blockSize].join('x'), drawn: [c.width, c.height].join('x'), guess: [Math.round(w * dpr), Math.round(h * dpr)].join('x') }); }).observe(c, { box: 'device-pixel-content-box' })));
    ok(`${size} at ${d}: every dot is its own`, Math.abs(r.at - d) < .01 && r.screen === r.drawn, JSON.stringify(r)); await b.close();
  }
  b = await launch();
  // Pretend frame times, fed to the same code. cost says how long a frame takes at a given sharpness
  const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  const run = (cost, secs, gap = 0) => p.evaluate(([cost, secs, gap]) => { cost = eval(cost); window.requestAnimationFrame = () => 0; if (gap) keepSharp(gap); let low = dpr; for (let t = 0; t < secs * 1000;) { const g = cost(dpr); t += g; T += g / 1000; keepSharp(g); low = Math.min(low, dpr); } return { now: dpr, low }; }, [cost, secs, gap]);
  let r = await run('() => 16.7', 30, 20000); ok('coming back from another app stays sharp', r.low === 3, JSON.stringify(r));
  r = await run('d => 4 * d * d', 40); ok('a slow phone gets smoother', r.now < 3 && r.now >= 1.5, JSON.stringify(r));
  await p.evaluate(() => { sharpness = 3; tried = null; slow = 16; setSize(); });
  r = await run('() => 33.3', 60); ok('a phone saving its battery stays sharp', r.now === 3, JSON.stringify(r));
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
