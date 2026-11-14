'use strict';
/* ===== sample data (fictional; shown as examples) ===== */
const D = {
  me:{name:'Karimov Anvar', first:'Anvar', ini:'KA', age:34, sex:'erkak', phone:'+998 90 000 45 67', birth:'14.03.1992'},
  clinicPhone:'+998 71 000 00 00',
  docs:[
    {id:'dn', name:'Dr Nazirjonov', ini:'DN', sp:'Nevropatolog', chief:true, phone:'+998 90 000 10 01', bio:'Bosh shifokor. Har bir yangi murojaatni birinchi boʻlib koʻradi, kerak boʻlsa mutaxassisga yoʻnaltiradi.', on:true},
    {id:'rd', name:'Rahimova Dilnoza', ini:'RD', sp:'Kardiolog', phone:'+998 90 000 10 02', bio:'Yurak urishi, qon bosimi va yurak-qon tomir muammolari.', on:true},
    {id:'tb', name:'Toshmatov Bekzod', ini:'TB', sp:'Endokrinolog', phone:'+998 90 000 10 03', bio:'Qandli diabet va qalqonsimon bez kasalliklari.', on:true},
    {id:'ym', name:'Yusupova Malika', ini:'YM', sp:'Terapevt', phone:'+998 90 000 10 04', bio:'Shamollash, gripp va umumiy kasalliklar.', on:true},
    {id:'sr', name:'Saidov Rustam', ini:'SR', sp:'Gastroenterolog', phone:'+998 90 000 10 05', bio:'Oshqozon va ichak kasalliklari.', on:true},
    {id:'qu', name:'Qosimov Ulugʻbek', ini:'QU', sp:'Terapevt', phone:'+998 90 000 10 06', bio:'2025-yilda ishdan ketgan. Arxivdagi yozuvlari saqlanadi.', on:false}
  ],
  queue:[
    {id:'q1', name:'Yusupova Madina', ini:'YM', age:52, sex:'ayol', wait:34, c:'Bosh aylanishi, quloq shangʻillashi, bir haftadan beri', no:'2026-000127'},
    {id:'q2', name:'Ergashev Jasur', ini:'EJ', age:27, sex:'erkak', wait:12, c:'Uyqusizlik, ikki oydan beri', no:'2026-000128'},
    {id:'q3', name:'Toʻxtayeva Gulnora', ini:'TG', age:45, sex:'ayol', wait:3, c:'Qoʻl barmoqlari uvishishi, ertalab kuchli', no:'2026-000129'}
  ],
  active:[
    {id:'a1', name:'Karimov Anvar', ini:'KA', age:34, sex:'erkak', last:'Rahmat, doktor. Bosimim 125/80.', t:'10:01', unread:2, no:'2026-000124', phone:'+998 90 000 45 67', c:'Uch haftadan beri ertalabki bosh ogʻrigʻi, ensa sohasida'},
    {id:'a2', name:'Sobirov Otabek', ini:'SO', age:63, sex:'erkak', last:'Siz: Natijani kechqurun yozib yuboring', t:'10:12', unseen:18, no:'2026-000121', phone:'+998 90 000 77 03', c:'Bel ogʻrigʻi, oyoqqa tarqaladi'},
    {id:'a3', name:'Mirzayeva Lola', ini:'ML', age:38, sex:'ayol', last:'Bugun ancha yaxshi, rahmat.', t:'09:58', no:'2026-000122', c:'Bosh ogʻrigʻi, koʻngil aynishi'},
    {id:'a4', name:'Rasulov Akmal', ini:'RA', age:61, sex:'erkak', last:'Fayl: qon_tahlili.jpg', t:'09:31', unread:1, no:'2026-000120', c:'Qoʻl-oyoq uvishishi, chanqash'},
    {id:'a5', name:'Abdullayeva Nigora', ini:'AN', age:41, sex:'ayol', last:'Yoʻnaltirildi → kardiolog', t:'08:47', ref:'Rahimova D.', no:'2026-000131', c:'Yurak urishi tezlashishi, bosh aylanishi'}
  ],
  specRef:[
    {id:'s1', name:'Abdullayeva Nigora', ini:'AN', age:41, sex:'ayol', t:'11:20', isNew:true, no:'2026-000131', c:'Yurak urishi tezlashishi, bosh aylanishi', note:'Taxikardiya shikoyati, nevrologik belgilar yoʻq. Kardiolog koʻrigi kerak.'},
    {id:'s2', name:'Hamidov Sherzod', ini:'HS', age:56, sex:'erkak', t:'10:05', unread:1, no:'2026-000130', c:'Koʻkrakda bosim, hansirash', note:'Zoʻriqishda koʻkrakda bosim. EKG soʻraldi.'}
  ],
  specActive:[
    {id:'s3', name:'Ismoilova Zuhra', ini:'IZ', age:49, sex:'ayol', last:'Siz: Bosimni ertalab va kechqurun oʻlchang', t:'09:40', unseen:22, no:'2026-000119', phone:'+998 93 000 18 40', c:'Qon bosimi oshishi'}
  ],
  vis:[
    {id:'v0', d:17, t:'16:00', name:'Normatov Sardor', ini:'NS', age:29, st:'noshow', doc:'dn', why:'10.11 onlayn xulosasi'},
    {id:'v1', d:18, t:'14:30', name:'Qodirova Feruza', ini:'QF', age:58, st:'fin', doc:'dn', why:'11.11 klinika xulosasi'},
    {id:'v2', d:19, t:'10:00', name:'Karimov Anvar', ini:'KA', age:34, st:'wait', doc:'dn', why:'12.11 onlayn · G44.2'},
    {id:'v3', d:19, t:'11:30', name:'Sobirov Otabek', ini:'SO', age:63, st:'wait', doc:'dn', why:'10.11 onlayn xulosasi'},
    {id:'v4', d:19, t:'15:00', name:'Ismoilova Zuhra', ini:'IZ', age:49, st:'wait', doc:'rd', why:'09.11 onlayn · I10'},
    {id:'v5', d:20, t:'09:30', name:'Yusupova Madina', ini:'YM', age:52, st:'wait', doc:'dn', why:'12.11 onlayn xulosasi'},
    {id:'v6', d:20, t:'16:30', name:'Hamidov Sherzod', ini:'HS', age:56, st:'wait', doc:'rd', why:'12.11 onlayn xulosasi'},
    {id:'v7', d:21, t:'11:00', name:'Mirzayeva Lola', ini:'ML', age:38, st:'wait', doc:'dn', why:'11.11 onlayn xulosasi'}
  ],
  reg:[
    ['2026-000131','12.11.2026','Abdullayeva Nigora',41,'ayol','Onlayn','Rahimova D.','rd',null],
    ['2026-000130','12.11.2026','Hamidov Sherzod',56,'erkak','Onlayn','Rahimova D.','rd',null],
    ['2026-000129','12.11.2026','Toʻxtayeva Gulnora',45,'ayol','Onlayn','Dr Nazirjonov','dn',null],
    ['2026-000128','12.11.2026','Ergashev Jasur',27,'erkak','Onlayn','Dr Nazirjonov','dn',null],
    ['2026-000127','12.11.2026','Yusupova Madina',52,'ayol','Onlayn','Dr Nazirjonov','dn',null],
    ['2026-000124','12.11.2026','Karimov Anvar',34,'erkak','Onlayn','Dr Nazirjonov','dn','G44.2 Tarang tipidagi bosh ogʻrigʻi'],
    ['2026-000123','11.11.2026','Qodirova Feruza',58,'ayol','Klinika','Dr Nazirjonov','dn','M54.2 Servikalgiya'],
    ['2026-000122','11.11.2026','Mirzayeva Lola',38,'ayol','Onlayn','Yusupova M.','ym','J06.9 Oʻtkir respirator infeksiya'],
    ['2026-000121','10.11.2026','Sobirov Otabek',63,'erkak','Onlayn','Dr Nazirjonov','dn',null],
    ['2026-000120','10.11.2026','Rasulov Akmal',61,'erkak','Onlayn','Toshmatov B.','tb','E11.9 Qandli diabet, 2-tip'],
    ['2026-000119','09.11.2026','Ismoilova Zuhra',49,'ayol','Onlayn','Rahimova D.','rd','I10 Essensial gipertenziya'],
    ['2026-000118','08.11.2026','Normatov Sardor',29,'erkak','Onlayn','Saidov R.','sr','K29.7 Gastrit']
  ],
  pts:[
    ['Karimov Anvar','+998 90 000 45 67',34,'erkak','02.11.2026',true,'KA'],
    ['Abdullayeva Nigora','+998 93 000 12 34',41,'ayol','12.11.2026',true,'AN'],
    ['Sobirov Otabek','+998 90 000 77 03',63,'erkak','28.10.2026',true,'SO'],
    ['Mirzayeva Lola','+998 97 000 44 18',38,'ayol','15.09.2026',true,'ML'],
    ['Rasulov Akmal','+998 99 000 31 05',61,'erkak','03.08.2026',true,'RA'],
    ['Ergashev Jasur','+998 91 000 20 77',27,'erkak','12.11.2026',true,'EJ'],
    ['Normatov Sardor','+998 88 000 15 90',29,'erkak','21.06.2026',false,'NS']
  ],
  admins:[['Aliyev Sanjar','+998 90 000 30 01',true,'AS',true],['Qosimova Dilfuza','+998 90 000 30 02',true,'QD',false]],
  audit:[
    ['12.11 10:05','Dr Nazirjonov','shifokor','Xulosani imzoladi','kons. 0195f3a2','10.0.4.21'],
    ['12.11 10:02','Dr Nazirjonov','shifokor','Faylni ochdi','fayl 7c1e…','10.0.4.21'],
    ['12.11 09:44','Rahimova Dilnoza','shifokor','Avvalgi xulosani oʻqidi','yozuv 51ab…','10.0.4.33'],
    ['12.11 09:41','Dr Nazirjonov','shifokor','Qabul qildi (holat)','kons. 0195f3a2','10.0.4.21'],
    ['12.11 08:47','Dr Nazirjonov','shifokor','Yoʻnaltirdi → kardiolog','kons. 0195f2c8','10.0.4.21'],
    ['11.11 18:20','Aliyev Sanjar','admin','Reyestrni Excelga eksport qildi','—','10.0.4.10'],
    ['11.11 16:03','Aliyev Sanjar','admin','Parol tiklash kodi yaratdi','bemor 01938…','10.0.4.10'],
    ['11.11 12:15','Yusupova Malika','shifokor','Tuzatish qoʻshdi (v2)','yozuv 4f2d…','10.0.4.29']
  ],
  svc:[
    {n:'Onlayn konsultatsiya', k:'Onlayn', p:120000, ikpu:'10399001001000000', pk:'1495088', vat:0, on:true, used:389},
    {n:'Klinikada qayta koʻrik', k:'Klinika', p:0, ikpu:'—', pk:'—', vat:0, on:true, used:61},
    {n:'Onlayn konsultatsiya (2025 narxi)', k:'Onlayn', p:100000, ikpu:'10399001001000000', pk:'1495088', vat:0, on:false, used:1204}
  ],
  rec:{no:'2026-000124', date:'12.11.2026', time:'10:05', doc:'Dr Nazirjonov', sp:'nevropatolog, bosh shifokor',
    compl:'Uch haftadan beri ertalabki bosh ogʻrigʻi, ensa sohasida; baʼzan koʻz oldi qorongʻilashadi.',
    anam:'Kuniga 9–10 soat kompyuterda ishlaydi, uyqu 5–6 soat. MRT xulosasida oʻzgarish yoʻq. AQB 125/80.',
    code:'G44.2', dx:'Tarang tipidagi bosh ogʻrigʻi',
    tx:['Uyqu 7–8 soat, har kuni bir xil vaqtda yotish','Har soatda 5 daqiqa boʻyin mashqi','Bir hafta ogʻriq kundaligini yuritish'],
    fu:'19.11.2026, 10:00'},
  rec0:{no:'2026-000098', date:'05.08.2026', time:'15:40', doc:'Yusupova Malika', sp:'terapevt',
    compl:'Tana harorati 37,8, tomoq ogʻrigʻi, burun bitishi, 2 kundan beri.',
    anam:'Oilada shamollaganlar bor. Surunkali kasalliklari yoʻq.',
    code:'J06.9', dx:'Oʻtkir respirator infeksiya',
    tx:['Koʻp suyuqlik ichish','3–5 kun uy rejimi','Harorat 3 kundan oshsa, qayta murojaat qilish'],
    fu:null, ver:2, why:'Tavsiya matnidagi xato tuzatildi'}
};

