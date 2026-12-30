// Every main screen at awkward sizes: nothing off screen, covered or running into the board
// SPEAK runs it in other languages too, at the sizes in FIT (see languages-screens.test.js)
const { launch, U } = require('./lib'), speak = (process.env.SPEAK || 'en').split(','), fit = (process.env.FIT || '').split(',').filter(Boolean), w = ms => new Promise(r => setTimeout(r, ms));
const sizes = { 'small iPhone in Safari': [320, 460], 'iPhone SE in Safari': [375, 553], 'small Android': [360, 640], 'iPhone 16': [393, 852], 'sideways': [844, 390], 'laptop': [1366, 768], 'small window': [1000, 640], 'desktop': [1920, 912] };
const R = 'FACE0123456789ABCDEF0', names = ['Lib', 'Maximiliana Rose', 'Phil', 'Emily', 'Bartholomew Smith', 'Jo'];
const people = names.map((name, i) => ({ name, room: R + '1234' + i, who: 'abcd1234abcd123' + i, colour: i + 1 }));
const find = `(() => { if (getComputedStyle($('upright')).display !== 'none') return innerWidth > innerHeight * 1.5 ? [] : ['asked to turn when upright']; const out = [], seen = [...document.querySelectorAll('button, a, input')].filter(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && s.visibility !== 'hidden' && +s.opacity > .05 && e.getClientRects().length; });
  const top = document.elementsFromPoint(innerWidth / 2, innerHeight / 2);
  const layer = ['ask', 'me', 'lesson'].map(i => $(i)).find(e => e && !e.hidden && e.getClientRects().length && getComputedStyle(e).display !== 'none');
  for (const e of seen) { if (layer && !layer.contains(e)) continue; const n = (e.textContent.trim() || e.placeholder || e.getAttribute('aria-label') || e.id).slice(0, 22); let r = e.getBoundingClientRect(); const fits = () => r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
    if (!fits()) { e.scrollIntoView({ block: 'center' }); r = e.getBoundingClientRect(); if (!fits()) { out.push('off screen: ' + n + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round)); continue; } }
    const under = () => document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); let h = under(); if (h && h.id === 'me-done' && h !== e) { e.scrollIntoView({ block: 'center' }); r = e.getBoundingClientRect(); h = under(); }   // Done stays put while the profile scrolls behind it
    if (h && h !== e && !e.contains(h) && !h.contains(e)) out.push('covered: ' + n + ' by ' + (h.id || h.className || h.tagName)); }
  const texts = [...document.querySelectorAll('#trail-note.on, #trail-note:not([hidden]), #label.on')].filter(e => +getComputedStyle(e).opacity > .3 && e.textContent && e.getClientRects().length).flatMap(e => { const q = document.createRange(); q.selectNodeContents(e); return [...q.getClientRects()].map(r => [e.id, r]); });
  if (!layer) { for (const [n, r] of texts) for (const e of seen) { const b = e.getBoundingClientRect(); if (e.id !== 'dance' && r.left < b.right - 2 && r.right > b.left + 2 && r.top < b.bottom - 2 && r.bottom > b.top + 2) out.push('text over button: ' + n + ' / ' + (e.id || e.textContent.slice(0, 15))); }
  if (ag && boardOn()) { const g = agGeom(); for (const [n, r] of texts) if (r.bottom > g.top + 2 && r.top < g.top + g.cell * 7 && r.right > g.left + 2 && r.left < g.left + g.cell * 7 - 2) out.push(n + ' runs ' + Math.round(r.bottom - g.top) + 'px into the board'); if (g.left < 0 || g.left + g.cell * 7 > innerWidth || g.top + g.cell * 7 > innerHeight) out.push('board off screen'); for (const e of seen) { if (e.closest('#squares')) continue; const b = e.getBoundingClientRect(); if (b.top < g.top + g.cell * 7 - 2 && b.bottom > g.top + 2 && b.right > g.left + 2 && b.left < g.left + g.cell * 7 - 2) out.push('button on the board: ' + (e.id || e.textContent.slice(0, 15))); } } }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('scrolls sideways'); return out; })()`;
