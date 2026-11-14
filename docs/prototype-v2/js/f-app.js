'use strict';
/* ================= pages, state, routing ================= */
const DOCPG = [['slogin','Xodim kirishi','auth'],['work','Navbat va ish maydoni','d-work'],['active','Faol suhbatlar','d-work'],['chatd','Bemor bilan ish: suhbat, xulosa','d-work'],['schedule','Klinika jadvali (kalendar)','d-schedule'],['registry','Reyestr','registry'],['notif','Bildirishnomalar',''],['profile','Profil va xavfsizlik','']];
const PG = {
  patient:[['lang','Til tanlash (birinchi ishga tushirish)','onb'],['push','Bildirishnomalarni yoqish','onb'],['register','Roʻyxatdan oʻtish','onb'],['regok','Hisob yaratildi',''],['login','Kirish','auth'],['reset','Parolni tiklash',''],['home','Asosiy','p-home'],['new','Yangi konsultatsiya va toʻlov','p-new'],['payres','Toʻlov natijasi',''],['list','Konsultatsiyalarim',''],['detail','Konsultatsiya tafsiloti',''],['chat','Suhbat','p-chat'],['records','Xulosalar',''],['record','Xulosa (hujjat)','p-record'],['clinic','Klinikada qayta koʻrik',''],['notif','Bildirishnomalar',''],['doctors','Shifokorlar',''],['profile','Profil va xavfsizlik','']],
  chief:DOCPG, spec:DOCPG,
  admin:[['slogin','Xodim kirishi','auth'],['report','Hisobot','a-report'],['services','Xizmatlar va narxlar',''],['doctors','Shifokorlar',''],['patients','Bemorlar',''],['admins','Adminlar',''],['codes','Parol tiklash kodi','a-codes'],['registry','Reyestr (tashxissiz)','registry'],['audit','Audit jurnali',''],['notif','Bildirishnomalar',''],['profile','Profil','']],
  kit:[['kit','Barcha UI elementlari va holatlari','']]
};
const SCN_OPTS = [['none','Konsultatsiya yoʻq'],['pay','Toʻlov kutilmoqda'],['queue','Navbatda'],['chat','Suhbatda'],['ref','Yoʻnaltirildi'],['done','Xulosa tayyor'],['clinic','Klinika koʻrigi'],['exp','Muddati oʻtgan'],['can','Bekor qilingan']];
const ROLE_L = {patient:'Bemor', chief:'Bosh shifokor', spec:'Mutaxassis', admin:'Admin', kit:'UI kit'};
function PTITLE(role, page){ const x = (PG[role] || []).find(p => p[0] === page); return x ? x[1] : ''; }
const DEV = {360:[360,780,'ph'], 390:[390,844,'ph'], 430:[430,932,'ph'], 768:[768,1024,'tb'], 1024:[1024,720,'lp'], 1440:[1440,900,'lp']};
const DUAL = [390, 1440];
const DCN = {ph:'Telefon', tb:'Planshet', lp:'Noutbuk'};
const COMPL0 = 'Uch haftadan beri ertalab boshim ogʻriyapti, ensa tomonda. Baʼzan koʻz oldim qorongʻilashadi.';
const S = {
  role:'patient', page:'lang', onb:true, v:'B', w:0, cw:1440, sc:'chat', ov:null, drop:null, toast:'', tab:{}, ps:{}, st:'ok',
  wiz:0, pay:'payme', compl:COMPL0,
  comp:'idle', sent:[], sentD:[], recId:'r1', sel:null, from:'work', acc:[], refTo:'rd', out:'clinic', cal:{m:10, d:19, t:'10:00'}, signSt:'',
  day:19, vst:{}, visSel:null, rf:{doc:'all', svc:'all', q:''}, srole:null, sex:'m', gby:'par', totp:false, closeOk:false, corrErr:false,
  ctype:'patient', cwho:'Karimov Anvar', vf1:false, vf2:false, apq:''
};
const roleKey = () => S.role === 'chief' || S.role === 'spec' ? 'doctor' : S.role;
const defPage = r => ({patient:'home', chief:'work', spec:'work', admin:'report', kit:'kit'})[r];
const ROUTES = {
  patient:{lang:P_lang, regok:P_regok, login:P_login, register:P_register, reset:P_reset, push:P_push, home:P_home, new:P_new, payres:P_payres, list:P_list, detail:P_detail, chat:P_chat, records:P_records, record:P_record, clinic:P_clinic, notif:P_notif, doctors:P_doctors, profile:P_profile},
  doctor:{slogin:P_login, work:D_work, active:D_active, chatd:D_chatd, schedule:D_schedule, registry:D_registry, notif:P_notif, profile:P_profile},
  admin:{slogin:P_login, report:A_report, services:A_services, doctors:A_doctors, patients:A_patients, admins:A_admins, codes:A_codes, registry:D_registry, audit:A_audit, notif:P_notif, profile:P_profile},
  kit:{kit:KITPAGE}
};
const widths = () => S.w ? [S.w] : DUAL;
const curDc = () => DEV[S.w || S.cw || 1440][2];
function ctx(w){ const [W, H, dc] = DEV[w]; return {v:'B', w, W, H, dc, ph:dc === 'ph', tb:dc === 'tb', lp:dc === 'lp', role:S.role, page:S.page, chief:S.role === 'chief', spec:S.role === 'spec'}; }
function OVERLAY(c){ if (!S.ov) return ''; const {id, arg} = S.ov; return OV_P(c, id) || OV_D(c, id, arg) || OV_A(c, id, arg) || ''; }

