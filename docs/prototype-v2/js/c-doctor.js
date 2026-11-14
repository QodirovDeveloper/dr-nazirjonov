'use strict';
/* ================= doctor data helpers ================= */
const DQ = c => c.spec ? D.specRef : D.queue.filter(q => !S.acc.includes(q.id));
const DA = c => c.spec ? D.specActive : D.queue.filter(q => S.acc.includes(q.id)).map(q => ({...q, last:'Siz suhbatni boshladingiz', t:'hozir'})).concat(D.active);
const DFIND = id => [...D.queue, ...D.active, ...D.specRef, ...D.specActive].find(x => x.id === id);
function DSEL(c){ const id = S.sel && DFIND(S.sel) && ((c.spec && /^s/.test(S.sel)) || (!c.spec && !/^s/.test(S.sel))) ? S.sel : (c.spec ? 's1' : 'a1'); return DFIND(id); }
const ISQ = (c, p) => !c.spec && D.queue.some(q => q.id === p.id) && !S.acc.includes(p.id);
const VIS = c => D.vis.filter(v => v.doc === (c.spec ? 'rd' : 'dn')).map(v => ({...v, st:S.vst[v.id] || v.st}));
const STV = s => ({wait:'Kutilmoqda', in:'Koʻrikda', fin:'Yakunlandi', noshow:'Kelmadi'})[s];
function DMSGS(c, p){
  if (p.id === 'a1') return [{day:'Bugun, 12-noyabr'},{o:1, k:'file', n:'MRT_xulosa.pdf', z:'1,2 MB · navbatda yuborilgan', t:'09:20'},{o:0, k:'t', x:'Vaalaykum assalom, Anvar aka. MRT xulosangizni koʻrdim. Ogʻriq kunning qaysi vaqtida kuchayadi?', t:'09:43', s:'r'},{o:1, k:'t', x:'Asosan ertalab, ensa tomonda. Baʼzan koʻz oldim qorongʻilashadi.', t:'09:45'},{o:1, k:'v', d:'0:42', t:'09:47', seed:5},{o:0, k:'t', x:'Bosimingizni oʻlchab, natijani yozib yuboring.', t:'09:52', s:'r'},{o:1, k:'t', x:'Rahmat, doktor. Bosimim 125/80.', t:'10:01'}].concat(S.sentD);
  if (p.id === 's1') return [{day:'Bugun, 12-noyabr'},{o:1, k:'t', x:'Assalomu alaykum. Ikki haftadan beri boshim aylanadi, yuragim tez-tez uradi.', t:'10:52'},{o:2, who:'Dr Nazirjonov · bosh shifokor', k:'t', x:'Nigora opa, sizni kardiologimizga yoʻnaltiryapman. U shu suhbatda davom ettiradi.', t:'11:20'},{o:0, k:'t', x:'Assalomu alaykum, Nigora opa. Bosimingiz va yurak urishingizni oʻlchab yuboring, iltimos.', t:'11:31', s:'r'},{o:1, k:'v', d:'0:35', t:'11:40', seed:9},{o:1, k:'file', n:'EKG_natija.pdf', z:'820 KB', t:'11:41'}].concat(S.sentD);
  const m = [{day:'Bugun'},{o:1, k:'t', x:p.c + '.', t:'09:30'}];
  if (!ISQ(c, p)){ m.push({o:0, k:'t', x:'Assalomu alaykum! Batafsilroq yozing yoki ovozli xabar yuboring.', t:'09:40', s:p.unseen ? 'd' : 'r'}); if (p.last && !/^Siz/.test(p.last) && !/^Yoʻnal/.test(p.last)) m.push({o:1, k:'t', x:p.last, t:p.t}); }
  return m.concat(S.sentD);
}
function DTHREAD(c, p){ return `<div class="thread">${DMSGS(c, p).map(m => MSG(c, m, m.o === 0 ? 'out' : 'in')).join('')}</div>`; }
function RECFORM(c, p){
  const pre = p.id === 'a1';
  return `<div class="st g12 recf">
    ${F({id:'rf-c', label:'Shikoyatlar', area:true, rows:2, val:pre ? D.rec.compl : p.c + '.'})}
    ${F({id:'rf-a', label:'Anamnez', area:true, rows:2, val:pre ? D.rec.anam : '', ph:'Kasallik tarixi, oʻlchovlar'})}
    <div class="fld"><span class="fl">Tashxis</span><div class="rw g8"><span class="fi" style="width:96px;flex:0 0 96px"><input id="rf-k" value="${pre ? 'G44.2' : ''}" placeholder="Kod" aria-label="Tashxis kodi"></span><span class="fi gr"><input id="rf-d" value="${pre ? D.rec.dx : ''}" placeholder="Tashxis matni" aria-label="Tashxis matni"></span></div><span class="fh">Kod hozircha qoʻlda yoziladi; ICD-10 lugʻati keyingi bosqichda.</span></div>
    ${F({id:'rf-t', label:'Tavsiya', area:true, rows:3, val:pre ? D.rec.tx.join('; ') + '.' : '', ph:'Davolash va tavsiyalar'})}
    <div class="rw g6 xs mu2">${I('check','xs')} Qoralama saqlandi · <span class="tn">10:02</span> · bemor qoralamani koʻrmaydi</div>
  </div>`;
}
function HIST(c, p){
  if (p.id !== 'a1') return EMPTY('doc','Avvalgi xulosa yoʻq','Bemorning imzolangan xulosalari shu yerda chiqadi.','');
  return `<div class="st g10"><button type="button" class="${c.v === 'A' ? 'li' : 'card'} st g6" data-a="ov:modal:hist" style="text-align:left;width:100%;align-items:stretch"><span class="rw bt"><b class="num">J06.9</b><span class="xs mu2 tn">05.08.2026 · v2</span></span><span>Oʻtkir respirator infeksiya</span><span class="sm mu">Yusupova Malika, terapevt</span></button><p class="xs mu2">Oʻqish audit jurnaliga yoziladi.</p></div>`;
}
function QPANEL(c, p){
  return `<div class="st g16" style="padding:18px;max-width:560px">
    <div class="${c.v === 'A' ? '' : 'card'} st g12"><span class="lbl">Shikoyat</span><p>${p.c}.</p><div class="rw g16 wr sm mu"><span class="rw g6">${I('clock','xs')} Navbatda <b class="tn ${p.wait >= 30 ? 'warnc' : ''}">${p.wait} daq</b></span><span class="rw g6">${I('card','xs')} Toʻlangan</span><span class="rw g6 num">№ ${p.no}</span></div></div>
    <div class="note">${I('info','s')}<span>Qabul qilsangiz, bemorga “Shifokor suhbatni boshladi” bildirishnomasi boradi. Bemor navbatda yuborgan fayllar suhbatda koʻrinadi.</span></div>
    ${B(I('check','s') + ' Qabul qilish','pri blk lg','accept:' + p.id)}
  </div>`;
}
function QROW(c, p){
  const hot = p.wait >= 30;
  return `<button type="button" class="li drow${p.id === S.sel && !c.ph ? ' on' : ''}" data-a="${c.lp ? 'sel' : 'open'}:${p.id}">${AV(p.ini,'sm')}<span class="gr st g4"><b>${p.name} <span class="xs mu2" style="font-weight:400;white-space:nowrap">${p.age} · ${p.sex}</span></b><span class="sm mu ell">${p.c}</span></span><span class="st g4" style="align-items:flex-end"><span class="tn sm ${hot ? 'warnc b' : 'mu'}">${p.wait} daq</span>${hot ? `<span class="chip s-wait" style="height:20px;font-size:11px">30+</span>` : ''}</span></button>`;
}
function AROW(c, p, ref){
  return `<button type="button" class="li drow${p.id === S.sel && !c.ph ? ' on' : ''}" data-a="${c.lp ? 'sel' : 'open'}:${p.id}">${AV(p.ini,'sm')}<span class="gr st g4"><b>${p.name} <span class="xs mu2" style="font-weight:400;white-space:nowrap">${p.age} · ${p.sex}</span></b><span class="sm mu ell">${ref ? p.c : p.last}</span>${p.unseen >= 15 ? `<span class="rw g6 xs warnc b">${I('phone','xs')}Bemor oʻqimadi · ${p.unseen} daq · <span class="tn" style="font-weight:500;color:var(--ink)">${p.phone}</span></span>` : ''}${p.ref ? `<span class="xs mu2">→ ${p.ref} (kardiolog)</span>` : ''}</span><span class="st g4" style="align-items:flex-end"><span class="xs mu2 tn">${p.t}</span>${p.unread ? `<span class="cnt">${p.unread}</span>` : ''}${p.isNew ? `<span class="cnt" style="--cntb:var(--sig)">yangi</span>` : ''}</span></button>`;
}
function VROW(c, v){ return `<div class="li drow"><span class="tn b" style="width:46px">${v.t}</span><span class="gr st g4"><b>${v.name}</b><span class="xs mu">Qayta koʻrik · ${v.why}</span></span>${CH(v.st, STV(v.st))}</div>`; }
function DLIST(c){
  const seg = S.tab.dl || (c.page === 'active' ? 'active' : 'queue');
  const q = DQ(c), a = DA(c), today = VIS(c).filter(v => v.d === 19);
  const segs = [['queue', (c.spec ? 'Yoʻnaltirilgan' : 'Navbat') + ` <em>${q.length}</em>`], ['active', `Faol <em>${a.length}</em>`], ['clinic', `Klinika <em>${today.length}</em>`]];
  let rows;
  if (S.st !== 'ok') rows = stateBlock('queue');
  else if (seg === 'queue') rows = (c.spec ? q.map(p => AROW(c, p, true)) : q.map(p => QROW(c, p))).join('') || EMPTY('queue','Navbat boʻsh','Yangi bemor toʻlov qilganda shu yerda chiqadi.','');
  else if (seg === 'active') rows = a.map(p => AROW(c, p)).join('');
  else rows = today.map(v => VROW(c, v)).join('');
  const hot = !c.spec && q.filter(x => x.wait >= 30).length;
  const alert = hot && seg !== 'queue' ? `<button type="button" class="qalert" data-a="tab:dl:queue">${I('alert','s')}<span>Navbatda ${hot} bemor 30 daqiqadan koʻp kutmoqda</span></button>` : '';
  return `${alert}<div class="wkseg">${c.v === 'A' ? TABS(segs, seg, 'tab:dl') : SEG(segs, seg, 'tab:dl')}</div><div class="wkrows" data-scroll="l">${rows}</div>`;
}
function WKHEAD(c, p, q){
  return `<div class="wkh rw g12">${AV(p.ini)}<div class="gr"><b class="h3">${p.name}</b><div class="sm mu">${p.age} yosh · ${p.sex}${p.phone ? ` · <span class="tn">${p.phone}</span>` : ''} · № <span class="tn">${p.no}</span></div></div>${q ? CH('queue') : c.v === 'C' ? CH('chat') : ''}${q || !c.chief ? '' : B(I('refer','s') + ' Yoʻnaltirish','sec sm','ov:modal:refer')}${q || c.v !== 'A' ? '' : B(I('pen','s') + ' Xulosa yozish','pri sm','ov:drw:rec')}</div>`;
}
function WORK_A(c){
  const p = DSEL(c), q = ISQ(c, p);
  const center = q ? `<div class="gr" style="overflow:auto">${QPANEL(c, p)}</div>` : `<div class="gr" style="overflow:auto" data-scroll="t">${DTHREAD(c, p)}</div>${COMP(c)}`;
  return SHELL(c, `<div class="wkA"><aside class="wklist">${DLIST(c)}</aside><section class="wkchat">${WKHEAD(c, p, q)}${center}</section></div>`, {fix:true});
}
function MLN(k){ const m = {q:['q','o','o','o'], qh:['n','o','o','o'], a:['d','q','o','o'], ah:['d','n','o','o'], r:['d','d','q','o'], s:['d','q','o','o'], v:['d','d','d','q']}[k]; return `<span class="ml">${m.map(x => `<i class="${x === 'd' ? '' : x}"></i>`).join('')}</span>`; }
function BROW(c, x){
  const kind = x._k === 'q' ? (x.wait >= 30 ? 'qh' : 'q') : x._k === 'r' ? 's' : x.ref ? 'r' : (x.unseen >= 15 ? 'ah' : 'a');
  const st = x._k === 'q' ? `<span class="bst${x.wait >= 30 ? ' s' : ''}">${I('clock','xs')}Navbatda <span class="num">${x.wait}:${String(12 + x.wait % 40).padStart(2,'0')}</span></span>` : x.unseen >= 15 ? `<span class="bst s">${I('phone','xs')}Bemor oʻqimadi · ${x.unseen} daq</span>` : x.ref ? `<span class="bst">Kardiologda · ${x.ref}</span>` : x._k === 'r' ? `<span class="bst">${x.isNew ? 'Yangi yoʻnaltirildi' : 'Yoʻnaltirildi'} · ${x.t}</span>` : `<span class="bst">${x.unread ? x.unread + ' ta yangi xabar' : 'Javob kutilmoqda'}</span>`;
  const act = x._k === 'q' ? B('Qabul qilish','pri xs','accept:' + x.id) : B(x.id === S.sel ? 'Ochiq' : 'Ochish','sec xs','sel:' + x.id);
  return `<div class="btr${x.id === S.sel ? ' sel' : ''}" data-a="sel:${x.id}" role="button" tabindex="0"><span class="gr"><b>${x.name}<small> ${x.age} · ${x.sex}</small></b><span class="s1">${x.c}</span></span>${MLN(kind)}${st}<span class="bac">${act}</span></div>`;
}
function BVROW(c, v){ return `<div class="btr"><span class="gr"><b>${v.name}<small> ${v.age}</small></b><span class="s1">Qayta koʻrik · ${v.why}</span></span>${MLN('v')}<span class="bst"><span class="num">${v.t}</span> · ${STV(v.st)}</span><span class="bac">${v.st === 'wait' ? B('Keldi','sec xs','vis:start:' + v.id) + B('Kelmadi','gh xs','ov:modal:noshow:' + v.id) : ''}</span></div>`; }
function WORK_B(c){
  const p = DSEL(c), q = ISQ(c, p), pt = S.tab.bp || 'chat';
  const qs = DQ(c), as = DA(c), vis = VIS(c).filter(v => v.d === 19);
  const att = [...(c.spec ? [] : qs.filter(x => x.wait >= 30).map(x => ({...x, _k:'q'}))), ...as.filter(x => x.unseen >= 15).map(x => ({...x, _k:'a'}))];
  const rq = c.spec ? qs.map(x => ({...x, _k:'r'})) : qs.filter(x => x.wait < 30).map(x => ({...x, _k:'q'}));
  const ra = as.filter(x => !(x.unseen >= 15)).map(x => ({...x, _k:'a'}));
  const grp = (t, arr, s) => arr.length ? `<div class="bgh${s ? ' s' : ''}">${t} · ${arr.length}</div>${arr.map(x => BROW(c, x)).join('')}` : '';
  const table = S.st !== 'ok' ? stateBlock('queue') : `<div class="btr hd"><span>Bemor va shikoyat</span><span>Yoʻl</span><span>Holat</span><span></span></div>${grp('Diqqat talab qiladi', att, true)}${grp(c.spec ? 'Yoʻnaltirilgan' : 'Navbatda', rq)}${grp('Suhbatda', ra)}${vis.length ? `<div class="bgh">Bugun klinikada · ${vis.length}</div>${vis.map(v => BVROW(c, v)).join('')}` : ''}`;
  const pbody = q ? `<div class="gr" style="overflow:auto">${QPANEL(c, p)}</div>` : pt === 'chat' ? `<div class="gr" style="overflow:auto" data-scroll="t">${DTHREAD(c, p)}</div>${COMP(c)}` : `<div class="gr" style="overflow:auto;padding:14px 16px">${pt === 'rec' ? RECFORM(c, p) : HIST(c, p)}</div>`;
  const panel = `<aside class="bpanel"><div class="rw g12" style="padding:16px 16px 10px">${AV(p.ini)}<div class="gr"><b class="h3">${p.name}</b><div class="sm mu">${p.age} yosh · ${p.sex} · <span class="num">${p.no}</span></div></div></div>${q ? '' : `<div style="padding:0 16px 8px">${SEG([['chat','Suhbat'],['rec','Xulosa'],['hist','Tarix']], pt, 'tab:bp')}</div>`}${pbody}${q ? '' : `<div class="bpf">${c.chief ? B(I('refer','s') + ' Yoʻnaltirish','sec','ov:modal:refer') : ''}${B(I('pen','s') + ' Imzolash','pri','ov:modal:sign')}</div>`}</aside>`;
  const legend = `<span class="rw g10 xs mu2"><span class="ml"><i></i></span>bajarildi <span class="ml"><i class="q"></i></span>hozir <span class="ml"><i class="n"></i></span>diqqat</span>`;
  return SHELL(c, `<div class="wkB"><div class="bmain"><div class="rw bt g16 wr" style="margin-bottom:14px"><h1 class="h1">${c.spec ? 'Yoʻnaltirilgan bemorlar' : 'Konsultatsiyalar'}</h1>${legend}</div><div class="btable" data-scroll="l">${table}</div></div>${panel}</div>`, {fix:true});
}
function WORK_C(c){
  const p = DSEL(c), q = ISQ(c, p), rt = S.tab.rt || 'rec';
  const rec = q ? `<div class="note">${I('info','s')}<span>Xulosa bemorni qabul qilgandan keyin yoziladi.</span></div>` : rt === 'rec' ? RECFORM(c, p) : HIST(c, p);
  return SHELL(c, `<div class="wkC"><aside class="wklist">${DLIST(c)}</aside><section class="wkchat">${WKHEAD(c, p, q)}${q ? `<div class="gr" style="overflow:auto">${QPANEL(c, p)}</div>` : `<div class="gr" style="overflow:auto" data-scroll="t">${DTHREAD(c, p)}</div>${COMP(c)}`}</section><aside class="wkrec">${TABS([['rec','Xulosa qoralamasi'],['hist','Avvalgi xulosalar']], rt, 'tab:rt')}<div class="gr" style="overflow:auto;padding:14px 16px">${rec}</div>${q ? '' : `<div class="wkrf">${B(I('pen','s') + ' Imzolash','pri blk','ov:modal:sign')}</div>`}</aside></div>`, {fix:true, title:'Konsultatsiyalar'});
}
function DPH_LIST(c, kind){
  const q = DQ(c), a = DA(c), arr = kind === 'queue' ? q : a;
  const title = kind === 'queue' ? (c.spec ? 'Yoʻnaltirilgan' : 'Navbat') : 'Suhbatlar';
  let rows = S.st !== 'ok' ? stateBlock('queue') : '';
  if (!rows){
    if (c.v === 'B'){
      const xs = arr.map(x => ({...x, _k:kind === 'queue' ? (c.spec ? 'r' : 'q') : 'a'}));
      const att = xs.filter(x => x.wait >= 30 || x.unseen >= 15), rest = xs.filter(x => !(x.wait >= 30 || x.unseen >= 15));
      const card = x => `<div class="bcard${x.wait >= 30 || x.unseen >= 15 ? ' s' : ''}" data-a="open:${x.id}" role="button" tabindex="0"><div class="rw g10">${AV(x.ini,'sm')}<span class="gr"><b>${x.name}</b><span class="xs mu2" style="display:block">${x.age} · ${x.sex}</span></span>${MLN(x._k === 'q' ? (x.wait >= 30 ? 'qh' : 'q') : x._k === 'r' ? 's' : (x.unseen >= 15 ? 'ah' : 'a'))}</div><p class="sm mu ell">${kind === 'queue' ? x.c : x.last}</p><div class="rw bt">${x._k === 'q' ? `<span class="bst${x.wait >= 30 ? ' s' : ''}">${I('clock','xs')}${x.wait} daq navbatda</span>${B('Qabul qilish','pri xs','accept:' + x.id)}` : x.unseen >= 15 ? `<span class="bst s">${I('phone','xs')}${x.unseen} daq oʻqimadi · ${x.phone}</span>` : `<span class="bst">${x.unread ? x.unread + ' ta yangi' : x.t}</span>`}</div></div>`;
      rows = (att.length ? `<div class="bgh s">Diqqat talab qiladi · ${att.length}</div>${att.map(card).join('')}` : '') + (rest.length ? `<div class="bgh">${title} · ${rest.length}</div>${rest.map(card).join('')}` : '');
    } else rows = arr.map(p => kind === 'queue' && !c.spec ? QROW(c, p) : AROW(c, p, kind === 'queue')).join('');
  }
  const head = c.v === 'C' ? SEG([['work', (c.spec ? 'Yoʻnaltirilgan' : 'Navbat') + ` <em>${q.length}</em>`], ['active', `Faol <em>${a.length}</em>`]], kind === 'queue' ? 'work' : 'active', 'go') : `<div class="rw bt"><h1 class="${c.v === 'A' ? 'd1' : 'h1'}" style="${c.v === 'A' ? 'font-size:34px' : ''}">${title}</h1><span class="tn mu">${arr.length} ta</span></div>`;
  const hot = !c.spec && kind === 'queue' && q.filter(x => x.wait >= 30).length;
  const alert = hot && c.v !== 'B' ? `<div class="note warn">${I('alert','s')}<span>${hot} bemor 30 daqiqadan koʻp kutmoqda</span></div>` : '';
  return SHELL(c, `<div class="st g12" style="padding:${c.v === 'C' ? '14px 16px' : '6px 20px 24px'};${c.tb ? 'max-width:680px;margin:0 auto;padding-top:28px' : ''}">${head}${alert}<div class="${c.v === 'B' ? 'st g10' : c.v === 'C' ? 'card' : ''}" style="${c.v === 'C' ? 'padding:2px 14px' : ''}">${rows}</div></div>`, {title});
}
function DPH_WORK(c){
  const p = DSEL(c), q = ISQ(c, p), t = S.tab.dw || 'chat';
  let body, foot = '';
  if (q) body = QPANEL(c, p);
  else if (t === 'chat'){ body = DTHREAD(c, p); foot = COMP(c); }
  else if (t === 'rec'){ body = `<div class="pad">${RECFORM(c, p)}</div>`; foot = `<div class="ftr">${B(I('pen','s') + ' Imzolash','pri blk','ov:modal:sign')}</div>`; }
  else body = `<div class="pad">${HIST(c, p)}</div>`;
  const flag = p.unseen >= 15 ? `<div class="note warn" style="margin:10px 12px 0">${I('phone','s')}<span class="gr">Bemor ${p.unseen} daqiqadan beri oʻqimadi · <b class="tn">${p.phone}</b></span>${B(I('copy','xs'),'sec xs','copy:' + p.phone, 'aria-label="Raqamni nusxalash"')}</div>` : '';
  const seg = q ? '' : `<div style="padding:8px 12px 0">${SEG([['chat','Suhbat'],['rec','Xulosa'],['hist','Tarix']], t, 'tab:dw')}</div>`;
  return SHELL(c, `${seg}${flag}${body}`, {noTab:true, end:t === 'chat' && !q, back:S.from || 'work', title:`<span class="rw g10">${AV(p.ini,'sm')}<span>${p.name}<small>${p.age} yosh · ${p.sex}</small></span></span>`, right:q ? '' : IB('more','ov:sheet:dact','Amallar'), foot});
}
function D_work(c){ if (c.lp) return c.v === 'A' ? WORK_A(c) : c.v === 'B' ? WORK_B(c) : WORK_C(c); return DPH_LIST(c, 'queue'); }
function D_active(c){ if (c.lp) return D_work(c); return DPH_LIST(c, 'active'); }
function D_chatd(c){ if (c.lp) return D_work(c); return DPH_WORK(c); }

