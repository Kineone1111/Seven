// The stats page, as a picture of how Seven's doing for someone who doesn't write code. It only draws: server.js looks everything up
const LABELS = { visit: 'Seven opened', board_started: 'Boards started', go_played: 'Goes played', board_finished: 'Boards finished', board_again: 'Play again tapped',
  board_given_up: 'Boards given up', board_ran_out: 'Boards ran out', dance_started: 'Dances', star_started: 'Practice games started', star_finished: 'Practice games finished', nudge_sent: 'Nudges', link_sent: 'Links sent to a waiting game', link_opened: 'Those links opened', phone_joined: 'Phones in a room', room_paired: 'Rooms with two',
  room_full: 'Turned away, room full', live_touch_started: 'Live touches started', touch_left: 'Light drawings left',
  touch_notified: 'Light drawing notifications', reach_sent: 'Notifications sent', reach_off: 'Notifications, phone off',
  reach_wait: 'Notifications held back', reach_failed: 'Notifications failed', invite_made: 'Invites made',
  invite_opened: 'Invite links opened, any kind', invite_accepted: 'Invites accepted', invite_closed: 'Invites closed', next_asked: 'Asked to invite someone', next_yes: 'Said yes to inviting',
  open_opened: 'Opened your link', open_joined: 'Joined from your link', open_go: 'Took their first go', open_back: 'Came back another day', open_invited: 'Invited someone', open_friend: 'Friends they brought in', open_full: 'Turned away, link full',
  pay_started: 'Went to the checkout', pay_done: 'Paid', pay_refunded: 'Refunded', codes_made: 'Free codes made', gift_made: 'Gifts made', gift_redeemed: 'Gifts opened', kept_safe: 'Kept safe with an email', keep_asked: 'Asked to keep it safe', recap_shown: 'Week recaps shown', pay_shown: 'Asked to pay', pay_yes: 'Tapped pay (pretend)',
  colour_tapped: 'Tapped unlock a colour', colour_invited: 'Colours earned by inviting',
  week_1: 'Playing, 1st week', week_2: '2nd week', week_3: '3rd week', week_4: '4th week', week_5: '5th week on' };
const GROUPS = [
  ['Playing', ['visit', 'board_started', 'go_played', 'board_finished', 'board_again', 'board_given_up', 'board_ran_out', 'nudge_sent', 'link_sent', 'link_opened']],
  ['Your open link', ['open_opened', 'open_joined', 'open_go', 'open_back', 'open_invited', 'open_friend', 'open_full']],
  ['Inviting', ['invite_made', 'invite_opened', 'invite_accepted', 'invite_closed', 'next_asked', 'next_yes', 'colour_tapped', 'colour_invited']],
  ['Drawing together', ['touch_left', 'dance_started', 'live_touch_started', 'phone_joined', 'room_paired', 'room_full']],
  ['Practice', ['star_started', 'star_finished']],
  ['Coming back', ['week_1', 'week_2', 'week_3', 'week_4', 'week_5']],
  ['Notifications', ['reach_sent', 'touch_notified', 'reach_off', 'reach_wait', 'reach_failed']],
  ['Paying and keeping it safe', ['recap_shown', 'pay_shown', 'pay_yes', 'pay_started', 'pay_done', 'pay_refunded', 'codes_made', 'gift_made', 'gift_redeemed', 'keep_asked', 'kept_safe']]];
const EVENTS = GROUPS.flatMap(g => g[1]);
const safe = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = n => Number(n || 0).toLocaleString('en-GB');
const people = n => `${num(n)} ${n === 1 ? 'person' : 'people'}`;
const dated = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/* days: { '2026-12-29': { event: n } } for the last 30 days. ever: { event: n } since the start, for week_ and open_ events.
   faults: [{ what, phone, last, versions, n }]. today: '2026-12-29'. host: the key that makes an open link.
   codes: purchases and free codes, from report() in pay.js */
const spaced = c => c.slice(0, 5) + '-' + c.slice(5);
const PAYING = { '': 'Paying is off. Nobody sees a price, and gift codes still work.', test: 'Paying is in test mode on phones that open the link below. Nobody else sees a price.',
  try: 'Paying takes real money on phones that open the link below. Nobody else sees a price.', on: 'Paying is real, for everyone.' };