/* ================= render ================= */
const $ = s => document.querySelector(s);
const stage = $('#stage'), info = $('#info'), bar = $('#bar');
/* Switching the language also swaps the sample complaint, unless the viewer has edited it. */
function setLang(k){
  if (!LANGS.some(l => l[0] === k)) return;
  const sample = LANGS.some(l => trTo(l[0], COMPL0) === S.compl);
  LANG = k;
  if (sample) S.compl = trTo(k, COMPL0);
}
let lastKey = '';
function frameHTML(w){
  const [W, H, dc] = DEV[w], pad = dc === 'ph' ? 20 : dc === 'tb' ? 24 : 0;
  const c = ctx(w);
  let inner;
  try { inner = ROUTES[roleKey()][S.page](c); } catch (err) { inner = `<div class="app"><div class="main">${EMPTY('alert','Sahifa chizilmadi', esc(err.message), '')}</div></div>`; console.error(err); }
  const cap = S.w ? '' : `<div class="dcap"><b>${DCN[dc]}</b><span class="wtag">${w} px</span></div>`;
  return `<div class="dcol" data-w="${w}">${cap}<div class="dev" data-fw="${W + pad}" data-fh="${H + pad}"><div class="frame ${dc}" style="width:${W + pad}px;height:${H + pad}px"><div class="scr vB ${dc}" style="width:${W}px;height:${H}px">${inner}${OVERLAY(c)}${S.toast ? `<div class="toast" role="status">${I('check','s')}${esc(S.toast)}</div>` : ''}</div></div></div></div>`;
}
function render(keep=true){
  const key = S.role + '/' + S.page + '/' + S.w;
  const saved = {}, ae = document.activeElement, focusId = ae && stage.contains(ae) && ae.id ? ae.id : null, sel = focusId && ae.selectionStart != null ? ae.selectionStart : null;
  const focusW = focusId && ae.closest('.dcol') ? ae.closest('.dcol').dataset.w : null;
  if (keep && key === lastKey) stage.querySelectorAll('.dcol').forEach(col => col.querySelectorAll('[data-scroll]').forEach((el, i) => { saved[col.dataset.w + ':' + i] = el.scrollTop; }));
  lastKey = key;
  stage.innerHTML = widths().map(frameHTML).join('');
  trApply(stage);
  fit();
  stage.querySelectorAll('.dcol').forEach(col => col.querySelectorAll('[data-scroll]').forEach((el, i) => { const k = col.dataset.w + ':' + i; if (saved[k] != null) el.scrollTop = saved[k]; else if (el.dataset.scroll === 't') el.scrollTop = el.scrollHeight; }));
  if (focusId){ const scope = focusW ? stage.querySelector(`.dcol[data-w="${focusW}"]`) : stage; const el = scope && scope.querySelector('#' + CSS.escape(focusId)); if (el){ el.focus({preventScroll:true}); if (sel != null && el.setSelectionRange) try { el.setSelectionRange(sel, sel); } catch (e) {} } }
  syncBar(); renderInfo(); trApply(bar); trApply(info); persist();
}
function frameBox(w){ const [W, H, dc] = DEV[w], pad = dc === 'ph' ? 20 : dc === 'tb' ? 24 : 0; return [W + pad, H + pad, dc]; }
function fit(){
  const cs = getComputedStyle(stage), avail = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const vh = Math.max(420, window.innerHeight - 190), gap = 24;
  const sc = {};
  if (S.w){
    const [fw, fh, dc] = frameBox(S.w);
    sc[S.w] = Math.min(1, avail / fw, dc === 'lp' ? 1 : Math.max(0.5, vh / fh));
  } else {
    const [pw, ph] = frameBox(DUAL[0]), [lw] = frameBox(DUAL[1]);
    let sp = Math.min(1, Math.max(0.55, vh / ph));
    let sl = (avail - pw * sp - gap - 6) / lw;
    if (sl < 0.42){ sp = Math.min(1, avail / pw, Math.max(0.55, vh / ph)); sl = Math.min(1, avail / lw); }
    sc[DUAL[0]] = sp; sc[DUAL[1]] = Math.min(1, sl);
  }
  stage.querySelectorAll('.dcol').forEach(col => { const w = +col.dataset.w, [fw, fh] = frameBox(w), s = sc[w], dev = col.querySelector('.dev'), fr = dev.firstElementChild; dev.style.width = fw * s + 'px'; dev.style.height = fh * s + 'px'; fr.style.transform = `scale(${s})`; col.style.width = fw * s + 'px'; });
}
let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fit, 80); });