/* ===== tiny helpers ===== */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
const I = (n, k='') => `<svg class="i ${k}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const AV = (ini, k='') => `<span class="av ${k}">${ini}</span>`;
const ST = {pay:'Toʻlov kutilmoqda', queue:'Navbatda', chat:'Suhbatda', ref:'Yoʻnaltirildi', done:'Xulosa tayyor', clinic:'Klinika koʻrigi', exp:'Muddati oʻtdi', can:'Bekor qilindi', wait:'Kutilmoqda', in:'Koʻrikda', fin:'Yakunlandi', noshow:'Kelmadi', uns:'Imzolanmagan', on:'Faol', off:'Faol emas', sent:'Yuborildi'};
const CH = (s, t) => `<span class="chip s-${s}">${t || ST[s] || s}</span>`;
const B = (t, k='pri', a='', x='') => `<button type="button" class="btn ${k}"${a ? ` data-a="${a}"` : ''}${x ? ' ' + x : ''}>${t}</button>`;
const IB = (ic, a='', lab='', dot=false) => `<button type="button" class="ib"${a ? ` data-a="${a}"` : ''}${lab ? ` aria-label="${lab}"` : ''}>${I(ic)}${dot ? '<i class="dot"></i>' : ''}</button>`;
const SW = (on, a) => `<button type="button" class="sw${on ? ' on' : ''}" data-a="${a}" role="switch" aria-checked="${on}"><i></i></button>`;
const CB = (on, a) => `<button type="button" class="cb${on ? ' on' : ''}" data-a="${a}" role="checkbox" aria-checked="${on}">${I('check','xs')}</button>`;
const RD = on => `<span class="rd${on ? ' on' : ''}"></span>`;
const SEG = (items, cur, pre) => `<div class="seg">${items.map(([k, l]) => `<button type="button" class="${k === cur ? 'on' : ''}" data-a="${pre}:${k}">${l}</button>`).join('')}</div>`;
const TABS = (items, cur, pre) => `<div class="tabs">${items.map(([k, l]) => `<button type="button" class="${k === cur ? 'on' : ''}" data-a="${pre}:${k}">${l}</button>`).join('')}</div>`;
const som = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' soʻm';
function F(o){
  const id = o.id || 'f' + Math.random().toString(36).slice(2, 7);
  const cls = ['fld', o.err ? 'is-e' : '', o.dis ? 'is-d' : '', o.focus ? 'is-f' : '', o.cls || ''].join(' ');
  const field = o.area
    ? `<textarea id="${id}" placeholder="${o.ph || ''}"${o.f ? ` data-f="${o.f}"` : ''}${o.dis ? ' disabled' : ''} rows="${o.rows || 4}">${esc(o.val)}</textarea>`
    : `<input id="${id}" type="${o.type || 'text'}" value="${esc(o.val)}" placeholder="${o.ph || ''}"${o.f ? ` data-f="${o.f}"` : ''}${o.dis ? ' disabled' : ''}${o.mode ? ` inputmode="${o.mode}"` : ''} autocomplete="off">`;
  return `<div class="${cls}"><label class="fl" for="${id}">${o.label}</label><span class="fi">${o.pre ? `<span class="pre">${o.pre}</span>` : ''}${field}${o.suf || ''}</span>${o.err ? `<span class="fe">${I('alert','xs')}${o.err}</span>` : o.hint ? `<span class="fh">${o.hint}</span>` : ''}</div>`;
}
function WAVE(n, played, seed){
  let h = '';
  for (let i = 0; i < n; i++){ const v = 5 + Math.round(Math.abs(Math.sin((i + seed) * 1.37) + Math.sin((i + seed) * 0.53)) * 8); h += `<i class="${i < played ? 'p' : ''}" style="height:${v}px"></i>`; }
  return `<span class="wave">${h}</span>`;
}
const EMPTY = (ic, t, p, act='') => `<div class="empty"><span class="ill">${I(ic,'xl')}</span><b class="h3">${t}</b><p>${p}</p>${act}</div>`;
const ERRB = (t, p, act='') => `<div class="empty err"><span class="ill">${I('wifi','xl')}</span><b class="h3">${t}</b><p>${p}</p>${act || B(I('refresh','s') + ' Qayta urinish','sec sm','st:ok')}</div>`;
const SKEL = n => Array.from({length:n}, () => `<div class="rw g12" style="padding:14px 0"><span class="skel" style="width:42px;height:42px;border-radius:50%"></span><span class="gr st g8"><span class="skel" style="height:13px;width:60%"></span><span class="skel" style="height:11px;width:85%"></span></span></div>`).join('');
function stateBlock(kind){
  if (S.st === 'load') return `<div class="padx">${SKEL(4)}</div>`;
  if (S.st === 'empty') return EMPTY(kind === 'notif' ? 'bell' : kind === 'reg' ? 'grid' : 'doc', kind === 'notif' ? 'Bildirishnoma yoʻq' : 'Hozircha hech narsa yoʻq', kind === 'queue' ? 'Navbatda bemor yoʻq. Yangi bemor toʻlov qilganda shu yerda paydo boʻladi va sizga bildirishnoma keladi.' : kind === 'reg' ? 'Tanlangan filtrlar boʻyicha yozuv topilmadi. Sana oraligʻini kengaytirib koʻring.' : 'Birinchi konsultatsiyangiz shu yerda koʻrinadi.', kind === 'reg' ? B('Filtrlarni tozalash','sec sm','st:ok') : '');
  if (S.st === 'err') return ERRB('Maʼlumot yuklanmadi', 'Internet aloqasini tekshiring. Maʼlumotlar yoʻqolmaydi, qayta urinib koʻring.');
  return '';
}
const MON = ['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentabr','Oktabr','Noyabr','Dekabr'];
const DW = ['Du','Se','Ch','Pa','Ju','Sh','Ya'];
const DWL = ['Dushanba','Seshanba','Chorshanba','Payshanba','Juma','Shanba','Yakshanba'];
function wd(d){ return (new Date(2026, 10, d).getDay() + 6) % 7; }
function CAL(y, m, sel, o={}){
  const off = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), prev = new Date(y, m, 0).getDate();
  let h = DW.map(d => `<span class="dw">${d}</span>`).join('');
  for (let i = 0; i < off; i++) h += `<button type="button" class="dim" tabindex="-1">${prev - off + 1 + i}</button>`;
  for (let d = 1; d <= days; d++){
    const past = o.min && d < o.min;
    const inRg = o.rg && d >= o.rg[0] && d <= o.rg[1];
    const cls = [d === sel || (o.rg && (d === o.rg[0] || d === o.rg[1])) ? 'on' : '', d === o.today ? 'td' : '', (o.ev || []).includes(d) ? 'ev' : '', past ? 'dim' : '', inRg && d !== o.rg[0] && d !== o.rg[1] ? 'rg' : ''].join(' ').trim();
    h += `<button type="button" class="${cls}"${o.pre && !past ? ` data-a="${o.pre}:${d}"` : ''}>${d}</button>`;
  }
  const tail = (7 - (off + days) % 7) % 7;
  for (let i = 1; i <= tail; i++) h += `<button type="button" class="dim" tabindex="-1">${i}</button>`;
  return `<div class="cal">${h}</div>`;
}
const TIMES = ['09:00','09:30','10:00','10:30','11:00','11:30','14:00','14:30','15:00','15:30','16:00','16:30'];
const BUSY = ['11:30','15:00'];
const TCH = (sel, pre) => `<div class="times">${TIMES.map(t => `<button type="button" class="${t === sel ? 'on' : ''}${BUSY.includes(t) ? ' x' : ''}" data-a="${pre}:${t}">${t}</button>`).join('')}</div>`;
let SEALN = 0;
function SEAL(sz=96, txt='DR NAZIRJONOV · IMZOLANGAN · 2026 ·', num='000124'){
  const id = 'sl' + (++SEALN);
  return `<svg class="seal" width="${sz}" height="${sz}" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="${id}" d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1-90 0"/></defs><circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="60" cy="60" r="33" fill="none" stroke="currentColor" stroke-width="1.5"/><text fill="currentColor" style="font:600 10px 'Source Code Pro',monospace;letter-spacing:2px"><textPath href="#${id}">${txt}</textPath></text><text x="60" y="55" text-anchor="middle" fill="currentColor" style="font:500 9px 'Source Code Pro',monospace">2026</text><text x="60" y="71" text-anchor="middle" fill="currentColor" style="font:600 13px 'Source Code Pro',monospace">${num}</text></svg>`;
}
const SPIKE = (k='spk') => `<svg class="${k}" viewBox="0 0 30 18" aria-hidden="true"><path d="M1 10h7l2.5-8 4 15 2.6-7H29"/></svg>`;

