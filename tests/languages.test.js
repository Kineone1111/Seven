// Every language: nothing missing, it follows the phone, it can be changed, and it reaches invites, notifications and emails
const { launch, U } = require('./lib'), fs = require('fs'), path = require('path'), { all } = require('./words'), w = ms => new Promise(r => setTimeout(r, ms));
(async () => { let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const dir = path.join(__dirname, '..', 'lang'), says = Object.fromEntries(fs.readdirSync(dir).map(f => [f.slice(0, 2), JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))]));
  const gaps = t => (t.match(/\{\d\}/g) || []).sort().join();
  for (const [l, words] of Object.entries(says)) {
    const missing = [...all].filter(k => !words[k]), extra = Object.keys(words).filter(k => k !== '_name' && !all.has(k)), odd = Object.keys(words).filter(k => k !== '_name' && gaps(k) !== gaps(words[k]));
    ok(`${l} has everything`, words._name && !missing.length && !extra.length && !odd.length, JSON.stringify({ missing, extra, odd }));
  }
  const bare = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/(?:\b(?:say|ask|away)\(|(?:textContent|placeholder|ariaLabel) = )['`][A-Z][a-z’]+.{0,40}/g) || []; ok('nothing is said without tr', !bare.length, bare.join(' | '));
  const b = await launch(), es = says.es, errs = [];
  const phone = async (locale, more = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale, serviceWorkers: 'block', ...more }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(() => sessionStorage.setItem('ft-intro', '1')); return p; };
  const first = p => p.evaluate(() => [document.documentElement.lang, $('invite-first').textContent, $('gate-lang').textContent].join(' / '));
  const p = await phone('es-MX'); await p.goto(U + '/'); await w(1500); ok('a Spanish phone gets Spanish', await first(p) === `es / ${es['Invite someone']} / Español`, await first(p));
  const j = await phone('ja-JP'); await j.goto(U + '/'); await w(1500); ok('a language it doesn’t have gets English', await first(j) === 'en / Invite someone / English', await first(j)); await j.context().close();
  // Changing it by hand sticks, and wins over the phone
  await p.click('#gate-lang'); await w(400); ok('each language is listed in its own words', await p.evaluate(() => $('ask-list').innerText.split(/\n+/).join()) === 'English,' + Object.values(says).map(x => x._name).join());
  await p.click('#ask-list [lang=fr]'); await w(2000); ok('choosing French changes it', await first(p) === `fr / ${says.fr['Invite someone']} / Français`, await first(p));
  await p.reload(); await w(1500); ok('and it stays', /^fr/.test(await first(p)));
  await p.click('#gate-lang'); await w(400); await p.click('#ask-list [lang=en]'); await w(2000); ok('English can be chosen on a Spanish phone', await first(p) === 'en / Invite someone / English'); await p.context().close();
  // An invite's preview is in the language of whoever sent it. Anything odd is English
  const card = async (...more) => { const { code } = await (await fetch(U + '/invite', { method: 'POST', body: JSON.stringify({ payload: Buffer.from(JSON.stringify([1, 'Ana', 'e'.repeat(32), 'c0de' + 'f'.repeat(28), Date.now(), '', '', '', '', 1, 'CAFE0123456789ABCDEF77', ...more])).toString('base64url') }) })).json(); return (await fetch(U + '/i/' + code, { headers: { 'User-Agent': 'WhatsApp/2' } })).text(); };
  const has = (t, words) => t.includes(`og:title" content="${words['{0} wants to play'].replace('{0}', 'Ana')}"`) && t.includes(`og:description" content="${words['They’ve gone first, so it’s your go.']} ${words['Playing is free.']}"`);
  ok('the preview is in Spanish', has(await card('', 'es'), es)); ok('and in English for anything else', /content="Ana wants to play"/.test(await card()) && /content="Ana wants to play"/.test(await card('', '__proto__')) && /content="Ana wants to play"/.test(await card('', { a: 1 })));
  // The email with a code
  await fetch(U + '/keep/code', { method: 'POST', body: JSON.stringify({ email: 'ana@example.com', lang: 'es' }) }); const mail = await (await fetch(process.env.MAIL + '?to=ana@example.com')).json();
  ok('the email is in Spanish', new RegExp('^\\d{6}' + es['{0} is your Seven code'].slice(3) + '$').test(mail.subject) && mail.html.includes(es['Your code for Seven']) && mail.text.includes(es['It works once, for ten minutes. If you didn’t ask for it, you can ignore this email. Don’t share the code with anyone.']), mail.subject);
  // Notifications, written by sw.js, run here with a stand-in for the phone
  const shown = async words => { const got = []; const self = { addEventListener() {}, registration: { getNotifications: async () => [], showNotification: async (t, o) => { got.push(t + ' / ' + o.body); } }, clients: { matchAll: async () => [] } };
    const run = new Function('self', 'caches', 'indexedDB', fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8') + '; return arrived;')(self, { match: async () => words && { json: async () => words } }, { open() { throw new Error('none'); } });
    await run({ game: 'light', name: 'Ana', room: 'R1' }); await run({ touch: true, room: 'R1' }); return got.join(' | '); };
  ok('notifications are in Spanish', await shown(es) === `${es['Your go']} / ${es['{0}’s played, and drew you something'].replace('{0}', 'Ana')} | ${es['{0} drew you something'].replace('{0}', es['Your person'])} / ${es['Tap to see it']}`, await shown(es));
  ok('and in English without the words', await shown(null) === 'Your go / Ana’s played, and drew you something | Your person drew you something / Tap to see it', await shown(null));
  { const q = await phone('de-DE'); await q.goto(U + '/'); await w(2000); const left = () => q.evaluate(async () => { const r = await caches.match('/lang/now'); return r ? (await r.json())._name : ''; }); ok('the page leaves the words for notifications', await left() === 'Deutsch', await left());
    await q.evaluate(() => localStorage.setItem('ft-lang', 'en')); await q.reload(); await w(1500); ok('and takes them away for English', await left() === ''); await q.context().close(); }
  // With a real service worker, so it opens with no signal in the right language
  { const q = await phone('pt-BR', { serviceWorkers: 'allow' }); await q.goto(U + '/'); await w(3000); await q.reload(); await w(2000); await q.context().setOffline(true); await q.reload(); await w(2000); ok('it opens in Portuguese with no signal', /^pt/.test(await first(q)) && await q.evaluate(() => $('go-solo').textContent) === says.pt['Practise first']); await q.context().close(); }
  ok('no page errors', !errs.length, errs.join()); await b.close(); process.exit(bad ? 1 : 0); })();
