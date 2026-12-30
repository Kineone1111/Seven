// Two fingers are two lights wherever the sky is for playing with, and still zoom on a board you're playing and on anything with words to read
const { launch, U } = require('./lib');
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const until = async (p, f, ms = 12000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(100); } return false; };
  const LIB = { name: 'Libby', room: 'ABCDEF0123456789ABCDEF0123', who: 'a'.repeat(32), colour: 1 }, people = { 'ft-name': 'Sam', 'ft-people': JSON.stringify([LIB]) };
  const make = async (path, seed = {}) => { const c = await b.newContext({ viewport: { width: 412, height: 732 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); for (const k in s) localStorage.setItem(k, s[k]); }, { 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', ...seed }); p.cdp = await c.newCDPSession(p); await p.goto(U + path); await p.waitForTimeout(1200); return p; };
  // Spreads two fingers apart. Gives how far it zoomed, how many lights followed them, and puts the zoom back
  const spread = async (p, y = 420) => { const t = (type, gap) => p.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap ? [{ x: 206 - gap, y, id: 1 }, { x: 206 + gap, y: y + 4, id: 2 }] : [] });
    await t('touchStart', 20); for (let g = 32; g <= 150; g += 12) { await t('touchMove', g); await p.waitForTimeout(16); } const lights = await p.evaluate(() => [...comets.keys()].filter(k => /^L\d/.test(k)).length); await t('touchEnd'); await p.waitForTimeout(400);
    const zoom = await p.evaluate(() => visualViewport.scale); return { zoom, lights }; };
  const plays = async (p, n, y) => { const r = await spread(p, y); ok(n + ': two lights, no zoom', r.zoom < 1.01 && r.lights === 2, r); }, zooms = async (p, n, y) => { const r = await spread(p, y); ok(n + ': zooms', r.zoom > 1.3, r); await p.context().close(); };

  let p = await make('/'); await plays(p, 'the first screen, new', 120); await plays(p, 'over its words', 300); await p.evaluate(() => $('invite-first').click()); await p.waitForTimeout(300); await zooms(p, 'a question over it', 200);
  p = await make('/', people); await plays(p, 'the first screen, with people', 80); await p.click('.orb.me'); await p.waitForTimeout(300); await p.click('#me-done'); await p.waitForTimeout(300); await plays(p, 'after the profile', 80); await p.click('.orb.me'); await p.waitForTimeout(300); await zooms(p, 'the profile', 300);
  p = await make('/?bot'); await until(p, () => boardOn() && agMyTurn()); await zooms(p, 'a practice game');

  // A board with someone
  const turn = (p, mine) => p.evaluate(mine => { ag = { ...ag, starter: mine ? me : 'x', turn: mine ? me : 'x', phase: 'place', stones: [{ x: 3, y: 3, who: 'x', c: 1 }] }; agShowAll(); }, mine), R = 'ZOOM' + Math.random().toString(36).slice(2, 14).toUpperCase();
  p = await make('/?go&room=' + R + 'A'); await until(p, () => boardOn()); await turn(p, false); await plays(p, 'a board while you wait'); await turn(p, true); await zooms(p, 'your go');

  // A Dance, and being left in the middle of one
  const x = await make('/?go&room=' + R), y = await make('/?go&room=' + R); await until(x, () => together); await until(y, () => together); await x.waitForTimeout(900); await x.evaluate(() => agGo('dance', true)); await x.waitForTimeout(400); await plays(x, 'a Dance');
  await y.context().close(); await until(x, () => !together); await turn(x, true); await plays(x, 'just after they leave it'); await x.evaluate(() => { apartAt -= 6e4; agShowAll(); }); await zooms(x, 'a minute later, on your go');
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
