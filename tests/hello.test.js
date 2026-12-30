// A drawing that comes with an invite: made after your first lights, seen once, before their first go. An open link carries one for everyone
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS;
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : JSON.stringify(x)); if (!v) bad++; };
  const make = async (seed = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); for (const k in s) localStorage.setItem(k, s[k]); } }, { 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-install-no': '1', ...seed }); return p; };
  const shot = async (p, n, wait = 500) => { if (SHOTS) { await p.waitForTimeout(wait); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const until = async (p, f, ms = 40000) => { for (let i = 0; i < ms / 100; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(100); } return false; };
  const go = async p => { await p.evaluate(() => { let d = []; for (let i = 0; i < agDue(); i++) { agDraft = d; const o = agOpen(agView()), q = o[Math.floor(o.length / 2)]; d = [...d, { x: q.x, y: q.y }]; } agDraft = d; agShowAll(); }); await p.waitForTimeout(SHOTS ? 900 : 200); await p.evaluate(() => confirmMove()); };
  // Draws a heart with a finger
  const heart = async p => { const at = t => { const s = Math.PI * (1 + 2 * t); return [195 + 7.6 * 16 * Math.sin(s) ** 3, 400 - 7.6 * (13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s))]; };
    const cdp = await p.context().newCDPSession(p), send = (type, xy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: xy ? [{ x: xy[0], y: xy[1] }] : [] });
    await send('touchStart', at(0)); await until(p, () => drawing.start > 0); for (let t = 0; t < 1; t = await p.evaluate(() => (T - drawing.start) / 5)) { await send('touchMove', at(t)); await p.waitForTimeout(8); } await send('touchMove', at(1)); await send('touchEnd'); };   // the app's own clock, because simulated phones can run slow
  const sees = async (p, who, tag) => { await p.click('#ask-yes'); ok(`${who} sees the drawing first`, await until(p, () => !!playing && !lesson && !boardOn() && /drew you something/.test($('label').textContent))); await until(p, () => playing && playing.hold); await shot(p, tag + '-1-plays', 100);
    ok('then the lesson', await until(p, () => !!lesson && boardOn() && !playing)); await p.waitForTimeout(700); await p.click('#lesson-skip'); ok('and their go', await until(p, () => boardOn() && !lesson && agMyTurn())); await p.waitForTimeout(SHOTS ? 5500 : 0); await shot(p, tag + '-2-board', 100);
    await p.reload(); ok('it only plays once', await until(p, () => boardOn() && agMyTurn() && !playing && !hello)); await go(p);
    ok('they can draw one back', await until(p, () => !!drawing && !playing && /Draw something back/.test($('trail-note').textContent))); await shot(p, tag + '-3-back', 700); ok('and nothing is left behind', await p.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('ft-hello-')))); };

  // The two kinds of invite have nothing in common here, so they run side by side
  const one = async () => {
  // Someone you're inviting
  const tom = await make({ 'ft-name': 'Tom', 'ft-outshine-seen3': '1' }); await tom.goto(U + '/#new'); await until(tom, () => /Who would you like/.test($('ask-title').textContent)); await tom.fill('#ask-name', 'Libby'); await tom.click('#ask-yes');
  await until(tom, () => boardOn() && agMyTurn() && inviteSetUp()); await tom.waitForTimeout(500); await go(tom);
  ok('after your first lights you can draw for them', await until(tom, () => !!drawing && drawing.hello && !$('skip').hidden && /Draw something for Libby/.test($('trail-note').textContent)), await tom.evaluate(() => $('trail-note').textContent)); await shot(tom, 'one-0-draw', 900);
  await heart(tom); ok('it plays back to you', await until(tom, () => drawing && drawing.preview && !$('send').hidden)); await until(tom, () => playing && playing.hold); await shot(tom, 'one-0-preview', 100); await tom.click('#send');
  ok('then the link is ready', await until(tom, () => atHome && /Ready to send to Libby/.test($('ask-title').textContent))); await shot(tom, 'one-0-ready');
  ok('it isn’t the day’s drawing', await tom.evaluate(() => !usedToday().draw)); const link = await tom.evaluate(() => invites[0].link);
  const lib = await make({ 'ft-name': 'Libby' }); await lib.goto(link); await until(lib, () => /Tom wants to play/.test($('ask-title').textContent)); await sees(lib, 'Libby', 'one');

  // Skipping it
  await tom.evaluate(() => { $('ask').hidden = true; makeInvite('Sam'); }); await until(tom, () => boardOn() && agMyTurn() && inviteSetUp()); await tom.waitForTimeout(500); await go(tom); await until(tom, () => !!drawing); await tom.click('#skip'); ok('skipping goes straight to the link', await until(tom, () => atHome && /Ready to send to Sam/.test($('ask-title').textContent)));
  const sam = await make({ 'ft-name': 'Sam' }); await sam.goto(await tom.evaluate(() => invites.find(i => i.name === 'Sam').link)); await until(sam, () => /wants to play/.test($('ask-title').textContent)); await sam.click('#ask-yes'); await until(sam, () => !!lesson && boardOn()); await sam.click('#lesson-skip'); await until(sam, () => !lesson); await go(sam); ok('and nothing plays for them', await until(sam, () => !!drawing && !drawing.back && !playing));

  // Joining while the person who invited you is on the board
  await tom.evaluate(() => { $('ask').hidden = true; makeInvite('Kit'); }); await until(tom, () => boardOn() && agMyTurn() && inviteSetUp()); await tom.waitForTimeout(500); await go(tom); await until(tom, () => !!drawing); await heart(tom); await until(tom, () => drawing && drawing.preview); await tom.click('#send'); await until(tom, () => atHome && /Ready to send to Kit/.test($('ask-title').textContent));
  const kitLink = await tom.evaluate(() => invites.find(i => i.name === 'Kit').link); await tom.goto(U + '/?room=' + await tom.evaluate(() => invites.find(i => i.name === 'Kit').room)); await until(tom, () => !!ws && ws.readyState === 1);
  const kit = await make({ 'ft-name': 'Kit' }); await kit.goto(kitLink); await until(kit, () => /wants to play/.test($('ask-title').textContent)); await kit.click('#ask-yes'); ok('it plays when they’re both here', await until(kit, () => together && !!playing && !boardOn() && /drew you something/.test($('label').textContent)));
  ok('and then it’s their go', await until(kit, () => { if (lesson) $('lesson-skip').click(); return together && boardOn() && !lesson && agMyTurn(); })); await kit.context().close();
  };

  // The open link
  const open = async () => {
  const key = (/#host=([0-9a-f]{64})/.exec(await (await fetch(U + '/stats?key=test-key')).text()) || [])[1], host = await make({ 'ft-name': 'Tom', 'ft-outshine-seen3': '1' }); await host.goto(U + '/#host=' + key); await until(host, () => /Play lots/.test($('ask-title').textContent)); await host.click('#ask-yes'); await until(host, () => !!hosting() && !$('crowd').hidden); await shot(host, 'open-0-add', 900);
  await host.click('#crowd-draw'); ok('the host draws once for everyone', await until(host, () => !!drawing && drawing.forAll && !$('reachbar').hidden && /everyone who joins/.test($('trail-note').textContent))); await shot(host, 'open-0-draw', 900);
  await heart(host); await until(host, () => drawing && drawing.preview); await host.click('#send'); ok('and is back at the link', await until(host, () => !$('crowd').hidden && $('crowd-draw').textContent === 'Change your light drawing')); await shot(host, 'open-0-added', 900);
  const h = await host.evaluate(() => hosting()), url = U + '/i/' + h.short, post = async body => (await (await fetch(U + '/open/set', { method: 'POST', body: JSON.stringify({ code: h.code, ...body }) })).json()).state;
  ok('nobody else can change it', await post({ token: 'a'.repeat(64), hello: '' }) === 'no');
  for (const n of ['Ana', 'Ben']) { const p = await make({ 'ft-name': n }); await p.goto(url); await until(p, () => /Tom wants to play/.test($('ask-title').textContent)); await sees(p, n, 'open-' + n); await p.context().close(); }
  // Someone who has played before, or is on a phone that has, still gets the lesson after the drawing. A tap as it arrives doesn't skip it
  const di = await make({ 'ft-name': 'Di', 'ft-outshine-seen3': '1', 'ft-bot-done': '1' }); await di.goto(url); await until(di, () => /wants to play/.test($('ask-title').textContent)); await di.click('#ask-yes'); await until(di, () => !!playing);
  ok('a phone that has seen the lesson shows it again for an open link', await until(di, () => { if (!lesson) return false; $('lesson-skip').click(); return !!lesson && !playing && !hello; })); await di.reload(); ok('and keeps it if they leave halfway', await until(di, () => !!lesson));
  await di.waitForTimeout(700); await di.click('#lesson-skip'); ok('then it is their go', await until(di, () => boardOn() && !lesson && agMyTurn())); await di.reload(); ok('and it is shown once', await until(di, () => boardOn() && agMyTurn()) && await di.evaluate(() => !lesson)); await di.context().close();
  await host.click('#crowd-draw'); await host.click('#ask-alt'); ok('the host can take it off', await until(host, () => $('crowd-draw').textContent === 'Add a light drawing'));
  const cy = await make({ 'ft-name': 'Cy' }); await cy.goto(url); await until(cy, () => /wants to play/.test($('ask-title').textContent)); await cy.click('#ask-yes'); await until(cy, () => !!lesson); ok('and later people get none', await cy.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('ft-hello-'))));
  };
  await Promise.all([one(), open()]);
  for (const c of b.contexts()) await c.close(); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
