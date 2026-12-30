// The picture you share when a game ends: the board as it looks in the game, the score, and a way to find Seven
const { launch, U } = require('./lib'), fs = require('fs'), SHOTS = process.env.SHOTS;
const WHO = 'abcd1234abcd1234', BRIGHT = ['2,2', '5,1', '0,1', '5,4', '1,5', '4,6', '3,0'], ROWS = ['1101000', '1110000', '1111001', '1101011', '0111011', '0011110', '0011100'];
(async () => {
  const b = await launch(); let bad = 0, n = 0; const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, v ? '' : JSON.stringify(x)); if (!v) bad++; };
  const open = async ({ w = 390, h = 844, won = true, gaveUp = false, mine = 0, theirs = 5, lang = 'en', rows = ROWS } = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 1000, hasTouch: w < 1000, serviceWorkers: 'block' }), p = await c.newPage(), room = 'CCCCCC0123456789ABCDEF' + (1000 + ++n); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.route('**/box', r => r.fulfill({ json: { got: {}, took: {}, kept: (r.request().postDataJSON().put || []).map(x => x.k) } }));
    await p.addInitScript(([room, WHO, mine, theirs, lang]) => { sessionStorage.setItem('ft-intro', '1'); for (const [k, v] of Object.entries({ 'ft-lang': lang, 'ft-name': 'Tom', 'ft-outshine-seen3': '1', 'ft-colour': String(mine), 'ft-people': JSON.stringify([{ name: 'Libby', room, who: WHO, colour: theirs }]) })) localStorage.setItem(k, v); }, [room, WHO, mine, theirs, lang]);
    await p.goto(U + '/?go&room=' + room); await p.waitForFunction(() => !!ag && boardOn(), null, { timeout: 15000 });
    await p.evaluate(([won, gaveUp, mine, theirs, rows, bright, WHO]) => { myColour = mine; theirColour = theirs; tint(); ag = { ...ag, starter: me, turn: me, phase: 'done', head: 2, bright, last: [], winner: won ? me : WHO, gaveUp: gaveUp ? WHO : undefined, stones: rows.flatMap((r, y) => [...r].map((v, x) => v === '.' ? null : { x, y, who: (v === '1') === won ? me : WHO, c: v === '1' ? mine : theirs }).filter(Boolean)) }; agShowAll(); }, [won, gaveUp, mine, theirs, rows, BRIGHT, WHO]);
    await p.waitForTimeout(700); return p;
  };
  const save = async (p, name) => { if (SHOTS) fs.writeFileSync(`${SHOTS}/share-${name}.png`, Buffer.from((await p.evaluate(async () => (await resultCard()).toDataURL())).split(',')[1], 'base64')); };

  // How bright the picture is around a square, and whether the game on screen was left as it was
  const look = p => p.evaluate(async () => {
    const before = [w, h, fadeMul, agSeen], said = [], real = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, x) { said.push([String(t), x - this.measureText(t).width / 2 > 20]); return real.apply(this, arguments); };
    const cv = await resultCard(); CanvasRenderingContext2D.prototype.fillText = real;
    const at = (x, y) => [...cv.getContext('2d').getImageData(106 + (x + 0.5) * 124 + 15, 316 + (y + 0.5) * 124 + 15, 1, 1).data];
    return { size: [cv.width, cv.height].join(), said: said.map(s => s[0]), fits: said.every(s => s[1]), mine: at(0, 0), theirs: at(4, 0), corner: [...cv.getContext('2d').getImageData(1, 1348, 1, 1).data], same: w === before[0] && h === before[1] && fadeMul === before[2] && agSeen === before[3] && gl.getParameter(gl.VIEWPORT)[2] === c.width && !gl.getError() };
  });
  const p = await open(); await save(p, 'won'); if (SHOTS) await p.screenshot({ path: SHOTS + '/share-screen.png' });
  let r = await look(p);
  ok('it says I won, with both scores and where to find Seven', r.said[0] === 'I won' && r.said.includes('38') && r.said.includes('27') && r.said.some(t => /feelseven\.com/.test(t)), r);
  ok('it names nobody', !/Libby|Tom/.test(r.said.join()), r.said);
  ok('the lights are there in both colours', r.size === '1080,1350' && r.mine[0] > r.mine[2] + 60 && r.theirs[1] > r.theirs[0] + 30 && r.corner[3] === 255 && r.corner[0] < 20, r);
  ok('the game on screen isn’t disturbed', r.same, r);
  // What reaches the share sheet
  const sent = await p.evaluate(async () => { let n = 0, got; navigator.canShare = () => true; navigator.share = async d => { n++; got = d; }; $('share-result').click(); $('share-result').click(); for (let i = 0; i < 100 && !got; i++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 300)); return { n, text: got.text, type: got.files[0].type, big: got.files[0].size }; });
  ok('sharing sends the picture once, with a link', sent.n === 1 && sent.text === 'A game for two. ' + U && sent.type === 'image/png' && sent.big > 1e5, sent);
  const saved = p.waitForEvent('download', { timeout: 8000 }).then(d => d.suggestedFilename(), () => ''); await p.evaluate(() => { navigator.canShare = undefined; $('share-result').click(); }); ok('without a share sheet it’s saved instead', await saved === 'seven-result.png');
  await p.context().close();

  for (const [name, o, first, score] of [['lost', { won: false, mine: 4, theirs: 6 }, 'I lost', true], ['gaveup', { gaveUp: true, mine: 2, theirs: 4, rows: ['.......', '..1....', '.11.0..', '1110010', '..1..0.', '.......', '.......'] }, 'I won', false], ['german', { lang: 'de', won: false, mine: 3, theirs: 4 }, 'Ich hab verloren', true]]) {
    const q = await open(o); await save(q, name); r = await look(q); ok(`${name}: the right words, and they fit`, r.said[0] === first && r.fits && r.said.includes('–') === score, r); await q.context().close(); }
  // The button is clear of everything else at the bottom, Dance included
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [1440, 900]]) for (const lang of ['en', 'de', 'es', 'fr', 'pt']) { const q = await open({ w, h, lang }); if (SHOTS && lang === 'en') await q.screenshot({ path: `${SHOTS}/share-screen-${w}.png` });
    const clash = await q.evaluate(() => { const box = id => $(id).getBoundingClientRect(), s = box('share-result'), g = agGeom(); $('dance').hidden = false; return ['stars', 'help', 'dance'].filter(id => { const o = box(id); return s.left < o.right && o.left < s.right && s.top < o.bottom && o.top < s.bottom; }).concat(s.width < 28 || s.right > innerWidth ? 'edge' : [], s.top < g.top + g.cell * 7 && s.left < g.left + g.cell * 7 && s.right > g.left ? 'board' : []); });
    ok(`the button has room, ${w} by ${h}, ${lang}`, !clash.length, clash); await q.context().close(); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
