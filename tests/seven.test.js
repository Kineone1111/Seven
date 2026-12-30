// Your seven along the bottom of the first screen: who's in it, what it says, someone joining, and never over your people
const { launch, U } = require('./lib'), w = ms => new Promise(r => setTimeout(r, ms)), R = 'FACE0123456789ABCD7F0';
const who = ['Christine', 'Lib', 'Phil', 'Emily', 'Jo', 'Sam'].map((name, i) => ({ name, room: R + '1234' + i, who: 'abcd7234abcd123' + i, colour: (i + 3) % 7 }));
(async () => { let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : x); if (!v) bad++; }, b = await launch(), errs = [];
  const open = async (people, { size = [412, 867], more = {} } = {}) => {
    const c = await b.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: size[0] < 1000, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.route('**/box', r => r.fulfill({ json: { got: {}, took: {}, kept: [] } }));
    await p.goto(U + '/privacy'); await p.evaluate(([l, more]) => { sessionStorage.setItem('ft-intro', '1'); const s = { 'ft-name': 'Tom', 'ft-lang': 'en', 'ft-people': JSON.stringify(l), ...more }; for (const k in s) localStorage.setItem(k, s[k]); }, [people, more]);
    await p.goto(U + '/'); await w(1500); return p; };
  const look = p => p.evaluate(() => { const e = $('seven'), box = e.getBoundingClientRect(), low = Math.max(...[...document.querySelectorAll('#orbs span')].flatMap(s => [...s.children]).filter(s => s.textContent).map(s => s.getBoundingClientRect().bottom));
    return { shown: !e.hidden, says: $('seven-text').textContent, tall: $('seven-text').offsetHeight, bare: e.classList.contains('bare'), lit: document.querySelectorAll('#seven-row i:not(.free)').length, free: document.querySelectorAll('#seven-row i.free').length, fresh: document.querySelectorAll('#seven-row i.new').length, whole: e.classList.contains('whole'),
      clear: e.hidden || box.top >= low && box.bottom <= innerHeight && ($('install').hidden || box.bottom <= $('install').getBoundingClientRect().top), add: (document.querySelector('.orb.add small') || {}).textContent }; });
  const is = (o, x) => Object.keys(x).every(k => o[k] === x[k]);
  let p = await open(who.slice(0, 2)), r = await look(p);
  ok('two people and four places', is(r, { shown: true, says: 'You, Christine, Lib and four still to choose', lit: 3, free: 4, fresh: 0, clear: true, add: '' }), JSON.stringify(r));
  await p.evaluate(x => { people.push({ ...x, open: 1 }); showHome(); }, who[5]); r = await look(p); ok('someone from an open link isn’t in it', is(r, { lit: 3, free: 4 }), JSON.stringify(r));
  await p.evaluate(x => { people = people.filter(q => !q.open); people.push(x); showHome(); showHome(); }, who[2]); r = await look(p); ok('someone new comes on, once', is(r, { lit: 4, free: 3, fresh: 1, whole: false }), JSON.stringify(r));
  await p.evaluate(l => { people.push(...l); showHome(); }, who.slice(3)); r = await look(p); ok('all seven glow', is(r, { lit: 7, free: 0, whole: true, says: 'This is your seven.', clear: true }), JSON.stringify(r));
  await p.evaluate(() => { people.pop(); showHome(); }); r = await look(p); ok('one leaves', is(r, { lit: 6, free: 1, whole: false, clear: true }) && / and one still to choose$/.test(r.says), JSON.stringify(r));
  await p.evaluate(() => { const o = $('seven-row').querySelector('button').getBoundingClientRect(), f = $('seven-row').querySelector('i.free').getBoundingClientRect(); window.over = Math.abs(o.left + o.width / 2 - f.left - f.width / 2) < 1; }); ok('the invite button sits over the empty place', await p.evaluate(() => over));
  await p.locator('#seven-row button').click(); await w(500); ok('and invites someone', await p.evaluate(() => !$('ask').hidden)); await p.context().close();
  p = await open(who.slice(0, 1), { more: { 'ft-invites': JSON.stringify([{ code: 'QWERTY12', name: 'Bo', at: Date.now(), made: Date.now() }]) } });
  r = await look(p); ok('someone who hasn’t joined yet is named', (await p.evaluate(() => invites.length)) === 1 && is(r, { free: 4, says: 'You, Christine, Bo and four still to choose' }), JSON.stringify(r) + await p.evaluate(() => JSON.stringify(invites))); await p.context().close();
  const long = who.map((x, i) => ({ ...x, name: 'Maximiliana Rosenberg ' + i }));
  for (const size of [[320, 460], [375, 553], [360, 640], [393, 852], [412, 867], [844, 390], [1366, 768], [1920, 912]]) for (const n of [1, 2, 5, 6]) {
    p = await open(long.slice(0, n), { size, more: { 'ft-lamp-no': String(Date.now()) } }); r = await look(p); const bar = await p.evaluate(() => { $('install').hidden = false; document.body.classList.add('nudge'); drawSeven(); return $('install-text').textContent; }), r2 = await look(p);
    if (size[1] > 700 && n < 6 || n === 6 && size[1] > 800) ok(`${size.join('x')} with ${n}: there, with its words`, r.shown && !r.bare, JSON.stringify(r));
    ok(`${size.join('x')} with ${n}: clear of everyone (${!r.shown ? 'left out' : r.bare ? 'no words' : 'all of it'})`, r.clear && r2.clear && (r.bare || r.tall < 27) && (r.shown && !r.bare || n === 6 || /left/.test(r.add)), JSON.stringify([r, r2, bar])); await p.context().close(); }
  ok('no page errors', !errs.length, errs.join()); await b.close(); process.exit(bad ? 1 : 0); })();
