// npm test. Starts Seven with a throwaway database, runs every *.test.js here on simulated phones, and clears up.
// It never uses DATABASE_URL, so it can't touch the real one. Set TEST_DATABASE_URL to a local database, or have Postgres installed
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PORT = Number(process.env.TEST_PORT) || 3990, PG = PORT + 1509,   // another TEST_PORT lets files run side by side
   as = process.getuid && process.getuid() === 0 ? ['su', ['postgres', '-s', '/bin/sh', '-c']] : ['sh', ['-c']];
const sh = c => execFileSync(as[0], [...as[1], c], { stdio: ['ignore', 'pipe', 'pipe'], cwd: '/' }).toString().trim();
let dir = '', bin = '', app;
function database() {
  const given = process.env.TEST_DATABASE_URL;
  if (given) { if (!['localhost', '127.0.0.1'].includes(new URL(given).hostname)) throw new Error('TEST_DATABASE_URL has to be on this computer'); return given; }
  const root = '/usr/lib/postgresql', v = fs.existsSync(root) && fs.readdirSync(root).sort((a, b) => b - a)[0];
  if (!v) throw new Error('Install Postgres, or set TEST_DATABASE_URL to a local database');
  bin = path.join(root, v, 'bin'); dir = sh('mktemp -d /tmp/seven-test-XXXXXX');
  sh(`${bin}/initdb -D ${dir}/db -U postgres -A trust`);
  sh(`${bin}/pg_ctl -D ${dir}/db -o "-p ${PG} -k ${dir} -h 127.0.0.1" -l ${dir}/log -w start`);
  return `postgres://postgres@127.0.0.1:${PG}/postgres`;
}
const tidy = () => { if (app) app.kill('SIGKILL'); if (dir) try { sh(`${bin}/pg_ctl -D ${dir}/db -m immediate stop; rm -rf ${dir}`); } catch (e) {} };
(async () => {
  const env = { ...process.env, DATABASE_URL: database(), PORT, STATS_KEY: 'test-key', CONTACT_EMAIL: 'hello@example.com',
    RESEND_KEY: 'test', KEEP_SECRET: 'only for tests '.repeat(4), MAIL_URL: `http://127.0.0.1:${PORT + 1}/`,
    STRIPE_KEY: 'sk_test_stand_in', STRIPE_HOOK: 'whsec_test', STRIPE_URL: `http://127.0.0.1:${PORT + 2}`, PAY_OPEN: '' };
  require('./stripe').stand(PORT + 2);
  // Stands in for the email service, so no real email is ever sent. Tests ask it for the last one: GET /?to=address
  const post = {};
  require('http').createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { if (q.method === 'POST') { const m = JSON.parse(b); post[m.to[0]] = m; } r.end(q.method === 'POST' ? '{}' : JSON.stringify(post[new URL(q.url, 'http://x').searchParams.get('to')] || null)); }); }).listen(PORT + 1, '127.0.0.1');
  app = spawn('node', [path.join(__dirname, '..', 'server.js')], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { app.stdout.on('data', d => { process.env.VERBOSE && process.stdout.write(d); if (/Short links: on/.test(d)) ok(); }); app.on('exit', () => no(new Error('The server stopped'))); setTimeout(() => no(new Error('The server didn’t start')), 15000); });
  let bad = 0;
  for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && (!process.argv[2] || f.includes(process.argv[2])))) {
    console.log('\n' + f);
    const code = await new Promise(ok => { const p = spawn('node', [path.join(__dirname, f)], { env: { ...process.env, U: `http://127.0.0.1:${PORT}`, MAIL: `http://127.0.0.1:${PORT + 1}/`, TEST_DB: env.DATABASE_URL, STRIPE_URL: env.STRIPE_URL }, stdio: 'inherit' }), t = setTimeout(() => { console.log('FAIL took too long'); p.kill('SIGKILL'); }, 240000); p.on('exit', c => { clearTimeout(t); ok(c); }); });
    if (code !== 0) bad++;
  }
  console.log(bad ? `\n${bad} failed` : '\nEverything passed'); tidy(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e.message); tidy(); process.exit(1); });
