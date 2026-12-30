// Keeping your Seven safe: an email and a code, bringing it back elsewhere, taking over, signing out and deleting
const { launch, U } = require('./lib'), { Pool } = require('pg');
const SHOTS = process.env.SHOTS, MAIL = process.env.MAIL, run = Date.now().toString(36), EMAIL = `Tom.${run}@Example.com`, low = EMAIL.toLowerCase();
const LIB = { name: 'Libby', room: 'ABCDEF0123456789ABCDEF0' + run.slice(-3).toUpperCase().replace(/[^0-9A-F]/g, '7'), who: 'abcd1234abcd1234', colour: 4 };
(async () => {
  const b = await launch(), db = new Pool({ connectionString: process.env.TEST_DB }); let bad = 0;
  const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const make = async (seed = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); localStorage.setItem('ft-outshine-seen3', '1'); for (const k in s) localStorage.setItem(k, s[k]); } }, seed);
    await p.goto(U + '/'); await p.waitForTimeout(1800); return p; };
  const card = p => p.evaluate(() => $('ask').hidden ? '' : $('ask-title').textContent + ' | ' + $('ask-text').textContent);
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(600); await p.screenshot({ path: `${SHOTS}/keep-${n}.png` }); } };
  const until = async (p, f, ms = 8000) => { for (let i = 0; i < ms / 200; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(200); } return false; };
  const code = async to => ((await (await fetch(MAIL + '?to=' + encodeURIComponent(to))).json() || {}).subject || '').slice(0, 6);
  const signIn = async (p, email = EMAIL) => { await p.fill('#ask-name', email); await p.click('#ask-yes'); await until(p, () => $('ask-title').textContent === 'Check your email'); await p.fill('#ask-name', await code(email.toLowerCase())); await p.click('#ask-yes'); };
  const call = async (path, body, from = '10.0.0.1') => (await fetch(U + path, { method: 'POST', headers: { 'X-Forwarded-For': from }, body: JSON.stringify(body) })).json();

  // An address that can't be read mustn't stop the server
  await new Promise(done => { const u = new URL(U), n = require('net').connect(u.port, u.hostname, () => n.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n')); n.on('data', () => {}); n.on('error', done); n.on('close', done); });
  await new Promise(done => { const u = new URL(U), n = require('net').connect(u.port, u.hostname, () => n.write('GET // HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n')); n.on('data', () => {}); n.on('error', done); setTimeout(() => { n.destroy(); done(); }, 500); });
  ok('an odd address leaves the server running', await fetch(U + '/version').then(r => r.ok, () => false));
  // Saving from the profile
  const phone = await make({ 'ft-name': 'Tom', 'ft-people': JSON.stringify([LIB]), 'ft-unlocked': '[0,3]', 'ft-colour': '3', 'ft-week': String(Date.now()) });
  const who = await phone.evaluate(() => me);
  await phone.evaluate(() => openMe()); await shot(phone, 'profile'); await phone.click('#me-keep'); await shot(phone, 'email');
  await phone.fill('#ask-name', 'not an email'); await phone.click('#ask-yes'); ok('a wrong email is caught', await until(phone, () => /doesn’t look right/.test($('ask-text').textContent)));
  await phone.fill('#ask-name', EMAIL); await phone.press('#ask-name', 'Enter'); ok('Enter sends it, and it asks for the code', await until(phone, () => $('ask-title').textContent === 'Check your email'), await card(phone)); await shot(phone, 'code');
  await phone.reload(); await phone.waitForTimeout(2500); ok('the code screen survives the app closing', /Check your email/.test(await card(phone)), await card(phone)); await phone.evaluate(() => openMe());
  const first = await code(low); ok('the email has six numbers', /^\d{6}$/.test(first), first);
  await phone.fill('#ask-name', first === '111111' ? '222222' : '111111'); await phone.click('#ask-yes'); ok('a wrong code is refused', await until(phone, () => /isn’t right/.test($('ask-text').textContent)));
  await phone.fill('#ask-name', first); await phone.click('#ask-yes'); ok('then it is safe', await until(phone, () => $('ask-title').textContent === 'Your Seven is safe'), await card(phone)); await shot(phone, 'safe');
  await phone.click('#ask-yes'); ok('the profile says so', /Your Seven is safe/.test(await phone.evaluate(() => $('me-keep').innerText)));
  ok('a code works once', (await call('/keep/open', { email: EMAIL, code: first })).state === 'old');
  const rows = (await db.query('SELECT * FROM keeps')).rows, all = JSON.stringify(rows.map(r => ({ ...r, sealed: r.sealed && r.sealed.toString('latin1') })));
  ok('nothing readable in the database', rows.length > 0 && !/Libby|example|"Tom/i.test(all) && !all.includes(who));
  ok('no email on the phone either', !(await phone.evaluate(() => JSON.stringify(localStorage))).toLowerCase().includes(low));
  // A change is saved by itself
  await phone.evaluate(() => { store.set('ft-paid', 'card 7'); keepAt = 0; }); ok('changes save by themselves', await until(phone, () => keptUp.includes('card 7'), 25000));

  // A new computer
  const pc = await make(); await shot(pc, 'first'); await pc.click('#go-keep'); await signIn(pc); await pc.waitForTimeout(3500);
  let s = await pc.evaluate(() => ({ me, names: people.map(p => p.name), paid: isPaid(), earned, name: myName(), says: $('label').textContent }));
  ok('it all comes back', s.me === who && s.names[0] === 'Libby' && s.paid && s.earned.includes(3) && s.name === 'Tom', s);
  await until(pc, () => keptUp !== ''); await phone.evaluate(() => store.set('ft-name', 'Thomas')); ok('a change on the first reaches the second', await until(pc, () => myName() === 'Thomas'));
  await pc.evaluate(() => store.set('ft-name', 'Tom')); ok('and back again', await until(phone, () => myName() === 'Tom')); await phone.evaluate(() => openMe()); ok('both say it’s safe', /Your Seven is safe/.test(await phone.evaluate(() => $('me-keep').innerText)) && await pc.evaluate(() => !!keeping().token)); await phone.evaluate(() => { $('me').hidden = true; });
  // The same person twice on one board is still one person
  const at = '/?room=' + LIB.room; await phone.goto(U + at); await phone.waitForTimeout(2000); await pc.goto(U + at); await pc.waitForTimeout(3000);
  ok('two devices are not two people', !(await pc.evaluate(() => together)) && !(await phone.evaluate(() => together))); ok('the first steps aside', /other device/.test(await phone.evaluate(() => $('label').textContent)), await phone.evaluate(() => $('label').textContent));
  ok('and the newer one stays on', await pc.evaluate(() => ws && ws.readyState === 1)); await phone.touchscreen.tap(195, 60); await phone.waitForTimeout(1500); ok('a tap takes it back', await phone.evaluate(() => ws && ws.readyState === 1));

  // What happens with both open is in devices.test.js. This is one that's been signed out, which catches up when it signs in again
  const add = (p, name, room) => p.evaluate(([name, room]) => { people.push({ name, room, who: room.toLowerCase().slice(0, 16) }); save(); }, [name, room]);
  await phone.goto(U + '/'); await pc.goto(U + '/'); await phone.waitForTimeout(3500); await add(phone, 'Dan', 'DDDDDD0123456789ABCDEF0123'); ok('Dan is on both', await until(pc, () => people.some(p => p.name === 'Dan')));
  await phone.evaluate(() => fetch('/keep/out', { method: 'POST', body: JSON.stringify({ token: keeping().token }) })); await add(phone, 'Ann', 'AAAAAA0123456789ABCDEF0123'); ok('a device signed out from elsewhere is told', await until(phone, () => !!keeping().moved));
  await phone.evaluate(() => openMe()); ok('and says so', /Not being saved here/.test(await phone.evaluate(() => $('me-keep').innerText))); await shot(phone, 'moved');
  await add(pc, 'Cat', 'CCCCCC0123456789ABCDEF0123'); await phone.evaluate(() => { remove({ p: people.find(p => p.name === 'Dan'), text: 'Dan' }); $('ask-yes').click(); }); await until(pc, () => keptUp.includes('Cat'));
  await phone.click('#me-keep'); await shot(phone, 'elsewhere'); await phone.click('#ask-yes'); await signIn(phone); await phone.waitForTimeout(3500);
  s = await phone.evaluate(() => ({ names: people.map(p => p.name).sort().join(), on: !!keeping().token })); ok('nobody is lost by signing in again', s.names === 'Ann,Cat,Libby' && s.on, s); ok('and the other device has them all too', await until(pc, () => people.map(p => p.name).sort().join() === 'Ann,Cat,Libby'), await pc.evaluate(() => people.map(p => p.name)));
  await pc.evaluate(() => fetch('/keep/out', { method: 'POST', body: JSON.stringify({ token: keeping().token }) })); await pc.evaluate(() => { store.set('ft-name', 'Tom '); }); await until(pc, () => !!keeping().moved);
  await pc.evaluate(() => openMe()); await pc.click('#me-keep'); await pc.click('#ask-alt'); await pc.click('#ask-yes'); await pc.waitForTimeout(3000);
  ok('a device that was signed out can still be emptied', await pc.evaluate(() => people.length === 0 && !keeping().moved)); await pc.click('#go-keep'); await signIn(pc); await pc.waitForTimeout(3500);
  await pc.evaluate(() => { for (const n of ['Ann', 'Cat']) { remove({ p: people.find(p => p.name === n), text: n }); $('ask-yes').click(); } }); await until(pc, () => !keptUp.includes('Cat') && keptUp.includes('Libby')); ok('people removed on one go from the other', await until(phone, () => people.length === 1));

  // A device with its own people has to choose, and backing out changes nothing
  const other = await make({ 'ft-name': 'Tom', 'ft-people': JSON.stringify([{ ...LIB, name: 'Bea', room: 'BBBBBB0123456789ABCDEF0123' }]), 'ft-unlocked': '[0,5]' }), wasMe = await other.evaluate(() => me);
  await other.evaluate(() => openMe()); await other.click('#me-keep'); await signIn(other); await until(other, () => /Which one/.test($('ask-title').textContent));
  ok('it asks which to keep', /saved Seven has Libby\. This device has Bea/.test(await card(other)), await card(other)); await shot(other, 'which');
  await other.click('#ask-no'); await pc.goto(U + '/'); await pc.waitForTimeout(3000); ok('backing out changes nothing', await other.evaluate(() => me) === wasMe && await pc.evaluate(() => !!keeping().token && keptUp !== ''));
  await other.click('#me-keep'); await signIn(other); await until(other, () => /Which one/.test($('ask-title').textContent)); await other.click('#ask-yes'); await other.waitForTimeout(3500);
  s = await other.evaluate(() => ({ me, names: people.map(p => p.name), earned })); ok('the saved one replaces it, keeping earned colours', s.me === who && s.names.join() === 'Libby' && s.earned.includes(3) && s.earned.includes(5), s);

  // Signing out empties the device, and it can come back
  await until(other, () => keptUp !== ''); await other.evaluate(() => openMe()); await other.click('#me-keep'); await shot(other, 'manage'); await other.click('#ask-alt'); await other.click('#ask-yes'); await other.waitForTimeout(3500);
  ok('signing out empties the device', await other.evaluate(w => people.length === 0 && me !== w && !isPaid() && !keeping().token, who));
  await other.click('#go-keep'); await signIn(other); await other.waitForTimeout(3500); ok('and it comes back', await other.evaluate(w => me === w && people.length === 1, who), await card(other));
  // Deleting
  await until(other, () => keptUp !== ''); await other.evaluate(() => openMe()); await other.click('#me-keep'); await other.click('#ask-no'); await other.click('#ask-yes'); ok('deleting says so', await until(other, () => /copy is gone/.test($('ask-title').textContent)));
  ok('and it is gone, but not from here', (await db.query('SELECT 1 FROM keeps')).rowCount === 0 && await other.evaluate(() => people.length === 1 && !keeping().token));

  // Guessing, and too many emails
  const g = `guess.${run}@example.com`; await call('/keep/code', { email: g }); const real = await code(g); for (let i = 0; i < 5; i++) await call('/keep/open', { email: g, code: real === '000000' ? '000001' : '000000' });
  ok('five wrong tries end the code', (await call('/keep/open', { email: g, code: real })).state === 'old');
  for (let i = 0; i < 4; i++) await call('/keep/code', { email: g }); await call('/keep/code', { email: g }).then(a => ok('five emails an hour at most', !a.state, a));
  ok('a made-up token saves nothing', (await call('/keep/save', { token: 'f'.repeat(64), v: '[]' })).state === 'moved' && (await call('/keep/sync', { token: 'f'.repeat(64), v: '[]' })).state === 'moved');
  ok('the privacy page explains it', /If you keep your Seven safe/.test(await (await fetch(U + '/privacy')).text()));
  await db.end(); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
