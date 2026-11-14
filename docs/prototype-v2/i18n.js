'use strict';
/* ================= Languages =================
   The interface is written in Uzbek. After every render the visible text, placeholders and labels are
   swapped for Russian or English: TR holds whole phrases (Uzbek → [ru, en]), TRX holds patterns with
   numbers, names and dates. Language names, [translate="no"] parts and anything the viewer types stay as they are. */
const LANGS = [['uz','Oʻzbek tili','UZ','Interfeys oʻzbek tilida'],['ru','Русский','RU','Интерфейс на русском языке'],['en','English','EN','Interface in English']];
const LPROMPT = {uz:'Tilni tanlang', ru:'Выберите язык', en:'Choose language'};
let LANG = 'uz';
const TR = Object.create(null);
const TRX = [];
/** strings that read the same in every language (names, codes, brands): the checker skips them */
const KEEP = new Set();
const TRM = {ru:new Map(), en:new Map()};
const L2 = (ru, en) => LANG === 'ru' ? ru : en;

/* shared pieces for the patterns */
const MON_UZ = ['yanvar','fevral','mart','aprel','may','iyun','iyul','avgust','sentabr','oktabr','noyabr','dekabr'];
const MON_RU_G = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MON_RU = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const MON_EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const WD_UZ = ['dushanba','seshanba','chorshanba','payshanba','juma','shanba','yakshanba'];
const WD_RU = ['понедельник','вторник','среда','четверг','пятница','суббота','воскресенье'];
const WD_EN = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const plRu = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b > 1 && b < 5 ? few : b === 1 ? one : many; };
const money = num => LANG === 'ru' ? num + ' сум' : num.replace(/\s/g, ',') + ' UZS';
const monIdx = s => MON_UZ.indexOf(s.toLowerCase());
const wdIdx = s => WD_UZ.indexOf(s.toLowerCase());
/** a phrase inside a pattern: translated when the table has it, otherwise kept */
const part = s => { const h = TR[s]; return h ? h[LANG === 'ru' ? 0 : 1] : s; };

function tr(s){
  if (LANG === 'uz' || !s) return s;
  const memo = TRM[LANG];
  let out = memo.get(s);
  if (out !== undefined) return out;
  out = s;
  const hit = TR[s];
  if (hit) out = hit[LANG === 'ru' ? 0 : 1];
  else for (const [re, fn] of TRX){ const m = s.match(re); if (m){ const r = fn(m); if (r != null){ out = r; break; } } }
  memo.set(s, out);
  return out;
}
function trTo(L, s){ if (L === 'uz') return s; const h = TR[s]; return h ? h[L === 'ru' ? 0 : 1] : s; }
/** fill the table from rows of [uzbek, russian, english] */
const T = rows => { for (const [u, r, e] of rows) TR[u] = [r, e]; };
/** One Uzbek word can need two translations (a status chip "Faol" vs a tab "Faol"): the element gives a context key. */
function trCtx(el){
  if (!el || !el.getAttribute) return '';
  const d = el.getAttribute('data-tr'); if (d) return d;
  if (el.classList.contains('chip')) return 'chip';
  if (el.tagName === 'OPTION') return 'opt';
  if (el.closest('.btn')) return 'btn';
  if (el.tagName === 'B') return 'b';
  return '';
}
function trText(src, ctx){
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(src);
  const core = m[2].replace(/\s+/g, ' ');
  if (!core || !/[A-Za-zʻʼ]/.test(core)) return src;
  const c = ctx && LANG !== 'uz' ? TR[ctx + ':' + core] : null;
  const t = c ? c[LANG === 'ru' ? 0 : 1] : tr(core);
  return t === core ? src : m[1] + t + m[3];
}

/* Text nodes and attributes keep their Uzbek original, so static parts (the control bar) can switch back. */
const TRO = new WeakMap(), TRA = new WeakMap();
const TR_ATTR = ['placeholder','aria-label','title','alt'];
const TR_NO = '[translate="no"]', TR_SKIP = '[translate="no"],[data-f],script,style';
function trApply(root){
  if (!root || typeof document.createTreeWalker !== 'function') return;
  document.documentElement.lang = LANG;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode:n => n.parentElement && n.parentElement.closest(TR_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
  for (let n = walk.nextNode(); n; n = walk.nextNode()){
    const src = TRO.has(n) ? TRO.get(n) : n.nodeValue;
    const out = trText(src, trCtx(n.parentElement));
    if (out !== n.nodeValue){ if (!TRO.has(n)) TRO.set(n, src); n.nodeValue = out; }
  }
  root.querySelectorAll('[placeholder],[aria-label],[title],[alt],input[value]').forEach(el => {
    if (el.closest(TR_NO)) return;
    const attrs = TR_ATTR.filter(a => el.hasAttribute(a));
    if (el.tagName === 'INPUT' && el.hasAttribute('value') && !el.hasAttribute('data-f') && !/^(password|tel|number)$/.test(el.type)) attrs.push('value');
    if (!attrs.length) return;
    let o = TRA.get(el);
    if (!o){ o = {}; TRA.set(el, o); }
    for (const a of attrs){
      if (!(a in o)) o[a] = el.getAttribute(a);
      const out = trText(o[a]);
      if (out !== el.getAttribute(a)) el.setAttribute(a, out);
    }
  });
}
