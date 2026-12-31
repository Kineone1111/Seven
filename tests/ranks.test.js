// The leaderboard for expert: who's asked, what counts, the top ten with your own place, taking yourself off, and that it fits
const { launch, U } = require('./lib'), fs = require('fs'), path = require('path'), SHOTS = process.env.SHOTS;
const { Client } = require('pg'), hex = n => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const db = new Client({ connectionString: process.env.TEST_DB }); await db.connect();
  const post = async (to, body) => { const r = await fetch(U + to, { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, ...await r.json() }; }, now = Date.now(), MIN = 6e4;
  const games = (n, from = now - 10 * MIN) => Array.from({ length: n }, (_, i) => from - i * MIN), join = (name, n, more = {}) => post('/ranks/me', { token: hex(64), n: 452, name, colour: 0, games: games(n), ...more });
  const open = async ({ w = 390, h = 844, lang = 'en', name = 'Tom Smith', expert = true } = {}) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 })).newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(([lang, name, expert]) => { sessionStorage.setItem('ft-intro', '1'); if (localStorage.getItem('zz')) return; for (const [k, v] of Object.entries({ zz: '1', 'ft-name': name, 'ft-lang': lang, 'ft-outshine-seen3': '1', ...(expert ? { 'ft-bot-expert': '1' } : {}) })) localStorage.setItem(k, v); }, [lang, name, expert]);
    await p.goto(U + '/?bot'); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 }); return p; };
  const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(600); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  // Ends the game you're in, as the last light going down would. how is what the computer's goes were
  const end = (p, won, how) => p.evaluate(([won, how]) => { const began = Date.now() - 1000; botBusy = false; ag = { ...ag, ...{ expert: undefined, easy: undefined }, ...how, began, phase: 'done', winner: won ? me : 'bot', turn: me, stones: Array.from({ length: 49 }, (_, k) => ({ x: k % 7, y: Math.floor(k / 7), who: (k < 25) === won ? me : 'bot', c: 0 })) }; agShowAll(); botGo(); return began; }, [won, how]);
  const wins = p => p.evaluate(() => expertWins().length), rows = p => p.$$eval('#ranks-list li', l => l.map(e => [...e.querySelectorAll('.place, b, small span')].map(x => x.innerText).join(' ').replace(/\s+/g, ' ').trim() || e.textContent));
  const loaded = p => p.waitForFunction(() => !$('ranks').hidden && $('ranks-text').textContent, null, { timeout: 8000 });

  // What the server will take
  let r = await post('/ranks', {}); ok('it starts empty', r.status === 200 && !r.list.length && r.all === 0, r);
  const token = hex(64), me = (games, more) => post('/ranks/me', { token, n: 777, name: 'Zoë van Dyk', colour: 3, games, ...more });
  r = await me([]); ok('no place without a win', !r.list.length, r);
  r = await me(games(2)); ok('a first name and a number', r.list[0].name === 'Zoë-777' && r.list[0].wins === 2 && r.list[0].me && !JSON.stringify(r).includes(token), r);
  r = await me(games(2)); ok('the same games only count once', r.list[0].wins === 2, r);
  r = await me([now + 5 * MIN, now - 40 * 864e5, now - 10 * MIN + 5000, 'x', 1.5]); ok('nor ones that couldn’t have happened', r.list[0].wins === 2, r);
  r = await me(Array.from({ length: 50 }, (_, i) => Math.floor(now / 864e5) * 864e5 - 864e5 + i * MIN)); ok('and nobody wins 50 in a day', r.list[0].wins <= 32 && r.list[0].wins >= 30, r.list[0].wins);
  ok('nonsense is turned away', (await me([], { n: 5 })).status === 400 && (await post('/ranks/me', { token: 'x', n: 200, games: [] })).status === 400);
  for (const [given, want] of [['<b>http://x.com', 'bhttpxcom-452'], ['123 !', 'Star-452'], ['', 'Star-452'], ['Bartholomewxyz', 'Bartholomewx-452'], ['Jean-Luc', 'Jean-Luc-452']]) { const t = hex(64); r = await post('/ranks/me', { token: t, n: 452, name: given, games: games(1) }); ok(`“${given}” is ${want}`, r.list.find(x => x.me).name === want, r); await post('/ranks/off', { token: t }); }
  r = await post('/ranks/off', { token }); ok('taking yourself off takes everything', !r.list.length && !(await db.query('SELECT 1 FROM star_wins')).rowCount, r);

  await Promise.all([
    (async () => { const p = await open({ expert: false }); ok('no leaderboard on the easier game', await p.evaluate(() => $('ranks-open').hidden));
      await end(p, true, { easy: true }); ok('an easier win doesn’t count', await wins(p) === 0); await end(p, true, { easy: true, expert: true }); ok('nor one that was only partly expert', await wins(p) === 0); await end(p, false, { expert: true }); ok('nor a loss', await wins(p) === 0); await p.context().close(); })(),
    (async () => { const p = await open(); await p.evaluate(async () => { ag = { ...ag, stones: [], starter: 'bot', turn: 'bot', phase: 'place', expert: undefined, easy: undefined }; botBusy = false; botGo(); }); const hard = await p.evaluate(() => ag.expert && !ag.easy); await p.waitForFunction(() => !botBusy);
      await p.evaluate(() => { store.del('ft-bot-expert'); ag = { ...ag, turn: 'bot' }; botGo(); }); ok('switching to the easier game part way is remembered', hard && await p.evaluate(() => ag.expert && ag.easy)); await p.context().close(); })()
  ]);

  // Asked after a first win, on the phone
  let l; const p = await open(); await p.click('#ranks-open'); await loaded(p); ok('empty, it says how to get on', /could be first/.test(await p.textContent('#ranks-text')) && await p.evaluate(() => $('ranks-join').hidden && $('ranks-off').hidden)); l = await rows(p); ok('the scores to beat all say Seven set them, and have no place', l.length === 8 && l.every(t => /^[A-Z][a-z]+ Set by Seven \d+$/.test(t)) && await p.evaluate(() => !$('ranks-pace').hidden), l); await shot(p, 'empty');
  { const q = await open({ name: 'Tom Smith' }); const see = async () => { await q.click('#ranks-open'); await q.waitForFunction(() => document.querySelectorAll('#ranks-list li').length > 1); const l = await rows(q); await shot(q, 'pace-' + l.length + '-' + l.filter(t => /^\d/.test(t)).length); await q.click('#ranks-done'); return l; };
    await q.evaluate(() => { localStorage.setItem('ft-star', JSON.stringify({ ...myStar(), n: 452, on: true })); localStorage.setItem('ft-star-wins', JSON.stringify([Date.now() - 6e4])); }); l = await see();
    ok('one win already passes one', l[7] === '1 Tom-452 You 1' && l[8] === 'Spica Set by Seven 1' && l.length === 9, l); ok('your place is among people only', (await post('/ranks', {})).all === 1);
    const others = []; for (const [name, n] of [['Ana', 6], ['Kofi', 3], ['Mei', 1]]) { const token = hex(64); others.push(token); await join(name, n, { token }); } l = await see(); ok('as people arrive the lowest go', l.length === 10 && !l.some(t => /Spica|Polaris/.test(t)) && l[3] === '1 Ana-452 6', l);
    await q.evaluate(() => ranks('/off')); for (const token of others) await post('/ranks/off', { token }); await q.context().close(); } await p.click('#ranks-done'); ok('Back goes back to the board', await p.evaluate(() => $('ranks').hidden && boardOn()));
  for (const [i, n] of [9, 8, 7, 7, 6, 5, 4, 3, 3, 2, 2, 2].entries()) await join(['Ana', 'Kofi', 'Mei', 'Jonas', 'Priya', 'Luca', 'Zoë', 'Sam', 'Ines', 'Omar', 'Freya', 'Bo'][i], n, { n: [452, 1093, 7718, 186, 6240, 3307, 581, 9124, 2045, 876, 4411, 633][i], colour: i % 7 });
  await end(p, true, { expert: true }); ok('nothing’s sent until you say so', (await post('/ranks', {})).all === 12); await p.waitForFunction(() => !$('ask').hidden, null, { timeout: 9000 }); const said = await p.textContent('#ask-text'), named = /Tom-\d{3,4}/.exec(said); ok('a first win asks, with the name you’d have', !!named && !/Smith/.test(said), said); await shot(p, 'ask');
  await p.click('#ask-no'); await end(p, true, { expert: true }); await p.waitForTimeout(4800); ok('Not now isn’t asked again', await p.evaluate(() => $('ask').hidden) && await wins(p) === 2);
  await p.evaluate(() => localStorage.setItem('ft-star-wins', JSON.stringify([expertWins()[0]]))); await p.click('#ranks-open'); await loaded(p); l = await rows(p); ok('you can look without being on it', l.length === 10 && !l.some(t => /You/.test(t)) && await p.evaluate(() => !$('ranks-join').hidden && $('ranks-off').hidden), l);
  await p.click('#ranks-join'); await p.waitForFunction(() => !!document.querySelector('#ranks-list .me')); l = await rows(p); ok('ten, then you, further down', l.length === 12 && await p.evaluate(() => $('ranks-pace').hidden) && l[0] === '1 Ana-452 9' && l[10] === '⋯' && l[11] === `13 ${named[0]} You 1`, l); ok('and it says where you are', await p.textContent('#ranks-text') === 'You’re number 13 of 13'); await shot(p, 'below');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok('Escape closes it', await p.evaluate(() => $('ranks').hidden));
  // Two more wins, a couple of minutes apart as they would be
  await p.evaluate(() => localStorage.setItem('ft-star-wins', JSON.stringify([1, 2, 3, 4, 5].map(i => Date.now() - i * 12e4)))); await end(p, true, { expert: true }); await p.waitForFunction(() => /You’re number \d+ on the leaderboard/.test($('label').textContent), null, { timeout: 5000 }).catch(() => {}); ok('another win goes up by itself, and says so', /number 6 on/.test(await p.textContent('#label')), await p.textContent('#label'));
  await p.evaluate(() => store.set('ft-name', 'Thomas')); await p.click('#ranks-open'); await p.waitForFunction(() => !!document.querySelector('#ranks-list .me')); l = await rows(p); ok('in the ten you’re lit up where you are, under your new name', l.length === 10 && /^6 Thomas-\d+ You 6$/.test(l[5]), l); await shot(p, 'inside');
  await p.route('**/ranks/**', r => r.abort()); await p.click('#ranks-off'); await p.waitForFunction(() => /won’t load/.test($('ranks-text').textContent)); ok('if taking you off doesn’t get there, you’re still on', await p.evaluate(() => myStar().on)); await p.unroute('**/ranks/**');
  await p.click('#ranks-off'); await p.waitForFunction(() => !$('ranks-join').hidden); ok('you can take yourself off', (await post('/ranks', {})).all === 12 && await p.evaluate(() => !myStar().on && !document.querySelector('#ranks-list .me'))); await p.context().close();

  // It fits, in every language
  const langs = ['en', ...fs.readdirSync(path.join(__dirname, '..', 'lang')).map(f => f.slice(0, 2))];
  for (const [w, h, only] of [[320, 460], [375, 553], [390, 844], [1440, 900, 'en']]) await Promise.all((only ? [only] : langs).map(async lang => { const q = await open({ w, h, lang, name: 'Bartholomewx' });
    const clash = await q.evaluate(() => { ag = { ...ag, turn: me, phase: 'place' }; const need = agDue(); agDraft = agOpen(agView()).slice(0, need); agShowAll(); const r = $('ranks-open').getBoundingClientRect(), g = agGeom(); return { hits: ['confirm', 'help', 'retire', 'expert'].filter(i => { const o = $(i).getBoundingClientRect(); return !$(i).hidden && o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top; }), seen: r.width > 0 && r.right <= innerWidth && r.bottom <= innerHeight, clear: r.top >= g.top + 7 * g.cell || r.left >= g.left + 7 * g.cell || r.right <= g.left }; });
    ok(`${w}x${h} ${lang}: the button’s clear of everything`, !clash.hits.length && clash.seen && clash.clear, clash); await q.waitForTimeout(300); await shot(q, `board-${w}-${lang}`);
    await q.evaluate(() => { localStorage.setItem('ft-star', JSON.stringify({ ...myStar(), n: 9999, on: true })); localStorage.setItem('ft-star-wins', JSON.stringify([Date.now() - 6e4])); }); await q.click('#ranks-open'); await q.waitForFunction(() => !!document.querySelector('#ranks-list .me'));
    const fit = await q.evaluate(() => ({ wide: $('ranks').scrollWidth > innerWidth, cut: [...document.querySelectorAll('#ranks-list b')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent) })); ok(`${w}x${h} ${lang}: and the list fits`, !fit.wide && !fit.cut.length, fit); if (lang === 'en' || lang === 'de') await shot(q, `list-${w}-${lang}`); await q.click('#ranks-off'); await q.waitForTimeout(400); await q.context().close(); }));
  await db.end(); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
