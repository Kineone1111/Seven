// Playing without seeing the board: a real button on each square, each go read out, dialogs that take you with them, and zoom
const { launch, U } = require('./lib');
const ROOM = 'ABCDEF0123456789ABCDEF0123', WHO = 'abcd1234abcd1234';
(async () => {
  const b = await launch(); let bad = 0;
  const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const open = async (path, more = {}, seen = true) => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', ...more })).newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.route('**/box', r => r.fulfill({ json: { got: {}, took: {}, kept: (r.request().postDataJSON().put || []).map(x => x.k) } }));
    await p.addInitScript(([ROOM, WHO, seen]) => { if (seen) localStorage.setItem('ft-outshine-seen3', '1'); sessionStorage.setItem('ft-intro', '1'); localStorage.setItem('ft-people', JSON.stringify([{ name: 'Ann', room: ROOM, who: WHO, colour: 4 }])); }, [ROOM, WHO, seen]);
    await p.goto(U + path); return p;
  };
  const ready = p => p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 });
  const said = p => p.evaluate(() => $('aloud').textContent), at = p => p.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.id);
  const label = (p, x, y) => p.evaluate(([x, y]) => agSquare({ x, y }).getAttribute('aria-label'), [x, y]);

  // Against a person, with the board as it comes back after their go
  let p = await open('/?go&room=' + ROOM); await ready(p);
  const theirGo = (stones, last, more = {}) => p.evaluate(([stones, last, more]) => { const s = ([x, y, mine, t]) => ({ x, y, who: mine ? me : person.who, c: mine ? 0 : 4, ...(t ? { t } : {}) });
    ag = { ...ag, starter: me, turn: me, phase: 'place', middle: true, bright: ['3,3', '0,0'], stones: stones.map(s), last, ...more }; agDraft = []; agTold = ''; agShowAll(); }, [stones, last, more]);
  await theirGo([[2, 3, 1], [3, 3, 0, 1], [4, 3, 0], [5, 3, 0]], ['4,3', '5,3']);
  ok('their go is read out', await said(p) === 'Ann placed lights at row 4 column 5 and row 4 column 6. Your light at row 4 column 4 is theirs now.', await said(p));
  ok('there are 49 squares', await p.getByRole('group', { name: 'The board' }).getByRole('button').count() === 49);
  ok('each says what’s on it', await label(p, 2, 3) === 'Row 4 column 3, your light' && await label(p, 3, 3) === 'Row 4 column 4, Ann’s light on a star' && await label(p, 0, 0) === 'Row 1 column 1, empty star' && await label(p, 6, 3) === 'Row 4 column 7, empty');
  ok('and whether you can play there', await p.evaluate(() => agSquare({ x: 6, y: 3 }).getAttribute('aria-disabled') === 'false' && agSquare({ x: 0, y: 0 }).getAttribute('aria-disabled') === 'true'));
  ok('the score is read with names first', await p.evaluate(() => /^You: \d+, Ann: \d+$/.test(document.querySelector('.players').getAttribute('aria-label'))));
  // A whole go from the keyboard
  await p.evaluate(() => document.activeElement.blur()); for (let i = 0; i < 6 && !/^Row/.test(await at(p)); i++) await p.keyboard.press('Tab');
  ok('Tab reaches the board', /^Row 4 column 4/.test(await at(p)), await at(p));
  await p.keyboard.press('Enter'); ok('a taken square says so', await p.evaluate(() => $('label').textContent) === 'Pick an empty square');
  for (const k of ['ArrowUp', 'Enter']) await p.keyboard.press(k); ok('and so does one that isn’t open', await p.evaluate(() => $('label').textContent + agDraft.length) === 'Fill the middle row first0');
  for (const k of ['ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']) await p.keyboard.press(k); ok('arrows stop at the edge', /^Row 4 column 7/.test(await at(p)), await at(p));
  await p.keyboard.press('Space'); ok('a light goes down', await said(p) === 'Light placed at row 4 column 7.' && await at(p) === 'Row 4 column 7, your new light', await said(p));
  await p.keyboard.press('Space'); ok('and comes back', await said(p) === 'Light taken back from row 4 column 7.' && await p.evaluate(() => agDraft.length) === 0, await said(p));
  // Once the middle row's full, one that turns theirs
  await theirGo([[0, 3, 1], [1, 3, 1], [2, 3, 1], [3, 3, 1], [4, 3, 1], [5, 3, 1], [6, 3, 1], [1, 1, 0], [1, 0, 1]], ['1,1']);
  const key = async (x, y) => { await p.evaluate(([x, y]) => agSquare({ x, y }).focus(), [x, y]); await p.keyboard.press('Enter'); };
  await key(0, 1); ok('it says what turned', await said(p) === 'Light placed at row 2 column 1. The light at row 2 column 2 is yours now.', await said(p));
  await key(5, 5); await key(6, 5); ok('it says what’s next', /Next, confirm your go\.$/.test(await said(p)), await said(p));
  await p.focus('#confirm'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ok('the go is played', await p.evaluate(() => ag.stones.length === 12 && !agMyTurn()));
  await p.context().close();

  // Against the computer, from the keyboard, until its answer is read out
  p = await open('/?bot'); await ready(p);
  await p.evaluate(() => { ag = { ...ag, starter: me, turn: me, stones: [], phase: 'place' }; botBusy = false; agDraft = []; agShowAll(); });
  for (const x of [2, 3]) { await p.evaluate(x => agSquare({ x, y: 3 }).focus(), x); await p.keyboard.press('Enter'); }
  await p.focus('#confirm'); await p.keyboard.press('Enter'); ok('after confirming you’re back on the board', /^Row 4 column 4/.test(await at(p)), await at(p));
  await p.waitForFunction(() => agMyTurn(), null, { timeout: 60000 }); ok('the computer’s go is read out', /placed lights at row 4 column \d, row 4 column \d and row 4 column \d\./.test(await said(p)), await said(p));
  // A mouse still places one light, not two that cancel out
  const c = await p.evaluate(() => { const q = agOpen(agView())[0], g = agGeom(); return agCentre(g, q.x, q.y); });
  await p.mouse.click(c.x, c.y); await p.waitForTimeout(200); ok('a click places one light', await p.evaluate(() => agDraft.length) === 1); await p.context().close();
  p = await open('/?bot', { isMobile: true, hasTouch: true }); await ready(p);
  await p.evaluate(() => { ag = { ...ag, starter: me, turn: me, stones: [], phase: 'place' }; agDraft = []; agShowAll(); });
  const d = await p.evaluate(() => agCentre(agGeom(), 2, 3)); await p.touchscreen.tap(d.x, d.y); await p.waitForTimeout(400); ok('and so does a tap', await p.evaluate(() => agDraft.length) === 1);
  // Two fingers zoom on the board, without playing anything or changing its size
  const cdp = await p.context().newCDPSession(p), was = await p.evaluate(() => [w, h]);
  const pinch = async () => { const t = (type, gap) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap ? [{ x: 195 - gap, y: 420, id: 0 }, { x: 195 + gap, y: 420, id: 1 }] : [] }); await t('touchStart', 30); for (let g = 40; g <= 120; g += 10) await t('touchMove', g); await t('touchEnd'); await p.waitForTimeout(400); return p.evaluate(() => visualViewport.scale); };
  const z = await pinch(); ok('two fingers zoom in on the board', z > 1.5, z); ok('and nothing else changes', await p.evaluate(([W, H]) => w === W && h === H && agDraft.length === 1, was));
  await p.context().close();
  p = await open('/?go&room=' + ROOM, { isMobile: true, hasTouch: true }); await ready(p);
  await p.evaluate(() => { drawing = { start: 0, now: new Map(), all: [], preview: false }; agShowAll(); }); ok('but not while they’re drawing', await p.evaluate(() => !document.documentElement.classList.contains('zoom') && $('squares').hidden)); await p.context().close();

  // Dialogs
  p = await open('/'); await p.waitForTimeout(1500); await p.focus('.orb.me'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  ok('your profile takes you with it', await p.evaluate(() => document.activeElement.id === 'me' && $('home').inert && $('bot').inert));
  await p.focus('#me-lang'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); ok('and so does a question on top of it', await p.evaluate(() => document.activeElement.id === 'ask' && $('me').inert));
  await p.focus('#ask-no'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); ok('closing it goes back to the profile', await p.evaluate(() => document.activeElement.id === 'me-lang' && !$('me').inert), await at(p));
  await p.focus('#me-done'); await p.keyboard.press('Enter'); await p.waitForTimeout(1200); ok('and then to your light', await p.evaluate(() => document.activeElement.classList.contains('me') && !$('home').inert)); await p.context().close();
  p = await open('/?bot', {}, false); await ready(p); await p.waitForTimeout(300);
  ok('the lesson takes you with it', await p.evaluate(() => !!lesson && document.activeElement.id === 'lesson' && $('squares').inert));
  await p.focus('#lesson-skip'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); ok('and gives the board back', await p.evaluate(() => !$('squares').inert && !$('squares').hidden)); await p.context().close();
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
