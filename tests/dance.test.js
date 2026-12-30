// Dancing: two phones on the open sky, and what happens when your fingers meet
const { launch, U } = require('./lib');
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const until = async (p, f, ms = 12000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(100); } return false; };
  const phone = async (room, colour, more = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', ...more }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(col => { sessionStorage.setItem('ft-intro', '1'); for (const [k, v] of Object.entries({ 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', 'ft-name': 'Ana', 'ft-colour': col })) localStorage.setItem(k, v); window.felt = []; navigator.vibrate = v => felt.push(v); }, String(colour));
    await p.goto(U + '/?go&room=' + room);
    const s = await c.newCDPSession(p); p.finger = (type, x, y) => s.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: type === 'End' ? [] : [{ x, y, id: 1 }] });
    return p; };
  const dance = async (more) => {
    const room = 'DANCE' + Math.random().toString(36).slice(2, 12).toUpperCase(), one = await phone(room, 0, more), two = await phone(room, 4);
    ok('both are here', await until(one, () => together) && await until(two, () => together)); await one.waitForTimeout(800);   // let both boards settle before anyone asks to dance
    await one.evaluate(() => agGo('dance', true)); await until(two, () => agMode === 'dance');
    await one.evaluate(() => { window.bursts = 0; const was = burst; burst = (...a) => { bursts++; was(...a); }; }); return [one, two]; };
  const come = async (p, from, to) => { for (let i = 1; i <= 8; i++) { await p.finger('Move', from + (to - from) * i / 8, 400); await p.waitForTimeout(30); } };

  { const [one, two] = await dance();
    await one.finger('Start', 60, 400); await two.finger('Start', 330, 400); await until(one, () => heads(1).length === 1); await come(one, 60, 130);
    ok('nothing goes off while you’re apart', await one.evaluate(() => bursts === 0 && !sparks.length));
    await come(two, 330, 150);
    ok('meeting goes off', await until(one, () => bursts === 1 && sparks.length > 40 && !!blaze && rings.length >= 2), await one.evaluate(() => [bursts, sparks.length, rings.length]));
    ok('on the other phone too', await until(two, () => sparks.length > 20)); ok('with a buzz long enough to feel', await one.evaluate(() => felt.some(v => Array.isArray(v) && Math.max(...v) >= 100)), await one.evaluate(() => felt));
    ok('in both your colours', await one.evaluate(() => new Set(sparks.map(s => s.hue)).size === 2));
    await one.waitForTimeout(1500); ok('staying together doesn’t set it off again', await one.evaluate(() => bursts === 1), await one.evaluate(() => bursts));
    await come(two, 150, 330); await come(two, 330, 150); ok('meeting again does', await until(one, () => bursts === 2), await one.evaluate(() => bursts));
    await one.finger('End'); await two.finger('End'); ok('it all fades away', await until(one, () => !sparks.length && !rings.length && !blaze));
    const quick = await one.evaluate(async () => { const n = bursts, t = T; for (let i = 0; T - t < 1.5; i++) { release('Lz'); release('Rz'); touch('Lz', 200, 400); touch('Rz', 210, 400); await new Promise(requestAnimationFrame); release('Rz'); await new Promise(requestAnimationFrame); } release('Lz'); return bursts - n; });
    ok('it can’t flash more than three times a second', quick >= 1 && quick <= 4, quick);
    await one.context().close(); await two.context().close(); }

  { const [one, two] = await dance({ reducedMotion: 'reduce' });
    await one.finger('Start', 150, 400); await two.finger('Start', 160, 400);
    ok('asking for less movement gives a soft bloom, no flash', await until(one, () => bursts === 1 && !sparks.length && !blaze && embers.length > 10), await one.evaluate(() => [bursts, sparks.length, embers.length])); }
  await b.close(); process.exit(bad ? 1 : 0);
})();
