// Sending an invite, putting it off, and cancelling it. Then the computer player, against a careful casual one
const { launch, U } = require('./lib');
(async () => { let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; }, b = await launch();
  const ROOM = 'CAFE0123456789ABCDEF' + String(Date.now()).slice(-6), CODE = String(Date.now()).padEnd(32, 'a'), KEY = ('game:' + ROOM + ':outshine').padEnd(26, '.');
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
  await p.addInitScript(() => { sessionStorage.setItem('ft-intro', '1'); localStorage.setItem('ft-outshine-seen3', '1'); });
  await p.goto(U + '/privacy'); await p.evaluate(([ROOM, CODE]) => { localStorage.setItem('ft-name', 'Tom'); localStorage.setItem('ft-invites', JSON.stringify([{ code: CODE, at: Date.now(), name: 'Jo', room: ROOM, link: 'x' }])); }, [ROOM, CODE]);
  await p.goto(U + '/'); await p.waitForTimeout(2500);
  const onServer = k => p.evaluate(async k => { const a = await boxed([], [k]); return a && a.got[k]; }, k), card = () => p.evaluate(() => $('ask').hidden ? '' : [$('ask-title').textContent, ...['ask-yes', 'ask-alt', 'ask-no'].filter(i => !$(i).hidden).map(i => $(i).textContent)].join(' / '));
  await p.evaluate(k => boxed([{ k, v: '{"v":1,"stones":[]}', until: Date.now() + 864e5 }]), KEY); ok('the board is waiting', !!(await onServer(KEY)));
  await p.evaluate(() => offer(invites[0])); await p.waitForTimeout(500); ok('the card has a cancel button', /Cancel invite \/ Later$/.test(await card()), await card()); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/offer.png' });
  await p.click('#ask-no'); ok('Later keeps it', await p.evaluate(() => invites.length === 1)); await p.evaluate(() => { $('ask').hidden = true; offer(invites[0]); });
  await p.click('#ask-alt'); ok('it checks first', /^Cancel this invite\? \/ Cancel invite \/ Keep it$/.test(await card()), await card()); if (process.env.SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/cancel.png' }); }
  await p.click('#ask-no'); ok('Keep it keeps it', await p.evaluate(() => invites.length === 1 && $('ask').hidden));
  await p.evaluate(() => offer(invites[0])); await p.click('#ask-alt'); await p.click('#ask-yes'); await p.waitForTimeout(1200);
  ok('cancelling clears it, here and on the server', await p.evaluate(() => invites.length === 0 && $('ask').hidden) && !(await onServer(KEY)) && await onServer('join:' + CODE) === 'cancelled');
  if (process.env.SHOTS) { await p.evaluate(() => { store.set('ft-paid', 'card 7'); openMe(); }); await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/centre.png' }); }
  // Nobody joined in seven days. One says yes on the last day, and it's only opened on day eight
  { const D = 864e5, s = String(Date.now()), inv = (n, days, name) => ({ code: s + n.repeat(32 - s.length), at: Date.now() - days * D, name, room: 'CAFE0123456789ABCD' + n.toUpperCase() + s.slice(-7), link: 'x' }), a = inv('a', 7.5, 'Ann'), l = inv('b', 7.9, 'Late'), n = inv('c', 5.5, 'Nia'), o = inv('d', 6.5, 'Oz');
    const kb = ('game:' + a.room + ':outshine').padEnd(26, '.'); await p.evaluate(([kb, l]) => boxed([{ k: kb, v: '{"v":1,"stones":[]}', until: Date.now() + 864e5 }, { k: 'join:' + l.code, v: JSON.stringify({ code: l.code, name: 'Late', room: l.room, who: 'f'.repeat(32), colour: 2 }), once: true }]), [kb, l]);
    const set = async list => { await p.evaluate(list => { localStorage.setItem('ft-people', '[]'); localStorage.setItem('ft-invites', JSON.stringify(list)); }, list); };
    await set([a, l, n, o]); await p.evaluate(() => { invites = JSON.parse(localStorage.getItem('ft-invites')); people = []; showHome(); }); const words = await p.evaluate(() => $('orbs').innerText.replace(/\n+/g, ' ')); ok('it says when time is short', /Nia 2 days left to join/.test(words) && /Oz Last day to join/.test(words), words);
    let down = true; await p.route('**/box', r => down ? r.abort() : r.continue()); await p.goto(U + '/'); await p.waitForTimeout(3000); ok('nothing goes without checking first', await p.evaluate(() => invites.length) === 4);
    await set([a, l, n, o]); down = false; await p.goto(U + '/'); let said = ''; for (let i = 0; i < 16; i++) { await p.waitForTimeout(500); said += await p.evaluate(() => $('label').classList.contains('on') ? $('label').textContent + ' | ' : ''); }
    const r = await p.evaluate(() => ({ inv: invites.map(i => i.name).join(), people: people.map(p => p.name).join(), saved: JSON.parse(localStorage.getItem('ft-invites')).length }));
    ok('after seven days it goes, and the rest stay', r.inv === 'Nia,Oz' && r.saved === 2, JSON.stringify(r)); ok('a late yes still counts', r.people === 'Late'); ok('you’re told', /Ann didn’t join, so their place is free again/.test(said)); ok('its board and link go too', !(await onServer(kb)) && await onServer('join:' + a.code) === 'cancelled'); await p.unroute('**/box'); }
  // The page's own computer player at its starting level
  await p.goto(U + '/?bot'); await p.waitForTimeout(2000);
  const r = await p.evaluate(async games => { const score = (st, who) => st.reduce((n, s) => n + (s.who === who ? ag.bright.includes(s.x + ',' + s.y) ? 3 : 1 : 0), 0); let won = 0; const was = agShowAll; const level = botLevel(); const t0 = performance.now(); let thinks = 0;
    for (let g = 0; g < games; g++) { const first = g & 1 ? 'bot' : me, other = first === me ? 'bot' : me, br = new Set(); while (br.size < 7) { const x = Math.random() * 7 | 0, y = Math.random() * 7 | 0; if (y !== 3) br.add(x + ',' + y); } ag = { ...ag, starter: first, bright: [...br], head: 2, middle: true, stones: [] }; let st = [];
      while (st.length < 49) { const who = botOwner(st.length) ? other : first; let sq; const clean = st.map(({ t, ...s }) => s);
        if (who === 'bot') { sq = await new Promise(ok => botThink(clean, ok)); thinks++; } else { let best = -1e9; for (const q of agOpen(clean)) { const l = agLay(clean, q, me, 0); let v = score(l, me) - score(l, 'bot') + Math.random() * .8; for (const s of l) if (s.who === me) { let m = 0, f = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = s.x + dx, y = s.y + dy; if (x < 0 || y < 0 || x > 6 || y > 6) continue; const o = l.find(z => z.x === x && z.y === y); if (!o) f++; else m += o.who === me ? -1 : 1; } if (m + Math.min(f, 3) >= 2) v -= .5 * (ag.bright.includes(s.x + ',' + s.y) ? 3 : 1); } if (v > best) { best = v; sq = q; } } }
        st = agLay(clean, sq, who, 0); }
      const lead = score(st, first) - score(st, other) - 2; if ((lead > 0 ? first : other) === 'bot') won++; }
    return { level, won, games, ms: Math.round((performance.now() - t0) / thinks) }; }, +process.env.GAMES || 30);
  ok('the computer holds its own', r.level === 120 && r.won >= r.games * .35, JSON.stringify(r)); ok('it still gets harder and easier', await p.evaluate(() => { botLevel(true); const a = botLevel(); botLevel(false); botLevel(false); botLevel(false); botLevel(false); return a === 240 && botLevel() === 60; }));
  await b.close(); process.exit(bad ? 1 : 0); })().catch(e => { console.error('FAIL', e.message); process.exit(2); });