/* ================= schedule (calendar) ================= */
const WEEK = [16,17,18,19,20,21,22];
function VACT(c, v){
  if (v.st === 'wait') return `<div class="rw g8 wr" style="margin-top:6px">${B(I('check','s') + ' Bemor keldi','pri sm','vis:start:' + v.id)}${B('Kelmadi','sec sm','ov:modal:noshow:' + v.id)}</div>`;
  if (v.st === 'in') return `<div class="rw g8 wr" style="margin-top:6px">${CH('in', 'Koʻrikda')}${B('Ish maydoniga','sec sm','go:work')}</div>`;
  return `<span style="margin-top:6px">${CH(v.st, STV(v.st))}</span>`;
}
function SCH_A(c){
  const vis = VIS(c), d = S.day, day = vis.filter(v => v.d === d).sort((a, b) => a.t.localeCompare(b.t));
  const strip = `<div class="wstrip">${WEEK.map(x => `<button type="button" class="${x === d ? 'on' : ''}${x === 19 ? ' td' : ''}" data-a="day:${x}"><span>${DW[wd(x)]}</span><b>${x}</b>${vis.some(v => v.d === x) ? '<i></i>' : ''}</button>`).join('')}</div>`;
  const agenda = day.length ? day.map(v => `<div class="ag rw top g16"><span class="agt tn">${v.t}</span><div class="gr st g4"><b class="h3">${v.name}<span class="sm mu" style="font-weight:400"> · ${v.age}</span></b><span class="sm mu">Qayta koʻrik · ${v.why}</span>${VACT(c, v)}</div></div>`).join('') : EMPTY('cal','Bu kunga koʻrik yoʻq','Qayta koʻrik sanasini xulosani imzolashda qoʻyasiz.','');
  const title = `<div class="st g4"><span class="lbl">Klinika jadvali</span><h1 class="d1" style="font-size:${c.ph ? '30px' : '38px'}">${d}-noyabr, ${DWL[wd(d)].toLowerCase()}</h1></div>`;
  if (c.lp) return SHELL(c, `<div class="cols" style="padding:48px;grid-template-columns:320px minmax(0,1fr);gap:64px;max-width:1200px;margin:0 auto"><div class="st g16"><div class="calh">${IB('back','noop','Oldingi oy')}<b class="ctr">Noyabr 2026</b>${IB('chev','noop','Keyingi oy')}</div>${CAL(2026, 10, d, {today:19, ev:[...new Set(vis.map(v => v.d))], pre:'day'})}<p class="xs mu2">Nuqta — klinikada qayta koʻrik bor kun</p></div><div class="st g24">${title}<div class="st">${agenda}</div></div></div>`);
  return SHELL(c, `<div class="st g20" style="padding:6px 20px 24px;${c.tb ? 'max-width:680px;margin:0 auto;padding-top:28px' : ''}">${title}${strip}<div class="st">${agenda}</div></div>`, {title:'Klinika jadvali'});
}
function SCH_B(c){
  const vis = VIS(c), d = S.day;
  const pills = `<div class="wpills">${WEEK.map(x => `<button type="button" class="${x === d ? 'on' : ''}" data-a="day:${x}"><span>${DW[wd(x)]}</span><b>${x}</b>${vis.some(v => v.d === x) ? '<i></i>' : ''}</button>`).join('')}</div>`;
  if (c.lp){
    const sel = vis.find(v => v.id === S.visSel) || vis.find(v => v.d === d) || vis[0];
    const lanes = WEEK.map(x => `<div class="lane${x === 19 ? ' td' : ''}"><div class="lh"><span>${DW[wd(x)]}</span><b>${x}</b></div><div class="lb">${x === 19 ? '<span class="nowl" style="top:80px"></span>' : ''}${vis.filter(v => v.d === x).map(v => { const [h, m] = v.t.split(':').map(Number); return `<div class="evb ${v.st}${sel && v.id === sel.id ? ' sel' : ''}" style="top:${(h - 9) * 60 + m}px" data-a="vsel:${v.id}" role="button" tabindex="0"><b class="tn">${v.t}</b><span>${v.name}</span></div>`; }).join('')}</div></div>`).join('');
    const axis = `<div class="axis">${[9,10,11,12,13,14,15,16,17].map(h => `<span style="top:${(h - 9) * 60}px">${String(h).padStart(2,'0')}:00</span>`).join('')}</div>`;
    const side = sel ? `<aside class="card st g12" style="align-self:start"><span class="lbl">Tanlangan koʻrik</span><div class="rw g12">${AV(sel.ini,'lg')}<div><b class="h3">${sel.name}</b><div class="sm mu">${sel.age} yosh</div></div></div><dl class="kv" style="--kvc:2"><div><dt>Sana</dt><dd class="tn">${sel.d}.11 · ${sel.t}</dd></div><div><dt>Holat</dt><dd>${CH(sel.st, STV(sel.st))}</dd></div><div style="grid-column:1/-1"><dt>Asos</dt><dd>${sel.why}</dd></div></dl>${sel.st === 'wait' ? `<div class="st g8">${B(I('check','s') + ' Bemor keldi','pri blk','vis:start:' + sel.id)}${B('Kelmadi','sec blk','ov:modal:noshow:' + sel.id)}</div>` : ''}</aside>` : '';
    return SHELL(c, `<div style="padding:36px 40px" class="st g20"><div class="rw bt"><div><span class="xs mu2">16–22-noyabr</span><h1 class="d1" style="font-size:34px">Klinika jadvali</h1></div><div class="rw g8">${B(I('back','s'),'sec sm','noop','aria-label="Oldingi hafta"')}${B('Bu hafta','sec sm','noop')}${B(I('chev','s'),'sec sm','noop','aria-label="Keyingi hafta"')}</div></div><div class="cols" style="--side:300px;gap:24px"><div class="card week" style="padding:16px 16px 16px 58px">${axis}<div class="lanes">${lanes}</div></div>${side}</div></div>`);
  }
  const hours = [9,10,11,12,13,14,15,16,17], day = vis.filter(v => v.d === d);
  const tl = `<div class="tline">${hours.map(h => { const hh = String(h).padStart(2,'0'); const vs = day.filter(v => v.t.startsWith(hh)); return `<div class="th"><span class="tt tn">${hh}:00</span><div class="tc">${d === 19 && h === 10 ? '<span class="now"><b class="tn">10:20</b></span>' : ''}${vs.map(v => `<div class="tv ${v.st}" data-a="ov:sheet:vis:${v.id}" role="button" tabindex="0"><span class="tn b">${v.t}</span><b>${v.name}</b><span class="xs">${STV(v.st)}</span></div>`).join('')}</div></div>`; }).join('')}</div>`;
  return SHELL(c, `<div class="st g16" style="padding:6px 18px 24px;${c.tb ? 'max-width:680px;margin:0 auto;padding-top:28px' : ''}"><h1 class="h1">Klinika jadvali</h1>${pills}${tl}</div>`, {title:'Klinika jadvali'});
}
function SCH_C(c){
  const vis = VIS(c), d = S.day, view = S.tab.sv || 'day';
  const tools = `<div class="rw g8 wr">${B('Bugun','sec sm','day:19')}${B(I('back','s'),'sec sm ic','noop','aria-label="Oldingi"')}${B(I('chev','s'),'sec sm ic','noop','aria-label="Keyingi"')}<span class="sp"></span>${SEG([['day','Kun'],['week','Hafta']], view, 'tab:sv')}</div>`;
  const row = v => `<div class="li vrow"><span class="vt tn">${v.t}</span><span class="gr st g4"><b>${v.name} <span class="xs mu2" style="font-weight:400">${v.age} yosh</span></b><span class="xs mu">Qayta koʻrik · ${v.why}</span>${v.st === 'wait' ? `<span class="rw g8" style="margin-top:4px">${B('Bemor keldi','pri xs','vis:start:' + v.id)}${B('Kelmadi','sec xs','ov:modal:noshow:' + v.id)}</span>` : ''}</span>${CH(v.st, STV(v.st))}</div>`;
  if (c.lp){
    const hours = [9,10,11,12,13,14,15,16,17];
    const grid = `<table class="tbl wgrid"><thead><tr><th style="width:64px"></th>${WEEK.map(x => `<th class="${x === 19 ? 'tdh' : ''}">${DW[wd(x)]} <span class="tn">${x}.11</span></th>`).join('')}</tr></thead><tbody>${hours.map(h => `<tr><td class="tn xs mu2">${String(h).padStart(2,'0')}:00</td>${WEEK.map(x => { const vs = vis.filter(v => v.d === x && +v.t.slice(0, 2) === h); return `<td class="${x === 19 ? 'tdc' : ''}">${vs.map(v => `<div class="cblk ${v.st}" data-a="ov:modal:vis:${v.id}" role="button" tabindex="0"><b class="tn">${v.t}</b> ${v.name}</div>`).join('')}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
    return SHELL(c, `<div class="cols" style="padding:24px;--side:300px"><section class="card" style="padding:0"><div class="cardh" style="margin:0;padding:12px 16px">${tools}</div><div class="tw">${grid}</div></section><div class="st g16"><section class="card st g8"><div class="cardh"><span class="h3">Noyabr 2026</span></div>${CAL(2026, 10, d, {today:19, ev:[...new Set(vis.map(v => v.d))], pre:'day'})}</section><section class="card st g8"><div class="cardh"><span class="h3">${d}-noyabr</span></div>${vis.filter(v => v.d === d).map(row).join('') || '<p class="sm mu">Koʻrik yoʻq</p>'}</section></div></div>`, {title:'Klinika jadvali'});
  }
  const days = view === 'week' ? WEEK.filter(x => vis.some(v => v.d === x)) : [d];
  const list = days.map(x => `<section class="card" style="padding:4px 14px"><div class="vdh rw bt"><b>${DWL[wd(x)]}, ${x}-noyabr</b>${x === 19 ? CH('chat','Bugun') : ''}</div>${vis.filter(v => v.d === x).map(row).join('') || '<p class="sm mu" style="padding:12px 0">Koʻrik yoʻq</p>'}</section>`).join('');
  return SHELL(c, `<div class="st g12" style="padding:14px 16px;${c.tb ? 'max-width:680px;margin:0 auto' : ''}">${tools}${list}</div>`, {title:'Klinika jadvali'});
}
function D_schedule(c){ return c.v === 'A' ? SCH_A(c) : c.v === 'B' ? SCH_B(c) : SCH_C(c); }

/* ================= registry (chief / specialist / admin) ================= */
function REGROWS(c){
  let r = D.reg.slice();
  if (c.spec) r = r.filter(x => x[7] === 'rd');
  if (S.rf.doc !== 'all') r = r.filter(x => x[7] === S.rf.doc);
  if (S.rf.svc !== 'all') r = r.filter(x => x[5] === S.rf.svc);
  if (S.rf.q) r = r.filter(x => x[2].toLowerCase().includes(S.rf.q.toLowerCase()));
  return r;
}
function REGFILT(c){
  const admin = c.role === 'admin', docs = D.docs.filter(d => d.id !== 'qu');
  const dn = S.rf.doc === 'all' ? 'Hammasi' : D.docs.find(d => d.id === S.rf.doc).name;
  const rng = `<span class="dd"><button type="button" class="pill" data-a="drop:rng">${I('cal','xs')}<span class="tn">08.11 – 12.11</span>${I('chevd','xs')}</button>${S.drop === 'rng' ? `<div class="menu" style="width:300px;padding:12px"><div class="calh"><b>Noyabr 2026</b></div>${CAL(2026, 10, 0, {rg:[8, 12], today:12})}<div class="rw g8" style="margin-top:10px">${B('Tozalash','gh xs','drop:rng')}<span class="sp"></span>${B('Qoʻllash','pri xs','drop:rng')}</div></div>` : ''}</span>`;
  const doc = c.spec ? '' : `<span class="dd"><button type="button" class="pill${S.rf.doc !== 'all' ? ' on' : ''}" data-a="drop:rdoc">Shifokor: ${dn}${I('chevd','xs')}</button>${S.drop === 'rdoc' ? `<div class="menu"><button type="button" class="${S.rf.doc === 'all' ? 'on' : ''}" data-a="rf:doc:all">Hammasi</button>${docs.map(d => `<button type="button" class="${S.rf.doc === d.id ? 'on' : ''}" data-a="rf:doc:${d.id}">${d.name} · ${d.sp.toLowerCase()}</button>`).join('')}</div>` : ''}</span>`;
  const svc = `<span class="dd"><button type="button" class="pill${S.rf.svc !== 'all' ? ' on' : ''}" data-a="drop:rsvc">Xizmat: ${S.rf.svc === 'all' ? 'Hammasi' : S.rf.svc}${I('chevd','xs')}</button>${S.drop === 'rsvc' ? `<div class="menu"><button type="button" class="${S.rf.svc === 'all' ? 'on' : ''}" data-a="rf:svc:all">Hammasi</button><button type="button" class="${S.rf.svc === 'Onlayn' ? 'on' : ''}" data-a="rf:svc:Onlayn">Onlayn</button><button type="button" class="${S.rf.svc === 'Klinika' ? 'on' : ''}" data-a="rf:svc:Klinika">Klinika</button></div>` : ''}</span>`;
  const q = `<label class="srch">${I('search','s')}<input id="rq-${c.v}" data-f="rq" value="${esc(S.rf.q)}" placeholder="Bemor ismi" autocomplete="off"></label>`;
  const dx = admin ? '' : `<label class="srch">${I('doc','s')}<input id="rdx-${c.v}" placeholder="Tashxis yoki kod" autocomplete="off"></label>`;
  return {rng, doc, svc, q, dx};
}
function D_registry(c){
  const admin = c.role === 'admin', rows = REGROWS(c), f = REGFILT(c), sb = stateBlock('reg');
  const exp = c.spec ? '' : B(I('down','s') + ' Excel', c.v === 'C' ? 'sec sm' : 'pri sm', 'ov:modal:export');
  const note = admin ? `<span class="chip s-off">Tashxis koʻrsatilmaydi</span>` : c.spec ? `<span class="chip s-off">Faqat sizning bemorlaringiz</span>` : '';
  const dx = r => r[8] ? `<span><b class="num">${r[8].split(' ')[0]}</b> ${r[8].split(' ').slice(1).join(' ')}</span>` : CH('uns');
  const click = r => admin ? '' : ` data-a="${r[8] ? 'ov:modal:hist' : 'toast:Hali imzolanmagan'}" role="button" tabindex="0"`;
  const filters = `<div class="rw g8 wr">${f.rng}${f.doc}${f.svc}${f.q}${f.dx}</div>`;
  if (c.ph || c.tb){
    const card = r => `<div class="${c.v === 'A' ? 'li' : 'card'} rcd st g6"${click(r)}><div class="rw bt"><span class="num xs mu2">${r[0]}</span><span class="xs mu2 tn">${r[1]}</span></div><b>${r[2]} <span class="xs mu2" style="font-weight:400">${r[3]} · ${r[4]}</span></b><span class="sm mu">${r[5]} · ${r[6]}</span>${admin ? '' : `<span class="sm">${dx(r)}</span>`}</div>`;
    const body = sb || (c.v === 'B' ? [...new Set(rows.map(r => r[1]))].map(dt => `<div class="st g8"><span class="dpill">${dt}</span>${rows.filter(r => r[1] === dt).map(card).join('')}</div>`).join('') : rows.map(card).join(''));
    return SHELL(c, `<div class="st g12" style="padding:${c.v === 'C' ? '14px 16px' : '6px 18px 24px'};${c.tb ? 'max-width:720px;margin:0 auto;padding-top:28px' : ''}"><div class="rw bt">${c.v === 'C' ? '<span></span>' : `<h1 class="${c.v === 'A' ? 'd1' : 'h1'}" style="${c.v === 'A' ? 'font-size:34px' : ''}">Reyestr</h1>`}${exp}</div>${note}<div class="hsc">${filters}</div><span class="xs mu2 tn">${rows.length} ta yozuv</span><div class="st ${c.v === 'B' ? 'g16' : 'g8'}">${body}</div></div>`, {title:'Reyestr'});
  }
  const head = `<tr><th>№</th><th>Sana</th><th>Bemor</th><th>Yosh</th><th>Jins</th><th>Xizmat</th><th>Shifokor</th>${admin ? '' : '<th>Tashxis</th>'}</tr>`;
  const tr = r => `<tr${click(r)}><td class="num">${r[0]}</td><td class="tn">${r[1]}</td><td><b>${r[2]}</b></td><td class="tn">${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td>${r[6]}</td>${admin ? '' : `<td>${dx(r)}</td>`}</tr>`;
  if (c.v === 'A') return SHELL(c, `<div style="padding:44px 48px" class="st g20"><div class="rw bt"><div class="st g4"><span class="lbl">Arxiv</span><h1 class="d1" style="font-size:38px">Reyestr</h1></div><div class="rw g10">${note}${exp}</div></div>${filters}${sb || `<div class="tw"><table class="tbl regA"><thead>${head}</thead><tbody>${rows.map(tr).join('')}</tbody></table></div>`}</div>`);
  if (c.v === 'B'){
    const groups = [...new Set(rows.map(r => r[1]))];
    const brow = r => `<div class="regB"${click(r)}><span class="num xs mu2">${r[0]}</span><span class="gr"><b>${r[2]}</b><span class="xs mu2"> ${r[3]} · ${r[4]}</span></span><span class="xs chip">${r[5]}</span><span class="sm" style="width:150px">${r[6]}</span>${admin ? '' : `<span class="sm" style="width:280px">${dx(r)}</span>`}</div>`;
    return SHELL(c, `<div style="padding:36px 40px" class="st g20"><div class="rw bt"><h1 class="d1" style="font-size:34px">Reyestr</h1><div class="rw g10">${note}${exp}</div></div><div class="fbar2">${filters}</div>${sb || groups.map(g => `<div class="st g8"><span class="dpill">${g} · ${DWL[wd(+g.slice(0, 2))].toLowerCase()}</span>${rows.filter(r => r[1] === g).map(brow).join('')}</div>`).join('')}</div>`);
  }
  return SHELL(c, `<div style="padding:24px" class="st g16"><section class="card st g12"><div class="rw g12 wr">${f.rng}${f.doc}${f.svc}${f.q}${f.dx}<span class="sp"></span>${note}</div></section><section class="card" style="padding:0">${sb || `<div class="tw"><table class="tbl"><thead>${head}</thead><tbody>${rows.map(tr).join('')}</tbody></table></div><div class="rw bt sm mu" style="padding:12px 16px;border-top:1px solid var(--line2)"><span class="tn">1–${rows.length} / ${rows.length}</span><span class="rw g6">${B(I('back','s'),'sec xs ic','noop','disabled aria-label="Oldingi"')}${B(I('chev','s'),'sec xs ic','noop','disabled aria-label="Keyingi"')}</span></div>`}</section></div>`, {title:'Reyestr', tools:exp});
}

/* ================= doctor overlays ================= */
function OV_D(c, id, arg){
  if (id === 'refer'){
    const docs = D.docs.filter(d => !d.chief && d.on);
    return OVL(c,'modal','Mutaxassisga yoʻnaltirish', `<p class="sm mu">Mutaxassis shu suhbatga qoʻshiladi va avvalgi yozishmani koʻradi. Bemor uchun suhbat uzilmaydi.</p><div class="st g6">${docs.map(d => `<button type="button" class="opt${S.refTo === d.id ? ' on' : ''}" data-a="refto:${d.id}">${RD(S.refTo === d.id)}${AV(d.ini,'sm')}<span class="gr st g4"><b>${d.name}</b><span class="sm mu">${d.sp}</span></span></button>`).join('')}</div>${F({id:'rf-note', label:'Izoh (mutaxassis uchun)', area:true, rows:2, val:'Taxikardiya shikoyati, nevrologik belgilar yoʻq.'})}`, B('Bekor qilish','sec','close') + B(I('refer','s') + ' Yoʻnaltirish','pri','do:refer'));
  }
  if (id === 'sign'){
    if (S.signSt === 'done') return OVL(c,'modal','', `<div class="st g12 ctr" style="align-items:center;padding:12px 0">${c.v === 'C' ? SEAL(110) : `<span class="pres ok">${I('check','xl')}</span>`}<b class="h1">Xulosa imzolandi</b><p class="mu">№ 2026-000124 · v1 · bemorga “Shifokor xulosasi tayyor” bildirishnomasi bordi.</p>${S.out === 'clinic' ? `<div class="note ok" style="text-align:left">${I('cal','s')}<span>Klinika konsultatsiyasi ochildi: <b class="tn">${S.cal.d}.${S.cal.m === 10 ? '11' : '12'}.2026, ${S.cal.t}</b>. Bemorga bir kun oldin eslatma boradi.</span></div>` : ''}</div>`, B('Yopish','pri','close'));
    const opt = (k, t, s) => `<button type="button" class="opt${S.out === k ? ' on' : ''}" data-a="out:${k}">${RD(S.out === k)}<span class="gr st g4"><b>${t}</b><span class="sm mu">${s}</span></span></button>`;
    const m = S.cal.m;
    const cal = S.out === 'clinic' ? `<section class="st g10"><div class="calh">${IB('back','calm:-1','Oldingi oy')}<b class="ctr">${MON[m]} 2026</b>${IB('chev','calm:1','Keyingi oy')}</div>${CAL(2026, m, S.cal.d, {pre:'cald', min:m === 10 ? 13 : 0, today:m === 10 ? 12 : 0, ev:m === 10 ? [18,19,20,21] : []})}<span class="fl">Vaqt</span>${TCH(S.cal.t,'calt')}<div class="note">${I('cal','s')}<span>Tanlandi: <b class="tn">${S.cal.d}.${m === 10 ? '11' : '12'}.2026, ${S.cal.t}</b> · nuqta — shu kuni boshqa koʻriklar bor, chizilgan vaqt band.</span></div></section>` : '';
    return OVL(c,'modal','Xulosani imzolash', `<div class="${c.v === 'A' ? '' : 'card'} st g6" style="${c.v === 'A' ? '' : 'background:var(--sf2);box-shadow:none'}"><span class="lbl">Tashxis</span><b><span class="num">G44.2</span> Tarang tipidagi bosh ogʻrigʻi</b><span class="sm mu">Karimov Anvar · 34 yosh</span></div><div class="st g6"><span class="fl">Natija</span>${opt('online','Onlayn davolandi','Tavsiya chatda, konsultatsiya yopiladi')}${opt('clinic','Klinikada qayta koʻrik','Sana qoʻyasiz, bemorga eslatma boradi')}</div>${cal}<div class="note warn">${I('lock','s')}<span>Imzolangandan keyin matnni oʻzgartirib boʻlmaydi. Tuzatish — sabab bilan yangi versiya.</span></div>`, B('Bekor qilish','sec','close') + B(I('pen','s') + ' Imzolash', 'pri' + (S.signSt === 'load' ? ' is-l' : ''), 'do:sign'), {w:600});
  }
  if (id === 'rec'){ const p = DSEL(c), t = S.tab.rd || 'rec'; return OVL(c,'drw','Xulosa · ' + p.name, `${TABS([['rec','Qoralama'],['hist','Avvalgi xulosalar']], t, 'tab:rd')}${t === 'rec' ? RECFORM(c, p) : HIST(c, p)}`, B('Yopish','sec','close') + B(I('pen','s') + ' Imzolash','pri','ov:modal:sign'), {w:480}); }
  if (id === 'hist') return OVL(c,'modal','Xulosa · 05.08.2026', `<div class="note">${I('info','s')}<span>Bu oʻqish audit jurnaliga yoziladi.</span></div><dl class="kv"><div><dt>Shifokor</dt><dd>Yusupova Malika, terapevt</dd></div><div><dt>Versiya</dt><dd>v2 · tuzatilgan</dd></div></dl><div class="st g8"><span class="lbl">Tashxis</span><b><span class="num">J06.9</span> Oʻtkir respirator infeksiya</b><span class="lbl">Tavsiya</span><p class="sm">${D.rec0.tx.join('; ')}.</p><span class="lbl">Tuzatish sababi</span><p class="sm mu">${D.rec0.why}</p></div>`, B('Yopish','sec','close') + B(I('pen','s') + ' Tuzatish kiritish','pri','ov:modal:corr'));
  if (id === 'corr') return OVL(c,'modal','Tuzatish (yangi versiya)', `<div class="note">${I('info','s')}<span>Imzolangan matn oʻzgarmaydi. Tuzatish v3 sifatida qoʻshiladi, eski versiyalar arxivda qoladi.</span></div>${F({id:'cr-w', label:'Tuzatish sababi', area:true, rows:2, val:'', ph:'Masalan: tavsiyadagi xato', err:S.corrErr ? 'Sababni yozing: u versiya bilan saqlanadi.' : ''})}${F({id:'cr-t', label:'Tavsiya (yangi matn)', area:true, rows:3, val:D.rec0.tx.join('; ') + '.'})}`, B('Bekor qilish','sec','close') + B('v3 sifatida saqlash','pri','do:corr'));
  if (id === 'noshow'){ const v = D.vis.find(x => x.id === arg) || D.vis[2]; return OVL(c,'modal','Bemor kelmadimi?', `<p class="mu">${v.name} · ${v.d}.11 · ${v.t}. Konsultatsiya bekor qilinadi, sabab: <b>kelmadi</b>.</p>`, B('Ortga','sec','close') + B('Kelmadi deb belgilash','dg','do:noshow:' + v.id)); }
  if (id === 'vis'){ const v = D.vis.find(x => x.id === arg) || D.vis[2]; const st = S.vst[v.id] || v.st; return OVL(c,'modal', v.name, `<dl class="kv"><div><dt>Vaqt</dt><dd class="tn">${v.d}.11.2026 · ${v.t}</dd></div><div><dt>Holat</dt><dd>${CH(st, STV(st))}</dd></div><div style="grid-column:1/-1"><dt>Asos</dt><dd>${v.why}</dd></div></dl>`, st === 'wait' ? B('Kelmadi','sec','ov:modal:noshow:' + v.id) + B(I('check','s') + ' Bemor keldi','pri','vis:start:' + v.id) : B('Yopish','sec','close')); }
  if (id === 'dact'){ const p = DSEL(c); return OVL(c,'modal','Amallar', `<div class="st">${[['pen','Xulosa yozish','tab:dw:rec'],['shield','Imzolash','ov:modal:sign']].concat(c.chief ? [['refer','Mutaxassisga yoʻnaltirish','ov:modal:refer']] : []).concat([['copy','Bemor raqamini nusxalash · ' + (p.phone || D.me.phone),'copy:' + (p.phone || D.me.phone)]]).map(([ic, t, a]) => `<button type="button" class="li" data-a="${a}"><span class="lic">${I(ic)}</span><span class="gr">${t}</span></button>`).join('')}<div class="li" style="opacity:.5"><span class="lic">${I('x')}</span><span class="gr st g4"><span>Bekor qilish</span><span class="xs mu">Suhbat boshlangan — bekor qilib boʻlmaydi</span></span></div></div>`, ''); }
  if (id === 'export'){ const admin = c.role === 'admin'; return OVL(c,'modal','Excelga eksport', `<dl class="kv"><div><dt>Davr</dt><dd class="tn">08.11 – 12.11.2026</dd></div><div><dt>Yozuvlar</dt><dd class="tn">${REGROWS(c).length} ta</dd></div><div><dt>Ustunlar</dt><dd>${admin ? '№, sana, bemor, yosh, jins, xizmat, shifokor' : 'hammasi, tashxis bilan'}</dd></div></dl><div class="note warn">${I('log','s')}<span>Eksport audit jurnaliga yoziladi: kim, qachon, IP.</span></div>${admin ? `<div class="note">${I('lock','s')}<span>Admin eksportida tashxis ustuni boʻlmaydi.</span></div>` : ''}`, B('Bekor qilish','sec','close') + B(I('down','s') + ' Yuklab olish','pri','do:export')); }
  return '';
}
