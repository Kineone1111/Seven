// Weekly return counts, fault reports, the stats page and the privacy page
const { launch, U } = require('./lib'), fs = require('fs');
const ROOM = 'FACE0123456789ABCDEF012345', WHO = 'abcd1234abcd1234', DAY = 864e5, wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const b = await launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await c.addInitScript(([ROOM, WHO]) => { if (localStorage.getItem('zz')) return; localStorage.setItem('zz', 1); localStorage.setItem('ft-people', JSON.stringify([{ name: 'Lib', room: ROOM, who: WHO, colour: 4 }])); localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); }, [ROOM, WHO]);
  const p = await c.newPage(), sent = []; p.on('request', r => { if (r.url().endsWith('/count')) sent.push(r.postDataJSON().what); });
  await p.goto(U + '/?go&room=' + ROOM); await p.waitForTimeout(2500);
  const weeks = async ago => { sent.length = 0; await p.evaluate(([ago, R]) => { if (ago !== null) { const w = JSON.parse(localStorage.getItem('ft-weeks')); w[R].at = Date.now() - ago; localStorage.setItem('ft-weeks', JSON.stringify(w)); } countWeek(); countWeek(); }, [ago, ROOM]); await wait(300); return sent.filter(x => x.startsWith('week_')).join(); };
  ok('a real go counts the first week', await p.evaluate(() => { agDraft = [{ x: 3, y: 3 }, { x: 2, y: 3 }].slice(0, agDue()); agCommit(); }).then(() => wait(400)).then(() => sent.filter(x => /week|go_/.test(x)).join()) === 'go_played,week_1', sent.join());
  ok('not twice in a week', await weeks(3 * DAY) === ''); ok('then the second week, once', await weeks(8 * DAY) === 'week_2'); ok('a gap skips to the right week', await weeks(23 * DAY) === 'week_4'); ok('a long run is 5 or more, once', await weeks(90 * DAY) === 'week_5' && await weeks(200 * DAY) === '');
  // Accepted invites count however the other phone is set, and cancelled ones don't
  const day = new Date().toISOString().slice(0, 10), yes = async () => ((await (await fetch(U + '/stats?key=test-key&format=json')).json()).days[day] || {}).invite_accepted || 0, before = await yes(), put = (k, v) => fetch(U + '/box', { method: 'POST', body: JSON.stringify({ put: [{ k, v, once: true }] }) });
  await put('join:' + 'a'.repeat(20) + Date.now(), '{"name":"x"}'); await put('join:' + 'b'.repeat(20) + Date.now(), 'cancelled');
  // Faults
  await p.evaluate(() => { setTimeout(() => { throw new Error('test fault <b>x</b> in room FACE0123456789ABCDEF012345 at https://feelseven.com/?room=SECRET'); }, 0); setTimeout(() => { Promise.reject(new TypeError('promise fault')); Promise.reject(new TypeError('Failed to fetch')); }, 0); });
  await wait(800); console.log('   waiting a minute for the totals to be saved'); await wait(62000);
  const get = q => fetch(U + '/stats' + q), j = await (await get('?key=test-key&format=json')).json(), html = await (await get('?key=test-key')).text();
  ok('weeks are saved', j.weeks.week_1 >= 1 && j.weeks.week_2 === 1 && j.weeks.week_5 === 1, JSON.stringify(j.weeks));
  ok('one accepted invite is counted', await yes() === before + 1);
  const f = j.problems.map(x => x.what).join(' | '); ok('both faults arrive, and no signal is ignored', /test fault/.test(f) && /promise fault/.test(f) && !/fetch/.test(f), f);
  ok('no room or link is kept', !/FACE0123|SECRET/.test(f)); ok('the page shows them safely', html.includes('test fault') && !html.includes('<b>x</b>') && /Do people come back/.test(html));
  // The page itself, with made-up numbers
  { const { statsPage, EVENTS } = require('../stats-page'), draw = (ever, days = {}) => statsPage({ days, ever, faults: [], today: '2027-01-20', host: 'k' }), full = draw({ open_opened: 20, open_joined: 10, open_go: 8, open_invited: 3, open_friend: 2 }, { '2027-01-20': { go_played: 5 }, '2027-01-13': { go_played: 9 } });
    ok('it says how the open link is doing', full.includes('10 people joined from your link. 3 invited someone of their own, bringing in 2 more.') && full.includes('8 of the 10 who joined'));
    ok('it compares this week with the last', full.includes('<b>5</b><small>Down from 9 the week before')); ok('it copes with nothing yet', /Nobody’s joined from your link yet/.test(draw({})) && !/NaN|undefined|Infinity/.test(draw({}) + full));
    const known = [...['server.js', 'pay.js'].map(f => fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8')).join('').matchAll(/count\('(\w+)'[,)]/g)].map(m => m[1]).concat(eval(/const FROM_APP = (\[[^\]]+\])/.exec(fs.readFileSync(require('path').join(__dirname, '..', 'server.js'), 'utf8'))[1])); ok('nothing counted is left off it', known.every(e => EVENTS.includes(e)), known.filter(e => !EVENTS.includes(e)).join()); }
  { const w = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await w.goto(U + '/stats?key=test-key'); await w.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; })); ok('the stats fit a phone', await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  ok('stats stay locked', (await get('')).status === 404 && (await get('?key=wrong')).status === 404);
  // Privacy
  await p.goto(U + '/privacy'); const t = await p.innerText('main'); ok('privacy page has the contact address', t.includes('hello@example.com') && !t.includes('__'));
  ok('it fits the phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/privacy.png' });
  await p.click('.back'); await p.waitForTimeout(1500); ok('Back returns to Seven', await p.evaluate(() => atHome)); await p.evaluate(() => openMe()); await p.waitForTimeout(500);
  ok('profile links to it, on screen', await p.evaluate(() => { const r = document.querySelector('#me .quiet-link').getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; })); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/me.png' });
  const n = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await n.goto(U + '/'); await n.waitForTimeout(2500); if (process.env.SHOTS) await n.screenshot({ path: process.env.SHOTS + '/new.png' });
  await n.click('#why a'); await n.waitForURL('**/privacy'); ok('the first screen links to it', true);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(2); });
