// Real payments, through Stripe's checkout, and the codes that give someone Seven. The server decides who has paid, never the phone.
// A purchase belongs to an email (as the same fingerprint that keeps a Seven safe), so it comes back on any device.
// In Render: STRIPE_KEY and STRIPE_HOOK switch it on, but only for a phone that opens the try-it link on the stats page.
// PAY_OPEN=yes then opens it to everyone, and is ignored with a test key, because test cards are free.
const crypto = require('crypto');

const PRICE = 7;
const KEY = process.env.STRIPE_KEY || '', HOOK = process.env.STRIPE_HOOK || '';
const LIVE = /^[sr]k_live_/.test(KEY), READY = /^[sr]k_(live|test)_/.test(KEY) && HOOK.startsWith('whsec_') && !!process.env.STATS_KEY;
// '' pretend payments, 'test' pretend cards on the owner's phone, 'try' real cards on the owner's phone, 'on' real cards for everyone
const MODE = !READY ? '' : !LIVE ? 'test' : process.env.PAY_OPEN === 'yes' ? 'on' : 'try';

const TABLES = `;
CREATE TABLE IF NOT EXISTS purchases (id text PRIMARY KEY, keep text NOT NULL, own boolean NOT NULL, test boolean NOT NULL, state text NOT NULL DEFAULT 'waiting', session text, intent text, codes bytea NOT NULL, made_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz);
CREATE INDEX IF NOT EXISTS purchases_keep ON purchases (keep);
CREATE TABLE IF NOT EXISTS code_batches (id serial PRIMARY KEY, label text NOT NULL, made_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE gifts ADD COLUMN IF NOT EXISTS batch integer, ADD COLUMN IF NOT EXISTS purchase text, ADD COLUMN IF NOT EXISTS sealed bytea, ADD COLUMN IF NOT EXISTS test boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false`;

// Keys that are only on the stats page, one for each thing it can do
const keyFor = what => process.env.STATS_KEY ? crypto.createHmac('sha256', process.env.STATS_KEY).update(what).digest('hex') : '';
const same = (want, given) => { const a = Buffer.from(want), b = Buffer.from(String(given || '')); return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b); };

