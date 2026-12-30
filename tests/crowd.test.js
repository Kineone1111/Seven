// A host's open link: lots of people each get their own game, the host keeps up with them, and they're pointed at their own friends
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS, fs = require('fs'), path = require('path'), vm = require('vm');
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : JSON.stringify(x)); if (!v) bad++; };
  const make = async (seed = {}, size = { width: 390, height: 844 }) => { const c = await b.newContext({ viewport: size, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); for (const k in s) localStorage.setItem(k, s[k]); } }, seed); return p; };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/crowd-${n}.png` }); } };
  const until = async (p, f, ms = 12000) => { for (let i = 0; i < ms / 200; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(200); } return false; };
  const go = async p => { await p.evaluate(() => { let d = []; for (let i = 0; i < agDue(); i++) { agDraft = d; const o = agOpen(agView()), q = o[Math.floor(o.length / 2)]; d = [...d, { x: q.x, y: q.y }]; } agDraft = d; agShowAll(); }); await p.waitForTimeout(200); await p.evaluate(() => confirmMove()); };
  const post = async (where, body, ip) => { const r = await fetch(U + where, { method: 'POST', body: JSON.stringify(body), headers: ip ? { 'x-forwarded-for': ip } : {} }); return { status: r.status, ...(await r.json()) }; };
  const hex = (n, c = 16) => Array.from({ length: n }, () => Math.floor(Math.random() * c).toString(16)).join(''), text = p => p.evaluate(() => $('ask').hidden ? '' : $('ask-title').textContent);

  // Becoming a host
  const page = await (await fetch(U + '/stats?key=test-key')).text(), key = (/#host=([0-9a-f]{64})/.exec(page) || [])[1]; ok('the stats page has the way in', !!key);
  ok('nobody else can make one', (await post('/open/make', { key: hex(64), code: hex(26).toUpperCase(), token: hex(64), payload: 'a'.repeat(40) })).status === 403);
  const close = Array.from({ length: 5 }, (_, i) => ({ name: 'Close' + i, room: hex(26).toUpperCase(), who: hex(32), colour: i }));
  const tom = await make({ 'ft-name': 'Tom', 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', 'ft-people': JSON.stringify(close) });
  await tom.goto(U + '/#host=' + key); ok('it asks first', await until(tom, () => /Play lots of people/.test($('ask-title').textContent) && !$('ask').hidden)); ok('the key leaves the address', !/host/.test(tom.url())); await shot(tom, '1-ask');
  await tom.click('#ask-yes'); ok('a link is made', await until(tom, () => !!hosting() && !$('crowd').hidden)); await shot(tom, '2-empty');
  const host = await tom.evaluate(() => hosting()), link = U + '/i/' + host.short;
  const card = await (await fetch(link, { headers: { 'User-Agent': 'WhatsApp/2' } })).text(); ok('chat apps say who it is from', /og:title" content="Tom wants to play"/.test(card) && /gone first, so it’s your go/.test(card));

  // Two people use the same link
  const join = async name => { const p = await make(); await p.goto(link); await until(p, () => /wants to play/.test($('ask-title').textContent)); if (name === 'Ana') await shot(p, '3-invite'); await p.fill('#ask-name', name); await p.click('#ask-yes'); ok(`${name} goes straight to the lesson`, await until(p, () => !!lesson && boardOn() && people.length === 1)); await p.click('#lesson-skip'); ok(`${name} takes a go, with Tom’s first two lights down`, await until(p, () => agMyTurn() && !lesson && agDue() === 3 && ag.stones.length === 2 && ag.stones.every(s => s.who === people[0].who && s.y === 3) && ag.stones[0].x !== ag.stones[1].x)); if (name === 'Ana') await shot(p, '3b-board'); return p; };
  const ana = await join('Ana'), ben = await join('Ben'); ok('each on their own board', await ana.evaluate(() => room) !== await ben.evaluate(() => room));
  await go(ana); await until(ana, () => !!drawing); await ana.evaluate(() => skipDraw());
  ok('Ana sees a reason to play someone else', await until(ana, () => atHome && [...document.querySelectorAll('.orb.add small')].some(e => e.textContent === 'Play while you wait')));
  await ana.evaluate(() => { store.set('ft-lamp-asked', '1'); store.set('ft-told-back', '1'); store.del('ft-asked-at'); $('ask').hidden = true; }); ok('and is asked, once', await until(ana, () => !$('ask').hidden && /Play a friend while you wait/.test($('ask-title').textContent))); await shot(ana, '4-friend');
  ok('with her own six places', await ana.evaluate(() => /5 places left/.test($('ask-text').textContent)));
  // How far she got is counted, once each
  const steps = []; ana.on('request', r => { if (r.url().endsWith('/count')) { const w = JSON.parse(r.postData()).what; if (w.startsWith('open_')) steps.push(w); } });
  ok('her first go is counted', await ana.evaluate(() => { const o = load('ft-launch'); return o && o.go === 1 && !o.back; }));
  await ana.evaluate(() => { openBack(); openBack(); }); await ana.waitForTimeout(200); ok('the same day is not coming back', !steps.length, steps);
  await ana.evaluate(() => { store.set('ft-launch', JSON.stringify({ ...load('ft-launch'), at: Date.now() - 2 * 864e5 })); openBack(); openBack(); }); await ana.waitForTimeout(300); ok('another day is, once', steps.join() === 'open_back', steps);
  await ana.evaluate(async () => { navigator.share = async () => {}; for (let i = 0; i < 2; i++) { offer({ name: 'Zed', at: Date.now(), link: 'x', room: 'y' }); await $('ask-yes').onclick(); } $('ask').hidden = true; }); await ana.waitForTimeout(300); ok('so is sending an invite, once', steps.join() === 'open_back,open_invited', steps);
  await ana.evaluate(() => { for (const who of ['f1', 'f1', 'f2']) earnByInvite({ who, name: 'Zed', colour: 1 }); $('ask').hidden = true; }); await ana.waitForTimeout(1300); ok('and each friend who joins', steps.filter(x => x === 'open_friend').length === 2, steps); await ana.evaluate(() => { $('ask').hidden = true; });
  await ana.goto(link); ok('opening the link again just opens Seven', await until(ana, () => atHome && people.length === 1));

  // Keeping up
  ok('both arrive', await until(tom, () => crowd().length === 2, 25000)); ok('on top of his six', await tom.evaluate(() => taken() === 5 && !!document.querySelector('.orb.add')));
  ok('and Ana is waiting', await until(tom, () => /1 waiting/.test($('crowd-open').textContent), 25000), await tom.evaluate(() => $('crowd-open').textContent));
  ok('no colours handed out for a crowd', await tom.evaluate(() => earned.length === 1));
  await tom.click('#crowd-next'); ok('Play opens her board', await until(tom, () => boardOn() && agMyTurn() && person && person.name === 'Ana'));
  ok('her details arriving while they’re both there keep her place on his list, and a drawing still waiting for her', await tom.evaluate(() => { const n = person.n, was = [here, person.left]; person.left = 5; here = person.who; onCard({ who: person.who, name: 'Ana', colour: 1, sub: { endpoint: 'https://fcm.googleapis.com/x', p256dh: 'p', auth: 'a' }, key: 'k' }); const good = n > 0 && person.n === n && person.left === 5 && !!person.open; [here, person.left] = was; delete person.sub; save(); return good; }));
  await go(tom);
  ok('after a go he is back with everyone, with no drawing to do', await until(tom, () => atHome && !drawing && !$('crowd').hidden && /Nobody’s waiting/.test($('crowd-title').textContent)), await tom.evaluate(() => $('crowd-title').textContent));
  await ana.goto(U + '/?room=' + await ana.evaluate(() => people[0].room)); ok('Ana gets his go', await until(ana, () => boardOn() && agMyTurn() && ag.stones.length === 8));

  // The link itself
  await post('/invite/done', { code: host.short }); ok('nobody holding the link can end it', (await fetch(link, { redirect: 'manual' })).status === 200);
  ok('nor read who joined', (await post('/open/joins', { code: host.code, token: hex(64), after: 0 })).status === 404 && (await post('/open/set', { code: host.code, token: hex(64), closed: true })).state === 'no');

  // A crowd
  const names = ['Priya', 'Sam', 'Olu', 'Marta', 'Jean-Baptiste the Second', 'Kit', 'Noor', 'Wen'], N = 498, folk = Array.from({ length: N }, (_, i) => ({ name: names[i % 8] + ' ' + i, room: hex(26).toUpperCase(), who: hex(32), device: hex(32), colour: i % 7 }));
  for (let i = 0; i < N; i += 20) await Promise.all(folk.slice(i, i + 20).map((f, k) => post('/open/join', { code: host.code, device: f.device, v: JSON.stringify(f) }, `10.0.${i % 250}.${k}`)));
  const again = await post('/open/join', { code: host.code, device: folk[0].device, v: JSON.stringify({ ...folk[0], room: hex(26).toUpperCase() }) }, '10.1.1.1'); ok('joining twice gives the same board', again.room === folk[0].room);
  ok('it stops at 500', (await post('/open/join', { code: host.code, device: hex(32), v: JSON.stringify({ ...folk[0], room: hex(26).toUpperCase() }) }, '10.1.1.2')).state === 'full');
  const board = f => ({ k: ('game:' + f.room + ':outshine').padEnd(26, '.'), until: Date.now() + 5 * 864e5, v: JSON.stringify({ g: 'outshine', began: Date.now() - 864e5, starter: f.who, turn: null, phase: 'place', lastAt: Date.now() - Math.floor(Math.random() * 8e7), v: 1, bright: [], head: 2, middle: true, stones: [{ x: 3, y: 3, who: f.who, c: f.colour }, { x: 4, y: 3, who: f.who, c: f.colour }] }) });
  const me = await tom.evaluate(() => me); for (let i = 0; i < 300; i += 40) await post('/box', { put: folk.slice(i, Math.min(300, i + 40)).map(f => { const o = board(f), v = JSON.parse(o.v); v.turn = me; return { ...o, v: JSON.stringify(v) }; }) }, '10.2.2.2');
  const t0 = Date.now(); await tom.goto(U + '/'); ok('all 500 arrive', await until(tom, () => crowd().length === 500, 30000), await tom.evaluate(() => crowd().length)); ok('300 are waiting', await until(tom, () => /^300 waiting/.test($('crowd-open').textContent), 20000), await tom.evaluate(() => $('crowd-open').textContent)); console.log('     took', Date.now() - t0, 'ms');
  await shot(tom, '5-home'); await tom.click('#crowd-open'); await shot(tom, '6-list');
  ok('longest wait first', await tom.evaluate(() => { const l = crowdOrder().filter(o => o.rank === 0); return l.length === 300 && l.every((o, i) => !i || l[i - 1].at <= o.at); }));
  ok('everyone is listed, his goes at the top', await tom.evaluate(() => { const h = [...document.querySelectorAll('#crowd-list h2')].map(e => e.textContent); return h[0] === 'Your go · 300' && h[h.length - 1] === 'Everyone else · 200' && document.querySelectorAll('#crowd-list .row').length === 500 && $('crowd-list').firstChild.className === 'due'; }), await tom.evaluate(() => [...document.querySelectorAll('#crowd-list h2')].map(e => e.textContent)));
  await tom.fill('#crowd-find', ' JEAN-baptisté '); ok('search finds a name however it is typed', await tom.evaluate(() => { const r = [...document.querySelectorAll('#crowd-list .row b')]; return r.length > 50 && r.length < 70 && r.every(e => /^Jean-Baptiste/.test(e.textContent)) && document.querySelectorAll('#crowd-list h2').length === 2; }), await tom.evaluate(() => document.querySelectorAll('#crowd-list .row').length)); await shot(tom, '6b-search');
  await tom.evaluate(() => { drawCrowd(); }); ok('and stays put when the list updates', await tom.evaluate(() => /JEAN/.test($('crowd-find').value) && document.querySelectorAll('#crowd-list .row').length < 70));
  await tom.fill('#crowd-find', 'zzz'); ok('and says when there is nobody', await tom.evaluate(() => !$('crowd-none').hidden && !$('crowd-list').children.length)); await tom.fill('#crowd-find', ''); ok('clearing it brings everyone back', await tom.evaluate(() => document.querySelectorAll('#crowd-list .row').length === 500));
  ok('the list scrolls', await tom.evaluate(() => { $('crowd').scrollTop = 5000; return $('crowd').scrollTop === 5000; }));
  ok('a saved copy stays small, without the crowd', await tom.evaluate(() => { const v = keepPack(), o = Object.fromEntries(JSON.parse(v)); return v.length < 20000 && JSON.parse(o['ft-people']).length === 5 && JSON.parse(o['ft-host']).after === 0; }), await tom.evaluate(() => keepPack().length));
  const pack = await tom.evaluate(() => Object.fromEntries(JSON.parse(keepPack()))), back = await make(pack); await back.goto(U + '/'); ok('and they come back on another device', await until(back, () => crowd().length === 500 && taken() === 5, 30000)); await back.context().close();
  ok('people can see he is here', await (async () => { const eve = await make({ 'ft-name': 'Eve', 'ft-device': folk[400].device, 'ft-me': folk[400].who, 'ft-people': JSON.stringify([{ name: 'Tom', room: folk[400].room, who: me, colour: 0, host: 1 }]) }); await eve.goto(U + '/'); const r = await until(eve, () => online.size === 1); await eve.context().close(); return r; })());

  ok('opening the link counts once per phone, and never for the host', await (async () => { const seen = p => { const l = []; p.on('request', r => { if (r.url().endsWith('/count') && /open_opened/.test(r.postData())) l.push(1); }); return l; }, x = await make(), n = seen(x), h = seen(tom); await x.goto(link); await x.waitForTimeout(1500); await x.goto(link); await x.waitForTimeout(1500); await tom.goto(link); await tom.waitForTimeout(1500); await x.context().close(); await tom.goto(U + '/'); await until(tom, () => crowd().length === 500); await tom.click('#crowd-open'); return n.length === 1 && !h.length; })());

  // Removing someone, and stopping
  const out = await tom.evaluate(() => { const p = crowd()[10]; about({ p, text: p.name }); return p.room; }); await tom.click('#ask-alt'); await tom.click('#ask-yes'); await tom.waitForTimeout(1500); await tom.evaluate(() => { store.set('ft-gone', '[]'); store.set('ft-host', JSON.stringify({ ...hosting(), after: 0 })); return collectOpen(); });
  ok('someone removed stays removed', await tom.evaluate(r => crowd().length === 499 && !people.some(p => p.room === r), out), await tom.evaluate(() => crowd().length));
  await tom.click('#crowd-stop'); await tom.click('#ask-yes'); ok('he can stop new people', await until(tom, () => hosting().closed === true));
  const late = await make({ 'ft-name': 'Late' }); await late.goto(link); await until(late, () => /wants to play/.test($('ask-title').textContent)); await late.click('#ask-yes'); ok('and they are told kindly', await until(late, () => /can’t take any more/.test($('ask-title').textContent)), await text(late)); await shot(late, '7-closed');
  await late.click('#ask-yes'); ok('with a way to play someone else', await until(late, () => /Who would you like to play/.test($('ask-title').textContent)), await text(late));
  const small = await make({ ...pack, 'ft-install-no': '1' }, { width: 375, height: 600 }); await small.goto(U + '/'); await until(small, () => crowd().length > 400, 30000); await small.waitForTimeout(4500); await shot(small, '8-short');
  ok('the button is clear of everyone on a short phone', await small.evaluate(() => { const r = $('crowd-open').getBoundingClientRect(), c = $('bot').getBoundingClientRect(); return r.right <= c.left && [...document.querySelectorAll('.orb')].every(o => { const q = o.getBoundingClientRect(); return q.top + 10 > r.bottom || q.left > r.right || q.right < r.left; }); }));

  // Notifications: seven or more waiting become one
  { let list = []; const reg = { showNotification: async (title, o) => { list = list.filter(n => n.tag !== o.tag); const n = { title, ...o, close: () => { list = list.filter(x => x !== n); } }; list.push(n); }, getNotifications: async q => list.filter(n => !q || n.tag === q.tag) };
    const ctx = vm.createContext({ self: { addEventListener: () => {}, registration: reg }, Set, console }); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8') + ';this.show = show', ctx);
    for (let i = 0; i < 6; i++) await ctx.show('Your go', 'x', 'r' + i); ok('six people, six notifications', list.length === 6); await ctx.show('Your go', 'x', 'r3'); ok('one each', list.length === 6);
    await ctx.show('Your go', 'x', 'r6'); ok('the seventh makes them one', list.length === 1 && /^7 people/.test(list[0].title) && !list[0].silent, list); for (let i = 0; i < 40; i++) await ctx.show('Your go', 'x', 'r' + i); ok('which counts up quietly', list.length === 1 && /^40 people/.test(list[0].title) && list[0].silent, list.map(n => n.title)); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
