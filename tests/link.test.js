// Someone who misses nudges, or has notifications off, can be sent a link to the game they're already in
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS, H = 36e5;
(async () => {
  const b = await launch(); let bad = 0, n = 0; const ok = (t, v, x) => { console.log(v ? 'PASS' : 'FAIL', t, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const WHO = 'abcd1234abcd1234abcd1234abcd1234', ME = 'eeee1234abcd1234abcd1234abcd1234', sub = { endpoint: 'https://fcm.googleapis.com/x', p256dh: 'p', auth: 'a' };
  const freshRoom = () => 'BEEF' + Date.now().toString(16).toUpperCase().padStart(16, '0') + String(100000 + n++);
  const phone = async (seed, { size = { width: 412, height: 732 }, share = 'ok', lang = 'en' } = {}) => {
    const c = await b.newContext({ viewport: size, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: size.width < 800, hasTouch: size.width < 800, serviceWorkers: 'block', locale: 'en-GB' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    p.sent = []; p.on('request', r => { if (r.url().endsWith('/count')) p.sent.push(JSON.parse(r.postData()).what); });
    // Kept only where there's nothing yet, so what the app saves survives the page changing
    await p.addInitScript(([s, share]) => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); for (const k in s) localStorage.setItem(k, s[k]); }
      window.shared = []; let first = true; navigator.share = share === 'none' ? undefined : async d => { if (share === 'late' && first) { first = false; throw new DOMException('no tap', 'NotAllowedError'); } if (share === 'cancel') throw new DOMException('closed', 'AbortError'); window.shared.push(d); };
      if (share === 'none') { Object.defineProperty(navigator, 'share', { value: undefined }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } } }); } }, [{ 'ft-lang': lang, ...seed }, share]);
    return p; };
  const settle = async p => { for (let i = 0; i < 50 && !await p.evaluate(() => boardOn() && !!ag.stones.length).catch(() => false); i++) await p.waitForTimeout(200); await p.waitForTimeout(400); };
  // ago: hours since Tom's go. nudged: hours since he last nudged. reach: whether Libby's notifications are on
  const tom = async ({ ago = 3, nudged, reach = false, mine = false, name = 'Libby', person = {}, went = false, ...more } = {}) => {
    const room = freshRoom(), at = Date.now() - ago * H, stones = [[3, 3, WHO], [2, 3, WHO], [4, 3, ME], [1, 3, ME], [5, 3, ME]].map(([x, y, who]) => ({ x, y, who, c: who === ME ? 0 : 4 }));
    await fetch(U + '/box', { method: 'POST', body: JSON.stringify({ put: [{ k: ('game:' + room + ':outshine').padEnd(26, '.'), v: JSON.stringify({ g: 'outshine', v: 2, began: at - H, lastAt: at, starter: WHO, turn: mine ? ME : WHO, phase: 'place', head: 2, middle: true, stones, last: [], bright: [] }) }] }) });
    const p = await phone({ 'ft-me': ME, 'ft-name': 'Tom', 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-people': JSON.stringify([{ name, room, who: WHO, colour: 4, ...(reach ? { sub, key: 'k' } : {}), ...person }]), ...(nudged === undefined ? {} : { ['ft-nudge-' + room]: String(Date.now() - nudged * H) }) }, more);
    if (went) await p.addInitScript(r => sessionStorage.setItem('ft-went', r + ' ' + Date.now()), room);   // as if his go was a moment ago, when drawing is offered too
    p.room = room; await p.goto(U + '/?room=' + room); await settle(p); return p; };
  const see = p => p.evaluate(() => { const t = $('trail-note'), on = [...document.querySelectorAll('#reachbar button, #leave, #fs, #retire, #more, #help')].filter(e => !e.hidden && e.offsetWidth && getComputedStyle(e).visibility !== 'hidden').map(e => ({ id: e.id, r: e.getBoundingClientRect() })), low = on.filter(e => ['draw', 'nudge', 'link'].includes(e.id));
    const hit = low.flatMap(a => on.filter(c => c.id !== a.id && a.r.left < c.r.right && c.r.left < a.r.right && a.r.top < c.r.bottom && c.r.top < a.r.bottom).map(c => a.id + '/' + c.id));
    const q = document.createRange(); q.selectNodeContents(t);
    return { words: t.innerText, link: !$('link').hidden, says: low.map(e => $(e.id).textContent).join(' | '), hit, inside: low.every(e => e.r.left >= 4 && e.r.right <= innerWidth - 4), clear: wordsBeside() || [...q.getClientRects()].every(r => r.bottom <= agGeom().top + 2) && t.scrollWidth <= innerWidth }; });
  const card = p => p.evaluate(() => $('ask').hidden ? '' : [$('ask-title').textContent, $('ask-text').textContent, ...['ask-yes', 'ask-alt', 'ask-no'].filter(i => !$(i).hidden).map(i => $(i).textContent)].join(' / '));
  const shot = async (p, name) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/link-${name}.png` }); } }, done = p => p.context().close();
  const tidy = s => s.link && !s.hit.length && s.inside && s.clear;
  let p, s;
  // When it's offered
  p = await tom(); s = await see(p); ok('notifications off: there straight after your go', tidy(s) && s.says === 'Send a link' && /Their notifications are off/.test(s.words), s); await shot(p, 'off');
  await p.evaluate(() => { online.add(roomKey); agShowAll(); }); ok('not while they have Seven open', !(await see(p)).link); await done(p);
  p = await tom({ reach: true, ago: 25 }); s = await see(p); ok('notifications on: the nudge comes first', !s.link && s.says === 'Nudge', s); await done(p);
  p = await tom({ reach: true, ago: 50, nudged: 20 }); ok('not straight after a nudge', !(await see(p)).link); await done(p);
  p = await tom({ reach: true, ago: 50, nudged: 25 }); s = await see(p); ok('a day after a nudge did nothing', tidy(s) && s.says === 'Nudge again | Send a link' && /You nudged Libby (yesterday|2 days ago)/.test(s.words), s); await shot(p, 'nudged'); await done(p);
  p = await tom({ reach: true, ago: 25, nudged: 80 }); s = await see(p); ok('a nudge from an earlier go doesn’t count', !s.link && s.says === 'Nudge', s); await done(p);
  p = await tom({ mine: true }); ok('not on your own go', !(await see(p)).link); await done(p);
  p = await tom({ reach: true, person: { off: 'x' } }); ok('there once a nudge has found their notifications off', (await see(p)).link); await done(p);
  // It fits
  for (const [w, h] of [[320, 460], [320, 568], [360, 600], [375, 553], [390, 844], [1440, 900]]) for (const more of [{ went: true }, { reach: true, ago: 200, nudged: 100 }]) { p = await tom({ size: { width: w, height: h }, name: 'Maximiliana Rose', ...more }); s = await see(p); ok(`fits ${w}×${h}${more.nudged ? ', nudged' : ''}`, tidy(s) && / \| /.test(s.says), s); if (w === 1440 && !more.nudged) await shot(p, 'computer'); await done(p); }
  for (const lang of ['de', 'es', 'fr', 'pt']) for (const more of [{ went: true }, { reach: true, ago: 50, nudged: 25 }]) { p = await tom({ lang, size: { width: 320, height: 568 }, ...more }); s = await see(p); ok(`fits a small phone in ${lang}${more.nudged ? ', nudged' : ''}`, tidy(s), s.says); console.log('  ', s.says); if (!more.nudged) await shot(p, lang); await done(p); }
  // Sending it
  p = await tom({ person: { called: 'My sister' } }); await p.click('#link'); await p.waitForTimeout(800); const got = (await p.evaluate(() => shared))[0] || {}, room = p.room;
  ok('it opens the share menu with a short link', got.text === 'It’s your go in Seven.' && /\/i\/\w+$/.test(got.url) && p.sent.includes('link_sent'), got);
  const chat = await (await fetch(got.url, { headers: { 'User-Agent': 'WhatsApp/2' } })).text(); ok('the preview says who’s waiting', /og:title" content="Tom is waiting for your go"/.test(chat) && /og:description" content="Tap to carry on your game\."/.test(chat) && !/<script/.test(chat));
  ok('your own name for them isn’t in it', !Buffer.from(/#i=([\w-]+)/.exec(chat)[1], 'base64url').toString().includes('My sister'));
  await p.goto(got.url); await settle(p); ok('your own link just opens the game', p.url().endsWith('?room=' + room) && !(await card(p)), p.url()); await done(p);
  p = await tom({ share: 'late' }); await p.click('#link'); await p.waitForTimeout(800); ok('if the phone wants a second tap, it asks for one', /^Ready to send to Libby.*Send it/.test(await card(p)), await card(p)); await p.click('#ask-yes'); await p.waitForTimeout(400); ok('and that sends it', (await p.evaluate(() => shared)).length === 1 && !(await card(p))); await done(p);
  p = await tom({ share: 'cancel' }); await p.click('#link'); await p.waitForTimeout(800); ok('closing the share menu changes nothing', !(await card(p)) && (await see(p)).link && !p.sent.includes('link_sent')); await done(p);
  p = await tom({ share: 'none', size: { width: 1440, height: 900 } }); await p.click('#link'); await p.waitForTimeout(800); ok('a computer copies it', /\/i\/\w+$/.test(await p.evaluate(() => window.copied))); await done(p);
  p = await tom(); await p.route('**/invite', r => r.abort()); await p.click('#link'); await p.waitForTimeout(800); const long = (await p.evaluate(() => shared))[0]; ok('without the server the link carries itself', /\/#i=/.test(long && long.url), long); await done(p);
  // Libby, where she normally plays
  const libby = { 'ft-me': WHO, 'ft-name': 'Libby', 'ft-colour': '4', 'ft-unlocked': '[0,4]', 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-people': JSON.stringify([{ name: 'Tom', room, who: ME, colour: 0 }]) };
  p = await phone(libby); await p.goto(got.url); await settle(p); ok('where they usually play, it’s straight to their go', !(await card(p)) && /Your go/.test((await see(p)).words) && p.sent.includes('link_opened') && !p.sent.includes('invite_opened'), await card(p)); await shot(p, 'go'); await done(p);
  // Another browser
  p = await phone({}); await p.goto(got.url); await p.waitForTimeout(1500); ok('a browser that doesn’t know them asks', await card(p) === 'Tom is waiting for your go / Are you Libby? Your game hasn’t been opened in this browser before. / Yes, I’m Libby / I’m someone else', await card(p)); await shot(p, 'asks');
  await p.click('#ask-no'); await p.waitForTimeout(1500); ok('someone else gets the first screen, and nothing’s kept', await p.evaluate(() => atHome && !people.length) && await p.evaluate(who => localStorage.getItem('ft-me') !== who, WHO)); await done(p);
  p = await phone({}); await p.goto(got.url); await p.waitForTimeout(1500); await p.click('#ask-yes'); await p.waitForTimeout(1500); await settle(p); s = await see(p);
  ok('yes brings the game across, on their go', /Your go/.test(s.words) && /Tom/.test(s.words) && await p.evaluate(() => agMyTurn() && !lesson && myName() === 'Libby' && myColour === 4), s);
  // They can really play here, and Tom's side sees it as Libby's go
  await p.evaluate(async () => { const free = []; for (const y of [3, 2]) for (let x = 0; x < 7; x++) if (!agAt(ag.stones, x, y)) free.push([x, y]); const mine = free.slice(0, 2).map(([x, y]) => ({ x, y, who: me, c: agColour() })); await saveAg({ ...ag, stones: [...ag.stones, ...mine], turn: agOther() }); });
  await p.goto(got.url); await settle(p); ok('the same link works again there', !(await card(p)) && !(await p.evaluate(() => agMyTurn())));
  { const t = await phone({ 'ft-me': ME, 'ft-name': 'Tom', 'ft-outshine-seen3': '1', 'ft-people': JSON.stringify([{ name: 'Libby', room, who: WHO, colour: 4 }]) }); await t.goto(U + '/?room=' + room); await settle(t); ok('and their go reaches the other person', await t.evaluate(() => agMyTurn()) && await t.evaluate(who => ag.stones.every(s => s.who === me || s.who === who), WHO)); await done(t); } await done(p);
  p = await phone({}); await p.goto(got.url); await p.waitForTimeout(1500); await p.click('#ask-yes'); await p.waitForTimeout(1200); ok('a link that’s been passed on works once', /^This link has already been used \/ Ask Tom to send you another link/.test(await card(p)) && !(await p.evaluate(() => people.length)), await card(p)); await done(p);
  const other = { 'ft-me': 'c'.repeat(32), 'ft-name': 'Sam', 'ft-people': JSON.stringify([{ name: 'Jo', room: freshRoom(), who: 'd'.repeat(32), colour: 2 }]) };
  p = await phone(other); await p.goto(got.url); await p.waitForTimeout(1500); ok('someone else’s Seven is never written over', /already has a Seven of its own.*\/ OK/.test(await card(p)) && await p.evaluate(() => me === 'c'.repeat(32) && people.length === 1), await card(p)); await done(p);
  const pay = d => U + '/#i=' + Buffer.from(JSON.stringify(d)).toString('base64url'), old = [2, 'Tom', ME, 'F'.repeat(26), Date.now() - 8 * 864e5, WHO, 'Libby', room, 0, 4, 'en', 0, 1];
  p = await phone({}); await p.goto(pay(old)); await p.waitForTimeout(1500); ok('it runs out after seven days', /^This link has run out/.test(await card(p)), await card(p)); await done(p);
  p = await phone({}); await p.goto(pay([2, 'x', 'bad', 1, Date.now(), '<b>', 'y', '../'])); await p.waitForTimeout(1500); ok('a broken link opens the first screen', !(await card(p)) && await p.evaluate(() => atHome)); await done(p);
  // Notifications that are on elsewhere stay on
  { const k = `card:${room}:${WHO}`; await fetch(U + '/box', { method: 'POST', body: JSON.stringify({ put: [{ k, v: JSON.stringify({ name: 'Libby', colour: 4, sub, key: 'k' }) }] }) });
    p = await phone({}); await p.goto(pay([2, 'Tom', ME, 'E'.repeat(20) + String(Date.now()).slice(-6), Date.now(), WHO, 'Libby', room, 0, 4, 'en', 0, 1])); await p.waitForTimeout(1500); await p.click('#ask-yes'); await p.waitForTimeout(3500);
    const kept = JSON.parse((await (await fetch(U + '/box', { method: 'POST', body: JSON.stringify({ get: [k] }) })).json()).got[k]); ok('their notifications elsewhere stay on', kept.sub && kept.sub.endpoint === sub.endpoint, kept); await done(p); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
