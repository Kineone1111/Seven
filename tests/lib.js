// Finds a browser to test with. Playwright isn't a dependency, so Render never has to install it
let pw; for (const m of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/npm-tools/node_modules/playwright'].filter(Boolean)) { try { pw = require(m); break; } catch (e) {} }
if (!pw) { console.error('Playwright is missing. Run: npm install --no-save playwright && npx playwright install chromium'); process.exit(2); }
const chrome = [process.env.CHROME, '/usr/bin/google-chrome'].find(p => p && require('fs').existsSync(p));
module.exports = { U: process.env.U, launch: (...args) => pw.chromium.launch({ executablePath: chrome, args: ['--no-sandbox', ...args] }) };
