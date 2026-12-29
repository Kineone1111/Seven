// Nonsense sent to every address and live connection. Nothing here should ever stop the server
const { U } = require('./lib'), WebSocket = require('ws');
(async () => {
  let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'PASS' : 'FAIL', n, x); if (!v) bad++; };
  const junk = [null, 1, 'x', [], {}, [null], { put: [null, 1, {}, { k: 'k'.repeat(30), v: 1 }, { k: 'game:' + 'k'.repeat(30), v: 'x', until: 'soon' }], get: [null, {}, 7], take: [null, {}] }, { put: 'x', get: {}, take: 5 },
    ...['', 5, {}, [], 'x'.repeat(200)].map(v => ({ email: v, code: v, token: v, v, payload: v, device: v, what: v, phone: v, version: v, room: v, sub: v, key: v, endpoint: v, p256dh: v, auth: v, fresh: v }))].map(x => JSON.stringify(x)).concat('', '{', '\u0000');
  const silent = [], post = ['/keep/code', '/keep/open', '/keep/save', '/keep/out', '/keep/forget', '/box', '/invite', '/invite/done', '/gift', '/gift/use', '/pay/start', '/pay/mine', '/pay/stripe', '/codes/make', '/codes/cancel', '/count', '/problem', '/reach'];
  for (const path of post) for (const body of junk) { const r = await fetch(U + path, { method: 'POST', body, signal: AbortSignal.timeout(8000) }).catch(e => e); if (!r.status && !/ECONNRESET|other side/.test(String(r.cause))) silent.push(path + ' ' + body.slice(0, 60)); }
  ok('every address answers', !silent.length, silent.slice(0, 5).join('\n'));
  for (const path of ['/i/', '/i/%', '/%', '/i/%E0%A4%A', '/manifest.json?room=%&i=%&carry=%', '/stats', '/stats?key=', '/__proto__', '/constructor', '/keep/constructor', '/../server.js', '/?room=%']) await fetch(U + path, { redirect: 'manual' }).then(r => r.text()).catch(() => {});
  for (const q of ['/?watch=1&device=a', '/?room=JUNK&device=a', '/?room=JUNK&device=b', '/?room=JUNK&device=b', '/?room=JUNK', '/', '/?room=%']) {
    const s = new WebSocket(U.replace('http', 'ws') + q); s.on('error', () => {}); await new Promise(f => { s.on('open', f); s.on('close', f); setTimeout(f, 1500); });
    for (const m of [...junk, '{"type":"watch","rooms":[null,{},5]}', '{"type":"watch","rooms":5}', '{"type":"dance","room":{}}', '{"type":"hello","who":{},"colour":"x"}', '{"type":"card"}', '{"type":"move","id":{},"x":"x"}', '{"type":"game","g":{},"act":[]}']) if (s.readyState === 1) s.send(m);
    if (s.readyState === 1) { s.send(Buffer.from([0, 255])); s.send('x'.repeat(9000)); }
    await new Promise(f => setTimeout(f, 150)); s.terminate();
  }
  ok('and the server is still running', await fetch(U + '/version').then(r => r.ok, () => false));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(2); });
