// Someone new takes up an invite: a name, a short lesson and straight to their go. Notifications come after, and can't get in the way
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS;
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : JSON.stringify(x)); if (!v) bad++; };
  const make = async (seed = {}, push) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(([s, push]) => { sessionStorage.setItem('ft-intro', '1'); if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); for (const k in s) localStorage.setItem(k, s[k]); }
      if (push) { let now = 'default'; Object.defineProperty(Notification, 'permission', { get: () => now }); Notification.requestPermission = async () => now = 'granted'; } }, [seed, push]); return p; };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/join-${n}.png` }); } };
  const until = async (p, f, ms = 12000) => { for (let i = 0; i < ms / 200; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(200); } return false; };
  const go = async p => { await p.evaluate(() => { let d = []; for (let i = 0; i < agDue(); i++) { agDraft = d; const o = agOpen(agView()), q = o[Math.floor(o.length / 2)]; d = [...d, { x: q.x, y: q.y }]; } agDraft = d; agShowAll(); }); await p.waitForTimeout(200); await p.evaluate(() => confirmMove()); };
  const tom = await make({ 'ft-name': 'Tom', 'ft-outshine-seen3': '1' }); await tom.goto(U + '/'); await tom.waitForTimeout(1500);
  await tom.click('#invite-first'); await tom.fill('#ask-name', 'Libby'); await tom.click('#ask-yes'); await until(tom, () => boardOn() && agMyTurn()); await go(tom); await until(tom, () => /Ready to send/.test($('ask-title').textContent));
  const link = (await tom.evaluate(() => invites[0].link)).replace(/^https?:\/\/[^/]+/, U);

  await tom.goto(U + '/privacy');   // Tom's app is closed

  const lib = await make({}, true); await lib.goto(link); await until(lib, () => /wants to play/.test($('ask-title').textContent)); await shot(lib, 'invite');
  await lib.click('#ask-yes'); ok('it waits for a name', await lib.evaluate(() => people.length === 0)); await lib.fill('#ask-name', 'Libby'); await lib.click('#ask-yes');
  ok('then straight to the lesson, with nothing asked', await until(lib, () => !!lesson && people.length === 1 && $('ask').hidden)); await shot(lib, 'lesson');
  ok('three short steps', await lib.evaluate(() => $('lesson-dots').children.length === 3)); for (let i = 0; i < 3; i++) { await lib.click('#lesson-next'); if (i === 1) await shot(lib, 'stars'); }
  ok('and it is her go', await until(lib, () => boardOn() && agMyTurn() && !lesson)); await lib.click('#help'); ok('? still has the whole lesson', await lib.evaluate(() => $('lesson-dots').children.length === 6)); await lib.click('#lesson-skip'); await lib.waitForTimeout(1500); ok('nothing covers whose go it is', await lib.evaluate(() => !($('label').classList.contains('on') && /connected/.test($('label').textContent)))); await shot(lib, 'board');
  await go(lib); await until(lib, () => !!drawing); await lib.evaluate(() => skipDraw());
  ok('notifications are asked about once she is waiting', await until(lib, () => atHome && !$('ask').hidden && /hear from Tom/.test($('ask-title').textContent))); await shot(lib, 'notify');
  // This browser never finishes setting them up, which used to leave a dead button
  await lib.click('#ask-yes'); ok('a phone that never answers is not a dead end', await until(lib, () => /didn’t work/.test($('ask-title').textContent) && !$('ask-yes').disabled, 16000)); await lib.click('#ask-yes'); await lib.waitForTimeout(3500);
  ok('and it is not asked again', await lib.evaluate(() => $('ask').hidden));
  // The yes got there but the answer was lost: opening the link again still lets the same person in, and nobody else
  await lib.evaluate(() => { people = []; save(); store.del('ft-used'); }); await lib.goto(U + '/privacy'); await lib.goto(link); await until(lib, () => /wants to play/.test($('ask-title').textContent)); await lib.click('#ask-yes'); ok('a lost answer can be tried again', await until(lib, () => people.length === 1 && boardOn()));
  const other = await make({ 'ft-name': 'Eve' }); await other.goto(link); await until(other, () => /wants to play/.test($('ask-title').textContent) || /already|run out|open/.test($('ask-title').textContent)); if (/wants/.test(await other.evaluate(() => $('ask-title').textContent))) await other.click('#ask-yes'); ok('but nobody else', await until(other, () => /already been used|run out|didn’t open/.test($('ask-title').textContent)), await other.evaluate(() => $('ask-title').textContent));
  await tom.goto(U + '/'); await until(tom, () => people.length === 1); await tom.goto(U + '/?room=' + await tom.evaluate(() => people[0].room)); await until(tom, () => boardOn()); await tom.evaluate(() => store.set('ft-praise', '[]'));
  // Two people's lights are always easy to tell apart
  ok('colours too alike are swapped', await tom.evaluate(() => { for (const mine of [0, 1, 2, 3, 4, 5, 6]) { myColour = mine; for (let c = 0; c < 7; c++) { theirColour = c; const t = agTheirs(c); if (t === mine || !CLEAR[mine].includes(t) || !CLEAR[t].includes(mine)) return false; } } myColour = 0; theirColour = 1; return agTheirs(1) === 3 && agTheirs(4) === 4; }));
  if (SHOTS) for (const [mine, c, n] of [[0, 1, 'amber'], [4, 0, 'blue']]) { await tom.evaluate(([mine, c]) => { $('ask').hidden = true; myColour = mine; theirColour = c; earned = [0, 1, 2, 3, 4, 5, 6]; tint(); const rows = ['1101000', '1100110', '0111100', '1100110', '1001100', '..00111', '...0110']; ag = { ...ag, last: ['4,5', '5,5', '6,5'], turn: me, starter: me, bright: ['1,1', '4,2', '6,0', '0,5', '2,6', '5,5', '3,1'], stones: rows.flatMap((r, y) => [...r].flatMap((v, x) => v === '.' ? [] : [{ x, y, who: v === '1' ? me : 'them', c: v === '1' ? mine : c }])) }; agShowAll(); }, [mine, c]); await shot(tom, 'colours-' + n); await tom.evaluate(() => { document.body.dataset.card = ''; const i = new Image(); i.id = 'cardpic'; i.src = resultCard().toDataURL(); i.style = 'position:fixed;inset:0;width:390px;z-index:99'; document.body.append(i); }); await shot(tom, 'card-' + n); await tom.evaluate(() => $('cardpic').remove()); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
