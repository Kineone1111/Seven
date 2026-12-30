// One person on two devices at once: changes go both ways, nobody is lost, and they never count as two people
const { launch, U } = require('./lib'), { Pool } = require('pg'), crypto = require('crypto');
const MAIL = process.env.MAIL, STRIPE = process.env.STRIPE_URL, SHOTS = process.env.SHOTS, run = Date.now().toString(36), hex = n => crypto.randomBytes(n).toString('hex');
(async () => {
  const b = await launch(), db = new Pool({ connectionString: process.env.TEST_DB }); let bad = 0;
  const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  let ip = 0; const make = async (seed = {}, wide) => { const c = await b.newContext({ viewport: wide ? { width: 1280, height: 800 } : { width: 390, height: 844 }, isMobile: !wide, hasTouch: !wide, serviceWorkers: 'block', extraHTTPHeaders: { 'X-Forwarded-For': '10.3.0.' + ++ip }, deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); localStorage.setItem('ft-outshine-seen3', '1'); localStorage.setItem('ft-lamp-asked', '1'); localStorage.setItem('ft-asked-next', '1'); localStorage.setItem('ft-asked-keep', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, seed);
    await p.goto(U + '/'); await p.waitForTimeout(700); return p; };
  const until = async (p, f, x, ms = 9000) => { for (let i = 0; i < ms / 150; i++) { try { if (await p.evaluate(f, x)) return true; } catch (e) {} await p.waitForTimeout(150); } return false; };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/devices-${n}.png` }); } };
  const post = async (path, body, ip = '10.1.0.1') => (await fetch(U + path, { method: 'POST', headers: { 'X-Forwarded-For': ip }, body: JSON.stringify(body) })).json();
  const signIn = async (p, email, from = '#go-keep') => { if (from === '#me-keep') await p.evaluate(() => openMe()); await p.click(from); await p.fill('#ask-name', email); await p.click('#ask-yes'); await until(p, () => $('ask-title').textContent === 'Check your email');
    await p.fill('#ask-name', (await (await fetch(MAIL + '?to=' + encodeURIComponent(email))).json()).subject.slice(0, 6)); await p.click('#ask-yes'); };
  const pair = async (email, seed, wide = true) => { const phone = await make(seed); await signIn(phone, email, '#me-keep'); await until(phone, () => $('ask-title').textContent === 'Your Seven is safe'); await phone.evaluate(() => { $('ask').hidden = true; $('me').hidden = true; });
    const pc = await make({}, wide); await signIn(pc, email); await until(pc, () => !!keeping().token && !!keptUp && atHome); return [phone, pc]; };
  const settled = async (...ps) => { for (const p of ps) await until(p, () => !keepBusy && alike(mineNow(listOf(read(load('ft-keep-base').v))), listOf(read(load('ft-keep-base').v)))); };
  const go = async p => { await until(p, () => agMyTurn() && boardOn()); await p.evaluate(() => { let d = []; for (let i = 0; i < agDue(); i++) { agDraft = d; const o = agOpen(agView()), q = o[Math.floor(o.length / 2)]; d = [...d, { x: q.x, y: q.y }]; } agDraft = d; confirmMove(); }); };
  const person = (name, room = hex(13).toUpperCase(), who = hex(16)) => ({ name, room, who, colour: 2 });

  const one = async () => {
    const LIB = person('Libby'), OLD = person('Old'), week = String(Date.now() - 864e5), [phone, pc] = await pair(`one.${run}@example.com`, { 'ft-name': 'Tom', 'ft-people': JSON.stringify([LIB, OLD]), 'ft-week': week, 'ft-unlocked': '[0,3]', 'ft-colour': '3' });
    const me = await phone.evaluate(() => me), names = p => p.evaluate(() => people.map(p => p.name).sort().join());
    const add = (p, x) => p.evaluate(x => { people.push(x); save(); }, x);
    await add(phone, person('Ann')); ok('someone new on one arrives on the other by itself', await until(pc, () => people.some(p => p.name === 'Ann')));
    ok('and is on its first screen', await until(pc, () => $('orbs').textContent.includes('Ann')));
    // Both at the same moment
    await Promise.all([add(phone, person('Bea')), add(pc, person('Cat')), phone.evaluate(() => { people.find(p => p.name === 'Libby').called = 'Lib'; save(); }), pc.evaluate(() => { remove({ p: people.find(p => p.name === 'Old'), text: 'Old' }); $('ask-yes').click(); setColour(0); })]);
    const all = 'Ann,Bea,Cat,Libby'; await until(phone, x => people.map(p => p.name).sort().join() === x, all); await until(pc, x => people.map(p => p.name).sort().join() === x, all);
    ok('changes on both at once are all kept', await names(phone) === all && await names(pc) === all, [await names(phone), await names(pc)]);
    ok('with your own name for them, and your colour', await until(pc, () => nameOf(people.find(p => p.name === 'Libby')) === 'Lib') && await until(phone, () => myColour === 0));
    await settled(phone, pc); const mine = await phone.evaluate(() => keeping().token), n = async () => (await db.query("SELECT md5(sealed) AS r FROM keeps WHERE id = (SELECT keep FROM keep_devices WHERE token = encode(sha256(convert_to('seven-id ' || $1, 'UTF8')), 'hex'))", [mine])).rows[0].r, r0 = await n(); await phone.waitForTimeout(6000); ok('and then it goes quiet', r0 === await n());
    // A device that was off for a while
    const was = pc.context(); await was.setOffline(true); await add(phone, person('Eve')); await pc.evaluate(() => { store.set('ft-name', 'Tommy'); }); await phone.waitForTimeout(3500); await was.setOffline(false); await pc.evaluate(() => { keepAt = 0; });
    ok('one that lost its connection catches up both ways', await until(pc, () => people.some(p => p.name === 'Eve')) && await until(phone, () => myName() === 'Tommy'));
    // An out-of-date tab can't lose anyone
    await pc.evaluate(() => { people = people.filter(p => p.name !== 'Eve'); save(); }); await pc.waitForTimeout(3500); ok('nobody goes unless they’re removed', (await names(phone)).includes('Eve'));
    // One light drawing a day, between them
    await phone.evaluate(() => { store.set('ft-week', '1'); countUse('draw'); }); ok('today’s free light drawing is shared', await until(pc, () => !canUse('draw')));
    // The same win seen on both, the same moment
    const began = Date.now() - 1000; await Promise.all([phone, pc].map(p => p.evaluate(b => agWon(b), began))); await settled(phone, pc); await phone.waitForTimeout(3500); const wins = p => p.evaluate(() => [store.get('ft-gomoku-wins'), earned.length]);
    ok('a win seen twice counts once', String(await wins(phone)) === '1,3' && String(await wins(pc)) === '1,3', [await wins(phone), await wins(pc)]);
    await phone.evaluate(b => agWon(b), began + 1); await pc.evaluate(b => agWon(b), began + 2); await settled(phone, pc); ok('two wins count twice', await until(phone, () => store.get('ft-gomoku-wins') === '3') && await until(pc, () => store.get('ft-gomoku-wins') === '3'), [await wins(phone), await wins(pc)]);
    // Games have no time limit, so one that began long ago can still be won, and its finished board can still be opened
    const long = Date.now() - 40 * 864e5, end = p => p.evaluate(([b, r]) => { store.set('ft-ended-' + r, String(b)); agWon(b); }, [long, LIB.room]);
    await Promise.all([phone, pc].map(end)); await settled(phone, pc); await phone.waitForTimeout(3500); ok('a win in a long game counts once too', (await wins(phone))[0] === '4' && (await wins(pc))[0] === '4', [await wins(phone), await wins(pc)]);
    const late = await make(); await signIn(late, `one.${run}@example.com`); await until(late, () => !!keptUp); await end(late); ok('and not again on a new device', (await wins(late))[0] === '4', await wins(late)); await late.context().close();
    // Notifications stay on for the device that has them
    const sub = { endpoint: 'https://fcm.googleapis.com/x' + run, p256dh: 'p', auth: 'a' }, card = `card:${LIB.room}:${me}`;
    await phone.evaluate(s => { lamp = { name: 'Tom', sub: s, key: 'k' }; return syncCards(); }, sub); await pc.evaluate(() => { store.set('ft-name', 'Thomas'); return syncCards(); }); const c = JSON.parse((await post('/box', { get: [card] })).got[card]);
    ok('a device without notifications leaves the other’s on', c.sub && c.sub.endpoint === sub.endpoint && c.name === 'Thomas', c); await phone.evaluate(() => { lamp = null; });
    // A page from before this can't undo it
    const token = await pc.evaluate(() => keeping().token); ok('an older page can’t save over it', (await post('/keep/save', { token, v: '[["ft-me","x"]]' })).state === 'late');
    // Signing out of one, then deleting from the other
    const [p3] = [await make()]; await signIn(p3, `one.${run}@example.com`); await until(p3, () => !!keptUp); ok('a third works too', (await names(p3)).includes('Libby'));
    await pc.evaluate(() => signOut()); await pc.click('#ask-yes'); ok('signing out of one empties it', await until(pc, () => people.length === 0)); ok('and leaves the others alone', await phone.evaluate(() => keepUp(true)) !== 'moved' && (await names(phone)).includes('Libby'));
    await phone.evaluate(() => dropKeep()); await phone.click('#ask-yes'); ok('deleting the copy tells the rest', await until(p3, () => !!keeping().moved)); ok('and empties nobody', (await names(p3)).includes('Libby') && (await names(phone)).includes('Libby'));
  };

  const board = async () => {
    const room = hex(13).toUpperCase(), tomId = hex(16), libId = hex(16), week = String(Date.now());
    const [phone, pc] = await pair(`board.${run}@example.com`, { 'ft-name': 'Tom', 'ft-me': tomId, 'ft-people': JSON.stringify([person('Libby', room, libId)]), 'ft-week': week });
    const lib = await make({ 'ft-name': 'Libby', 'ft-me': libId, 'ft-people': JSON.stringify([person('Tom', room, tomId)]), 'ft-week': week });
    await phone.goto(U + '/?go=start&room=' + room); await until(phone, () => !!ag && agMyTurn()); await lib.goto(U + '/?room=' + room); await until(phone, () => together);
    await go(phone); await go(lib); await until(phone, () => agMyTurn()); ok('a game is going', await phone.evaluate(() => ag.stones.length) === 5);
    await pc.goto(U + '/?room=' + room); ok('the computer takes over the live board', await until(pc, () => together && boardOn() && agMyTurn())); ok('the phone steps aside', await until(phone, () => /other device/.test($('label').textContent) && !together)); await shot(phone, 'aside');
    ok('Libby still sees one person', await lib.evaluate(() => together)); await go(pc); await until(lib, () => agMyTurn()); await go(lib); await until(pc, () => ag.stones.length === 11);
    await phone.touchscreen.tap(195, 60); ok('tapping the phone brings it back with the goes played since', await until(phone, () => together && ag.stones.length === 11 && agMyTurn()), await phone.evaluate(() => ag.stones.length)); ok('and the computer steps aside', await until(pc, () => !together));
    // Dance
    await phone.evaluate(() => startDance()); await until(lib, () => agMode === 'dance'); await phone.evaluate(() => send('down', 1, 0.5, 0.5)); await until(lib, () => [...comets.keys()].some(k => k[0] === 'R'));
    await pc.goto(U + '/?room=' + room); ok('the computer takes over a Dance', await until(pc, () => together && agMode === 'dance' && !agPlaying)); ok('Libby is still in it, and the old finger is let go', await lib.evaluate(() => together && agMode === 'dance' && ![...comets.values()].some(c => c.key === 'R1' && !c.gone && c.down)));
    await pc.evaluate(() => send('down', 2, 0.4, 0.4)); ok('and sees the new one', await until(lib, () => comets.has('R2')));
    // Asked to dance on both, answered on one
    await phone.goto(U + '/'); await pc.goto(U + '/'); await until(lib, () => !together); await lib.reload(); await until(lib, () => canAsk()); await lib.evaluate(() => askDance());
    const asks = () => !$('ask').hidden && /wants to dance/.test($('ask-title').textContent); ok('both devices are asked', await until(phone, asks) && await until(pc, asks)); await pc.click('#ask-no'); ok('answering on one stops the other', await until(phone, () => $('ask').hidden, 0, 3000));
    await lib.close(); ok('with Libby gone, neither device shows her here', await until(phone, r => !online.has(r), room) && await until(pc, r => !online.has(r), room));
    // Two devices alone in the room
    await phone.goto(U + '/?room=' + room); await until(phone, () => ws && ws.readyState === 1); await pc.goto(U + '/?room=' + room); await pc.waitForTimeout(1200); ok('two devices alone aren’t two people', !(await pc.evaluate(() => together)) && !(await phone.evaluate(() => together)));
  };

  const host = async () => {
    const [phone, pc] = await pair(`host.${run}@example.com`, { 'ft-name': 'Tom', 'ft-people': JSON.stringify([person('Libby')]), 'ft-week': String(Date.now()) });
    const key = /#host=([0-9a-f]{64})/.exec(await (await fetch(U + '/stats?key=test-key')).text())[1];
    await phone.evaluate(k => becomeHost(k), key); await until(phone, () => /Play lots/.test($('ask-title').textContent)); await phone.click('#ask-yes'); await until(phone, () => !!hosting()); ok('the link reaches the computer', await until(pc, () => !!hosting() && !$('crowd-open').hidden));
    const h = await phone.evaluate(() => hosting()); await pc.evaluate(k => becomeHost(k), key); ok('which doesn’t make a second one', await pc.evaluate(c => hosting().code === c, h.code)); await pc.evaluate(() => { $('crowd').hidden = true; });
    const N = 500, folk = Array.from({ length: N }, (_, i) => ({ name: 'P' + i, room: hex(13).toUpperCase(), who: hex(16), colour: i % 7 }));
    for (let i = 0; i < N; i += 25) await Promise.all(folk.slice(i, i + 25).map((v, j) => post('/open/join', { code: h.code, device: hex(16), v: JSON.stringify(v) }, `10.2.${i % 200}.${j}`)));
    const t = Date.now(); await phone.evaluate(() => collect()); await pc.evaluate(() => collect()); const n = p => p.evaluate(() => crowd().length); await until(phone, () => crowd().length === 500, 0, 15000); await until(pc, () => crowd().length === 500, 0, 15000); ok('all 500 games are on both', await n(phone) === N && await n(pc) === N, [await n(phone), await n(pc)]); console.log('     ' + (Date.now() - t) + 'ms');
    // Their go, from a board only the server knows
    const v = folk[7], me = await phone.evaluate(() => me), began = Date.now() - 6e4; const put = o => post('/box', { put: [{ k: `game:${v.room}:outshine`, v: JSON.stringify({ g: 'outshine', began, starter: me, turn: me, phase: 'place', stones: [{ x: 1, y: 3, c: 1, who: v.who }], last: [], bright: [], v: 2, lastAt: Date.now(), ...o }), until: began + 7 * 864e5 }] });
    await put({}); await pc.evaluate(() => syncGoes(true)); await phone.evaluate(() => syncGoes(true)); ok('a go waiting for you shows on both', await until(phone, () => /1 waiting/.test($('crowd-open').textContent)) && await until(pc, () => /1 waiting/.test($('crowd-open').textContent))); await shot(pc, 'host');
    await pc.evaluate(r => { const p = people.find(p => p.room === r); p.called = 'Jo from work'; save(); }, v.room); ok('your own name for them goes across', await until(phone, r => nameOf(people.find(p => p.room === r)) === 'Jo from work', v.room));
    await put({ phase: 'done', winner: v.who, v: 3 }); await pc.evaluate(() => syncGoes(true)); await phone.evaluate(() => syncGoes(true)); await until(phone, r => (goes.get(r) || {}).is === 'over', v.room); await pc.evaluate(([r, b]) => store.set('ft-ended-' + r, String(b)), [v.room, began]); ok('an ending seen on one isn’t new on the other', await until(phone, r => !goes.has(r), v.room));
    await pc.evaluate(r => { const p = people.find(p => p.room === r); remove({ p, text: p.name }); $('ask-yes').click(); }, folk[9].room); await pc.waitForTimeout(500); await phone.evaluate(() => collect()); ok('someone removed on one goes from the other', await until(phone, r => !people.some(p => p.room === r), folk[9].room) && await n(phone) === N - 1);
    // Every ending seen, and the copy still fits
    await phone.evaluate(() => { for (const p of crowd()) { store.set('ft-ended-' + p.room, String(Date.now())); store.set('ft-won-' + (Date.now() - p.n), '1'); } }); ok('a host’s copy still fits with hundreds finished', await until(phone, () => !keepBusy && listOf(read(load('ft-keep-base').v))['ft-crowd-seen'].length > 5000, 0, 15000)); console.log('     ' + await phone.evaluate(() => load('ft-keep-base').v.length) + ' characters');
    ok('and Libby is still in the six', await pc.evaluate(() => people.filter(p => !p.open).length === 1));
  };

  const paying = async () => {
    const fake = async path => (await fetch(STRIPE + path)).json(), key = /#pay=([0-9a-f]{64})/.exec(await (await fetch(U + '/stats?key=test-key')).text())[1];
    const [phone, pc] = await pair(`pay.${run}@example.com`, { 'ft-name': 'Tom', 'ft-pay-try': key, 'ft-people': JSON.stringify([person('Libby')]), 'ft-week': String(Date.now()) }); const got = p => p.evaluate(() => ({ paid: store.get('ft-paid'), gifts: load('ft-gifts') || [], sent: load('ft-gifts-sent') || [] }));
    const token = await phone.evaluate(() => keeping().token), a = await post('/pay/start', { token, key }), s = (await db.query("SELECT session FROM purchases p JOIN keep_devices d ON d.keep = p.keep WHERE d.token = encode(sha256(convert_to('seven-id ' || $1, 'UTF8')), 'hex')", [token])).rows[0].session; ok('the checkout opens', !!a.url && !!s);
    const a2 = await post('/pay/start', { token: await pc.evaluate(() => keeping().token), key }); ok('starting on the other closes the first, so nobody pays twice', !!a2.url && (await fake('/?s=' + s)).status === 'expired');
    const s2 = (await db.query("SELECT session FROM purchases WHERE keep = (SELECT keep FROM purchases WHERE session = $1) AND state = 'waiting'", [s])).rows[0].session; await fake('/paid?s=' + s2); await phone.reload();
    ok('what’s bought on one is on both', await until(phone, () => isPaid() && load('ft-gifts').length === 1) && await until(pc, () => isPaid() && (load('ft-gifts') || []).length === 1), [await got(phone), await got(pc)]); ok('the same code, once', (await got(phone)).gifts[0] === (await got(pc)).gifts[0] && (await db.query('SELECT 1 FROM gifts g JOIN purchases p ON p.id = g.purchase WHERE p.session = $1', [s2])).rowCount === 1);
    ok('and it can’t be bought again', (await post('/pay/start', { token: await pc.evaluate(() => keeping().token), key })).state === 'have');
    const code = (await got(phone)).gifts[0]; await phone.evaluate(c => { store.set('ft-gifts-sent', JSON.stringify([c])); }, code); await until(pc, () => (load('ft-gifts-sent') || []).length === 1); await pc.evaluate(() => give()); ok('a code sent from one says so on the other', /\(sent\)/.test(await pc.evaluate(() => $('ask-text').textContent))); await shot(pc, 'gift');
    ok('a friend opens it once', (await post('/gift/use', { code, device: 'libbys-own-phone-1' })).state === 'yours' && (await post('/gift/use', { code, device: 'someone-else-altogether' })).state === 'used');
    const raw = JSON.stringify({ type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_' + s2 } } }), t = Math.floor(Date.now() / 1000); await fetch(U + '/pay/stripe', { method: 'POST', body: raw, headers: { 'Stripe-Signature': `t=${t},v1=${crypto.createHmac('sha256', 'whsec_test').update(t + '.' + raw).digest('hex')}` } });
    await pc.reload(); ok('a refund takes it off both', await until(pc, () => !isPaid()) && await until(phone, () => !isPaid())); await phone.waitForTimeout(3500); ok('and it stays off', !(await got(phone)).paid && !(await got(pc)).paid);
  };

  const older = async () => {
    // Someone signed in before this existed: their key is kept in the old place
    const phone = await make({ 'ft-name': 'Tom', 'ft-people': JSON.stringify([person('Libby')]) }), email = `older.${run}@example.com`; await signIn(phone, email, '#me-keep'); await until(phone, () => $('ask-title').textContent === 'Your Seven is safe');
    await settled(phone); const token = await phone.evaluate(() => { keepBusy = true; return keeping().token; }); const { rows: [d] } = await db.query("DELETE FROM keep_devices WHERE token = encode(sha256(convert_to('seven-id ' || $1, 'UTF8')), 'hex') RETURNING keep, token", [token]); await db.query('UPDATE keeps SET token = $2 WHERE id = $1', [d.keep, d.token]); await phone.evaluate(() => store.del('ft-keep-base'));
    ok('an older page still saves', (await post('/keep/save', { token, v: await phone.evaluate(() => keepPack()) })).state === 'kept'); await phone.reload(); ok('and its next version carries on, signed in', await until(phone, () => !!keptUp && !!keeping().token));
    const pc = await make({ 'ft-people': JSON.stringify([person('Zoe')]), 'ft-name': 'Zed' }); await until(pc, () => atHome); const zed = await pc.evaluate(() => me); await signIn(pc, email, '#me-keep'); await until(pc, () => /Which one/.test($('ask-title').textContent)); await pc.click('#ask-alt');
    ok('keeping this one instead signs the other out', await until(phone, () => !!keeping().moved, 0, 60000)); ok('and never mixes the two people', await phone.evaluate(() => people.map(p => p.name).join()) === 'Libby' && await pc.evaluate(z => me === z && people.map(p => p.name).join() === 'Zoe', zed)); await phone.evaluate(() => { $('ask').hidden = true; openMe(); }); await shot(phone, 'signed-out');
  };
  // Side by side, because each has its own people
  await Promise.all([one, board, host, paying, older].filter(f => !process.env.ONLY || f.name === process.env.ONLY).map(f => f().catch(e => ok(f.name + ' CRASHED ' + e.message.slice(0, 300), false))));
  await db.end(); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