const screens = {
  first: [null, '/', ''], home: [people, '/', ''],
  profile: [people, '/', 'openMe()'], board: [people, '/?go&room=' + R + '12340', `ag = { ...ag, starter: person.who, turn: me, stones: [{ x: 3, y: 3, who: person.who, c: 4 }, { x: 2, y: 3, who: person.who, c: 4 }] }; online.add(roomKey); agShowAll()`],
  'board, ready to send': [people, '/?go&room=' + R + '12340', `ag = { ...ag, starter: person.who, turn: me, stones: [{ x: 3, y: 3, who: person.who, c: 4 }, { x: 2, y: 3, who: person.who, c: 4 }] }; agDraft = [{ x: 4, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 3 }]; agShowAll()`],
  'drawing': [people, '/?go&room=' + R + '12340', 'startDraw()'],
  'pay': [people, '/', `buySeven(tr\`Draw with \${'Lib'} again?\`, tr\`You’ve had today’s free light drawing, and there’s another tomorrow. It’s always free when \${'Lib'} starts one with you.\`, tr('Wait until tomorrow'))`],
  'name with keyboard': [null, '/', `ask(tr('{0} wants to play', 'Tom'), tr('They’ve gone first, so it’s your go.') + '\\n' + tr('Playing is free.'), tr('Take your go'), true, null)`, 0.56],
  language: [people, '/', `openMe(); $('me-lang').click()`],
  'how to play': [people, '/?go&room=' + R + '12340', `$('lesson').hidden && (document.querySelector('#ag-help, #help, [aria-label="How to play"]') || { click() {} }).click()`], privacy: [null, '/privacy', ''] };
(async () => { const br = await launch(); let n = 0, bad = 0; const errs = [], all = speak.flatMap(l => Object.entries(sizes).filter(([s]) => !fit.length || fit.includes(s)).map(([s, wh]) => [s, wh, l]));
  // Two sizes at a time, so it finishes well inside the runner's limit. Each has its own rooms, or they'd meet on the board
  const check = async (s, [W, H], lang) => { const own = t => t.replaceAll(R, R.slice(0, -2) + 'ABCDEF'[speak.indexOf(lang)] + Object.keys(sizes).indexOf(s)); const c = await br.newContext({ isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage();
  await p.route('**/box', r => r.fulfill({ json: { got: {}, took: {}, kept: [] } }));   // the real one would hit its limit
  const b = { errs, go: u => p.goto(u), js: s => p.evaluate(s), size: (width, height) => p.setViewportSize({ width, height }) }; p.on('pageerror', e => b.errs.push(e.message));
  for (const [name, [ppl, url, act, part]] of Object.entries(screens)) {
    await b.size(W, Math.round(H * (part || 1))); await b.go(U + '/privacy');
    await b.js(`(() => { localStorage.clear(); localStorage.setItem('ft-name', 'Tom'); localStorage.setItem('ft-lang', '${lang}'); ${name === 'how to play' ? '' : "localStorage.setItem('ft-outshine-seen3', '1');"} sessionStorage.setItem('ft-intro', '1'); const p = ${own(JSON.stringify(ppl))}; if (p) localStorage.setItem('ft-people', JSON.stringify(p)); })()`);
    await b.go(U + own(url)); await w(name === 'how to play' ? 2500 : 1700); if (act) { await b.js(`(() => { ${act}; })()`).catch(e => console.log('   act', name, e.message.slice(0, 120))); await w(name === 'board' ? 1200 : 700); }
    const r = url === '/privacy' ? await b.js('document.documentElement.scrollWidth > innerWidth + 1 ? ["scrolls sideways"] : []') : await b.js(find); n++; if (r.length) { bad++; console.log(`FAIL ${lang} ${s} ${W}x${H} | ${name}: ${[...new Set(r)].join('; ')}`); } }
    await c.close(); };
  await Promise.all([0, 1].map(async () => { while (all.length) await check(...all.shift()); }));
  console.log(`${bad || errs.length ? 'FAIL' : 'PASS'} ${n} screens checked`); if (errs.length) console.log('page errors', [...new Set(errs)]); process.exit(bad || errs.length ? 1 : 0); })();