/* ===== identities & navigation ===== */
const WHO = {
  patient:{ini:'KA', name:'Karimov Anvar', sub:'Bemor'},
  chief:{ini:'DN', name:'Dr Nazirjonov', sub:'Bosh shifokor · nevropatolog'},
  spec:{ini:'RD', name:'Rahimova Dilnoza', sub:'Kardiolog · mutaxassis'},
  admin:{ini:'AS', name:'Aliyev Sanjar', sub:'Admin'},
  kit:{ini:'UI', name:'UI kit', sub:''}
};
const NAV = {
  patient:[['home','Asosiy','home'],['list','Konsultatsiyalar','chat'],['records','Xulosalar','doc'],['profile','Profil','user']],
  docPh:[['work','Navbat','queue'],['active','Suhbatlar','chat'],['schedule','Klinika','cal'],['registry','Reyestr','grid']],
  docLp:[['work','Konsultatsiyalar','queue'],['schedule','Klinika jadvali','cal'],['registry','Reyestr','grid']],
  admin:[['report','Hisobot','grid'],['services','Narxlar','tag'],['doctors','Shifokorlar','users'],['patients','Bemorlar','user'],['admins','Adminlar','shield'],['codes','Parol kodlari','key'],['registry','Reyestr','doc'],['audit','Audit','log']],
  adminPh:[['report','Hisobot','grid'],['patients','Bemorlar','user'],['codes','Kodlar','key'],['amenu','Menyu','menu']]
};
function navItems(c){
  if (c.role === 'patient') return NAV.patient;
  if (c.role === 'admin') return c.ph ? NAV.adminPh : NAV.admin;
  if (c.ph) return NAV.docPh.map(x => x[0] === 'work' && c.spec ? ['work','Yoʻnaltirilgan','queue'] : x);
  return NAV.docLp;
}
function navKey(c){
  const p = c.page;
  if (c.role === 'patient') return ({home:'home', new:'home', payres:'home', push:'home', list:'list', detail:'list', chat:'list', clinic:'list', records:'records', record:'records', profile:'profile', doctors:'doctors', notif:'notif'})[p] || '';
  if (c.role === 'admin') return p;
  if (c.ph) return ({work:'work', active:'active', chatd:'active', schedule:'schedule', registry:'registry'})[p] || '';
  return ({work:'work', active:'work', chatd:'work', schedule:'schedule', registry:'registry', notif:'notif', profile:'profile'})[p] || '';
}
function SIDEGROUPS(c){
  if (c.role === 'patient') return [['Bemor',[['home','Asosiy','home'],['list','Konsultatsiyalar','chat'],['records','Xulosalar','doc']]],['Maʼlumot',[['doctors','Shifokorlar','users'],['notif','Bildirishnomalar','bell'],['profile','Profil','user']]]];
  if (c.role === 'admin') return [['Umumiy',[['report','Hisobot','grid']]],['Boshqaruv',[['services','Xizmatlar va narxlar','tag'],['doctors','Shifokorlar','users'],['patients','Bemorlar','user'],['admins','Adminlar','shield'],['codes','Parol tiklash kodi','key']]],['Nazorat',[['registry','Reyestr','doc'],['audit','Audit jurnali','log']]]];
  return [['Ish',[['work','Konsultatsiyalar','queue'],['schedule','Klinika jadvali','cal']]],['Arxiv',[['registry','Reyestr','grid']]],['Shaxsiy',[['notif','Bildirishnomalar','bell'],['profile','Profil','user']]]];
}
function BRAND(c){
  if (c.v === 'A') return `<span class="bA">NAZIRJONOV<i>klinika</i></span>`;
  if (c.v === 'B') return `<span class="bB">${SPIKE()}Dr Nazirjonov</span>`;
  return `<span class="bC"><svg><use href="#i-seal"/></svg><span>Dr Nazirjonov<small>klinikasi</small></span></span>`;
}
const SBAR = () => `<div class="sbar"><span>9:41</span><svg><use href="#i-sbar"/></svg></div>`;
function MEBTN(c){
  const w = WHO[c.role];
  return `<span class="dd"><button type="button" class="av sm" data-a="drop:me" aria-label="Profil menyusi">${w.ini}</button>${S.drop === 'me' ? `<div class="menu r"><div style="padding:10px 12px"><b>${w.name}</b><div class="xs mu2">${w.sub}</div></div><hr><button type="button" data-a="go:profile">${I('user','s')}Profil</button><button type="button" data-a="go:notif">${I('bell','s')}Bildirishnomalar</button><button type="button" data-a="ov:sheet:lang">${I('globe','s')}Ilova tili<span class="xs mu2" translate="no" style="margin-left:auto">${(LANGS.find(x => x[0] === LANG) || LANGS[0])[2]}</span></button><hr><button type="button" data-a="ov:modal:logout">${I('out','s')}Chiqish</button></div>` : ''}</span>`;
}
function HDR(c, o){
  const right = o.right !== undefined ? o.right : `${IB('bell','go:notif','Bildirishnomalar',true)}${c.v !== 'C' ? `<button type="button" class="av sm" data-a="go:profile" aria-label="Profil">${WHO[c.role].ini}</button>` : ''}`;
  let left = '', mid;
  if (o.back){ left = IB('back', o.back.includes(':') ? o.back : 'go:' + o.back,'Orqaga'); mid = `<div class="tt">${o.title || ''}${o.sub ? `<small>${o.sub}</small>` : ''}</div>`; }
  else if (c.v === 'C' && o.title) mid = `<div class="tt">${o.title}${o.sub ? `<small>${o.sub}</small>` : ''}</div>`;
  else mid = `<div class="sp">${BRAND(c)}</div>`;
  return `<header class="hdr">${left}${mid}${right}</header>`;
}
function TABBAR(c){
  const k = navKey(c);
  return `<nav class="tabbar" aria-label="Asosiy menyu">${navItems(c).map(([key, l, ic]) => `<button type="button" class="${key === k ? 'on' : ''}" data-a="${key === 'amenu' ? 'ov:sheet:amenu' : 'go:' + key}">${I(ic)}<span>${l}</span></button>`).join('')}</nav>`;
}
function CRUMB(c){ const r = {patient:'Bemor', chief:'Bosh shifokor', spec:'Mutaxassis', admin:'Admin'}[c.role] || ''; return r + ' · ' + (PTITLE(c.role, c.page) || ''); }
function WIDE(c, body, o){
  const items = navItems(c), k = navKey(c) || c.page;
  const mainCls = 'main' + (o.fix ? ' fix' : '');
  if (c.v === 'A'){
    let vis = items, more = [];
    if (c.role === 'admin'){ const n = c.w >= 1440 ? 8 : (c.w >= 1024 ? 5 : 3); vis = items.slice(0, n); more = items.slice(n); }
    if (c.role === 'patient' && c.tb){ vis = items.slice(0, 3); }
    const nav = vis.map(([key, l]) => `<button type="button" class="${key === k ? 'on' : ''}" data-a="go:${key}">${l}</button>`).join('')
      + (more.length ? `<span class="dd"><button type="button" data-a="drop:more" class="${more.some(x => x[0] === k) ? 'on' : ''}">Yana ${I('chevd','xs')}</button>${S.drop === 'more' ? `<div class="menu">${more.map(([key, l, ic]) => `<button type="button" data-a="go:${key}" class="${key === k ? 'on' : ''}">${I(ic,'s')}${l}</button>`).join('')}</div>` : ''}</span>` : '');
    return `<div class="app wide"><header class="topnav">${BRAND(c)}<nav>${nav}</nav><span class="sp"></span>${IB('bell','go:notif','Bildirishnomalar',true)}${MEBTN(c)}</header><div class="${mainCls}" data-scroll="m">${body}</div></div>`;
  }
  if (c.v === 'B'){
    const nav = items.map(([key, l, ic]) => `<button type="button" class="${key === k ? 'on' : ''}" data-a="go:${key}">${I(ic)}<span>${l}</span></button>`).join('');
    return `<div class="app row wide"><aside class="rail"><span class="lg">${SPIKE()}</span>${nav}<div class="bot"><button type="button" data-a="go:notif" class="${c.page === 'notif' ? 'on' : ''}">${I('bell')}<i class="dot"></i><span>Xabarlar</span></button>${MEBTN(c)}</div></aside><div class="colx"><div class="${mainCls}" data-scroll="m">${body}</div></div></div>`;
  }
  const mini = c.tb;
  return `<div class="app row wide"><aside class="side${mini ? ' mini' : ''}"><div class="sbh">${mini ? `<svg style="width:32px;height:32px;color:var(--pri);display:block;margin:auto"><use href="#i-seal"/></svg>` : BRAND(c)}</div>${SIDEGROUPS(c).map(([g, its]) => `<div class="grp"><span>${g}</span>${its.map(([key, l, ic]) => `<button type="button" class="${key === k ? 'on' : ''}" data-a="go:${key}" title="${l}">${I(ic,'s')}<span>${l}</span></button>`).join('')}</div>`).join('')}<div class="me">${AV(WHO[c.role].ini,'sm')}<span class="t"><b>${WHO[c.role].name}</b><br><span class="mu2">${WHO[c.role].sub}</span></span></div></aside><div class="colx"><header class="topbar"><div class="tt"><small>${o.crumb || CRUMB(c)}</small><b>${o.title || PTITLE(c.role, c.page)}</b></div>${o.tools || ''}${IB('bell','go:notif','Bildirishnomalar',true)}${MEBTN(c)}</header><div class="${mainCls}" data-scroll="m">${body}</div></div></div>`;
}
function SHELL(c, body, o={}){
  if (c.ph){
    const tab = o.noTab ? '' : TABBAR(c);
    const hdr = o.noHdr ? '' : HDR(c, o);
    return `<div class="app ph${tab ? ' has-tab' : ''}">${SBAR()}${hdr}<div class="main${o.fix ? ' fix' : ''}" data-scroll="${o.end ? 't' : 'm'}">${body}</div>${o.foot || ''}${tab}</div>`;
  }
  return WIDE(c, body, o);
}
