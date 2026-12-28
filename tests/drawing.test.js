// A waiting drawing plays by itself before the board, never unseen, and tries again after a bad signal
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789ABCDEF0123', WHO = 'abcd1234abcd1234', K = `touch:${ROOM}:${WHO}`;
const D = JSON.stringify({ c: 4, s: [[0, 'gAgA'.repeat(40)]] });
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v) => { console.log(v ? 'PASS' : 'FAIL', n); if (!v) bad++; };
  const make = async (box, st) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await ctx.newPage();
    p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.route('**/box', async r => { const q = r.request().postDataJSON(), got = {}, took = {}, kept = []; if (st.fail && (q.take || []).length) return r.fulfill({ status: 500, body: '{}' });
      for (const x of q.put || []) { box[x.k] = x.v; kept.push(x.k); } for (const k of q.get || []) if (box[k]) got[k] = box[k]; for (const k of q.take || []) if (box[k]) { took[k] = box[k]; delete box[k]; } await r.fulfill({ json: { got, took, kept } }); });
    await p.addInitScript(([ROOM, WHO]) => { localStorage.setItem('ft-people', JSON.stringify([{ name: 'Lib', room: ROOM, who: WHO, colour: 4 }])); sessionStorage.setItem('ft-intro', '1'); localStorage.setItem('ft-outshine-seen3', '1'); window.__h = false; Object.defineProperty(document, 'hidden', { get: () => window.__h }); }, [ROOM, WHO]);
    return p; };
  const st = () => ({ playing: !!playing, board: boardOn() });
  let box = { [K]: D }, s = {}, p = await make(box, s);
  await p.goto(U + '/'); await p.waitForTimeout(2000);
  const o = await p.evaluate(() => { const r = [...document.querySelectorAll('.orb')].find(x => x.innerText.includes('Lib')).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.touchscreen.tap(...o); await p.waitForTimeout(2000); ok('tapping the name plays the drawing', (await p.evaluate(st)).playing);
  await p.waitForTimeout(5000); ok('then the board shows', (await p.evaluate(st)).board);
  // arrives while in the background
  await p.evaluate(() => { if (lesson) $('skip-lesson')?.click(); lesson = null; window.__h = true; }); box[K] = D; await p.evaluate(() => syncCards()); await p.waitForTimeout(2500);
  ok('kept while in the background', !!box[K] && !(await p.evaluate(st)).playing);
  await p.evaluate(() => { window.__h = false; }); for (let i = 0; i < 12 && box[K]; i++) await p.waitForTimeout(500); ok('plays on coming back', !box[K]);
  // over a message
  await p.waitForTimeout(5000); box[K] = D; await p.evaluate(() => { ask('Hi', 'x', 'OK', false, null); return syncCards(); }); await p.waitForTimeout(2000); ok('waits behind a message', !!box[K]);
  await p.evaluate(() => { $('ask').hidden = true; }); await p.waitForTimeout(2000); console.log('   state', await p.evaluate(() => JSON.stringify({together, playing: !!playing, drawing: !!drawing, lesson: !!lesson, ask: $('ask').hidden, left: left.has(roomKey), feeling, agHome}))); await p.evaluate(() => { if (lesson) endLesson(); }); await p.waitForTimeout(1500); ok('plays once it is closed', !box[K]); await p.context().close();
  // bad signal
  box = { [K]: D }; s = { fail: true }; p = await make(box, s); await p.goto(U + '/?room=' + ROOM); await p.waitForTimeout(3000);
  console.log('   says:', await p.evaluate(() => $('label').textContent)); ok('kept after a failed load', !!box[K]); s.fail = false; await p.waitForTimeout(6000); ok('tries again by itself', !box[K]);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
