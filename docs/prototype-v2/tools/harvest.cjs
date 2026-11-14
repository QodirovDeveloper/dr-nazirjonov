/* Renders every role × page × state × overlay of the prototype in Node (no browser) and collects the
   visible strings. Usage: node harvest.cjs [uz|ru|en] → writes strings-<lang>.json next to this file.
   With ru/en it runs every string through tr() and lists the ones that stayed Uzbek. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const lang = process.argv[2] || 'uz';
const dicts = fs.readdirSync(root).filter(f => /^dict-.*\.js$/.test(f)).sort();
const files = ['i18n.js', ...dicts, 'js/a-core.js', 'js/b-patient.js', 'js/c-doctor.js', 'js/d-admin.js', 'js/e-kit.js', 'js/f-app.js'];
function el(){ return {innerHTML:'', value:'', style:{}, dataset:{}, addEventListener(){}, querySelectorAll(){ return []; }, querySelector(){ return null; }, contains(){ return false; }, classList:{toggle(){}, add(){}, remove(){}}, clientWidth:1400, firstElementChild:{style:{}}}; }
const els = {};
const errs = [];
const ctx = {
  console:{log:console.log, warn(){}, error:(...a) => errs.push(a.map(x => x && x.message ? x.message : String(x)).join(' '))},
  setTimeout:() => 0, clearTimeout(){},
  document:{querySelector:s => els[s] || (els[s] = el()), getElementById:id => els['#' + id] || (els['#' + id] = el()), addEventListener(){}, activeElement:null, documentElement:{}},
  window:{addEventListener(){}, innerHeight:900}, getComputedStyle:() => ({paddingLeft:'0px', paddingRight:'0px'}),
  localStorage:{getItem(){ return null; }, setItem(){}}, CSS:{escape:s => s}, navigator:{clipboard:{writeText:() => Promise.resolve()}},
  __lang:lang, __errs:errs, __chrome:fs.readFileSync(path.join(root, 'body.html'), 'utf8'),
  __write:(name, data) => fs.writeFileSync(path.join(__dirname, name), data),
};
const srcs = files.map(f => fs.readFileSync(path.join(root, f), 'utf8'));
/* toast texts written in the code: toast('…') and data-a="toast:…" / "toastc:…" */
ctx.__toasts = [...new Set(srcs.slice(1 + dicts.length).join('\n').match(/toast\('[^']+'\)|'toastc?:[^']+'/g).map(s => s.replace(/^toast\('|'\)$|^'toastc?:|'$/g, '')))];
vm.createContext(ctx);
const code = srcs.join('\n;\n') + '\n;\n' + fs.readFileSync(path.join(__dirname, 'driver.js'), 'utf8');
vm.runInContext(code, ctx, {filename:'bundle.js'});
