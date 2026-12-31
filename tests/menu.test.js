// The three dots on someone's board: rename them, give up, or remove them
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS, fs = require('fs');
const hex = n => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const until = async (p, f, ms = 12000) => { for (let i = 0; i < ms / 200; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(200); } return false; };
  const open = async ({ w = 390, h = 844, bot = false, lang = 'en', name = 'Libby', room = hex(26).toUpperCase(), me = hex(32), who = hex(32), as = 'Tom', wait = true } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false)); Object.assign(p, { room, me, who });
    await p.addInitScript(([room, who, me, lang, name, as]) => { sessionStorage.setItem('ft-intro', '1'); if (localStorage.getItem('zz')) return; for (const [k, v] of Object.entries({ zz: '1', 'ft-name': as, 'ft-me': me, 'ft-lang': lang, 'ft-outshine-seen3': '1', 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', 'ft-people': JSON.stringify([{ name, room, who, colour: 4 }]) })) localStorage.setItem(k, v); }, [room, who, me, lang, name, as]);
    await p.goto(U + (bot ? '/?bot' : '/?go&room=' + room)); if (wait) await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 }); return p; };
  // A game that's under way, saved as if they'd just had their go
  const set = (p, more = {}) => p.evaluate(async more => { const them = agOther(), rows = ['.......', '..1....', '..10...', '1101001', '...01..', '....0..', '.......'];
    ag = { ...ag, began: Date.now() - 1000, turn: me, phase: 'place', starter: them, middle: true, bright: ['3,3', '0,1', '5,1', '2,5', '6,5', '1,6', '4,0'], last: ['3,2'], ...more, stones: rows.flatMap((r, y) => [...r].map((v, x) => v === '.' ? null : { x, y, who: v === '1' ? me : them, c: v === '1' ? 0 : 4 }).filter(Boolean)) }; agDraft = []; await saveAg(ag); agShowAll(); }, more);
  const saved = p => p.evaluate(async r => { const k = boardKey(r), a = await boxed([], [k]); return read(a.got[k] || ""); }, p.room);
  const items = p => p.evaluate(() => $('menu').hidden ? '' : [...$('menu-list').children].filter(e => !e.hidden).map(e => e.textContent).join(' / ')), title = p => p.evaluate(() => $('ask').hidden ? '' : $('ask-title').textContent);
  const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const p = await open(); await set(p); if (SHOTS) await p.waitForTimeout(3000); await shot(p, 'board');
  ok('the dots are there instead of the flag', await p.evaluate(() => !$('more').hidden && $('retire').hidden));
  await p.click('#more'); ok('they open the menu', await items(p) === 'Rename Libby / Give up this game / Remove Libby', await items(p)); await shot(p, 'menu');
  await p.mouse.click(60, 500); ok('a tap elsewhere closes it, and plays nothing', !await items(p) && await p.evaluate(() => !agDraft.length));
  await p.click('#more'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('so does back, and the board stays', !await items(p) && await p.evaluate(() => boardOn() && document.activeElement === $('more')), await p.evaluate(() => document.activeElement.id));
  await p.click('#more'); await p.click('#menu-rename'); ok('rename asks for a name', await title(p) === 'Libby' && !await items(p)); await shot(p, 'rename');
  // They arrive while it's open, which replaces their details
  await p.evaluate(() => { people[0] = { ...people[0] }; person = people[0]; }); await p.fill('#ask-name', 'Lib'); await p.click('#ask-yes');
  ok('and the new name shows straight away', await p.evaluate(() => $('ask').hidden && load('ft-people')[0].called === 'Lib' && /Lib(?!by)/.test($('trail-note').textContent)), await p.textContent('#trail-note'));
  await p.click('#more'); await p.click('#menu-retire'); ok('give up asks first', await title(p) === 'Give up this game?'); await shot(p, 'give-up'); await p.click('#ask-no'); ok('and Not now keeps the game', await p.evaluate(() => boardOn() && ag.phase === 'place'));
  await p.click('#more'); await p.click('#menu-remove'); ok('remove asks first', await title(p) === 'Remove Lib?'); await shot(p, 'remove'); await p.click('#ask-no'); ok('and Not now keeps them', await p.evaluate(() => people.length === 1 && boardOn()));
  await p.click('#more'); await p.click('#menu-retire'); await p.click('#ask-yes'); await until(p, () => ag.phase === 'done'); await p.waitForTimeout(500); await p.click('#more'); ok('after a game there’s nothing to give up', await items(p) === 'Rename Lib / Remove Lib', await items(p)); await shot(p, 'over'); await p.context().close();

  // Removing someone who's on the board with you: you go home, they win and are shown so
  const room = hex(26).toUpperCase(), A = hex(32), B = hex(32), tom = await open({ room, me: A, who: B }); await set(tom);
  const lib = await open({ room, me: B, who: A, name: 'Tom', as: 'Libby', wait: false }); await until(lib, () => together && !!ag); await until(tom, () => together && boardOn()); await until(lib, () => boardOn());
  await tom.click('#more'); await tom.click('#menu-remove'); await tom.click('#ask-yes');
  ok('you’re back on the first screen without them', await until(tom, () => (atHome || !$('gate').hidden) && !people.length && $('ask').hidden && !boardOn()));
  ok('and they see they’ve won', await until(lib, () => ag && ag.phase === 'done' && ag.winner === me), await lib.evaluate(() => ag && [ag.phase, ag.winner]));
  await tom.waitForTimeout(500); await tom.reload(); await tom.waitForTimeout(1500); ok('they stay gone', await tom.evaluate(() => !people.length)); const d = await saved(lib); ok('the game’s saved as given up', d.gaveUp === A && d.winner === B); await tom.context().close(); await lib.context().close();

  const bot = await open({ bot: true }); ok('the computer just has the flag', await bot.evaluate(() => $('more').hidden && !$('retire').hidden)); await bot.context().close();
  // It fits on every screen, clear of the edges and of ?
  for (const [w, h, lang, name] of [[320, 460, 'de', 'Maximiliane-Charlotte'], [320, 568, 'es', 'Libby'], [1440, 900, 'en', 'Libby']]) { const q = await open({ w, h, lang, name }); await set(q); await q.click('#more'); await q.waitForTimeout(250);
    const r = await q.evaluate(() => { const m = $('menu-list').getBoundingClientRect(), a = $('more').getBoundingClientRect(), k = $('help').getBoundingClientRect(); return { in: m.left >= 0 && m.right <= innerWidth && m.top >= 0 && m.bottom <= innerHeight, clear: m.bottom <= a.top || m.top >= a.bottom, apart: a.right <= k.left }; });
    ok(`the menu fits at ${w}×${h}`, r.in && r.clear && r.apart, r); await shot(q, `menu-${w}x${h}`); await q.context().close(); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
