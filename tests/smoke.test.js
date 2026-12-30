// Wisps of smoke lead to Dance until it's been pressed three times on this phone
const { launch, U } = require('./lib');
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const until = async (p, f, ms = 12000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(100); } return false; };
  const phone = async (room, colour, more = {}, seed = {}) => {
    const c = await b.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: process.env.SHOTS ? 2 : 1, ...more }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, { 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', 'ft-name': 'Ana', 'ft-colour': String(colour), ...seed });
    await p.goto(U + '/?go&room=' + room); return p; };
  const pair = async (more, seed) => { const room = 'SMOKE' + Math.random().toString(36).slice(2, 12).toUpperCase(), one = await phone(room, 1, more, seed), two = await phone(room, 4);
    ok('both are here', await until(one, () => together && !$('dance').hidden) && await until(two, () => together)); return [one, two]; };
  const smoke = p => p.evaluate(() => { const r = $('dance').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; let a = 0, b = 0; for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) if (Math.hypot(i * cell - x, j * cell - y) < 70) { a += A[j * gw + i]; b += B[j * gw + i]; } return [a, b]; });
  const thick = p => until(p, () => callers.length > 0 && T - danceAt > 5);

  { const [one, two] = await pair();
    ok('wisps set out for Dance', await thick(one)); const s = await smoke(one); ok('in both your colours', s[0] > 3 && s[1] > 3, s);
    if (process.env.SHOTS) for (let i = 0; i < 6; i++) { await one.screenshot({ path: `${process.env.SHOTS}/smoke-${i}.png` }); await one.waitForTimeout(700); }
    await one.evaluate(() => { quietUntil = T + 1; }); await one.waitForTimeout(200); ok('they stop while you’re touching the board', await one.evaluate(() => !callers.length));
    for (let n = 1; n <= 3; n++) {
      ok('there before press ' + n, await until(one, () => callers.length > 0));
      await one.evaluate(() => $('dance').click()); ok('press ' + n + ' starts a Dance', await until(one, () => agMode === 'dance'), await one.evaluate(() => agMode));
      ok('no wisps in the Dance', await until(one, () => !callers.length)); await one.evaluate(() => agGo('play', true)); await until(one, () => !$('dance').hidden); }
    await one.waitForTimeout(3500); const after = await smoke(one); ok('gone after the third press', await one.evaluate(() => !callers.length && danceTaps() === 3) && after[0] + after[1] < 1, after);
    ok('the button is still there', await one.evaluate(() => !$('dance').hidden)); if (process.env.SHOTS) await one.screenshot({ path: `${process.env.SHOTS}/smoke-after.png` });
    await one.reload(); await until(one, () => together && !$('dance').hidden); await one.waitForTimeout(2500); ok('and stays gone after reopening', await one.evaluate(() => !callers.length));
    ok('the other phone counts its own presses', await until(two, () => callers.length > 0));
    await one.context().close(); await two.context().close(); }

  { const [one] = await pair({ reducedMotion: 'reduce' }); await one.waitForTimeout(2500); ok('none if you’ve asked for less movement', await one.evaluate(() => !callers.length)); }
  { const [one] = await pair({}, { 'ft-week': '1' }); await one.evaluate(() => { store.set('ft-today', JSON.stringify({ day: reachDay(), draw: Date.now() })); agShowAll(); }); await one.waitForTimeout(2500);
    ok('none once today’s free one has gone', await one.evaluate(() => $('dance').classList.contains('spent') && !callers.length), await one.evaluate(() => [$('dance').className, localStorage.getItem('ft-today'), callers.length])); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
