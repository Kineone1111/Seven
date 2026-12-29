// Stands in for Stripe, so no real money or account is ever used. The checkout's page is just an address, and tests pay by calling POST /paid?s=session.
// It signs its messages to Seven the way Stripe does. GET /?s=session gives back what Seven asked for
const http = require('http'), crypto = require('crypto');
const sign = (raw, t = Math.floor(Date.now() / 1000), hook = 'whsec_test') => `t=${t},v1=${crypto.createHmac('sha256', hook).update(t + '.' + raw).digest('hex')}`;
function stand(port) {
  const all = {}; let n = 0, down = false;
  return http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
    const u = new URL(q.url, 'http://x'), s = all[u.searchParams.get('s')], say = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (u.pathname === '/down') { down = u.searchParams.get('on') === '1'; return say(200, {}); }
    if (u.pathname === '/paid') { s.status = 'complete'; s.payment_status = u.searchParams.get('slow') ? 'unpaid' : 'paid'; s.payment_intent = { id: 'pi_' + s.id, latest_charge: { refunded: !!u.searchParams.get('refunded') } }; return say(200, s); }
    if (u.pathname === '/') return say(200, s || { all: Object.keys(all) });
    if (u.pathname.startsWith('/c/')) { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end('<title>Checkout</title>Pay'); }
    if (down) return say(500, { error: { type: 'api_error' } });
    if (!/^Bearer [sr]k_/.test(q.headers.authorization || '')) return say(401, {});
    const m = /^\/v1\/checkout\/sessions(?:\/(\w+)(\/expire)?)?$/.exec(u.pathname);
    if (!m) return say(404, {});
    if (m[1]) { const o = all[m[1]]; if (!o) return say(404, {}); if (m[2]) { if (o.status !== 'open') return say(400, {}); o.status = 'expired'; } return say(200, o); }
    const f = Object.fromEntries(new URLSearchParams(b)), id = 'cs_test_' + process.pid + 'x' + ++n;
    all[id] = { id, status: 'open', payment_status: 'unpaid', payment_intent: null, client_reference_id: f.client_reference_id, asked: f, url: `http://127.0.0.1:${port}/c/${id}` };
    say(200, all[id]);
  }); }).listen(port, '127.0.0.1');
}
module.exports = { stand, sign };
