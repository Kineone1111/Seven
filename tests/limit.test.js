// The free week of drawing, then one a day: a drawing for someone and a Dance share the same one
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789ABCDEF0123', WHO = 'abcd1234abcd1234', SHOTS = process.env.SHOTS;
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : x || ''); if (!v) bad++; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', e => ok('page error ' + e.message, false));
  await p.addInitScript(([ROOM, WHO]) => { localStorage.setItem('ft-people', JSON.stringify([{ name: 'Lib', room: ROOM, who: WHO, colour: 4 }])); localStorage.setItem('ft-name', 'Tom'); sessionStorage.setItem('ft-intro', '1'); localStorage.setItem('ft-outshine-seen3', '1'); localStorage.setItem('ft-recap-shown', '1'); }, [ROOM, WHO]);
  await p.goto(U + '/'); await p.waitForTimeout(1500);
  const shot = async n => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const can = () => p.evaluate(() => [canUse('draw'), canUse('dance')].join());
  const plan = days => p.evaluate(d => { if (d === null) localStorage.removeItem('ft-week'); else store.set('ft-week', String(Date.now() - (7 - d) * 864e5 + 6e4)); openMe(); return $('me-plan').innerText; }, days);
  const use = u => p.evaluate(u => { localStorage.removeItem('ft-today'); if (u) countUse(u); }, u);
  let t = await plan(null); ok('before a friend joins', /for 7 days, from when/.test(t), t); await shot('before');
  t = await plan(6.5); ok('during the week', /A free week of light drawing/.test(t) && /for 7 more days\./.test(t), t); await shot('week');
  t = await plan(0.5); ok('one day', /for 1 more day\./.test(t), t);
  await use('draw'); ok('no limit in the week', await can() === 'true,true');
  t = await plan(-1); ok('after the week', /One free light drawing a day/.test(t), t); await shot('after');
  await use(null); ok('a new day has one', await can() === 'true,true');
  await use('draw'); ok('a drawing uses it for both', await can() === 'false,false', await can());
  await use('dance'); ok('so does a Dance, but you can go back to that one', await can() === 'false,true', await can());
  await p.evaluate(() => store.set('ft-today', JSON.stringify({ day: reachDay(), dance: Date.now() - 11 * 6e4 }))); ok('until ten minutes have gone', await can() === 'false,false');
  await p.evaluate(() => { $('me').hidden = true; person = people[0]; store.set('ft-pay-try', 'x'); offerDance(); }); t = await p.evaluate(() => $('ask').innerText); ok('the pay screen says drawing', /unlimited light drawing/.test(t) && !/Dance/.test(t), t); await shot('pay');
  await p.evaluate(() => store.set('ft-paid', 'card 7')); ok('no limit once paid', await can() === 'true,true');
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
