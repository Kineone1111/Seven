// Paying for real: the email first, Stripe's checkout (a stand-in), coming back, gift codes, refunds, and the free codes on the stats page
const { launch, U } = require('./lib'), { sign } = require('./stripe'), { Pool } = require('pg'), { spawn } = require('child_process'), path = require('path');
const SHOTS = process.env.SHOTS, MAIL = process.env.MAIL, STRIPE = process.env.STRIPE_URL, run = Date.now().toString(36), wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await launch(), db = new Pool({ connectionString: process.env.TEST_DB }); let bad = 0, live, from = 1;
  const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const make = async (seed = {}, at = U) => { const c = await b.newContext({ locale: seed.locale || 'en-GB', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', extraHTTPHeaders: { 'X-Forwarded-For': '10.9.0.' + from++ } }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(s => { if (!location.pathname.startsWith('/c/')) { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); localStorage.setItem('ft-outshine-seen3', '1'); for (const k in s) localStorage.setItem(k, s[k]); } } }, seed);
    await p.goto(at + '/'); await p.waitForTimeout(1500); return p; };
  const card = p => p.evaluate(() => $('ask').hidden ? '' : $('ask-title').textContent + ' | ' + $('ask-text').textContent);
  const until = async (p, f, ms = 8000) => { for (let i = 0; i < ms / 200; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await wait(200); } return false; };
  const title = (p, t) => until(p, `!$('ask').hidden && $('ask-title').textContent === ${JSON.stringify(t)}`);
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/pay-${n}.png`, fullPage: n === 'stats' }); } };
  const post = async (path, body, at = U, headers = {}) => { const r = await fetch(at + path, { method: 'POST', headers: { 'X-Forwarded-For': '10.8.0.' + from++, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
  const fake = q => fetch(STRIPE + q).then(r => r.json()), hook = (type, object, at = U, sig) => { const raw = JSON.stringify({ type, data: { object } }); return post('/pay/stripe', raw, at, { 'Stripe-Signature': sig || sign(raw) }); };
  const signIn = async (p, email) => { await p.fill('#ask-name', email); await p.click('#ask-yes'); await title(p, 'Check your email'); await p.fill('#ask-name', ((await (await fetch(MAIL + '?to=' + encodeURIComponent(email))).json()).subject).slice(0, 6)); await p.click('#ask-yes'); };
  const atCheckout = async p => { await p.waitForURL('**/c/**', { timeout: 9000 }); return p.url().split('/c/')[1]; };
  const LIB = { name: 'Libby', room: 'ABCDEF0123456789ABCDEF0123', who: 'abcd1234abcd1234', colour: 4 }, people = { 'ft-name': 'Tom', 'ft-people': JSON.stringify([LIB]), 'ft-week': String(Date.now() - 9 * 864e5), 'ft-recap-shown': '1' };
  const got = p => p.evaluate(() => ({ paid: store.get('ft-paid'), gifts: load('ft-gifts') || [] }));

  // While only the owner can really pay, everyone else sees what they saw before
  const html = await (await fetch(U + '/stats?key=test-key')).text(), key = /#pay=([0-9a-f]{64})/.exec(html)[1], codesKey = /key: '([0-9a-f]{64})'/.exec(html)[1];
  const other = await make(people); await other.evaluate(() => openMe()); ok('others see nothing for sale', await other.evaluate(() => $('me-pay').hidden && !/\$/.test($('me').innerText) && !$('me-gift').hidden)); await other.evaluate(() => buyMore()); ok('or a way to pay', !/\$|Pay/.test(await card(other) + await other.evaluate(() => $('ask-yes').textContent)), await card(other)); await other.click('#ask-yes');
  ok('and can’t start a real one', (await post('/pay/start', { token: 'f'.repeat(64) })).status === 403 && (await post('/pay/start', { token: 'f'.repeat(64), key: codesKey })).status === 403);

  // The owner's phone: email, checkout, and back
  const E = `buyer.${run}@example.com`, tom = await make(people); await tom.goto(U + '/#pay=' + key); await tom.reload(); await title(tom, 'Paying is on for this phone'); ok('the key leaves the address', !tom.url().includes(key)); await tom.click('#ask-yes');
  ok('the pay screen says how to test', /4242/.test(await card(tom)) && !/nothing is charged/.test(await card(tom)), await card(tom)); await shot(tom, 'offer');
  await tom.click('#ask-yes'); ok('it asks for an email first', await title(tom, 'First, your email')); await shot(tom, 'email'); await signIn(tom, E);
  let s = await atCheckout(tom), asked = (await fake('/?s=' + s)).asked; ok('then goes to the checkout', !!s);
  ok('for the right thing, tax included, with Stripe as the seller', asked['line_items[0][price_data][unit_amount]'] === '700' && asked['line_items[0][price_data][tax_behavior]'] === 'inclusive' && asked['managed_payments[enabled]'] === 'true' && /\/\?pay=done$/.test(asked.success_url), asked);
  await tom.goto(U + '/?pay=no'); await tom.waitForTimeout(2500); let g = await got(tom); ok('leaving without paying gives nothing', !g.paid && !g.gifts.length, g); ok('and says so', /Nothing was charged/.test(await tom.evaluate(() => $('label').textContent)));
  await tom.evaluate(() => openMe()); await tom.click('#me-pay'); await tom.click('#ask-yes'); const s1 = s; s = await atCheckout(tom); ok('no second email, and the first checkout is closed', (await fake('/?s=' + s1)).status === 'expired' && s !== s1);
  await fake('/paid?s=' + s); await tom.goto(U + '/?pay=done'); ok('paying gives you Seven', await title(tom, 'You have Seven, for good'), await card(tom)); await shot(tom, 'paid'); g = await got(tom); ok('and one gift code', g.paid === 'stripe' && g.gifts.length === 1, g); const gift = g.gifts[0];
  ok('the address is tidy', !tom.url().includes('pay='));
  await Promise.all([1, 2, 3].map(() => hook('checkout.session.completed', { id: s }))); ok('Stripe saying so again changes nothing', (await db.query('SELECT 1 FROM gifts WHERE purchase IS NOT NULL')).rowCount === 1);
  ok('test sales aren’t counted as sales', !/1 sold/.test(await (await fetch(U + '/stats?key=test-key')).text()));

  // The friend
  const lib = await make({ 'ft-name': 'Libby' }); await lib.click('#go-gift'); await lib.fill('#ask-name', gift); await lib.click('#ask-yes'); ok('the friend opens it', await title(lib, 'It’s yours'), await card(lib));
  ok('it works once', (await post('/gift/use', { code: gift, device: 'someone-else-entirely' })).state === 'used');

  // Another device, then paying twice
  const pc = await make(people); await pc.evaluate(k => store.set('ft-pay-try', k), key); await pc.evaluate(() => openMe()); await pc.click('#me-pay'); await pc.click('#ask-yes'); await signIn(pc, E); await title(pc, 'Which one would you like?'); await pc.click('#ask-yes');
  ok('someone who’s already paid isn’t charged again', await title(pc, 'You already have Seven'), await card(pc)); g = await got(pc); ok('and has it all here too', g.paid === 'stripe' && g.gifts[0] === gift, g);
  // Two more, on Stripe's word alone
  await pc.click('#ask-yes'); await pc.evaluate(() => buyMore()); await pc.click('#ask-yes'); s = await atCheckout(pc); await fake('/paid?s=' + s); ok('Stripe’s message is taken', (await hook('checkout.session.completed', { id: s })).status === 200);
  ok('two codes are made before anyone comes back', (await db.query("SELECT 1 FROM gifts g JOIN purchases p ON p.id = g.purchase WHERE p.session = $1", [s])).rowCount === 2);
  await pc.goto(U + '/'); ok('coming back any way at all shows them', await title(pc, 'Your gifts'), await card(pc)); g = await got(pc); ok('three in all', g.gifts.length === 3, g);
  ok('a made-up message is refused', (await hook('checkout.session.completed', { id: s }, U, 't=1,v1=00')).status === 400 && (await hook('charge.refunded', {}, U, sign('{}', Math.floor(Date.now() / 1000)))).status === 400);
  { const raw = JSON.stringify({ type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_' + s } } }); ok('and so is an old one', (await post('/pay/stripe', raw, U, { 'Stripe-Signature': sign(raw, Math.floor(Date.now() / 1000) - 900) })).status === 400); }

  // Refunds
  await hook('charge.refunded', { refunded: false, payment_intent: 'pi_' + s }); ok('part of the money back changes nothing', (await db.query("SELECT state FROM purchases WHERE session = $1", [s])).rows[0].state === 'paid');
  await hook('charge.refunded', { refunded: true, payment_intent: 'pi_' + s }); await pc.reload(); await until(pc, () => (load('ft-gifts') || []).length === 1); ok('a refund takes back unused codes', (await got(pc)).gifts.length === 1);
  ok('and they stop working', (await post('/gift/use', { code: g.gifts[2], device: 'someone-else-entirely' })).state === 'cancelled');
  const first = (await db.query('SELECT p.intent FROM purchases p JOIN gifts g ON g.purchase = p.id WHERE g.used_by IS NOT NULL')).rows[0].intent; await hook('charge.refunded', { refunded: true, payment_intent: first }); await pc.reload();
  ok('refunding Seven takes it off the buyer', await until(pc, () => !isPaid()), await got(pc)); await lib.reload(); await lib.waitForTimeout(1500); ok('but not off the friend', await lib.evaluate(() => isPaid()));

  // Slow banks, and Stripe being down
  const slow = await make(people); await slow.evaluate(k => store.set('ft-pay-try', k), key); await slow.evaluate(() => openMe()); await slow.click('#me-pay'); await slow.click('#ask-yes'); await signIn(slow, `slow.${run}@example.com`); s = await atCheckout(slow);
  await fake(`/paid?s=${s}&slow=1`); await slow.goto(U + '/?pay=done'); ok('a slow bank is explained', await title(slow, 'Your payment is on its way'), await card(slow)); ok('and gives nothing yet', !(await got(slow)).paid);
  await fake('/paid?s=' + s); await fake('/down?on=1'); ok('a message that can’t be checked is asked for again', (await hook('checkout.session.async_payment_succeeded', { id: s })).status === 500); await slow.reload(); await slow.waitForTimeout(1500); ok('nothing breaks while Stripe is down', !(await got(slow)).paid && await slow.evaluate(() => atHome));
  await fake('/down?on=0'); ok('and then it arrives', (await hook('checkout.session.async_payment_succeeded', { id: s })).status === 200 && (await slow.reload(), await title(slow, 'You have Seven, for good')), await card(slow));

  // In another language, all the way to the checkout
  const es = JSON.parse(require('fs').readFileSync(path.join(__dirname, '..', 'lang', 'es.json'), 'utf8')), ana = await make({ ...people, locale: 'es-ES' }); await ana.evaluate(k => store.set('ft-pay-try', k), key); await ana.evaluate(() => openMe()); await ana.click('#me-pay'); await shot(ana, 'spanish'); await ana.click('#ask-yes'); ok('the email step is in Spanish', await title(ana, es['First, your email'])); await shot(ana, 'spanish-email');
  await ana.fill('#ask-name', `ana.${run}@example.com`); await ana.click('#ask-yes'); await title(ana, es['Check your email']); await ana.fill('#ask-name', ((await (await fetch(MAIL + `?to=ana.${run}@example.com`)).json()).subject).slice(0, 6)); await ana.click('#ask-yes'); s = await atCheckout(ana); asked = (await fake('/?s=' + s)).asked;
  ok('and so is the checkout', asked.locale === 'es' && asked['line_items[0][price_data][product_data][name]'] === es['Seven for two'], asked);

  // A checkout that finishes in a browser that's never seen Seven
  const lost = await make(); await lost.goto(U + '/?pay=done'); ok('the wrong browser says where to go', await title(lost, 'Thank you'));

  // Free codes, on the stats page
  const st = await make({}); st.on('dialog', d => d.accept()); await st.goto(U + '/stats?key=test-key'); await st.fill('[name=n]', '3'); await st.fill('[name=label]', 'First <b>ten</b>'); await st.click('#make .go'); await st.waitForSelector('#codes details:has-text("First <b>ten</b>")');
  const mine = async () => (await st.evaluate(() => [...document.querySelectorAll('.codes li')].map(l => l.className + ' ' + l.querySelector('b').textContent))); await st.evaluate(() => document.querySelectorAll('#codes details').forEach(d => { d.open = true; })); let l = await mine(); ok('three free codes', l.length === 3 && l.every(x => /^ready \w{5}-\w{5}$/.test(x)), l);
  const c0 = l[0].slice(6).replace('-', ''); ok('one works', (await post('/gift/use', { code: c0, device: 'a-friend-of-the-owner' })).state === 'yours');
  await st.reload(); await st.evaluate(() => document.querySelectorAll('#codes details').forEach(d => { d.open = true; })); l = await mine(); ok('it shows as used', l.filter(x => x.startsWith('used')).length === 1, l); await shot(st, 'stats');
  await st.click('#codes details button[data-cancel*=batch]'); ok('cancelling asks twice', (await mine()).every(x => !x.startsWith('cancelled'))); await Promise.all([st.waitForNavigation(), st.click('#codes details button[data-cancel*=batch]')]); l = await mine();
  ok('the rest are cancelled, not the used one', l.filter(x => x.startsWith('cancelled')).length === 2 && l.filter(x => x.startsWith('used')).length === 1, l); ok('and don’t work', (await post('/gift/use', { code: l.find(x => x.startsWith('cancelled')).slice(10).replace('-', ''), device: 'a-friend-of-the-owner' })).state === 'cancelled');
  ok('nobody else can make them', (await post('/codes/make', { n: 1, key })).status === 403 && (await post('/codes/make', { n: 1 })).status === 403); ok('the page fits a phone', await st.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // Open to everyone, with a live key
  const port = Number(new URL(U).port) + 5, L = `http://127.0.0.1:${port}`; live = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, DATABASE_URL: process.env.TEST_DB, PORT: port, STATS_KEY: 'test-key', RESEND_KEY: 'test', KEEP_SECRET: 'only for tests '.repeat(4), MAIL_URL: MAIL, STRIPE_KEY: 'sk_live_stand_in', STRIPE_HOOK: 'whsec_test', PAY_OPEN: 'yes' }, stdio: 'ignore' });
  for (let i = 0; i < 50 && !await fetch(L + '/version').then(r => r.ok, () => false); i++) await wait(200);
  ok('pretend gifts stop', (await post('/gift', {}, L)).status === 410); ok('codes bought with pretend cards stop too', (await post('/gift/use', { code: gift, device: 'x'.repeat(20) }, L)).state === 'unknown'); ok('the privacy page covers paying', /If you buy Seven/.test(await (await fetch(L + '/privacy')).text()) && !/If you buy Seven/.test(await (await fetch(U + '/privacy')).text()));
  const any = await make(people, L); await any.evaluate(() => openMe()); await any.click('#me-pay'); ok('anyone can pay', !/test|4242/i.test(await card(any)), await card(any)); await any.click('#ask-yes'); await signIn(any, `any.${run}@example.com`); s = await atCheckout(any); await fake('/paid?s=' + s); await any.goto(L + '/?pay=done'); ok('and gets Seven', await title(any, 'You have Seven, for good'), await card(any));
  ok('a sale shows on the stats page', /1 sold/.test(await (await fetch(L + '/stats?key=test-key')).text()));
  live.kill(); await db.end(); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
