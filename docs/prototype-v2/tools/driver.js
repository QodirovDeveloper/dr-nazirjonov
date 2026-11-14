/* appended to the bundle by harvest.cjs: has lexical access to S, frameHTML, PG, D … */
(function(){
  const OUT = new Map();
  const dec = s => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  let where = '';
  const add = t => { t = dec(t).replace(/\s+/g, ' ').trim(); if (!t || !/[A-Za-zʻʼ]/.test(t)) return; const o = OUT.get(t); if (o) o.n++; else OUT.set(t, {n:1, at:where}); };
  /* drop translate="no" subtrees (language names) before splitting into text nodes */
  const stripNo = h => { let out = h; for (let i = 0; i < 20; i++){ const m = out.match(/<(\w+)\b[^>]*translate="no"[^>]*>/); if (!m) break; const tag = m[1], start = m.index; let depth = 0, re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g'), end = -1; re.lastIndex = start; let x; while ((x = re.exec(out))){ if (x[0].endsWith('/>')) continue; depth += x[1] ? -1 : 1; if (depth === 0){ end = re.lastIndex; break; } } if (end < 0) break; out = out.slice(0, start) + out.slice(end); } return out; };
  const grab = html => {
    html = stripNo(html);
    for (const p of html.split(/<[^>]*>/)) add(p);
    for (const m of html.matchAll(/\s(?:placeholder|aria-label|title|alt)="([^"]*)"/g)) add(m[1]);
    for (const m of html.matchAll(/<input\b([^>]*)>/g)){ const v = m[1].match(/\svalue="([^"]*)"/), t = m[1].match(/\stype="([^"]*)"/), f = /\sdata-f=/.test(m[1]); if (v && !f && !(t && /password|tel|number/.test(t[1]))) add(v[1]); }
  };
  const BASE = JSON.stringify(S);
  const reset = () => { const b = JSON.parse(BASE); for (const k of Object.keys(S)) delete S[k]; Object.assign(S, b); };
  const W = [390, 768, 1440];
  const shot = (ws = W) => { for (const w of ws){ where = `${S.role}/${S.page}@${w}${S.ov ? ' ov:' + S.ov.id : ''}`; try { grab(frameHTML(w)); } catch (e){ __errs.push(where + ': ' + e.message); } } where = `${S.role}/${S.page} info`; renderInfo(); grab(info.innerHTML); syncBar(); grab(selPage.innerHTML); };
  const roles = ['patient', 'chief', 'spec', 'admin', 'kit'];
  const SCS = SCN_OPTS.map(x => x[0]);
  const go = (role, page, o = {}) => { reset(); S.role = role; S.page = page; S.onb = page === 'lang'; Object.assign(S, o); };

  /* 1. every page × data state (× scenario for the patient) */
  for (const role of roles) for (const [page] of PG[role]) for (const sc of role === 'patient' ? SCS : ['chat']) for (const st of ['ok', 'load', 'empty', 'err']){ go(role, page, {sc, st}); shot(); if (['push', 'register'].includes(page)){ S.onb = true; shot(); } }
  /* 2. page-level variants */
  const PS = {login:['auth', ['ok', 'err', 'lock', 'totp']], slogin:['auth', ['ok', 'err', 'lock', 'totp']], register:['reg', ['ok', 'err', 'guard']], reset:['reset', ['form', 'done']], payres:['payres', ['check', 'ok', 'wait', 'fail']], detail:['detail', ['ok', 'lock']], clinic:['clinic', ['wait', 'in', 'noshow']], notif:['notif', ['on', 'off']], profile:['notif', ['on', 'off']], codes:['codes', ['find', 'verify', 'code']]};
  for (const role of roles) for (const [page] of PG[role]){
    const ps = PS[page]; if (!ps) continue;
    for (const v of ps[1]) for (const sc of role === 'patient' ? SCS : ['chat']) for (const onb of [false, true]){ go(role, page, {sc, onb}); S.ps[ps[0]] = v; shot(); }
  }
  for (const r of ['doctor', 'admin']){ go('chief', 'slogin', {srole:r}); shot(); }
  for (const t of [false, true]) for (const role of roles){ go(role, 'profile', {totp:t}); shot(); }
  go('patient', 'push', {tab:{bat:'1'}}); shot(); S.onb = true; shot();
  for (const sc of SCS) for (const wiz of [0, 1, 2]) for (const pay of ['payme', 'click']){ go('patient', 'new', {sc, wiz, pay}); shot(); }
  for (const f of ['act', 'fin', 'can', 'all']) for (const sc of SCS){ go('patient', 'list', {sc, tab:{pl:f}}); shot(); }
  for (const t of ['patient', 'doctor', 'admin']) for (const who of D.pts.map(p => p[0])) for (const st of ['find', 'verify', 'code']){ go('admin', 'codes', {ctype:t, cwho:who, vf1:true, vf2:st === 'code'}); S.ps.codes = st; shot([390, 1440]); }
  for (const per of ['7', '30', 'm']) for (const ap of ['all', 'on', 'off']) for (const au of ['all', 'shifokor', 'admin']) for (const page of ['report', 'patients', 'audit']){ go('admin', page, {tab:{per, ap, au}}); shot([390, 1440]); }
  /* 3. the doctor's workplace */
  const ids = [...D.queue, ...D.active, ...D.specRef, ...D.specActive].map(x => x.id);
  for (const role of ['chief', 'spec']) for (const page of ['work', 'active', 'chatd']) for (const sel of ids) for (const acc of [[], D.queue.map(q => q.id)]) for (const t of ['chat', 'rec', 'hist']) for (const comp of ['idle', 'rec', 'pre']){
    go(role, page, {sel, acc, tab:{dl:t === 'chat' ? 'queue' : t === 'rec' ? 'active' : 'clinic', bp:t, dw:t}, comp}); shot([390, 1440]);
  }
  for (const role of ['chief', 'spec']) for (const day of WEEK) for (const visSel of D.vis.map(v => v.id)) for (const vst of [{}, {v2:'in', v3:'noshow', v5:'fin'}]){ go(role, 'schedule', {day, visSel, vst}); shot([390, 1440]); }
  for (const role of ['chief', 'spec', 'admin']) for (const doc of ['all', ...D.docs.map(d => d.id)]) for (const svc of ['all', 'Onlayn', 'Klinika']) for (const drop of [null, 'rng', 'rdoc', 'rsvc']){ go(role, 'registry', {rf:{doc, svc, q:''}, drop}); shot([390, 1440]); }
  /* 4. overlays */
  const OV = {
    patient:[['cancel'], ['consent'], ['attach'], ['filepv'], ['totp'], ['logout'], ['close'], ['edit'], ['cinfo'], ['lang']],
    chief:[['refer'], ['sign'], ['rec'], ['hist'], ['corr'], ['dact'], ['export'], ['lang'], ['logout'], ['totp'], ...D.vis.flatMap(v => [['noshow', v.id], ['vis', v.id]])],
    admin:[['amenu'], ['svc', ''], ['svc', '0'], ['svc', '1'], ['svc', '2'], ['svcconf'], ['doc', ''], ...D.docs.flatMap(d => [['doc', d.id], ['deact', d.id]]), ['deact', 'adm'], ['adm'], ...D.pts.map(p => ['pdeact', p[0]]), ['export'], ['lang'], ['logout'], ['totp']],
  };
  OV.spec = OV.chief;
  const PAGE1 = {patient:'home', chief:'work', spec:'work', admin:'report'};
  for (const role of Object.keys(OV)) for (const [id, arg] of OV[role]) for (const sc of role === 'patient' ? ['pay', 'queue', 'chat', 'ref'] : ['chat']){
    const vars = id === 'sign' ? [['', 'online', 10], ['', 'clinic', 10], ['', 'clinic', 11], ['done', 'online', 10], ['done', 'clinic', 10], ['done', 'clinic', 11]] : id === 'close' ? [[true], [false]] : id === 'corr' ? [[true], [false]] : id === 'rec' ? [['rec'], ['hist']] : id === 'doc' ? [[null], ['sp']] : id === 'vis' ? [[{}], [{[arg]:'in'}]] : [[0]];
    for (const v of vars){
      go(role, PAGE1[role], {sc}); S.ov = {k:'modal', id, arg:arg || ''};
      if (id === 'sign'){ S.signSt = v[0]; S.out = v[1]; S.cal = {m:v[2], d:v[2] === 10 ? 19 : 3, t:'10:00'}; }
      if (id === 'close') S.closeOk = v[0];
      if (id === 'corr') S.corrErr = v[0];
      if (id === 'rec') S.tab.rd = v[0];
      if (id === 'doc') S.drop = v[0];
      if (id === 'vis') S.vst = v[0];
      if (id === 'refer') for (const d of D.docs){ S.refTo = d.id; shot([390, 1440]); }
      shot([390, 1440]);
    }
  }
  /* 5. menus and toasts */
  for (const role of roles) for (const page of ['home', 'work', 'report', 'schedule', 'registry']){ if (!ROUTES[role === 'chief' || role === 'spec' ? 'doctor' : role][page]) continue; go(role, page, {drop:'me'}); shot([1440]); }
  const TOASTS = new Set(['Payme sahifasi ochilmoqda', 'Click sahifasi ochilmoqda', 'Mutaxassisga yoʻnaltirildi', ...D.docs.filter(d => !d.chief).map(d => d.sp + 'ga yoʻnaltirildi')]);
  for (const t of __toasts) TOASTS.add(t);
  for (const t of TOASTS){ go('patient', 'home', {toast:t}); shot([390]); }
  /* 6. the control bar */
  where = 'chrome'; grab(__chrome);
  for (const role of roles){ reset(); S.role = role; syncBar(); grab(selPage.innerHTML); }

  /* report */
  const list = [...OUT.entries()].map(([s, o]) => ({s, n:o.n, at:o.at}));
  if (__lang === 'uz'){
    list.sort((a, b) => a.at.localeCompare(b.at) || a.s.localeCompare(b.s));
    __write('strings-uz.json', JSON.stringify({count:list.length, errors:[...new Set(__errs)], strings:list}, null, 1));
    console.log('strings:', list.length, 'errors:', new Set(__errs).size);
  } else {
    LANG = __lang;
    const piece = p => { p = p.trim(); return !p || !/[A-Za-zʻʼ]/.test(p) || KEEP.has(p) || KEEPX.some(re => re.test(p)); };
    const neutral = s => s.split(/ · |, | — |: /).every(piece);
    const names = [...KEEP].filter(k => /[ʻʼ]/.test(k));
    const UZW = /(^|[\s(“])(va|bilan|uchun|yoʻq|kerak|boʻlsa|mumkin|shifokor|bemor|xulosa|suhbat|toʻlov|koʻrik|konsultatsiya|kun|yosh|daq|ta|qiling|boʻladi|emas|hali|yoki|faqat|shu|bu)(?=$|[\s.,:;!?”)])/i;
    const leftover = out => { let o = out; for (const k of names) o = o.split(k).join(''); return /[ʻʼ]/.test(o) || UZW.test(o); };
    const miss = [], half = [];
    for (const x of list){ const out = tr(x.s); if (out === x.s){ if (!neutral(x.s)) miss.push(x); } else if (leftover(out)) half.push({...x, out}); }
    __write(`missing-${__lang}.json`, JSON.stringify({count:miss.length, half:half.length, of:list.length, errors:[...new Set(__errs)], missing:miss, partly:half}, null, 1));
    console.log(__lang, 'missing:', miss.length, 'partly:', half.length, 'of', list.length, 'errors:', new Set(__errs).size);
  }
})();