/* ================= actions ================= */
let tt;
function toast(t){ S.toast = t; render(); clearTimeout(tt); tt = setTimeout(() => { S.toast = ''; render(); }, 2200); }
function nav(page){
  const R = roleKey();
  if (!ROUTES[R][page]) return;
  S.page = page; S.ov = null; S.drop = null; S.comp = 'idle';
  if (page === 'lang') S.onb = true; else if (!['push','register'].includes(page)) S.onb = false;
  if (R === 'doctor'){ if (page === 'active') S.tab.dl = 'active'; if (page === 'work') S.tab.dl = curDc() === 'lp' ? 'active' : 'queue'; }
  render(false);
}
function pushMsg(m){
  const doc = S.role !== 'patient', arr = doc ? S.sentD : S.sent;
  const msg = {o:doc ? 0 : 1, t:'10:2' + (arr.length % 10), s:'sending', ...m};
  arr.push(msg); S.ov = null; S.comp = 'idle'; render();
  setTimeout(() => { msg.s = 'd'; render(); }, 1100);
}
function copyText(t){ try { navigator.clipboard.writeText(t).catch(() => {}); } catch (e) {} }
function act(a, el){
  const i = a.indexOf(':'), cmd = i < 0 ? a : a.slice(0, i), rest = i < 0 ? '' : a.slice(i + 1);
  switch (cmd){
    case 'noop': return;
    case 'go': return nav(rest);
    case 'role': { const [r, p] = rest.split(':'); S.role = r; S.st = 'ok'; return nav(p || defPage(r)); }
    case 'ov': { const p = rest.split(':'); S.ov = {k:p[0], id:p[1], arg:p.slice(2).join(':')}; S.drop = null; if (p[1] === 'sign') S.signSt = ''; if (p[1] === 'corr') S.corrErr = false; return render(); }
    case 'close': S.ov = null; return render();
    case 'drop': S.drop = S.drop === rest ? null : rest; return render();
    case 'tab': { const j = rest.indexOf(':'); S.tab[rest.slice(0, j)] = rest.slice(j + 1); return render(); }
    case 'ps': { const [g, v] = rest.split(':'); S.ps[g] = v; return render(); }
    case 'st': S.st = rest; return render();
    case 'sc': S.sc = rest; return render();
    case 'wiz': S.wiz = +rest; if (S.page === 'new') return render(); return nav('new');
    case 'pay': S.pay = rest; return render();
    case 'paygo': S.ps.payres = 'check'; nav('payres'); toast(S.pay === 'payme' ? 'Payme sahifasi ochilmoqda' : 'Click sahifasi ochilmoqda'); setTimeout(() => { if (S.page === 'payres' && S.ps.payres === 'check'){ S.ps.payres = 'ok'; S.sc = 'queue'; render(); } }, 3200); return;
    case 'addq': S.compl = (S.compl.trim() + ' ' + tr(rest)).trim(); return render();
    case 'lang': setLang(rest); return render();
    case 'setlang': setLang(rest); S.ov = null; return toast('Til oʻzgartirildi');
    case 'pushon': S.ps.notif = 'on'; nav('register'); return toast('Bildirishnomalar yoqildi');
    case 'notif': S.ps.notif = rest; return toast(rest === 'on' ? 'Bildirishnomalar yoqildi' : 'Bildirishnomalar oʻchirildi');
    case 'first': S.role = 'patient'; S.st = 'ok'; S.ps = {}; S.tab = {}; return nav('lang');
    case 'rec': S.recId = rest; return nav('record');
    case 'sex': S.sex = rest; return render();
    case 'regfor': S.ps.reg = rest === 'ward' ? 'guard' : 'ok'; return render();
    case 'gby': S.gby = rest; return render();
    case 'srole': S.srole = rest; return render();
    case 'comp':
      if (rest === 'text'){ const inp = el && el.closest('[data-comp]') && el.closest('[data-comp]').querySelector('input'); const x = inp ? inp.value.trim() : ''; if (x) pushMsg({k:'t', x}); return; }
      if (rest === 'send') return pushMsg({k:'v', d:'0:07', seed:8});
      S.comp = rest; return render();
    case 'send': if (rest === 'file') return pushMsg({k:'file', n:'qon_tahlili.jpg', z:'2,4 MB'}); return;
    case 'retry': return toast('Qayta yuborilmoqda');
    case 'toast': return toast(rest);
    case 'toastc': S.ov = null; return toast(rest);
    case 'copy': copyText(rest); return toast('Nusxalandi');
    case 'totp': if (rest === 'on'){ S.totp = true; S.ov = null; return toast('Ikki bosqichli himoya yoqildi'); } S.totp = false; return render();
    case 'closeok': S.closeOk = !S.closeOk; return render();
    case 'logout': S.ov = null; S.closeOk = false; return nav(S.role === 'patient' ? 'login' : 'slogin');
    case 'do': return doAct(rest, el);
    case 'sel': S.sel = rest; S.tab.bp = 'chat'; return render();
    case 'open': S.sel = rest; S.from = S.page === 'chatd' ? S.from : S.page; S.tab.dw = 'chat'; return nav('chatd');
    case 'accept': if (!S.acc.includes(rest)) S.acc.push(rest); S.sel = rest; S.tab.dl = 'active'; S.tab.bp = 'chat';
      if (curDc() !== 'lp'){ S.from = 'active'; S.tab.dw = 'chat'; S.page = 'chatd'; } return toast('Bemor qabul qilindi');
    case 'refto': S.refTo = rest; return render();
    case 'out': S.out = rest; return render();
    case 'cald': S.cal.d = +rest; return render();
    case 'calt': S.cal.t = rest; return render();
    case 'calm': { const m = S.cal.m + (+rest); if (m >= 10 && m <= 11){ S.cal.m = m; S.cal.d = m === 10 ? 19 : 3; } return render(); }
    case 'day': S.day = +rest; return render();
    case 'vsel': S.visSel = rest; return render();
    case 'vis': { const [k, id] = rest.split(':'); if (k === 'start'){ S.vst[id] = 'in'; S.ov = null; return toast('Koʻrik boshlandi'); } return; }
    case 'rf': { const [k, v] = rest.split(':'); S.rf[k] = v; S.drop = null; return render(); }
    case 'ctype': S.ctype = rest; return render();
    case 'cpick': S.cwho = rest; S.ps.codes = 'verify'; S.vf1 = S.vf2 = false; return render();
    case 'vf': S['vf' + rest] = !S['vf' + rest]; return render();
    case 'code': S.cwho = rest; S.ps.codes = 'verify'; S.vf1 = S.vf2 = false; return nav('codes');
  }
}
function doAct(x, el){
  const [k, arg] = x.split(':');
  if (k === 'cancel'){ S.sc = 'can'; S.ov = null; return toast('Konsultatsiya bekor qilindi'); }
  if (k === 'refer'){ S.ov = null; const d = D.docs.find(y => y.id === S.refTo); return toast((d ? d.sp : 'Mutaxassis') + 'ga yoʻnaltirildi'); }
  if (k === 'sign'){ S.signSt = 'load'; render(); setTimeout(() => { S.signSt = 'done'; render(); }, 950); return; }
  if (k === 'corr'){ const ta = el && el.closest('.mdl') && el.closest('.mdl').querySelector('textarea'); if (!ta || !ta.value.trim()){ S.corrErr = true; return render(); } S.ov = null; S.corrErr = false; return toast('Tuzatish v3 sifatida saqlandi'); }
  if (k === 'noshow'){ S.vst[arg] = 'noshow'; S.ov = null; return toast('Kelmadi deb belgilandi'); }
  if (k === 'export'){ S.ov = null; return toast('Excel fayli tayyorlandi (namuna)'); }
}

