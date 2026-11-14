/* prints every harvested string that is translated by a pattern (not by the exact table), in ru and en */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const dicts = fs.readdirSync(root).filter(f => /^dict-.*\.js$/.test(f)).sort();
const strings = JSON.parse(fs.readFileSync(path.join(__dirname, 'strings-uz.json'), 'utf8')).strings.map(x => x.s);
const ctx = {console, __s:strings, __rows:[]};
vm.createContext(ctx);
const driver = `
for (const s of __s){
  if (TR[s] || KEEP.has(s)) continue;
  LANG = 'ru'; const r = tr(s); LANG = 'en'; const e = tr(s);
  if (r !== s || e !== s) __rows.push([s, r, e]);
}`;
vm.runInContext(['i18n.js', ...dicts].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n;\n') + '\n;\n' + driver, ctx);
fs.writeFileSync(path.join(__dirname, 'patterns-out.txt'), ctx.__rows.map(([s, r, e]) => `${s}\n   RU: ${r}\n   EN: ${e}`).join('\n'));
console.log('rows:', ctx.__rows.length);
