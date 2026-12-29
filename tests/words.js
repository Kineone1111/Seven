// Finds everything Seven says: each tr('…') and tr`…` in the code, and the words written straight into index.html
const fs = require('fs'), path = require('path'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function spoken(code) {
  const found = new Set();
  // Skips over ${…}, with whatever is inside it, to the end of a template
  const template = i => { let key = '', n = 0; for (; code[i] !== '`'; i++) { if (code[i] === '\\') { key += code.slice(i, i + 2); i++; } else if (code[i] === '$' && code[i + 1] === '{') { key += '{' + n++ + '}'; i = gap(i + 2); } else key += code[i]; } return [key, i]; };
  const gap = i => { for (let deep = 0; ; i++) { if (code[i] === '`') i = template(i + 1)[1]; else if (code[i] === "'") { for (i++; code[i] !== "'"; i++) if (code[i] === '\\') i++; } else if (code[i] === '{') deep++; else if (code[i] === '}' && !deep--) return i; } };
  const plain = s => s.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
  for (const m of code.matchAll(/\btr(`|\(')/g)) {
    const from = m.index + m[0].length;
    if (m[1] === '`') found.add(plain(template(from)[0])); else found.add(plain(/^(?:\\.|[^'\\])*/.exec(code.slice(from))[0]));
  }
  return found;
}
const page = read('index.html'), body = page.slice(page.indexOf('<body>'), page.lastIndexOf('<script>'));
// In the page's own HTML, anything with a small letter in it is something to read
const written = [...body.replace(/<!--[\s\S]*?-->/g, '').matchAll(/>([^<]+)</g), ...body.matchAll(/(?:aria-label|placeholder)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-z]/.test(t) && t !== 'Seven');
const colours = [.../const COLOURS = \[(.*?)\]/.exec(page)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
const strip = code => code.replace(/^\s*(\/\/|\/?\*).*$/gm, '').replace(/^   .*as tr\('Your go'\).*$/m, '');
module.exports = { written, all: new Set([...written, ...colours, ...['index.html', 'sw.js', 'server.js', 'pay.js'].flatMap(f => [...spoken(strip(read(f)))])]) };
if (require.main === module) for (const k of module.exports.all) console.log(JSON.stringify(k));