async function stripe(method, path, body, once) {
  const r = await fetch((process.env.STRIPE_URL || 'https://api.stripe.com') + path, { method, signal: AbortSignal.timeout(12000),
    headers: { Authorization: 'Bearer ' + KEY, 'Stripe-Version': '2026-04-22.dahlia', ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...(once ? { 'Idempotency-Key': once } : {}) },
    body: body && new URLSearchParams(body).toString() });
  const a = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Stripe said ${r.status} ${(a.error && (a.error.code || a.error.type)) || ''} ${(a.error && a.error.param) || ''}`.trim());   // never the message, which can quote what was sent
  return a;
}
// Stripe signs what it sends. Anything unsigned, changed or older than five minutes is refused
function signed(raw, header) {
  const parts = String(header || '').split(',').map(p => p.split('=')), t = (parts.find(p => p[0] === 't') || [])[1];
  if (!/^\d+$/.test(t || '') || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const want = crypto.createHmac('sha256', HOOK).update(t + '.').update(raw).digest('hex');
  return parts.some(p => p[0] === 'v1' && same(want, p[1]));
}

function routes({ query, readJson, tooMany, count, idOf, seal, unseal, lockOf, newCode, wordsIn, SITE }) {
  const codesOf = p => JSON.parse(unseal(lockOf(p.keep), p.codes));
  const ownerOf = async token => { if (!/^[0-9a-f]{64}$/.test(token)) return null; const { rows } = await query('SELECT id FROM keeps WHERE token = $1 OR next = $1', [idOf(token)]); return rows.length ? rows[0].id : null; };

  /* Looks a checkout up with Stripe and hands over what was bought. The phone coming back and Stripe's own message both end up
     here, often together, so the purchase and its codes change in one step that can only happen once.
     'paid', 'refunded', 'slow' (a bank that takes days), 'open' (not paid yet) or 'dropped' */
  async function settle(session) {
    const s = await stripe('GET', `/v1/checkout/sessions/${encodeURIComponent(session)}?expand[]=payment_intent.latest_charge`);
    const { rows } = await query('SELECT * FROM purchases WHERE id = $1 AND session = $2 AND test = $3', [String(s.client_reference_id || ''), s.id, !LIVE]);
    if (!rows.length) return 'unknown';
    const p = rows[0];
    if (p.state !== 'waiting') return p.state;
    if (s.payment_status !== 'paid') {
      if (s.status !== 'expired') return s.status === 'complete' ? 'slow' : 'open';
      await query("UPDATE purchases SET state = 'dropped' WHERE id = $1 AND state = 'waiting'", [p.id]);
      return 'dropped';
    }
    const intent = s.payment_intent && s.payment_intent.id || null, charge = s.payment_intent && s.payment_intent.latest_charge;
    if (charge && charge.refunded) { await query("UPDATE purchases SET state = 'refunded', intent = $2 WHERE id = $1 AND state = 'waiting'", [p.id, intent]); return 'refunded'; }
    const codes = codesOf(p);
    const q = await query("WITH p AS (UPDATE purchases SET state = 'paid', paid_at = now(), intent = $2 WHERE id = $1 AND state = 'waiting' RETURNING id, test) INSERT INTO gifts (id, purchase, test) SELECT unnest($3::text[]), p.id, p.test FROM p", [p.id, intent, codes.map(idOf)]);
    if (q.rowCount && LIVE) { count('pay_done'); count('gift_made', codes.length); }
    return 'paid';
  }
  // Every checkout this person started that hasn't ended yet. Before starting another, the old ones are closed so nobody pays twice
  async function settleAll(keep, close) {
    const { rows } = await query("SELECT session FROM purchases WHERE keep = $1 AND test = $2 AND state = 'waiting' AND session IS NOT NULL AND made_at > now() - interval '30 days' ORDER BY made_at DESC LIMIT 5", [keep, !LIVE]);
    let slow = false;
    for (const r of rows) {
      const state = await settle(r.session);
      if (state === 'slow') slow = true;
      if (state === 'open' && close) { await stripe('POST', `/v1/checkout/sessions/${encodeURIComponent(r.session)}/expire`, {}); await query("UPDATE purchases SET state = 'dropped' WHERE session = $1 AND state = 'waiting'", [r.session]); }
    }
    return slow;
  }
  const owns = async keep => (await query("SELECT 1 FROM purchases WHERE keep = $1 AND own AND state = 'paid' AND test = $2", [keep, !LIVE])).rowCount > 0;
  // A refund takes back the buyer's own Seven and any code that hasn't been used. A friend who's already opened theirs keeps it
  async function refunded(intent) {
    const q = await query("UPDATE purchases SET state = 'refunded' WHERE intent = $1 AND state = 'paid' RETURNING id", [intent]);
    for (const r of q.rows) await query('UPDATE gifts SET cancelled = true WHERE purchase = $1 AND used_by IS NULL', [r.id]);
    if (q.rowCount && LIVE) count('pay_refunded');
  }

  const PAYING = {
    '/pay/start': (req, res) => readJson(req, res, async (d, answer) => {
      if (MODE !== 'on' && !same(keyFor('pay'), d.key)) return answer(403, {});
      if (tooMany(req, 'pay start', 30)) return answer(429, {});
      const keep = await ownerOf(d.token), more = d.more === true;
      if (!keep) return answer(200, { state: 'moved' });
      if (await settleAll(keep, true)) return answer(200, { state: 'slow' });
      if (!more && await owns(keep)) return answer(200, { state: 'have' });
      const id = crypto.randomBytes(16).toString('hex'), codes = Array.from({ length: more ? 2 : 1 }, newCode);
      // The codes are made now but don't open anything until the payment clears
      await query('INSERT INTO purchases (id, keep, own, test, codes) VALUES ($1, $2, $3, $4, $5)', [id, keep, !more, !LIVE, seal(lockOf(keep), JSON.stringify(codes))]);
      const lang = ['es', 'fr', 'de', 'pt'].includes(d.lang) ? d.lang : 'en', tr = wordsIn(lang);
      const s = await stripe('POST', '/v1/checkout/sessions', {
        locale: { en: 'auto', pt: 'pt-BR' }[lang] || lang,
        mode: 'payment', 'managed_payments[enabled]': 'true', client_reference_id: id,
        'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(PRICE * 100),
        'line_items[0][price_data][tax_behavior]': 'inclusive',   // the price in Seven is the price they pay, tax and all
        'line_items[0][price_data][product_data][name]': more ? tr('Seven for two more people') : tr('Seven for two'),
        'line_items[0][price_data][product_data][description]': more ? tr('Two gift codes. Each gives one person unlimited light drawing, for good.') : tr('Unlimited light drawing for you, for good, and a gift code for one other person.'),
        'line_items[0][price_data][product_data][tax_code]': 'txcd_10103000',   // software used online, for personal use. Nothing's downloaded, so it isn't one of the video game codes
        expires_at: String(Math.floor(Date.now() / 1000) + 3600), success_url: SITE + '/?pay=done', cancel_url: SITE + '/?pay=no' }, id);
      await query('UPDATE purchases SET session = $2 WHERE id = $1', [id, s.id]);
      if (LIVE) count('pay_started');
      answer(200, { url: s.url });
    }, 400),
    // What this person has bought, on whichever device they're using
    '/pay/mine': (req, res) => readJson(req, res, async (d, answer) => {
      if (tooMany(req, 'pay mine', 400)) return answer(429, {});
      const keep = await ownerOf(d.token);
      if (!keep) return answer(200, { state: 'moved' });
      let slow = false, late = false;
      try { slow = await settleAll(keep); } catch (e) { late = true; console.log('Payment not checked:', e.message); }
      const { rows } = await query("SELECT keep, state, codes FROM purchases WHERE keep = $1 AND test = $2 AND state IN ('paid', 'refunded') ORDER BY made_at", [keep, !LIVE]);
      const from = state => rows.filter(p => p.state === state).flatMap(codesOf);
      // Only a refund, or a pretend purchase once cards are real, takes Seven off a phone. Signing in with a different email never does
      const paid = await owns(keep), lost = !paid && (await query("SELECT 1 FROM purchases WHERE keep = $1 AND own AND (state = 'refunded' OR state = 'paid' AND test <> $2)", [keep, !LIVE])).rowCount > 0;
      answer(200, { state: 'in', paid, lost, codes: from('paid'), gone: from('refunded'), slow, late });
    }, 400),
    '/pay/stripe': (req, res) => {
      const parts = []; let size = 0;
      const end = code => { if (!res.writableEnded) { res.writeHead(code, { 'Content-Type': 'text/plain' }); res.end(code === 200 ? 'ok' : 'no'); } };
      req.on('data', b => { parts.push(b); if ((size += b.length) > 500000) { end(413); req.destroy(); } });
      req.on('end', async () => {
        try {
          const raw = Buffer.concat(parts);
          if (!signed(raw, req.headers['stripe-signature'])) return end(400);
          const e = JSON.parse(raw.toString()), o = e.data.object;
          if (e.type.startsWith('checkout.session.')) await settle(o.id);
          if (e.type === 'charge.refunded' && o.refunded && o.payment_intent) await refunded(typeof o.payment_intent === 'string' ? o.payment_intent : o.payment_intent.id);
          end(200);
        } catch (e) { console.log('Payment message not handled:', e.message); end(500); }   // Stripe sends it again later
      });
    }
  };

  /* Codes the owner gives away, made and cancelled on the stats page. Cancelling never touches one that's been used */
  const owner = (req, d) => !tooMany(req, 'codes', 100) && same(keyFor('codes'), d.key);
  const CODES = {
    '/codes/make': (req, res) => readJson(req, res, async (d, answer) => {
      if (!owner(req, d)) return answer(403, {});
      const n = Number(d.n), label = String(d.label || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!Number.isInteger(n) || n < 1 || n > 100) return answer(400, {});
      const codes = Array.from({ length: n }, newCode);
      await query('WITH b AS (INSERT INTO code_batches (label) VALUES ($1) RETURNING id) INSERT INTO gifts (id, batch, sealed) SELECT x.id, b.id, x.sealed FROM b, unnest($2::text[], $3::bytea[]) AS x(id, sealed)', [label || 'Free codes', codes.map(idOf), codes.map(c => seal(lockOf('codes'), c))]);
      count('codes_made', n);
      answer(200, { codes });
    }, 1000),
    '/codes/cancel': (req, res) => readJson(req, res, async (d, answer) => {
      if (!owner(req, d)) return answer(403, {});
      const q = d.old === true ? await query('UPDATE gifts SET cancelled = true WHERE batch IS NULL AND purchase IS NULL AND used_by IS NULL AND NOT cancelled')
        : Number.isInteger(d.batch) ? await query('UPDATE gifts SET cancelled = true WHERE batch = $1 AND used_by IS NULL AND NOT cancelled', [d.batch])
        : await query('UPDATE gifts SET cancelled = true WHERE id = $1 AND batch IS NOT NULL AND used_by IS NULL AND NOT cancelled', [String(d.id || '')]);
      answer(200, { cancelled: q.rowCount });
    }, 1000)
  };
  // For the stats page
  async function report(keepOn) {
    const { rows: [r] } = await query(`SELECT count(*) FILTER (WHERE state = 'paid')::int AS sold, count(*) FILTER (WHERE state = 'refunded')::int AS refunded FROM purchases WHERE NOT test`);
    const { rows: [old] } = await query('SELECT count(*)::int AS n, count(used_by)::int AS used, count(*) FILTER (WHERE used_by IS NULL AND NOT cancelled)::int AS left FROM gifts WHERE batch IS NULL AND purchase IS NULL');
    const batches = !keepOn ? [] : (await query('SELECT * FROM code_batches ORDER BY id DESC LIMIT 100')).rows.map(b => ({ id: b.id, label: b.label, day: b.made_at.toISOString().slice(0, 10), codes: [] }));
    if (batches.length) for (const g of (await query('SELECT id, batch, sealed, used_at, cancelled FROM gifts WHERE batch = ANY($1) ORDER BY id', [batches.map(b => b.id)])).rows)
      batches.find(b => b.id === g.batch).codes.push({ id: g.id, code: unseal(lockOf('codes'), g.sealed), state: g.used_at ? 'used' : g.cancelled ? 'cancelled' : 'ready' });
    return { mode: MODE, pay: MODE === 'test' || MODE === 'try' ? keyFor('pay') : '', key: keepOn ? keyFor('codes') : '', ...r, old, batches };
  }
  return { PAYING, CODES, report };
}
module.exports = { MODE, LIVE, PRICE, TABLES, routes, missing: KEY && !READY };