/* ================= events ================= */
stage.addEventListener('click', e => {
  const col = e.target.closest('.dcol'); if (col) S.cw = +col.dataset.w;
  const t = e.target.closest('[data-a],[data-stop]');
  if (S.drop && !e.target.closest('.dd')){ S.drop = null; if (!t || t.hasAttribute('data-stop') || !t.closest('.scr')){ render(); return; } }
  if (!t || t.hasAttribute('data-stop')) return;
  e.preventDefault();
  act(t.dataset.a, t);
});
stage.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-a]')){ e.preventDefault(); act(e.target.dataset.a, e.target); }
  const kc = e.target.closest && e.target.closest('.dcol'); if (kc) S.cw = +kc.dataset.w;
  if (e.key === 'Enter' && e.target.matches('[data-f="msg"]')){ e.preventDefault(); const x = e.target.value.trim(); if (x) pushMsg({k:'t', x}); }
});
let st2;
stage.addEventListener('input', e => {
  const f = e.target.dataset && e.target.dataset.f; if (!f) return;
  const v = e.target.value;
  if (f === 'msg'){ const comp = e.target.closest('[data-comp]'); if (comp) comp.classList.toggle('typing', v.trim().length > 0); }
  else if (f === 'compl') S.compl = v;
  else if (f === 'rq' || f === 'apq'){ if (f === 'rq') S.rf.q = v; else S.apq = v; clearTimeout(st2); st2 = setTimeout(render, 280); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && (S.ov || S.drop)){ S.ov = null; S.drop = null; render(); } });

