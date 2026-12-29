// An invite accepted in iPhone Safari, then Seven added to the home screen, where storage starts empty
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789' + Math.random().toString(16).slice(2, 12).toUpperCase().padEnd(10, '0'), CODE = 'c0de' + Math.random().toString(16).slice(2).padEnd(28, 'a').slice(0, 28);
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const ctx = async (seed, o = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', ...(o.ios ? { userAgent: IOS } : {}) });
    await c.addInitScript(([seed, o]) => { if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); for (const k in seed) localStorage.setItem(k, seed[k]); } sessionStorage.setItem('ft-intro', '1'); if (o.ios && !o.app) { delete window.PushManager; delete window.Notification; } if (o.app) Object.defineProperty(navigator, 'standalone', { get: () => true }); }, [seed, o]);
    const p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false)); return p; };
  const seen = { 'ft-outshine-seen3': '1' };
  // Tom goes first on a new board, for an invite
  const tom = await ctx({ ...seen, 'ft-name': 'Tom', 'ft-opening': JSON.stringify({ code: CODE, room: ROOM, name: 'Libby' }), 'ft-invites': JSON.stringify([{ code: CODE, at: Date.now(), name: 'Libby', room: ROOM, link: 'x' }]) });
  await tom.goto(U + '/?room=' + ROOM); await tom.waitForTimeout(3000);
  const tomMe = await tom.evaluate(() => me);
  await tom.evaluate(() => { agDraft = [{ x: 3, y: 3 }, { x: 2, y: 3 }].slice(0, agDue()); return agCommit(); }); await tom.waitForTimeout(2500);
  const link = await tom.evaluate(([who, code, room]) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([1, 'Tom', who, code, Date.now(), '', '', '', '', 4, room])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), [tomMe, CODE, ROOM]);
  // Libby opens it in Safari
  const saf = await ctx(seen, { ios: true });
  await saf.goto(U + '/#i=' + link); await saf.waitForTimeout(2000);
  ok('Safari shows the invite', /wants to play/.test(await saf.evaluate(() => $('ask-title').textContent)), await saf.evaluate(() => $('ask-title').textContent + ' / ' + $('ask-text').textContent + ' / ' + $('ask-yes').textContent));
  ok('nothing is kept on the server for a stranger', !(await saf.evaluate(() => localStorage.getItem('ft-carry'))));
  await saf.evaluate(() => $('ask-yes').click()); ok('it waits for a name', await saf.evaluate(() => people.length === 0)); await saf.fill('#ask-name', 'Libby'); await saf.evaluate(() => $('ask-yes').click()); await saf.waitForTimeout(5000);
  let s = await saf.evaluate(() => ({ people: people.map(p => p.name), me, mine: !!ag && agMyTurn(), href: $('manifest').getAttribute('href') }));
  ok('Safari: Tom is added and it is her go', s.people[0] === 'Tom' && s.mine); ok('icon address carries the code', /carry=[0-9a-f]{32}/.test(s.href));
  // Add to Home Screen: empty storage, opened at start_url
  const start = await saf.evaluate(async () => (await (await fetch($('manifest').href)).json()).start_url); console.log('   icon opens', start.replace(/carry=\w+/, 'carry=…'));
  await saf.context().close();
  const app = await ctx(seen, { ios: true, app: true }); await app.goto(new URL(start, U + '/').href); await app.waitForTimeout(3500);
  let a = await app.evaluate(() => ({ people: people.map(p => p.name), me, home: atHome, url: location.search, orb: $('orbs').innerText, bar: $('install').hidden ? '' : $('install-text').textContent, msg: $('label').textContent, carry: carryCode() }));
  ok('app: same person, Tom in her list', a.me === s.me && a.people[0] === 'Tom' && a.home, JSON.stringify(a)); ok('code gone from the address', !/carry/.test(a.url));
  await app.evaluate(() => [...document.querySelectorAll('.orb')].find(o => o.innerText.includes('Tom')).click()); await app.waitForTimeout(4000);
  ok('app: the game is there and it is her go', await app.evaluate(() => !!ag && agMyTurn() && ag.stones.length === 2));
  await app.evaluate(() => { const free = []; for (let x = 0; x < 7; x++) if (!ag.stones.some(s => s.x === x && s.y === 3)) free.push({ x, y: 3 }); agDraft = free.slice(0, agDue()); return agCommit(); }); await app.waitForTimeout(2500);
  await tom.goto(U + '/'); await tom.waitForTimeout(4000);
  ok('Tom sees Libby in his list', (await tom.evaluate(() => people[0] && people[0].name)) === 'Libby', await tom.evaluate(() => $('orbs').innerText.replace(/\n/g, ' ')));
  await tom.goto(U + '/?room=' + ROOM); await tom.waitForTimeout(3500); ok('Tom sees her go, and it is his turn', await tom.evaluate(() => ag.stones.length > 2 && agMyTurn()), await tom.evaluate(() => 'lights ' + ag.stones.length));
  // reopening from the icon, and a second use of the code
  await app.goto(new URL(start, U + '/').href); await app.waitForTimeout(2000); ok('reopening the icon changes nothing', await app.evaluate(x => me === x && people.length === 1, s.me));
  const thief = await ctx({}, { ios: true, app: true }); await thief.goto(new URL(start, U + '/').href); await thief.waitForTimeout(2000); ok('the code works once', await thief.evaluate(() => people.length === 0));
  const br = await ctx({}, { ios: true }); await br.goto(new URL(start, U + '/').href); await br.waitForTimeout(1500); ok('and never in a plain browser', await br.evaluate(() => people.length === 0));
  // Android untouched
  const and = await ctx({ 'ft-people': JSON.stringify([{ name: 'Tom', room: ROOM, who: tomMe }]) }); await and.goto(U + '/'); await and.waitForTimeout(1500); ok('Android is left alone', await and.evaluate(() => !localStorage.getItem('ft-carry') && $('manifest').getAttribute('href') === 'manifest.json'));
  // invite link added to the home screen before saying yes still works
  const inv = await and.evaluate(async i => (await (await fetch('manifest.json?i=' + i)).json()).start_url, link); ok('invite icons still open the invite', inv === './?i=' + link);
  // Inviting from Safari, where there are no notifications
  const inviter = await ctx(seen, { ios: true }); await inviter.goto(U + '/'); await inviter.waitForTimeout(2000); await inviter.evaluate(() => addSomeone()); await inviter.fill('#ask-name', 'Libby'); await inviter.click('#ask-yes'); await inviter.waitForTimeout(300);
  ok('Safari can invite someone', /Who would you like to play/.test(await inviter.evaluate(() => $('ask-title').textContent))); await inviter.fill('#ask-name', 'Tom'); await inviter.click('#ask-yes'); await inviter.waitForTimeout(4500);
  ok('and goes straight to the first go', await inviter.evaluate(() => invites.length === 1 && /\/i\//.test(invites[0].link) && boardOn() && agMyTurn()));
  await inviter.evaluate(() => { agDraft = [{ x: 3, y: 3 }, { x: 2, y: 3 }]; return agCommit(); }); await inviter.click('#skip'); await inviter.waitForFunction(() => /Ready to send/.test($('ask-title').textContent), null, { timeout: 15000 }).catch(() => {}); ok('then the link is ready', /Ready to send to Tom/.test(await inviter.evaluate(() => $('ask-title').textContent)) && /works for 7 days/.test(await inviter.evaluate(() => $('ask-text').textContent)), await inviter.evaluate(() => $('ask-text').textContent));
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
