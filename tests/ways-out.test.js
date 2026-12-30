// Nobody gets stuck: no to an invite, the back button, Done on a short phone, and guests finding their game again
const { launch, U } = require('./lib'), SHOTS = process.env.SHOTS;
(async () => {
  const b = await launch(); let bad = 0; const ok = (n, v, x) => { console.log(v ? 'PASS' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); if (!v) bad++; };
  const until = async (p, f, ms = 12000) => { for (let i = 0; i < ms / 200; i++) { try { if (await p.evaluate(f)) return true; } catch (e) {} await p.waitForTimeout(200); } return false; };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/out-${n}.png` }); } };
  // can: what the phone says about notifications. Playwright's own answer is always no
  const make = async ({ seed = {}, size = { width: 412, height: 732 }, can = 'default', closer = true } = {}) => { const c = await b.newContext({ viewport: size, isMobile: size.width < 800, hasTouch: size.width < 800, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', e => ok('page error ' + e.message, false));
    await p.addInitScript(([s, can, closer]) => { sessionStorage.setItem('ft-intro', '1'); if (can) Object.defineProperty(Notification, 'permission', { get: () => can }); else delete window.PushManager; if (!closer) delete window.CloseWatcher; if (!localStorage.getItem('zz')) { localStorage.setItem('zz', 1); for (const k in s) localStorage.setItem(k, s[k]); } }, [seed, can, closer]); return p; };
  const hex = (n, c = 16) => Array.from({ length: n }, () => Math.floor(Math.random() * c).toString(16)).join('');
  const LIB = { name: 'Libby', room: hex(26).toUpperCase(), who: hex(32), colour: 1 }, seed = { 'ft-name': 'Sam', 'ft-people': JSON.stringify([LIB]), 'ft-lamp-asked': '1', 'ft-asked-next': '1', 'ft-asked-keep': '1', 'ft-outshine-seen3': '1' };
  const title = p => p.evaluate(() => $('ask').hidden ? '' : $('ask-title').textContent);
  const go = p => p.evaluate(() => { agDraft = []; while (agDraft.length < agDue()) { const o = agOpen(agView())[0]; agDraft = [...agDraft, { x: o.x, y: o.y }]; } agCommit(); });

  const key = /#host=([0-9a-f]{64})/.exec(await (await fetch(U + '/stats?key=test-key')).text())[1], tom = await make({ seed: { 'ft-name': 'Tom' } });
  await tom.goto(U + '/#host=' + key); await until(tom, () => !$('ask').hidden); await tom.click('#ask-yes'); await until(tom, () => !!hosting()); const link = U + '/i/' + await tom.evaluate(() => hosting().short);

  // Saying no to an invite
  const first = p => until(p, () => !invite && !$('gate').hidden && $('ask').hidden && !$('go-solo').hidden && !location.hash);
  const no = await make(); await no.goto(link); await until(no, () => !$('ask').hidden); await no.click('#ask-no'); ok('not now on an open link goes to the first screen', await first(no)); await shot(no, 'not-now');
  const sent = await (await fetch(U + '/invite', { method: 'POST', body: JSON.stringify({ payload: Buffer.from(JSON.stringify([1, 'Ana', hex(32), hex(32), Date.now(), '', '', '', '', 1, hex(26).toUpperCase()])).toString('base64url') }) })).json();
  await no.goto(U + '/i/' + sent.code); await until(no, () => /Ana wants to play/.test($('ask-title').textContent)); await no.click('#ask-no'); ok('and on a personal one', await first(no));
  await no.goto(U + '/i/' + sent.code); ok('which still works if they change their mind', await until(no, () => /Ana wants to play/.test($('ask-title').textContent) && !$('ask').hidden));

  // Guests who won't hear from us are told how to come back
  const guest = async (can, name) => { const p = await make({ can }); await p.goto(link); await until(p, () => !$('ask').hidden); await p.fill('#ask-name', name); await p.click('#ask-yes'); await until(p, () => !!lesson); await p.click('#lesson-skip'); await until(p, () => agMyTurn()); await go(p); await until(p, () => !!drawing); await p.evaluate(() => skipDraw()); return p; };
  const yes = /^To see if Tom’s played, open their link again or go to .+ in this browser\. Your game will be here\.$/, text = p => p.evaluate(() => $('ask-text').textContent);
  const ana = await guest('default', 'Ana'); ok('notifications come first', await until(ana, () => /How will you hear from Tom/.test($('ask-title').textContent) && !$('ask').hidden)); await ana.click('#ask-no');
  ok('after no, how to come back', await until(ana, () => !$('ask').hidden && $('ask-title').textContent === 'Come back any time') && yes.test(await text(ana)), await text(ana)); if (SHOTS) await ana.evaluate(() => { $('ask-text').textContent = $('ask-text').textContent.replace(location.host, 'feelseven.com'); }); await shot(ana, 'come-back'); await ana.click('#ask-yes'); await ana.waitForTimeout(4000); ok('nothing straight after it', !await title(ana), await title(ana));
  await ana.reload(); await ana.waitForTimeout(4500); ok('and only once', await title(ana) !== 'Come back any time');
  await ana.goto(link); ok('the link does bring them back', await until(ana, () => atHome && people.length === 1 && $('ask').hidden));
  for (const [can, why] of [['denied', 'blocked'], ['', 'not possible']]) { const q = await guest(can, 'Bo'); ok('told too where notifications are ' + why, await until(q, () => !$('ask').hidden && $('ask-title').textContent === 'Come back any time'), await title(q)); await q.context().close(); }

  // Back. Escape goes through the same door as Android's button
  for (const closer of [true, false]) { const p = await make({ seed, closer }), how = closer ? '' : ' without CloseWatcher', back = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }; await p.goto(U + '/'); await p.waitForTimeout(1200);
    if (closer) ok('this browser hands over the back button', await p.evaluate(() => 'CloseWatcher' in window));
    await p.click('.orb.me'); await p.click('#me-lang'); ok('a question over the profile' + how, await p.evaluate(() => !$('ask').hidden && !$('me').hidden));
    await back(); ok('back closes the question' + how, await p.evaluate(() => $('ask').hidden && !$('me').hidden)); await back(); ok('then the profile' + how, await p.evaluate(() => $('me').hidden && atHome));
    await p.click('.orb.me'); await p.fill('#me-name', 'Samira'); await back(); ok('keeping a name being typed' + how, await p.evaluate(() => $('me').hidden && myName() === 'Samira'));
    await p.evaluate(() => { openMe(); store.set('ft-keep', JSON.stringify({ token: 'x', email: 'a@example.com' })); openKeep(); }); await back(); ok('never on to deleting a saved copy' + how, await p.evaluate(() => $('ask').hidden && !$('me').hidden)); await p.evaluate(() => { store.del('ft-keep'); $('me-done').click(); });
    await p.click('.orb.me'); await p.click('#me-done'); await back(); await p.click('.orb.me'); await back(); ok('and again after Done' + how, await p.evaluate(() => $('me').hidden)); await p.context().close(); }
  await tom.goto(U + '/'); await tom.waitForTimeout(1200); await tom.evaluate(() => { $('ask').hidden = true; openCrowd(); }); await tom.waitForTimeout(200); await tom.keyboard.press('Escape'); await tom.waitForTimeout(300); ok('back closes the list of players', await tom.evaluate(() => $('crowd').hidden && atHome));

  // Done stays on screen, clear of what it's over, and the rest can still be reached
  for (const [w, h] of [[320, 460], [360, 640], [412, 732], [844, 390], [1440, 900]]) { const p = await make({ seed, size: { width: w, height: h } }); await p.goto(U + '/'); await p.waitForTimeout(1000); await p.evaluate(() => { openMe(); $('me-install').hidden = false; }); await p.waitForTimeout(500);
    const at = () => p.evaluate(() => { const r = $('me-done').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && e === $('me-done'); });
    ok(`Done is on screen at ${w}×${h}`, await at()); await shot(p, 'done-' + w);
    await p.evaluate(() => { $('me').scrollTop = 1e5; }); ok('and at the end, with the privacy link', await at() && await p.evaluate(() => { const r = document.querySelector('#me .quiet-link').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === document.querySelector('#me .quiet-link'); }));
    await p.click('#me-lang'); ok('what’s behind it can be tapped', !!await title(p)); await p.context().close(); }
  await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.stack); process.exit(2); });