/* ================= control bar & info ================= */
const selRole = $('#selRole'), selPage = $('#selPage'), selW = $('#selW');
selRole.addEventListener('change', () => { S.role = selRole.value; S.page = defPage(S.role); S.onb = false; S.ov = null; S.drop = null; S.st = 'ok'; render(false); });
selPage.addEventListener('change', () => nav(selPage.value));
selW.addEventListener('change', () => { S.w = +selW.value; S.ov = null; S.drop = null; render(false); });
const selLang = $('#selLang'), btnFirst = $('#btnFirst');
selLang.addEventListener('change', () => { setLang(selLang.value); render(); });
btnFirst.addEventListener('click', () => act('first'));
function syncBar(){
  selRole.value = S.role;
  selLang.value = LANG;
  selPage.innerHTML = (PG[S.role] || []).map(([k, l]) => `<option value="${k}"${k === S.page ? ' selected' : ''}>${l}</option>`).join('');
  selW.value = String(S.w);
}
function selCtl(label, key, cur, opts){ return `<label class="csel"><span>${label}</span><select data-k="${key}">${opts.map(([k, l]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`; }
function renderInfo(){
  const p = S.page, r = S.role;
  const vline = S.w ? `${DCN[DEV[S.w][2]]} · ${S.w} px. Tugmalar, formalar va oynalar ishlaydi.` : 'Bitta sahifa telefon va noutbukda bir vaqtda. Istalgan qurilmada bosing: holat ikkalasida yangilanadi.';
  let x = '';
  if (r === 'patient' && ['home','chat','detail','list','records','clinic','notif','new'].includes(p)) x += selCtl('Konsultatsiya','sc', S.sc, SCN_OPTS);
  if (p === 'login' || p === 'slogin') x += selCtl('Holat','ps:auth', S.ps.auth || 'ok', [['ok','Oddiy'],['err','Xato parol'],['lock','Limit: 5 xato'],['totp','TOTP kodi']]);
  if (p === 'register') x += selCtl('Holat','ps:reg', S.ps.reg || 'ok', [['ok','Oddiy'],['err','Xatolar'],['guard','Vasiylik']]);
  if (p === 'reset') x += selCtl('Holat','ps:reset', S.ps.reset || 'form', [['form','Forma'],['done','Muvaffaqiyat']]);
  if (p === 'payres') x += selCtl('Natija','ps:payres', S.ps.payres || 'check', [['check','Tekshirilmoqda'],['ok','Qabul qilindi'],['wait','Kechikmoqda'],['fail','Bekor qilindi']]);
  if (p === 'detail') x += selCtl('Payme','ps:detail', S.ps.detail || 'ok', [['ok','Odatiy'],['lock','Faol tranzaksiya']]);
  if (p === 'clinic') x += selCtl('Koʻrik','ps:clinic', S.ps.clinic || 'wait', [['wait','Kutilmoqda'],['in','Koʻrikda'],['noshow','Kelmadi']]);
  if (p === 'notif' && r === 'patient') x += selCtl('Push','ps:notif', S.ps.notif || 'on', [['on','Yoqilgan'],['off','Oʻchirilgan']]);
  if (p === 'codes') x += selCtl('Qadam','ps:codes', S.ps.codes || 'find', [['find','1. Qidirish'],['verify','2. Tekshirish'],['code','3. Kod']]);
  if (['list','notif','work','active','registry','patients','audit','records'].includes(p)) x += selCtl('Maʼlumot','st', S.st, [['ok','Bor'],['load','Yuklanmoqda'],['empty','Boʻsh'],['err','Xato']]);
  const title = `${ROLE_L[r]} · ${PTITLE(r, p)}`;
  info.innerHTML = `<div class="pt"><b>${title}</b><span>${vline}</span></div>${x ? `<div class="ctx">${x}</div>` : ''}`;
}
info.addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; const v = e.target.value; if (k === 'sc') S.sc = v; else if (k === 'st') S.st = v; else if (k.startsWith('ps:')) S.ps[k.slice(3)] = v; render(); });

/* ================= per-viewer persistence ================= */
const STORE = 'drn-proto-3';
function persist(){ try { localStorage.setItem(STORE, JSON.stringify({role:S.role, page:S.page, w:S.w, sc:S.sc, onb:S.onb, lang:LANG})); } catch (e) {} }
function restore(){ try { const o = JSON.parse(localStorage.getItem(STORE) || 'null'); if (o){ ['role','page','w','sc','onb'].forEach(k => { if (o[k] !== undefined) S[k] = o[k]; }); if (o.lang) setLang(o.lang); if (S.w && !DEV[S.w]) S.w = 0; if (!ROUTES[roleKey()] || !ROUTES[roleKey()][S.page]) { S.role = 'patient'; S.page = 'lang'; S.onb = true; } } } catch (e) {} }
restore();
render(false);