function payPart({ mode, pay, key, sold, refunded, old, batches }) {
  const one = b => { const n = s => b.codes.filter(c => c.state === s).length, left = n('ready');
    return `<details><summary>${safe(b.label)}<small>${num(n('used'))} of ${num(b.codes.length)} used${n('cancelled') ? `, ${num(n('cancelled'))} cancelled` : ''}. Made ${dated(b.day)}</small></summary>
<ul class="codes">${b.codes.map(c => `<li class="${c.state}"><b>${spaced(c.code)}</b>${c.state === 'ready' ? `<button data-copy="${spaced(c.code)}">Copy message</button><button data-cancel='${JSON.stringify({ id: c.id })}'>Cancel</button>` : `<span>${c.state === 'used' ? 'Used' : 'Cancelled'}</span>`}</li>`).join('')}</ul>${left > 1 ? `<button data-cancel='${JSON.stringify({ batch: b.id })}'>Cancel all ${num(left)} unused</button>` : ''}</details>`; };
  return `<section id="codes"><h2>Payments and free codes</h2><p>${PAYING[mode]}${sold + refunded ? ` ${num(sold)} sold${refunded ? `, and ${num(refunded)} refunded` : ''}.` : ''}</p>
${pay ? `<p><a class="go" href="/#pay=${pay}">Try paying on this phone</a></p>` : ''}
${key ? `<form id="make"><h3>Make free codes</h3><p>Each one gives one person Seven, for good.</p><div class="fields"><label>How many<input name="n" type="number" min="1" max="100" value="10" required></label><label class="wide">What they’re for<input name="label" maxlength="60" placeholder="First ten players"></label><button class="go">Make them</button></div></form>
${batches.map(one).join('')}` : ''}
${key && old.n ? `<details><summary>From when paying was pretend<small>${num(old.used)} of ${num(old.n)} gift codes used</small></summary><p>People who got Seven this way keep it.${old.left ? ` ${num(old.left)} ${old.left === 1 ? 'code still works' : 'codes still work'}.` : ''}</p>${old.left ? `<button data-cancel='{"old":true}'>Cancel ${old.left === 1 ? 'it' : `all ${num(old.left)} unused`}</button>` : ''}</details>` : ''}
<p id="said" role="status"></p>
${key ? `<script>(() => {
  const said = document.getElementById('said'), send = async (path, body) => { const r = await fetch(path, { method: 'POST', body: JSON.stringify({ key: '${key}', ...body }) }).catch(() => ({})); if (!r.ok) said.textContent = 'That didn’t work. Try again in a moment.'; return r.ok; };
  document.getElementById('make').onsubmit = async e => { e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true; if (await send('/codes/make', { n: Number(f.n.value), label: f.label.value })) location.reload(); b.disabled = false; };
  document.getElementById('codes').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.copy) { try { await navigator.clipboard.writeText('I’ve given you Seven, for good. Your code is ' + b.dataset.copy + '. Tap “I have a gift code” when you open it, or in your profile if you’re already there. ' + location.origin + '/'); b.textContent = 'Copied'; } catch (x) { said.textContent = 'Couldn’t copy it.'; } }
    if (b.dataset.cancel && (b.dataset.sure || (b.dataset.sure = '1', b.textContent = 'Tap again to cancel', 0)) && await send('/codes/cancel', JSON.parse(b.dataset.cancel))) location.reload();
  };
})()</script>` : ''}</section>`;
}
function statsPage({ days, ever, faults, today, host, codes }) {
  const back = n => new Date(Date.parse(today + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  const last = Array.from({ length: 30 }, (_, i) => back(29 - i)), on = (d, ...ev) => ev.reduce((s, e) => s + ((days[d] || {})[e] || 0), 0);
  const sum = (from, to, ...ev) => last.slice(30 - to, 30 - from).reduce((s, d) => s + on(d, ...ev), 0);
  const row = (label, n, most, note) => `<li><div class="line"><span>${label}</span><b>${num(n)}</b></div><div class="track"><i style="width:${most ? Math.round(n / most * 1000) / 10 : 0}%"></i></div>${note ? `<small>${note}</small>` : ''}</li>`;

  // The open link: how far people get, and whether it spreads
  const o = e => ever['open_' + e] || 0, joined = o('joined'), of = n => joined ? `${num(n)} of the ${num(joined)} who joined` : '';
  const steps = [['Opened your link', o('opened'), o('opened') < joined ? 'Counted since 29 December, so earlier opens are missing' : ''],
    ['Joined', joined, o('opened') >= joined && joined ? `${num(joined)} of the ${num(o('opened'))} who opened it` : ''],
    ['Took their first go', o('go'), of(o('go'))], ['Came back another day', o('back'), of(o('back'))], ['Invited someone of their own', o('invited'), of(o('invited'))]];
  const most = Math.max(...steps.map(s => s[1]));
  const story = !joined ? (o('opened') ? `${people(o('opened'))} opened your link. Nobody’s joined yet.` : 'Nobody’s joined from your link yet. Share it and this fills in.')
    : `${people(joined)} joined from your link. ${o('invited') ? `${num(o('invited'))} invited someone of their own${o('friend') ? `, bringing in ${num(o('friend'))} more` : ', and nobody they’ve invited has joined yet'}.` : 'None of them have invited anyone yet.'}`;

  // This week beside the one before
  const tile = (label, ...ev) => { const now = sum(0, 7, ...ev), then = sum(7, 14, ...ev);
    return `<li><span>${label}</span><b>${num(now)}</b><small>${now === then ? 'Same as' : now > then ? 'Up from' : 'Down from'} ${num(then)} the week before</small></li>`; };

  const goes = last.map(d => on(d, 'go_played')), top = Math.max(...goes), best = goes.indexOf(top);
  const bars = last.map((d, i) => `<i class="${i > 14 ? 'r' : ''}" data-tip="${dated(d)}: ${num(goes[i])}"><u style="height:${top ? goes[i] / top * 100 : 0}%"></u></i>`).join('');

  const weeks = [1, 2, 3, 4, 5].map(n => ever['week_' + n] || 0), many = Math.max(...weeks), hits = faults.reduce((s, f) => s + f.n, 0);
  const every = Object.keys(days).sort().reverse();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Seven stats</title><link rel="icon" href="/favicon-32.png?v=5" type="image/png">
<style>
@font-face{font-family:Jost;src:url(/jost.woff2) format('woff2');font-weight:100 900;font-display:swap}
*{box-sizing:border-box}
body{font:16px/1.5 Jost,system-ui,sans-serif;color:#392c23;background:#fff;margin:0 auto;padding:32px 20px 64px;max-width:1000px}
h1,h2,h3{color:#143a33;font-weight:600;line-height:1.25;margin:0;text-wrap:balance}h1{font-size:28px}h2{font-size:21px}h3{font-size:16px;padding:20px 0 4px}
p{margin:6px 0 0;max-width:62ch}ul{list-style:none;margin:0;padding:0}small{display:block;font-size:14px;opacity:.8}b{font-weight:600}
section{margin-top:44px}
.story{font-size:19px}
.steps{margin-top:18px;display:grid;gap:16px}
.line{display:flex;justify-content:space-between;align-items:baseline;gap:16px}.line b{font-size:21px;font-variant-numeric:tabular-nums}
.track{height:12px;margin:3px 0 4px;background:rgba(57,44,35,.08);border-radius:0 4px 4px 0}.track i{display:block;height:100%;background:#e47b12;border-radius:0 4px 4px 0}
.make{margin-top:28px;padding:20px;background:#143a33;color:#fff;border-radius:12px}.make h3{color:#fff;padding:0;font-size:18px}
.make a{display:inline-block;margin-top:14px;padding:11px 18px;background:#e47b12;color:#000;font-weight:600;text-decoration:none;border-radius:8px}
.go,#codes button{font:inherit;cursor:pointer;border-radius:8px}.go,#codes .go{display:inline-block;margin-top:8px;padding:10px 18px;border:0;background:#e47b12;color:#000;font-weight:600;text-decoration:none}
#codes button:not(.go){min-height:44px;padding:6px 12px;border:1px solid #143a33;background:none;color:#143a33}#codes button:disabled{opacity:.5}
.fields{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin:12px 0 24px}.fields label{font-size:14px;width:96px}.fields .wide{flex:1;min-width:180px}.fields input{display:block;width:100%;margin-top:4px;padding:9px 10px;border:1px solid #392c23;border-radius:8px;font:inherit;color:inherit;background:#fff}.fields .go{margin:0}
.codes li{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:52px;border-bottom:1px solid rgba(57,44,35,.15)}.codes b{flex:1;min-width:120px;font-variant-numeric:tabular-nums}.codes .used b,.codes .cancelled b{font-weight:400;text-decoration:line-through}.codes+button{margin-top:14px}summary small{font-weight:400;color:#392c23}
a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid #e47b12;outline-offset:3px}
.tiles{margin-top:16px;display:grid;grid-template-columns:repeat(4,1fr);gap:24px}.tiles b{display:block;font-size:36px;line-height:1.2}
.chart{margin-top:18px}.plot{height:150px;display:flex;align-items:flex-end;border-bottom:1px solid #392c23}
.plot i{position:relative;flex:1;height:100%;display:flex;align-items:flex-end;padding:0 1px}.plot u{display:block;width:100%;max-width:24px;margin:0 auto;background:#e47b12;border-radius:4px 4px 0 0}
.plot i:hover{background:rgba(57,44,35,.08)}.plot i:hover::after{content:attr(data-tip);position:absolute;top:0;left:0;z-index:1;padding:3px 9px;background:#392c23;color:#fff;font-size:14px;font-style:normal;white-space:nowrap;border-radius:6px;pointer-events:none}.plot i.r:hover::after{left:auto;right:0}
.dates{display:flex;justify-content:space-between;font-size:14px;margin-top:4px}
.faults li{padding:12px 0;border-bottom:1px solid rgba(57,44,35,.18);overflow-wrap:anywhere}
details{border-top:1px solid rgba(57,44,35,.25);padding:14px 0}details:last-of-type{border-bottom:1px solid rgba(57,44,35,.25)}summary{cursor:pointer;font-weight:600;color:#143a33}
.wrap{overflow-x:auto}table{border-collapse:collapse;font-size:15px;font-variant-numeric:tabular-nums}th,td{border-bottom:1px solid rgba(57,44,35,.15);padding:6px 10px;text-align:right;font-weight:400}th:first-child,td:first-child{text-align:left;padding-left:0}thead th{font-weight:600;vertical-align:bottom}
.all{width:100%;max-width:560px}.all tbody th[colspan]{padding-top:20px;font-weight:600;color:#143a33}.daily{margin-top:10px;font-size:14px}.daily td:first-child{white-space:nowrap}.daily thead th{min-width:84px}
@media(max-width:700px){.tiles{grid-template-columns:1fr 1fr;gap:20px 16px}}
</style></head><body>
<h1>How Seven is doing</h1>
<p>Counts only. Nobody’s name or games are here. Numbers can run a minute behind.</p>
<section><h2>Your open link</h2><p class="story">${story}</p>
<ul class="steps">${steps.map(([l, n, t]) => row(l, n, most, t)).join('')}</ul>
<div class="make"><h3>Play lots of people</h3><p>One link that anyone can use to play you. Open this on the phone you’ll play from. Share the link Seven gives you, never this page.</p><a href="/#host=${host}">Get your link</a></div></section>
${codes ? payPart(codes) : ''}
<section><h2>The last seven days</h2><ul class="tiles">${tile('People joined', 'invite_accepted', 'open_joined')}${tile('Goes played', 'go_played')}${tile('Boards finished', 'board_finished')}${tile('Light drawings left', 'touch_left')}</ul></section>
<section><h2>Goes played each day</h2><p>${top ? `The busiest day was ${dated(last[best])}, with ${num(top)} ${top === 1 ? 'go' : 'goes'}.` : 'No goes in the last 30 days.'}</p>
<div class="chart"><div class="plot" role="img" aria-label="Goes played each day for 30 days. The numbers are under Every day, below.">${bars}</div><div class="dates"><span>${dated(last[0])}</span><span>Today</span></div></div></section>
<section><h2>Do people come back?</h2><p>Each person counts once a week for each friend they play. If 10 played in a 1st week and 6 in a 2nd, about 6 in 10 came back, once those 10 have had time to.</p>
<ul class="steps">${['1st week', '2nd week', '3rd week', '4th week', '5th week or later'].map((l, i) => row(l, weeks[i], many)).join('')}</ul></section>
<section><h2>Things that went wrong</h2>${faults.length ? `<p>${num(hits)} ${hits === 1 ? 'fault' : 'faults'} in the last 30 days. If one keeps growing, paste it to Claude.</p>
<ul class="faults">${faults.map(f => `<li>${safe(f.what)}<small>${f.n === 1 ? 'Once' : num(f.n) + ' times'}, last on ${dated(f.last)}. ${safe(f.phone)}, version ${safe(f.versions)}</small></li>`).join('')}</ul>` : '<p>Nothing in the last 30 days.</p>'}</section>
<section><h2>All the numbers</h2><p>Days start at midnight UTC.</p><div style="margin-top:14px">
<details><summary>Everything Seven counts</summary><div class="wrap"><table class="all"><thead><tr><th></th><th>Today</th><th>7 days</th><th>30 days</th></tr></thead><tbody>${GROUPS.map(([g, list]) => `<tr><th colspan="4">${g}</th></tr>${list.map(e => `<tr><td>${LABELS[e]}</td><td>${num(sum(0, 1, e))}</td><td>${num(sum(0, 7, e))}</td><td>${num(sum(0, 30, e))}</td></tr>`).join('')}`).join('')}</tbody></table></div></details>
<details><summary>Every day</summary><div class="wrap"><table class="daily"><thead><tr><th>Day</th>${EVENTS.map(e => `<th>${LABELS[e]}</th>`).join('')}</tr></thead><tbody>${every.map(d => `<tr><td>${dated(d)}</td>${EVENTS.map(e => `<td>${num(on(d, e))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></div></section>
</body></html>`;
}
module.exports = { statsPage, EVENTS };
