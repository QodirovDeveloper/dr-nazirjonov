'use strict';
/* ================= AUTH (patient + staff) ================= */
function AUTHWRAP(c, o){
  const v = c.v;
  if (c.ph){
    if (v === 'A') return SHELL(c, `<div class="st g24" style="padding:${o.back ? '6px' : '34px'} 26px 28px;min-height:100%">${o.back ? '' : BRAND(c)}<div class="st g10" style="margin-top:${o.back ? '0' : '44px'}"><h1 class="d1">${o.title}</h1><p class="mu">${o.lead}</p></div>${o.form}<span class="sp"></span>${o.foot || ''}</div>`, {noTab:true, noHdr:!o.back, back:o.back, title:'', right:''});
    if (v === 'B'){
      const onb = o.onb !== undefined;
      const steps = onb ? ONB.map((t, i) => `<li class="${i === o.onb ? 'on' : i < o.onb ? 'dn' : ''}"><i></i>${t}</li>`).join('') : `<li class="on"><i></i>Shikoyat</li><li><i></i>Toʻlov</li><li><i></i>Shifokor</li>`;
      const top = o.back ? '' : `<div class="ahead"><span class="bB" style="color:#fff">${SPIKE()}Dr Nazirjonov</span>${o.noLang ? '' : LANGPILL(c)}</div>`;
      return SHELL(c, `<div class="authB"><div class="ahero">${top}<h1 class="d1">${o.heroB || o.title}</h1>${onb || !o.back ? `<ol class="jmini">${steps}</ol>` : ''}</div><div class="asheet st g16"><div class="st g4"><h2 class="h2">${o.title}</h2><p class="sm mu">${o.lead}</p>${o.sub || ''}</div>${o.form}${o.foot || ''}</div></div>`, {noTab:true, noHdr:!o.back, back:o.back, title:o.title, right:o.back && !o.noLang ? LANGPILL(c, true) : ''});
    }
    return SHELL(c, `<div class="st g16 pad">${o.back ? '' : `<div class="card st g6 ctr" style="align-items:center;padding:22px"><svg style="width:48px;height:48px;color:var(--pri)"><use href="#i-seal"/></svg><b class="h2">Dr Nazirjonov klinikasi</b><span class="sm mu">Onlayn konsultatsiya</span></div>`}<section class="card st g16"><div class="st g4"><h1 class="h1">${o.title}</h1><p class="sm mu">${o.lead}</p></div>${o.form}</section>${o.foot || ''}</div>`, {noTab:true, back:o.back, title:o.back ? o.title : 'Tizimga kirish', right:''});
  }
  const back = o.back ? `<button type="button" class="btn gh sm" style="align-self:flex-start" data-a="go:${o.back}">${I('back','s')} Orqaga</button>` : '';
  if (v === 'A') return `<div class="app wide"><div class="main" data-scroll="m"><div class="aw">${o.back ? back : BRAND(c)}<div class="awc st g24"><div class="st g10"><h1 class="d1">${o.title}</h1><p class="mu">${o.lead}</p></div>${o.form}</div><div class="st g8" style="align-items:center">${o.foot || ''}</div></div></div></div>`;
  if (v === 'B'){
    const onb = o.onb !== undefined;
    const steps = onb ? ONBW : [['Shikoyatingizni yozasiz','1–3 gap kifoya'],['Payme yoki Click orqali toʻlaysiz','Karta raqami bizga kelmaydi'],['Bosh shifokor yozishadi','Kerak boʻlsa, mutaxassis qoʻshiladi']];
    const cls = i => onb ? (i < o.onb ? 'd' : i === o.onb ? 'n' : 'x') : (i === 0 ? 'n' : 'x');
    const lp = o.noLang ? '' : LANGPILL(c, true);
    const topbar = back || lp ? `<div class="rw bt">${back || '<span></span>'}${lp}</div>` : '';
    return `<div class="app row wide"><div class="bsplit"><div class="bl"><span class="bB" style="color:#fff">${SPIKE()}Dr Nazirjonov</span><h1 class="d1">${o.heroB || 'Shifokoringiz bir suhbat narida'}</h1><ol class="jl jlw">${steps.map(([b, s], i) => `<li class="${cls(i)}"><i></i><div><b>${b}</b><span>${s}</span></div></li>`).join('')}</ol></div><div class="br" data-scroll="m"><div class="awc st g20">${topbar}<div class="st g8"><h2 class="h1">${o.title}</h2><p class="mu">${o.lead}</p>${o.sub || ''}</div>${o.form}${o.foot || ''}</div></div></div></div>`;
  }
  return `<div class="app wide"><div class="main" data-scroll="m"><div class="cauth"><div class="cpanel"><svg style="width:54px;height:54px"><use href="#i-seal"/></svg><b class="h1" style="color:#fff">Dr Nazirjonov klinikasi</b><p>Onlayn konsultatsiya: avval bosh shifokor — nevrolog, kerak boʻlsa mutaxassis.</p><ol>${['Shikoyat va toʻlov','Shifokor bilan yozishma','Imzolangan xulosa'].map((t, i) => `<li><span>${i + 1}</span>${t}</li>`).join('')}</ol><p class="xs" style="opacity:.8;margin-top:auto">Parolni tiklash uchun klinikaga qoʻngʻiroq qiling: <span class="tn">${D.clinicPhone}</span></p></div><div class="cform st g16">${back}<div class="st g4"><h1 class="h1">${o.title}</h1><p class="sm mu">${o.lead}</p></div>${o.form}${o.foot || ''}</div></div></div></div>`;
}
/* ================= FIRST LAUNCH: language → notifications → sign-up ================= */
const ONB = ['Til','Bildirishnoma','Roʻyxat'];
const ONBW = [['Til','Oʻzbek, rus yoki ingliz tili'],['Bildirishnomalar','Shifokor javobini oʻz vaqtida bilasiz'],['Roʻyxatdan oʻtish','Ism, telefon va parol — bir daqiqa']];
function LANGPILL(c, light){
  const l = LANGS.find(x => x[0] === LANG) || LANGS[0];
  return `<button type="button" class="lpill${light ? ' lt' : ''}" data-a="ov:sheet:lang" aria-label="Ilova tili">${I('globe','xs')}<span translate="no">${l[2]}</span>${I('chevd','xs')}</button>`;
}
function LANGOPTS(a){
  return `<div class="st g10" role="radiogroup" aria-label="Ilova tili">${LANGS.map(([k, n, code, sub]) => `<button type="button" class="langopt${LANG === k ? ' on' : ''}" data-a="${a}:${k}" role="radio" aria-checked="${LANG === k}" translate="no" lang="${k}"><span class="lc">${code}</span><span class="gr"><b>${n}</b><small>${sub}</small></span>${RD(LANG === k)}</button>`).join('')}</div>`;
}
function P_lang(c){
  const other = LANGS.filter(l => l[0] !== LANG).map(l => LPROMPT[l[0]]).join(' · ');
  const form = `<div class="st g16">${LANGOPTS('lang')}<div class="note">${I('globe','s')}<span>Tilni keyin ham oʻzgartirish mumkin: Profil → Ilova tili.</span></div>${B('Davom etish','pri blk lg','go:push')}</div>`;
  return AUTHWRAP(c, {title:'Tilni tanlang', heroB:'Shifokoringiz bir suhbat narida', lead:'Ilova tanlangan tilda koʻrsatiladi.', sub:`<p class="xs mu2" translate="no">${other}</p>`, form, onb:0, noLang:true});
}
function PUSHBODY(c, onb){
  const g = S.tab.bat === '1';
  return `<div class="note">${I('lock','s')}<span>Bildirishnomada tashxis va shikoyat yozilmaydi — faqat “Yangi xabar” kabi umumiy matn.</span></div>
    <div class="st g8">${B('Bildirishnomalarni yoqish','pri blk lg', onb ? 'pushon' : 'toast:Bildirishnomalar yoqildi')}${B('Keyinroq','gh blk', onb ? 'go:register' : 'go:home')}</div>
    <button type="button" class="li" data-a="tab:bat:${g ? '0' : '1'}"><span class="gr st g4"><b>Bildirishnoma kechikadimi?</b><span class="sm mu">Batareya cheklovini oʻchirish</span></span>${I(g ? 'chevd' : 'chev','s')}</button>
    ${g ? `<ol class="steps">${['Sozlamalar → Ilovalar → Dr Nazirjonov','Batareya → “Cheklovsiz”','Bildirishnomalar → hammasini yoqing'].map((t, i) => `<li><span class="sn">${i + 1}</span><div>${t}</div></li>`).join('')}</ol><div class="note warn">${I('alert','s')}<span>Google xizmatlarisiz Huawei telefonlarida bildirishnoma kelmaydi. Ilovani oʻzingiz ochib turing.</span></div>` : ''}`;
}
function P_regok(c){
  const l = LANGS.find(x => x[0] === LANG) || LANGS[0];
  const body = `<div class="st g16 ctr" style="align-items:center;padding:${c.ph ? '56px 24px 30px' : '96px 24px'};max-width:480px;margin:0 auto">
    <span class="pres ok">${I('check','xl')}</span>
    <h1 class="d1" style="font-size:32px">Hisob yaratildi</h1>
    <p class="mu">Endi shikoyatingizni yozib, bosh shifokorga murojaat qilishingiz mumkin.</p>
    <div class="rw g8 wr" style="justify-content:center"><span class="pchip">${I('user','xs')}Karimov Anvar</span><span class="pchip tn">+998 90 000 45 67</span><span class="pchip">${I('globe','xs')}<span translate="no">${l[1]}</span></span></div>
    <div class="st g8" style="width:100%;margin-top:8px">${B('Konsultatsiya boshlash','pri blk lg','wiz:0')}${B('Asosiyga oʻtish','gh blk','go:home')}</div>
  </div>`;
  return SHELL(c, body, {noTab:true, noHdr:c.ph, title:''});
}
function P_login(c){
  const staff = c.role !== 'patient', st = S.ps.auth || 'ok', totp = st === 'totp';
  const role = S.srole || (c.role === 'admin' ? 'admin' : 'doctor');
  let f;
  if (totp) f = `<div class="fld"><span class="fl">Authenticator ilovasidagi 6 xonali kod</span><div class="otp"><span>4</span><span>8</span><span>2</span><span class="f"></span><span></span><span></span></div><span class="fh">Kod har 30 soniyada yangilanadi.</span></div>`;
  else f = `${staff ? `<div class="fld"><span class="fl">Hisob turi</span>${SEG([['doctor','Shifokor'],['admin','Admin']], role, 'srole')}</div>` : ''}${F({id:'lg-ph', label:'Telefon raqam', pre:'+998', val:'90 000 45 67', type:'tel', mode:'tel'})}${F({id:'lg-pw', label:'Parol', type:'password', val:'parol1234', suf:`<button type="button" class="ib" style="width:36px;height:36px" data-a="noop" aria-label="Parolni koʻrsatish">${I('eye','s')}</button>`, err:st === 'err' ? 'Telefon yoki parol notoʻgʻri. Yana 4 ta urinish qoldi.' : ''})}${st === 'lock' ? `<div class="note bad">${I('lock','s')}<span>15 daqiqada 5 marta xato kiritildi. <b class="tn">14:32</b> dan keyin qayta urinib koʻring.</span></div>` : ''}`;
  const go = staff ? (role === 'admin' ? 'role:admin:report' : 'go:work') : 'go:home';
  const form = `<div class="st g16">${f}${B(totp ? 'Tasdiqlash' : 'Kirish', 'pri blk lg', st === 'lock' ? '' : go, st === 'lock' ? 'disabled' : '')}<div class="rw bt wr g8">${B('Parolni unutdingizmi?','gh sm','go:reset')}${staff ? '' : B('Roʻyxatdan oʻtish','gh sm','go:register')}</div></div>`;
  const foot = `<div class="st g8" style="align-items:${c.v === 'A' && c.ph ? 'flex-start' : 'center'}">${staff ? B('Bemor sifatida kirish','gh sm','role:patient:login') : B('Shifokor yoki adminmisiz? Xodimlar kirishi','gh sm','role:chief:slogin')}<p class="xs mu2 rw g6">${I('lock','xs')} Maʼlumotlar Oʻzbekistondagi serverda saqlanadi</p></div>`;
  return AUTHWRAP(c, {title:totp ? 'Tasdiqlash kodi' : (staff ? 'Xodimlar kirishi' : 'Xush kelibsiz'), heroB:staff ? 'Ish joyiga kirish' : 'Shifokoringiz bir suhbat narida', lead:totp ? 'Hisobingizda ikki bosqichli himoya yoqilgan.' : (staff ? 'Shifokor yoki admin hisobingiz bilan kiring.' : 'Telefon raqamingiz va parolingiz bilan kiring.'), form, foot});
}
function P_register(c){
  const st = S.ps.reg || 'ok', e = st === 'err', guard = st === 'guard', onb = !!S.onb;
  const form = `<div class="st g16">
    <div class="cols2" style="gap:12px">${F({id:'rg-l', label:'Familiya', val:'Karimov'})}${F({id:'rg-n', label:'Ism', val:'Anvar', err:e ? 'Ismni yozing.' : ''})}</div>
    ${F({id:'rg-m', label:'Otasining ismi (ixtiyoriy)', val:'', ph:'Masalan: Rustamovich'})}
    <div class="cols2" style="gap:12px">${F({id:'rg-b', label:'Tugʻilgan sana', val:'14.03.1992', ph:'KK.OO.YYYY', mode:'numeric'})}<div class="fld"><span class="fl">Jins</span>${SEG([['m','Erkak'],['f','Ayol']], S.sex || 'm', 'sex')}</div></div>
    ${F({id:'rg-p', label:'Telefon raqam', pre:'+998', val:e ? '90 000 45' : '90 000 45 67', type:'tel', mode:'tel', err:e ? 'Raqam toʻliq emas: 9 ta raqam kiriting.' : '', hint:'Tasdiqlash kodi yuborilmaydi. Raqam xato boʻlsa, uni faqat klinika tuzatadi.'})}
    ${F({id:'rg-w', label:'Parol', type:'password', val:e ? '1234' : 'parol1234', err:e ? 'Parol kamida 8 belgidan iborat boʻlsin.' : '', hint:'Kamida 8 belgi.'})}
    <div class="fld"><span class="fl">Kim uchun?</span>${SEG([['self','Oʻzim uchun'],['ward','Vasiyligimdagi shaxs']], guard ? 'ward' : 'self', 'regfor')}</div>
    ${guard ? `<div class="note info">${I('info','s')}<span>Bola yoki muomalaga layoqatsiz shaxs uchun rozilikni ota-ona, vasiy yoki qonuniy vakil beradi. Har bir bemorga alohida telefon raqami kerak.</span></div><div class="fld"><span class="fl">Rozilik beruvchi</span>${SEG([['par','Ota-ona'],['grd','Vasiy'],['rep','Vakil']], S.gby || 'par', 'gby')}</div>` : ''}
    <div class="note ok">${I('shield','s')}<span>Pasport seriyasi va raqami, JSHSHIR, guvohnoma, OneID yoki MyID soʻralmaydi.</span></div>
    <div class="rw top g10">${CB(!e,'noop')}<span class="sm">Shaxsga doir maʼlumotlarim, jumladan sogʻliq maʼlumoti, tibbiy xizmat uchun qayta ishlanishiga roziman. <button type="button" class="lnk sm" data-a="ov:sheet:consent">Matnni oʻqish</button></span></div>
    ${e ? `<span class="fe">${I('alert','xs')}Davom etish uchun rozilikni belgilang.</span>` : ''}
    ${B('Roʻyxatdan oʻtish','pri blk lg', e ? 'noop' : 'go:regok')}
    <div class="rw g6 sm" style="justify-content:center"><span class="mu">Hisobingiz bormi?</span>${B('Kirish','gh sm','go:login')}</div>
  </div>`;
  return AUTHWRAP(c, {title:'Roʻyxatdan oʻtish', heroB:'Bir daqiqada roʻyxatdan oʻting', lead:'Raqam tasdiqlanmaydi: uni diqqat bilan kiriting.', form, back:onb ? 'push' : 'login', onb:onb ? 2 : undefined});
}
function P_reset(c){
  const done = S.ps.reset === 'done';
  const steps = `<ol class="steps">${[['Klinikaga qoʻngʻiroq qiling', `<span class="rw g8 wr"><b class="tn">${D.clinicPhone}</b>${B(I('copy','xs') + ' Nusxa','sec xs','copy:' + D.clinicPhone)}</span>`],['Admin ism va tugʻilgan sanangizni tekshiradi','Keyin sizga bir martalik kod aytadi.'],['Kodni va yangi parolni kiriting','Kod 15 daqiqa amal qiladi.']].map(([b, s], i) => `<li><span class="sn">${i + 1}</span><div class="st g4"><b>${b}</b><div class="sm mu">${s}</div></div></li>`).join('')}</ol>`;
  const form = done ? `<div class="empty ok"><span class="ill">${I('check','xl')}</span><b class="h3">Parol yangilandi</b><p>Endi yangi parol bilan kirishingiz mumkin.</p>${B('Kirish','pri','go:login')}</div>`
    : `<div class="st g16">${steps}${F({id:'rs-ph', label:'Telefon raqam', pre:'+998', val:'90 000 45 67', type:'tel'})}<div class="fld"><span class="fl">Bir martalik kod</span><div class="otp"><span>3</span><span>9</span><span>1</span><span>7</span><span class="f"></span><span></span></div><span class="fh tn">Kod 14:12 dan keyin eskiradi</span></div>${F({id:'rs-pw', label:'Yangi parol', type:'password', val:'', ph:'Kamida 8 belgi'})}${B('Parolni yangilash','pri blk lg','ps:reset:done')}</div>`;
  return AUTHWRAP(c, {title:'Parolni tiklash', heroB:'Parolni tiklash', lead:'SMS yuborilmaydi: kodni klinika admini beradi.', form, back:'login'});
}
function P_push(c){
  const lead = 'SMS yuborilmaydi. Yangi xabar, xulosa va klinika eslatmasi faqat ilova bildirishnomasi orqali keladi.';
  if (S.onb) return AUTHWRAP(c, {title:'Bildirishnomalarni yoqing', heroB:'Shifokor javobini oʻtkazib yubormang', lead, form:`<div class="st g16"><span class="pushill">${I('bell','xl')}</span>${PUSHBODY(c, true)}</div>`, back:'lang', onb:1});
  const body = `<div class="st g20" style="${c.ph ? 'padding:8px 22px 30px' : 'max-width:560px;margin:0 auto;padding:56px 24px'}">
    <span class="pushill">${I('bell','xl')}</span>
    <h1 class="${c.v === 'C' ? 'h1' : 'd1'}">Shifokor javobini oʻtkazib yubormang</h1>
    <p class="mu">${lead}</p>
    ${PUSHBODY(c, false)}
  </div>`;
  return SHELL(c, body, {noTab:true, back:'profile', title:'Bildirishnomalar'});
}

/* ================= scenario ================= */
function SCN(){
  const b = {doc:D.docs[0], paid:'12.11.2026 09:16'};
  return ({
    none:null,
    pay:{...b, st:'pay', title:'Toʻlov kutilmoqda', sub:'Buyurtma 24 soat ichida toʻlanmasa, bekor boʻladi.', left:'23:41', cta:['120 000 soʻm toʻlash','wiz:2'], sec:['Bekor qilish','ov:modal:cancel'], paid:null},
    queue:{...b, st:'queue', title:'Navbatdasiz', sub:'Bosh shifokor tez orada qabul qiladi. Hozircha tahlil yoki rasm yuborishingiz mumkin.', cta:['Suhbatni ochish','go:chat']},
    chat:{...b, st:'chat', title:'Shifokor siz bilan yozishmoqda', sub:'Dr Nazirjonov · bosh shifokor, nevropatolog', unread:2, cta:['Suhbatga oʻtish','go:chat']},
    ref:{...b, st:'ref', doc:D.docs[1], title:'Sizga kardiolog biriktirildi', sub:'Rahimova Dilnoza shu suhbatda davom ettiradi.', unread:1, cta:['Suhbatga oʻtish','go:chat']},
    done:{...b, st:'done', title:'Xulosa tayyor', sub:'Dr Nazirjonov xulosani imzoladi · 12.11.2026, 10:05', cta:['Xulosani ochish','rec:r1'], dx:'G44.2 · Tarang tipidagi bosh ogʻrigʻi'},
    clinic:{...b, st:'clinic', title:'Ertaga klinikada qayta koʻrik', sub:'19-noyabr, payshanba · 10:00 · Dr Nazirjonov', cta:['Batafsil','go:clinic'], sec:['Xulosani ochish','rec:r1']},
    exp:{...b, st:'exp', title:'Buyurtma muddati oʻtdi', sub:'24 soat ichida toʻlanmadi. Xohlasangiz, yangi konsultatsiya boshlang.', cta:['Yangi konsultatsiya','wiz:0'], paid:null},
    can:{...b, st:'can', title:'Konsultatsiya bekor qilindi', sub:'Toʻlangan summa qaytariladi. Savolingiz boʻlsa, klinikaga qoʻngʻiroq qiling.', cta:['Yangi konsultatsiya','wiz:0']}
  })[S.sc];
}
function JNODES(){
  const sc = S.sc;
  const L = [['Shikoyat yuborildi','Ertalabki bosh ogʻrigʻi, ensa sohasida'],['Toʻlov qabul qilindi','120 000 soʻm · Payme · 12.11 09:16'],['Bosh shifokor','Dr Nazirjonov, nevropatolog'],['Mutaxassis','Kerak boʻlsa, shu suhbatga qoʻshiladi'],['Xulosa','Imzolangach shu yerda chiqadi'],['Klinikada koʻrik','Kerak boʻlsa, sana qoʻyiladi']];
  const M = {none:['x','x','x','o','x','o'], pay:['d','n','x','o','x','o'], queue:['d','d','n','o','x','o'], chat:['d','d','n','o','x','o'], ref:['d','d','d','n','x','o'], done:['d','d','d','o','n','o'], clinic:['d','d','d','o','d','n'], exp:['d','f','x','o','x','o'], can:['d','d','f','o','x','o']}[sc];
  const over = {pay:{1:['Toʻlov kutilmoqda','23:41 qoldi · 120 000 soʻm']}, queue:{2:['Bosh shifokor navbatida','Tahlil va rasmlarni hozir yuborishingiz mumkin']}, chat:{2:['Bosh shifokor bilan suhbat','2 ta yangi xabar']}, ref:{2:['Bosh shifokor','Kardiologga yoʻnaltirdi'], 3:['Kardiolog bilan suhbat','Rahimova Dilnoza · 1 ta yangi xabar']}, done:{4:['Xulosa tayyor','12.11.2026 · 10:05']}, clinic:{4:['Xulosa','12.11.2026 · 10:05'], 5:['Klinikada koʻrik','Ertaga · 19.11 · 10:00']}, exp:{1:['Toʻlov qilinmadi','24 soat ichida toʻlanmadi']}, can:{2:['Bekor qilindi','Toʻlangan summa qaytariladi']}}[sc] || {};
  if (sc === 'none') L[0] = ['Shikoyatingiz','1–3 gap kifoya'];
  if (sc === 'none') L[1] = ['Toʻlov','120 000 soʻm · Payme yoki Click'];
  return L.map((x, i) => ({c:M[i], b:(over[i] || x)[0], s:(over[i] || x)[1]}));
}

/* ================= HOME ================= */
function P_home(c){
  const s = SCN();
  const body = c.v === 'A' ? HOME_A(c, s) : c.v === 'B' ? HOME_B(c, s) : HOME_C(c, s);
  return SHELL(c, body, {title:'Asosiy'});
}
const PREV_A = () => `<div class="st g4"><span class="lbl">Avvalgi xulosalar</span><button type="button" class="li" data-a="rec:r0"><span class="gr st g4"><b class="h3" style="font-weight:500">Oʻtkir respirator infeksiya</b><span class="sm mu">05.08.2026 · Yusupova Malika, terapevt</span></span>${I('chev','s')}</button></div>`;
function HOME_A(c, s){
  const hello = `<p class="mu tx">Assalomu alaykum, ${D.me.first}</p>`;
  let main, side;
  if (!s){
    main = `<div class="st g20">${hello}<h1 class="d1">Shifokor bilan onlayn maslahat</h1><p class="mu">Avval bosh shifokor — nevrolog — sizni koʻradi. Kerak boʻlsa, mutaxassis shu suhbatga qoʻshiladi.</p>${B('Konsultatsiya boshlash','pri lg blk','wiz:0')}<p class="sm mu tn">Narx: 120 000 soʻm · bir marta toʻlanadi</p></div>`;
    side = `<div class="st g4"><span class="lbl">Qanday ishlaydi</span>${[['01','Shikoyatingizni qisqa yozasiz'],['02','Payme yoki Click orqali toʻlaysiz'],['03','Shifokor ilovada yozishadi va xulosa beradi']].map(([n, t]) => `<div class="li"><span class="tn mu2" style="width:26px">${n}</span><span class="gr">${t}</span></div>`).join('')}</div>${PREV_A()}`;
  } else {
    main = `<div class="st g16">${hello}<span>${CH(s.st)}</span><h1 class="d1">${s.title}</h1><p class="mu">${s.sub}</p>${s.left ? `<p class="tn" style="font-size:48px;font-weight:300;letter-spacing:-.03em;line-height:1">${s.left}<span class="sm mu" style="letter-spacing:0"> qoldi</span></p>` : ''}<div class="st g8" style="margin-top:6px">${B(s.cta[0] + (s.unread ? ` <span class="cnt" style="background:#fff;color:#111">${s.unread}</span>` : ''), 'pri lg blk', s.cta[1])}${s.sec ? B(s.sec[0], 'gh blk', s.sec[1]) : ''}</div></div>`;
    side = `<div class="hl st g4"><span class="lbl">Konsultatsiya</span><dl><div><dt>Shifokor</dt><dd>${s.doc.name}</dd></div><div><dt>Xizmat</dt><dd>Onlayn konsultatsiya</dd></div><div><dt>Toʻlov</dt><dd class="tn">${s.paid ? '120 000 soʻm · Payme' : 'kutilmoqda'}</dd></div><div><dt>Raqam</dt><dd class="tn">${s.paid ? '2026-000124' : 'toʻlovdan keyin'}</dd></div></dl></div>${PREV_A()}`;
  }
  if (c.lp) return `<div class="wrapc" style="--mw:1080px;padding:64px 48px"><div class="cols" style="--side:400px;gap:96px;align-items:start"><div>${main}</div><div class="st g32">${side}</div></div></div>`;
  return `<div class="st g32" style="padding:10px 24px 40px;${c.tb ? 'max-width:620px;margin:0 auto;padding-top:48px' : ''}">${main}${side}</div>`;
}
function HOME_B(c, s){
  const nodes = JNODES();
  const head = `<div class="st g8"><span class="xs mu2">${s ? `Onlayn konsultatsiya · <span class="num">${s.paid ? '2026-000124' : 'raqam toʻlovdan keyin'}</span>` : 'Assalomu alaykum, Anvar'}</span><h1 class="d1">${s ? s.title : 'Shifokoringiz bir suhbat narida'}</h1><p class="mu sm">${s ? s.sub : 'Avval bosh shifokor — nevrolog. Kerak boʻlsa, mutaxassis shu suhbatga qoʻshiladi.'}</p></div>`;
  const cta = s ? B(s.cta[0] + (s.unread ? ` <span class="cnt">${s.unread}</span>` : ''), 'pri blk', s.cta[1]) : B('Konsultatsiya boshlash · 120 000 soʻm','pri blk','wiz:0');
  if (!c.lp){
    const list = `<ol class="jl">${nodes.map(n => `<li class="${n.c}"><i></i><div><b>${n.b}</b><span>${n.s}</span>${n.c === 'n' && s ? `<div class="st g8" style="margin-top:12px">${cta}${s && s.sec ? B(s.sec[0],'sec blk',s.sec[1]) : ''}</div>` : ''}</div></li>`).join('')}</ol>`;
    return `<div class="st g20" style="padding:8px 20px 24px;${c.tb ? 'max-width:620px;margin:0 auto;padding-top:40px' : ''}">${head}${(!s || ['exp','can'].includes(S.sc)) ? `<div>${cta}</div>` : ''}${list}</div>`;
  }
  const notif = NOTIFS(c).slice(0, 3);
  return `<div class="st g32" style="padding:44px 52px">
    <div class="rw bt top g32"><div style="max-width:620px">${head}</div><div class="st g8" style="min-width:280px">${cta}${s && s.sec ? B(s.sec[0],'sec blk',s.sec[1]) : ''}</div></div>
    <section class="card" style="padding:28px 28px 22px"><ol class="jh">${nodes.map(n => `<li class="${n.c}"><i></i><b>${n.b}</b><span>${n.s}</span></li>`).join('')}</ol></section>
    <div class="cols3">
      <section class="card st g12"><span class="lbl">Shifokor</span><div class="rw g12">${AV((s ? s.doc : D.docs[0]).ini,'lg')}<div><b class="h3">${(s ? s.doc : D.docs[0]).name}</b><div class="sm mu">${(s ? s.doc : D.docs[0]).sp}${(s ? s.doc : D.docs[0]).chief ? ', bosh shifokor' : ''}</div></div></div><p class="sm mu">${(s ? s.doc : D.docs[0]).bio}</p></section>
      <section class="card st g12"><span class="lbl">Konsultatsiya</span><dl class="kv" style="--kvc:2"><div><dt>Xizmat</dt><dd>Onlayn</dd></div><div><dt>Narx</dt><dd class="tn">120 000 soʻm</dd></div><div><dt>Toʻlov</dt><dd>${s && s.paid ? 'Payme' : 'kutilmoqda'}</dd></div><div><dt>Raqam</dt><dd class="num">${s && s.paid ? '2026-000124' : '—'}</dd></div></dl></section>
      <section class="card st g8"><div class="rw bt"><span class="lbl">Bildirishnomalar</span>${B('Hammasi','gh xs','go:notif')}</div>${notif.map(n => `<div class="rw g10" style="padding:6px 0">${I(n.ic,'s')}<span class="gr"><b class="sm">${n.t}</b><span class="xs mu2" style="display:block">${n.s}</span></span><span class="xs mu2 tn">${n.tm}</span></div>`).join('')}</section>
    </div></div>`;
}
function HOME_C(c, s){
  const caseCard = s ? `<section class="card st g12"><div class="rw bt"><span class="lbl">Joriy konsultatsiya</span><span class="num xs mu2">№ ${s.paid ? '2026-000124' : '—'}</span></div><span>${CH(s.st)}</span><div class="st g4"><h2 class="h2">${s.title}</h2><p class="sm mu">${s.sub}</p></div>${s.left ? `<div class="note warn">${I('clock','s')}<span>Toʻlov uchun <b class="tn">${s.left}</b> qoldi</span></div>` : ''}<dl class="kv" style="--kvc:${c.lp ? 4 : 2};padding:12px 0;border-top:1px solid var(--line2);border-bottom:1px solid var(--line2)"><div><dt>Shifokor</dt><dd>${s.doc.name}</dd></div><div><dt>Xizmat</dt><dd>Onlayn</dd></div><div><dt>Toʻlov</dt><dd class="tn">${s.paid ? '120 000 soʻm' : 'kutilmoqda'}</dd></div><div><dt>Toʻlangan</dt><dd class="tn">${s.paid ? '12.11 09:16' : '—'}</dd></div></dl><div class="rw g8 wr">${B(s.cta[0] + (s.unread ? ` <span class="cnt" style="background:#fff;color:var(--pri)">${s.unread}</span>` : ''), 'pri' + (c.ph ? ' blk' : ''), s.cta[1])}${s.sec ? B(s.sec[0], 'sec' + (c.ph ? ' blk' : ''), s.sec[1]) : ''}</div></section>`
    : `<section class="card st g12"><span class="lbl">Konsultatsiya</span><h2 class="h2">Hali konsultatsiya yoʻq</h2><p class="sm mu">Avval bosh shifokor — nevrolog — koʻradi. Narx: 120 000 soʻm.</p>${B('Konsultatsiya boshlash','pri' + (c.ph ? ' blk' : ''),'wiz:0')}</section>`;
  const clinic = S.sc === 'clinic' ? `<section class="card st g10"><div class="cardh"><span class="h3">Klinika eslatmasi</span>${CH('wait')}</div><div class="rw g12"><span class="dtile"><b>19</b><span>NOY</span></span><div class="gr"><b>Payshanba, 10:00</b><div class="sm mu">Klinikada qayta koʻrik · Dr Nazirjonov</div></div>${B('Batafsil','sec sm','go:clinic')}</div></section>` : '';
  const prev = `<section class="card"><div class="cardh"><span class="h3">Avvalgi xulosalar</span>${B('Hammasi','gh xs','go:records')}</div><button type="button" class="li" data-a="rec:r0" style="padding:4px 0"><span class="gr st g4"><b>J06.9 · Oʻtkir respirator infeksiya</b><span class="sm mu">05.08.2026 · Yusupova Malika, terapevt · v2</span></span>${I('chev','s')}</button></section>`;
  if (!c.lp) return `<div class="st g12 pad">${caseCard}${clinic}${prev}</div>`;
  const rows = LISTITEMS().slice(0, 3);
  return `<div style="padding:24px" class="cols" ><div class="st g16">${caseCard}${clinic}<section class="card" style="padding:0"><div class="cardh" style="margin:0;padding:14px 18px"><span class="h3">Konsultatsiyalarim</span>${B('Hammasi','gh xs','go:list')}</div><div class="tw"><table class="tbl"><thead><tr><th>Raqam</th><th>Turi</th><th>Sana</th><th>Shifokor</th><th>Holat</th></tr></thead><tbody>${rows.map(r => `<tr><td class="num">${r.no}</td><td>${r.kind}</td><td class="tn">${r.date}</td><td>${r.doc}</td><td>${CH(r.st)}</td></tr>`).join('')}</tbody></table></div></section></div><div class="st g16">${prev}<section class="card st g8"><div class="cardh"><span class="h3">Bildirishnomalar</span>${B('Hammasi','gh xs','go:notif')}</div>${NOTIFS(c).slice(0, 4).map(n => `<div class="rw g10" style="padding:6px 0">${I(n.ic,'s')}<span class="gr"><b class="sm">${n.t}</b><span class="xs mu2" style="display:block">${n.s}</span></span><span class="xs mu2 tn">${n.tm}</span></div>`).join('')}</section></div></div>`;
}

/* ================= NEW CONSULTATION (wizard) ================= */
const WIZ = ['Xizmat','Shikoyat','Toʻlov'];
const WIZQ = ['Qaysi xizmat kerak?','Nima bezovta qilyapti?','Toʻlovni tasdiqlang'];
function NEWSTEP(c, n){
  const pend = S.sc === 'pay' && n < 2 ? `<div class="note warn">${I('clock','s')}<span class="gr">Toʻlanmagan buyurtmangiz bor · <b class="tn">23:41</b> qoldi</span>${B('Davom ettirish','sec xs','wiz:2')}</div>` : '';
  if (n === 0) return `${pend}<button type="button" class="svc on" data-a="noop">${RD(true)}<span class="gr st g4"><b class="h3">Onlayn konsultatsiya</b><span class="sm mu">Bosh shifokor — nevrolog — birinchi boʻlib koʻradi. Kerak boʻlsa, mutaxassis shu suhbatga qoʻshiladi.</span><span class="xs mu2">Matn, ovozli xabar va fayl orqali</span></span><span class="st g4" style="align-items:flex-end"><b class="tn" style="font-size:18px">120 000</b><span class="xs mu">soʻm</span></span></button><div class="note">${I('info','s')}<span>Shifokorni tanlash shart emas: yoʻnaltirish suhbat ichida boʻladi.</span></div>`;
  if (n === 1) return `${pend}${F({id:'nc-c', label:'Shikoyatingiz', area:true, rows:5, val:S.compl, f:'compl', hint:'1–3 gap kifoya. Batafsilini toʻlovdan keyin chatda, ovozli xabar bilan aytasiz.'})}<div class="st g8"><span class="fl">Tez qoʻshish</span><div class="rw wr g8">${['Qachondan beri?','Qayerda?','Nimadan kuchayadi?','Dori ichdingizmi?'].map(q => `<button type="button" class="pill" data-a="addq:${q}">${I('plus','xs')}${q}</button>`).join('')}</div></div>`;
  return `<section class="card st g12 sumc"><div class="rw bt"><span class="sm mu">Onlayn konsultatsiya</span><b class="tn">120 000 soʻm</b></div><div class="rw top g10"><span class="gr st g4"><span class="xs mu2">Shikoyat</span><span class="sm ell2">${esc(S.compl)}</span></span>${B('Tahrirlash','gh xs','wiz:1')}</div></section>
    <div class="st g8"><span class="fl">Toʻlov usuli</span>${[['payme','Payme'],['click','Click']].map(([k, l]) => `<button type="button" class="payo${S.pay === k ? ' on' : ''}" data-a="pay:${k}">${RD(S.pay === k)}<b>${l}</b><span class="sm mu">karta orqali</span></button>`).join('')}</div>
    <div class="note ok">${I('shield','s')}<span>Karta maʼlumotlari faqat ${S.pay === 'payme' ? 'Payme' : 'Click'} sahifasida kiritiladi. Biz karta raqamini koʻrmaymiz.</span></div>
    <p class="xs mu2">Buyurtma 24 soat ichida toʻlanmasa, avtomatik bekor boʻladi.</p>`;
}
function WIZCTA(n, k='pri blk lg'){ return n < 2 ? B('Davom etish', k, 'wiz:' + (n + 1)) : B('120 000 soʻm toʻlash', k, 'paygo'); }
function P_new(c){
  const n = S.wiz;
  const back = n > 0 ? 'wizb' : 'home';
  if (c.v === 'A'){
    const bar = `<div class="wbar">${WIZ.map((w, i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;
    const inner = `<div class="st g20">${bar}<span class="lbl">${n + 1} / 3 · ${WIZ[n]}</span><h1 class="d1">${WIZQ[n]}</h1>${NEWSTEP(c, n)}</div>`;
    if (c.ph) return SHELL(c, `<div style="padding:4px 24px 30px">${inner}</div>`, {noTab:true, back:n > 0 ? 'wiz:' + (n - 1) : 'home', title:'', right:'', foot:`<div class="ftr">${WIZCTA(n)}</div>`});
    return SHELL(c, `<div class="wrapc" style="--mw:600px;padding:56px 24px" ><div class="st g24">${inner}${WIZCTA(n)}${n > 0 ? B('Orqaga','gh blk','wiz:' + (n - 1)) : ''}</div></div>`);
  }
  if (c.v === 'B'){
    const steps = `<ol class="jh jhs">${WIZ.concat(['Shifokor']).map((w, i) => `<li class="${i < n ? 'd' : i === n ? 'n' : 'x'}"><i></i><b>${w}</b></li>`).join('')}</ol>`;
    if (c.ph) return SHELL(c, `<div class="st g16" style="padding:4px 18px 120px">${steps}<h1 class="h1">${WIZQ[n]}</h1>${NEWSTEP(c, n)}</div>`, {noTab:true, back:n > 0 ? 'wiz:' + (n - 1) : 'home', title:'Yangi konsultatsiya', right:'', foot:`<div class="fbar"><span class="st"><span class="xs" style="opacity:.7">Jami</span><b class="tn">120 000 soʻm</b></span>${WIZCTA(n,'sig')}</div>`});
    return SHELL(c, `<div class="${c.lp ? 'cols' : 'st'}" style="--side:340px;padding:${c.lp ? '44px 52px' : '32px'};gap:${c.lp ? '40px' : '24px'};${c.lp ? 'grid-template-columns:300px minmax(0,1fr)' : ''}"><div class="st g16"><h1 class="d1" style="font-size:32px">Yangi konsultatsiya</h1><ol class="jl">${WIZ.concat(['Bosh shifokor']).map((w, i) => `<li class="${i < n ? 'd' : i === n ? 'n' : 'x'}"><i></i><div><b>${w}</b><span>${['Onlayn · 120 000 soʻm','1–3 gap','Payme yoki Click','Toʻlovdan keyin yozishadi'][i]}</span></div></li>`).join('')}</ol></div><section class="card st g20" style="padding:28px;max-width:640px"><h2 class="h1">${WIZQ[n]}</h2>${NEWSTEP(c, n)}<div class="rw g8">${n > 0 ? B('Orqaga','sec','wiz:' + (n - 1)) : ''}<span class="sp"></span>${WIZCTA(n,'pri')}</div></section></div>`);
  }
  const tabs = `<div class="stepc">${WIZ.map((w, i) => `<button type="button" class="${i === n ? 'on' : i < n ? 'd' : ''}" data-a="wiz:${i}"><span>${i < n ? I('check','xs') : i + 1}</span>${w}</button>`).join('')}</div>`;
  const sum = `<section class="card st g10"><div class="cardh"><span class="h3">Buyurtma</span></div><div class="rw bt sm"><span class="mu">Xizmat</span><b>Onlayn konsultatsiya</b></div><div class="rw bt sm"><span class="mu">Shifokor</span><b>Bosh shifokor</b></div><div class="rw bt sm"><span class="mu">Toʻlov usuli</span><b>${S.pay === 'payme' ? 'Payme' : 'Click'}</b></div><div class="rw bt" style="padding-top:10px;border-top:1px solid var(--line2)"><span class="b">Jami</span><b class="tn" style="font-size:18px">120 000 soʻm</b></div></section>`;
  if (c.ph) return SHELL(c, `<div class="st g12 pad">${tabs}<section class="card st g16"><div class="cardh"><span class="h3">${n + 1}. ${WIZ[n]}</span></div>${NEWSTEP(c, n)}</section></div>`, {noTab:true, back:n > 0 ? 'wiz:' + (n - 1) : 'home', title:'Yangi konsultatsiya', sub:`${n + 1}-qadam / 3`, right:'', foot:`<div class="ftr">${WIZCTA(n,'pri blk')}</div>`});
  return SHELL(c, `<div class="cols" style="padding:24px;--side:340px"><div class="st g16">${tabs}<section class="card st g16"><div class="cardh"><span class="h3">${n + 1}. ${WIZ[n]}</span></div>${NEWSTEP(c, n)}<div class="rw g8" style="padding-top:12px;border-top:1px solid var(--line2)">${n > 0 ? B('Orqaga','sec','wiz:' + (n - 1)) : ''}<span class="sp"></span>${WIZCTA(n,'pri')}</div></section></div>${sum}</div>`, {title:'Yangi konsultatsiya'});
}
function P_payres(c){
  const st = S.ps.payres || 'check';
  const m = {
    check:['spin','Toʻlov tekshirilmoqda','Payme tasdiqlashini kutyapmiz. Odatda bir necha soniya. Sahifani yopsangiz ham toʻlov yoʻqolmaydi.', B('Asosiyga qaytish','gh blk','go:home')],
    ok:['ok','Toʻlov qabul qilindi','120 000 soʻm · Payme · 12.11.2026 09:16. Siz bosh shifokor navbatidasiz.', B('Suhbatni ochish','pri blk lg','go:chat') + B('Bildirishnomalarni yoqish','gh blk','go:push')],
    wait:['clock','Toʻlov hali tasdiqlanmadi','Payme sahifasida toʻlagan boʻlsangiz, bir necha daqiqada yangilanadi. Bu xato emas.', B(I('refresh','s') + ' Qayta tekshirish','sec blk lg','ps:payres:ok') + B('Asosiyga qaytish','gh blk','go:home')],
    fail:['x','Toʻlov bekor qilindi','Kartadan pul yechilmadi. Buyurtma yana 23:41 davomida ochiq turadi.', B('Qayta toʻlash','pri blk lg','wiz:2') + B('Asosiyga qaytish','gh blk','go:home')]
  }[st];
  const ic = m[0] === 'spin' ? `<span class="pres spin"></span>` : `<span class="pres ${m[0] === 'ok' ? 'ok' : m[0] === 'x' ? 'bad' : ''}">${I(m[0] === 'ok' ? 'check' : m[0],'xl')}</span>`;
  const body = `<div class="st g16 ctr" style="align-items:center;padding:${c.ph ? '56px 24px 30px' : '96px 24px'};max-width:460px;margin:0 auto">${ic}<h1 class="${c.v === 'C' ? 'h1' : 'd1'}" style="font-size:${c.v === 'C' ? '24px' : '32px'}">${m[1]}</h1><p class="mu">${m[2]}</p><div class="st g8" style="width:100%;margin-top:8px">${m[3]}</div></div>`;
  return SHELL(c, body, {noTab:true, back:'home', title:'Toʻlov'});
}

/* ================= LIST / DETAIL ================= */
function SC2ST(){ return ({pay:'pay', queue:'queue', chat:'chat', ref:'ref', done:'done', clinic:'done', exp:'exp', can:'can'})[S.sc]; }
function LISTITEMS(){
  const a = [];
  if (S.sc === 'clinic') a.push({id:'c2', kind:'Klinika', ic:'hosp', st:'wait', date:'19.11.2026 · 10:00', doc:'Dr Nazirjonov', no:'2026-000126', go:'go:clinic'});
  if (S.sc !== 'none') a.push({id:'c1', kind:'Onlayn', ic:'chat', st:SC2ST(), date:'12.11.2026', doc:S.sc === 'ref' ? 'Rahimova Dilnoza' : 'Dr Nazirjonov', no:['pay','exp'].includes(S.sc) ? '—' : '2026-000124', go:'go:detail'});
  a.push({id:'c0', kind:'Onlayn', ic:'chat', st:'done', date:'05.08.2026', doc:'Yusupova Malika', no:'2026-000098', go:'rec:r0'});
  a.push({id:'cx', kind:'Onlayn', ic:'chat', st:'exp', date:'02.06.2026', doc:'—', no:'—', go:'noop'});
  return a;
}
const LISTF = {act:['pay','queue','chat','ref','wait'], fin:['done'], can:['exp','can']};
function P_list(c){
  if (c.v === 'B') return LIST_B(c);
  const f = S.tab.pl || 'all';
  let items = LISTITEMS();
  if (f === 'act') items = items.filter(x => ['pay','queue','chat','ref','wait'].includes(x.st));
  if (f === 'fin') items = items.filter(x => ['done','exp','can'].includes(x.st));
  const sb = stateBlock('list');
  const rows = sb || (c.v === 'C' && c.lp
    ? `<section class="card" style="padding:0"><div class="tw"><table class="tbl"><thead><tr><th>Raqam</th><th>Turi</th><th>Sana</th><th>Shifokor</th><th>Holat</th><th></th></tr></thead><tbody>${items.map(r => `<tr><td class="num">${r.no}</td><td>${r.kind}</td><td class="tn">${r.date}</td><td>${r.doc}</td><td>${CH(r.st)}</td><td>${B('Ochish','gh xs',r.go)}</td></tr>`).join('')}</tbody></table></div></section>`
    : `<div class="${c.v === 'B' ? 'st g10' : ''}">${items.map(r => `<button type="button" class="li lrow" data-a="${r.go}"><span class="lic">${I(r.ic)}</span><span class="gr st g4"><b>${r.kind === 'Klinika' ? 'Klinikada qayta koʻrik' : 'Onlayn konsultatsiya'}</b><span class="sm mu tn">${r.date} · ${r.doc}</span></span>${CH(r.st)}</button>`).join('')}</div>`);
  const body = `<div class="st g16" style="${c.ph ? 'padding:4px 18px 24px' : 'padding:32px 40px;max-width:980px;margin:0 auto'}">${c.v !== 'C' ? `<div class="rw bt"><h1 class="h1">Konsultatsiyalarim</h1>${c.ph ? '' : B(I('plus','s') + ' Yangi konsultatsiya','pri sm','wiz:0')}</div>` : ''}${c.v === 'B' ? `<div class="rw g8 wr">${[['all','Hammasi'],['act','Faol'],['fin','Yakunlangan']].map(([k, l]) => `<button type="button" class="pill${k === f ? ' on' : ''}" data-a="tab:pl:${k}">${l}</button>`).join('')}</div>` : c.v === 'A' ? TABS([['all','Hammasi'],['act','Faol'],['fin','Yakunlangan']], f, 'tab:pl') : SEG([['all','Hammasi'],['act','Faol'],['fin','Yakunlangan']], f, 'tab:pl')}${rows}</div>`;
  return SHELL(c, body, {title:'Konsultatsiyalarim', tools:c.v === 'C' && !c.ph ? B(I('plus','s') + ' Yangi konsultatsiya','pri sm','wiz:0') : ''});
}
/* Consultations as DMED's "Qabullarim": three tabs with counts, an empty state per tab, a + button on the phone */
function LIST_B(c){
  const f = LISTF[S.tab.pl] ? S.tab.pl : 'act';
  const all = LISTITEMS(), items = all.filter(x => LISTF[f].includes(x.st));
  const n = k => all.filter(x => LISTF[k].includes(x.st)).length;
  const tabs = `<div class="seg tight" role="tablist" aria-label="Konsultatsiyalar">${[['act','Faol'],['fin','Yakunlangan'],['can','Bekor qilingan']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === f}" class="${k === f ? 'on' : ''}" data-a="tab:pl:${k}">${l} <em>${n(k)}</em></button>`).join('')}</div>`;
  const empty = {act:['chat','Faol konsultatsiya yoʻq','Yangi konsultatsiya boshlasangiz, shu yerda koʻrinadi.', B('Konsultatsiya boshlash','pri','wiz:0')], fin:['doc','Yakunlangan konsultatsiya yoʻq','Shifokor xulosani imzolagach, konsultatsiya shu yerga oʻtadi.', ''], can:['x','Bekor qilingan konsultatsiya yoʻq','Bekor qilingan va muddati oʻtgan buyurtmalar shu yerda koʻrinadi.', '']}[f];
  const rows = stateBlock('list') || (items.length ? `<div class="st g10">${items.map(r => `<button type="button" class="li lrow" data-a="${r.go}"><span class="lic">${I(r.ic)}</span><span class="gr st g4"><b>${r.kind === 'Klinika' ? 'Klinikada qayta koʻrik' : 'Onlayn konsultatsiya'}</b><span class="sm mu tn">${r.date} · ${r.doc}</span></span>${CH(r.st)}</button>`).join('')}</div>` : EMPTY(...empty));
  const body = `<div class="st g16" style="${c.ph ? 'padding:4px 18px 24px' : 'padding:32px 40px;max-width:980px;margin:0 auto'}"><div class="rw bt"><h1 class="h1">Konsultatsiyalarim</h1>${c.ph ? '' : B(I('plus','s') + ' Yangi konsultatsiya','pri sm','wiz:0')}</div>${tabs}${rows}</div>`;
  return SHELL(c, body, {title:'Konsultatsiyalarim', foot:c.ph ? `<button type="button" class="fab" data-a="wiz:0" aria-label="Yangi konsultatsiya">${I('plus')}</button>` : ''});
}
function P_detail(c){
  const s = SCN() || SCN_FALLBACK();
  const canCancel = ['pay','queue'].includes(S.sc);
  const lock = S.ps.detail === 'lock';
  const kv = `<dl class="kv" style="--kvc:2"><div><dt>Xizmat</dt><dd>Onlayn konsultatsiya</dd></div><div><dt>Narx</dt><dd class="tn">120 000 soʻm</dd></div><div><dt>Toʻlov usuli</dt><dd>${s.paid ? 'Payme' : '—'}</dd></div><div><dt>Toʻlangan</dt><dd class="tn">${s.paid ? '12.11.2026 09:16' : '—'}</dd></div><div><dt>Shifokor</dt><dd>${s.doc.name}</dd></div><div><dt>Raqam</dt><dd class="num">${s.paid ? '2026-000124' : '—'}</dd></div></dl>`;
  const nodes = JNODES();
  const timeline = c.v === 'B' ? `<ol class="jl">${nodes.map(n => `<li class="${n.c}"><i></i><div><b>${n.b}</b><span>${n.s}</span></div></li>`).join('')}</ol>`
    : `<div class="st g4">${nodes.filter(n => n.c !== 'o').map(n => `<div class="rw g10 sm" style="padding:6px 0"><span class="tdot ${n.c}"></span><span class="gr ${n.c === 'x' ? 'mu2' : ''}">${n.b}</span><span class="xs mu2">${n.c === 'd' ? 'bajarildi' : n.c === 'n' ? 'hozir' : n.c === 'f' ? 'toʻxtadi' : ''}</span></div>`).join('')}</div>`;
  const acts = `<div class="st g8">${['chat','ref','queue'].includes(S.sc) ? B('Suhbatni ochish','pri blk','go:chat') : ''}${['done','clinic'].includes(S.sc) ? B('Xulosani ochish','pri blk','rec:r1') : ''}${S.sc === 'pay' ? B('120 000 soʻm toʻlash','pri blk','wiz:2') : ''}${canCancel ? (lock ? `<div class="note">${I('lock','s')}<span>Payme sahifasida toʻlov boshlangan. Hozir bekor qilib boʻlmaydi.</span></div>${B('Bekor qilish','dgo blk','', 'disabled')}` : B('Konsultatsiyani bekor qilish','dgo blk','ov:modal:cancel')) : ''}${!canCancel && ['chat','ref'].includes(S.sc) ? `<p class="xs mu2">Suhbat boshlangan: endi bekor qilib boʻlmaydi.</p>` : ''}</div>`;
  const body = `<div class="st g20" style="${c.ph ? 'padding:6px 20px 30px' : 'padding:36px 44px;max-width:900px;margin:0 auto'}"><div class="st g8"><span>${CH(s.st)}</span><h1 class="${c.v === 'A' ? 'd1' : 'h1'}">${s.title}</h1><p class="sm mu">${s.sub}</p></div>${c.lp ? `<div class="cols2" style="gap:28px"><section class="${c.v === 'A' ? '' : 'card'} st g16">${kv}${acts}</section><section class="${c.v === 'A' ? '' : 'card'} st g8"><span class="lbl">Holat</span>${timeline}</section></div>` : `<section class="${c.v === 'A' ? '' : 'card'} st g16">${kv}</section><section class="${c.v === 'A' ? '' : 'card'} st g8"><span class="lbl">Holat</span>${timeline}</section>${acts}`}</div>`;
  return SHELL(c, body, {noTab:false, back:'list', title:'Konsultatsiya', sub:s.paid ? '№ 2026-000124' : 'Toʻlov kutilmoqda'});
}
function SCN_FALLBACK(){ const k = S.sc; S.sc = 'chat'; const s = SCN(); S.sc = k; return s; }

/* ================= CHAT ================= */
function PMSGS(){
  const sc = S.sc, m = [{day:'Bugun, 12-noyabr'}];
  m.push({o:1, k:'file', n:'MRT_xulosa.pdf', z:'1,2 MB', t:'09:20', s:'r'});
  if (sc === 'queue') return m.concat(S.sent);
  m.push({o:0, who:'Dr Nazirjonov', k:'t', x:'Vaalaykum assalom, Anvar aka. MRT xulosangizni koʻrdim. Ogʻriq kunning qaysi vaqtida kuchayadi?', t:'09:43'});
  m.push({o:1, k:'t', x:'Asosan ertalab, ensa tomonda. Baʼzan koʻz oldim qorongʻilashadi.', t:'09:45', s:'r'});
  m.push({o:1, k:'v', d:'0:42', t:'09:47', s:'r', seed:3});
  m.push({o:0, who:'Dr Nazirjonov', k:'t', x:'Bosimingizni oʻlchab, natijani yozib yuboring.', t:'09:52'});
  if (sc === 'ref'){
    m.push({o:1, k:'t', x:'Rahmat, doktor. Bosimim 125/80.', t:'10:01', s:'r'});
    m.push({o:0, who:'Dr Nazirjonov', k:'t', x:'Anvar aka, sizni kardiologimiz Rahimova Dilnozaga yoʻnaltirdim. U shu suhbatda davom ettiradi.', t:'10:10'});
    m.push({o:0, who:'Rahimova Dilnoza · kardiolog', k:'t', x:'Assalomu alaykum, Anvar aka. Yurak urishingizni ham oʻlchab yuboring.', t:'10:16'});
  } else m.push({o:1, k:'t', x:'Rahmat, doktor. Bosimim 125/80.', t:'10:01', s:sc === 'chat' ? 'd' : 'r'});
  if (sc === 'done' || sc === 'clinic'){ m.push({o:0, who:'Dr Nazirjonov', k:'t', x:'Rahmat. Xulosani yozdim, quyida koʻrasiz.', t:'10:04'}); m.push({k:'rec'}); }
  return m.concat(S.sent);
}
function TICK(s){ if (!s) return ''; if (s === 'sending') return I('clock','xs') + 'yuborilmoqda'; if (s === 'fail') return 'yuborilmadi'; return s === 'r' ? I('checks') : I('check'); }
function MSG(c, m, side){
  if (m.day) return `<span class="dayc">${m.day}</span>`;
  if (m.k === 'rec') return RECCARD(c);
  if (m.k === 'note') return `<div class="note info" style="align-self:stretch">${I('info','s')}<span>${m.x}</span></div>`;
  let inner;
  if (m.k === 't') inner = `<p>${esc(m.x)}</p>`;
  else if (m.k === 'v') inner = `<div class="voice"><span class="pl">${I('play')}</span>${WAVE(26, side === 'out' ? 26 : 10, m.seed || 3)}<span class="xs tn">${m.d}</span></div>`;
  else inner = `<div class="fmsg"><span class="fic">${/\.pdf$/.test(m.n) ? 'PDF' : 'JPG'}</span><span class="gr"><b>${m.n}</b><small>${m.z}</small></span></div>`;
  const who = m.who && side === 'in' ? `<span class="who">${m.who}</span>` : '';
  const fail = m.s === 'fail' ? `<button type="button" class="lnk xs" data-a="retry" style="color:inherit;text-decoration:underline">Qayta yuborish</button>` : '';
  return `<div class="bub ${side}${m.s === 'fail' ? ' fail' : ''}">${who}${inner}<span class="tm">${m.t || ''} ${TICK(m.s)}</span>${fail}</div>`;
}
function RECCARD(c){
  const r = D.rec;
  if (c.v === 'A') return `<div class="rcard card st g10"><span class="lbl">Shifokor xulosasi</span><b class="h2">${r.dx}</b><span class="sm mu">${r.code} · Dr Nazirjonov · ${r.date}, ${r.time}</span><span class="sm">Qayta koʻrik: <b>19.11.2026, 10:00</b> · klinikada</span><span>${B('Xulosani ochish','sec sm','rec:r1')}</span></div>`;
  if (c.v === 'B') return `<div class="rcard card st g10" style="background:#0F1726;color:#fff"><span class="rw g6 xs" style="color:#FFB07A;font-weight:700;letter-spacing:.06em">${I('check','xs')} XULOSA TAYYOR</span><b class="h2" style="color:#fff">${r.dx}</b><span class="sm" style="opacity:.75">${r.code} · ${r.date}, ${r.time}</span><span><span class="chip" style="background:rgba(255,255,255,.12);color:#fff">19.11 · 10:00 · klinikada</span></span><span>${B('Xulosani ochish','sig sm','rec:r1')}</span></div>`;
  return `<div class="rcard card st g8" style="padding:14px 16px"><div class="rw bt"><span class="lbl" style="color:var(--pri)">Shifokor xulosasi</span><span class="num xs mu2">v1 · ${r.time}</span></div><div class="st g6" style="max-width:64%"><span class="lbl" style="letter-spacing:.06em">Tashxis</span><span class="doc"><b class="code">${r.code}</b> ${r.dx}</span><span class="lbl" style="letter-spacing:.06em">Qayta koʻrik</span><span class="doc sm">19.11.2026, 10:00 · klinikada</span></div><button type="button" class="lnk sm" data-a="rec:r1" style="align-self:flex-start">Toʻliq xulosani ochish →</button><span style="position:absolute;right:6px;bottom:2px;transform:rotate(-12deg);opacity:.9">${SEAL(90)}</span></div>`;
}
function COMP(c, ph){
  const hint = c.v === 'B' && S.comp === 'idle' ? `<div class="vhint">${I('mic','xs')} Gapirish qulayroqmi? Mikrofonni bosing.</div>` : '';
  if (S.comp === 'rec') return `<div class="comp"><div class="recbar"><span class="rdot"></span><span class="tn">0:07</span>${WAVE(16, 16, 4)}<span class="xs">yozilmoqda</span></div>${IB('x','comp:idle','Bekor qilish')}<button type="button" class="mic" data-a="comp:pre" aria-label="Toʻxtatish">${I('stop')}</button></div>`;
  if (S.comp === 'pre') return `<div class="st g6" style="padding:10px 12px"><div class="comp" style="padding:0"><div class="in" style="gap:10px"><button type="button" class="pl" data-a="noop" aria-label="Tinglash" style="--plb:var(--sf2)">${I('play')}</button>${WAVE(20, 0, 6)}<span class="xs tn">0:07</span></div>${IB('trash','comp:idle','Oʻchirish')}<button type="button" class="mic" data-a="comp:send" aria-label="Yuborish">${I('send')}</button></div><p class="xs mu2 ctr">Yuborilgan ovozli xabarni oʻchirib boʻlmaydi.</p></div>`;
  return `${hint}<div class="comp" data-comp>${IB(c.v === 'A' ? 'plus' : 'clip','ov:sheet:attach','Fayl biriktirish')}<label class="in"><input id="msg-${c.v}" data-f="msg" placeholder="Xabar yozing" autocomplete="off"></label><button type="button" class="mic" data-a="comp:rec" aria-label="Ovozli xabar">${I('mic')}</button><button type="button" class="snd" data-a="comp:text" aria-label="Yuborish">${I('send')}</button></div>`;
}
function CHATSTATE(c){
  const sc = S.sc;
  if (sc === 'none') return EMPTY('chat','Hali suhbat yoʻq','Konsultatsiya boshlasangiz, shifokor bilan shu yerda yozishasiz.', B('Konsultatsiya boshlash','pri','wiz:0'));
  if (sc === 'pay') return EMPTY('lock','Suhbat toʻlovdan keyin ochiladi','Toʻlov tasdiqlangach, bosh shifokorga yozishingiz mumkin.', B('120 000 soʻm toʻlash','pri','wiz:2'));
  if (sc === 'exp') return EMPTY('clock','Buyurtma muddati oʻtdi','24 soat ichida toʻlanmadi, suhbat ochilmadi.', B('Yangi konsultatsiya','pri','wiz:0'));
  if (sc === 'can') return EMPTY('x','Konsultatsiya bekor qilindi','Toʻlangan summa qaytariladi.', '');
  return '';
}
function THREAD(c){
  const msgs = PMSGS();
  const qnote = S.sc === 'queue' ? `<div class="note info" style="align-self:stretch">${I('clock','s')}<span>Bosh shifokor hali qabul qilmadi. Tahlil va rasmlarni hozir yuborishingiz mumkin.</span></div>` : '';
  return `<div class="thread">${c.v === 'C' ? `<div class="note" style="align-self:stretch">${I('lock','s')}<span>Xabarlar tibbiy hujjat: oʻchirilmaydi va tahrirlanmaydi.</span></div>` : ''}${qnote}${msgs.map(m => MSG(c, m, m.o === 1 ? 'out' : 'in')).join('')}</div>`;
}
function CHATFOOT(c){
  if (['done','clinic'].includes(S.sc)) return `<div class="rofoot">${I('check','s')}<span>Konsultatsiya yakunlandi, suhbat faqat oʻqish uchun. Keyingi savollar — klinikadagi qayta koʻrikda.</span></div>`;
  return COMP(c);
}
function DOCHEAD(){ return S.sc === 'ref' ? D.docs[1] : D.docs[0]; }
function P_chat(c){
  const d = DOCHEAD(), blocked = CHATSTATE(c);
  const sub = S.sc === 'ref' ? 'Kardiolog · Dr Nazirjonov ham suhbatda' : 'Bosh shifokor · nevropatolog';
  if (c.ph){
    const strip = c.v === 'B' && !blocked ? `<div class="sstrip"><span class="ml">${JNODES().slice(0, 5).map(n => `<i class="${n.c === 'd' ? '' : n.c === 'n' ? 'n' : 'o'}"></i>`).join('')}</span><span class="sm"><b>${({queue:'3/5 · Navbatda', chat:'3/5 · Shifokor bilan suhbat', ref:'4/5 · Kardiolog bilan suhbat', done:'5/5 · Xulosa tayyor', clinic:'5/5 · Xulosa tayyor'})[S.sc] || ''}</b></span>${I('chevd','s')}</div>` : '';
    const band = c.v === 'C' && !blocked ? `<div class="sband">${CH(SC2ST())}<span class="num xs mu2">№ 2026-000124</span></div>` : '';
    const right = IB('info','ov:sheet:cinfo','Konsultatsiya maʼlumoti');
    const hdr = c.v === 'A' ? {back:'home', title:d.name, sub, right} : {back:'home', title:`<span class="rw g10">${AV(d.ini,'sm')}<span>${d.name}<small>${sub}</small></span></span>`, right};
    return SHELL(c, `${strip}${band}${blocked || THREAD(c)}`, {noTab:true, ...hdr, end:!blocked, foot:blocked ? '' : CHATFOOT(c)});
  }
  const det = `<div class="st g16"><div class="rw g12">${AV(d.ini,'lg')}<div><b class="h3">${d.name}</b><div class="sm mu">${d.sp}${d.chief ? ', bosh shifokor' : ''}</div></div></div>${CH(SC2ST() || 'chat')}<dl class="kv" style="--kvc:1"><div><dt>Raqam</dt><dd class="num">2026-000124</dd></div><div><dt>Toʻlov</dt><dd class="tn">120 000 soʻm · Payme</dd></div><div><dt>Fayllar</dt><dd><span class="rw g8 sm">${I('file','s')} MRT_xulosa.pdf · 1,2 MB</span></dd></div></dl>${['done','clinic'].includes(S.sc) ? B('Xulosani ochish','sec blk','rec:r1') : ''}</div>`;
  if (c.v === 'A') return SHELL(c, `<div class="chA">${blocked ? `<div class="gr">${blocked}</div>` : `<div class="chcol"><div class="chh"><b>${d.name}</b><span class="sm mu">${sub}</span></div><div class="gr" data-scroll="t" style="overflow:auto">${THREAD(c)}</div>${CHATFOOT(c)}</div>`}<aside class="chside">${det}</aside></div>`, {fix:true});
  if (c.v === 'B') return SHELL(c, `<div class="chB">${blocked ? `<div class="gr">${blocked}</div>` : `<div class="chcol"><div class="chh rw g12">${AV(d.ini)}<div class="gr"><b class="h3">${d.name}</b><div class="sm mu">${sub}</div></div>${CH(SC2ST() || 'chat')}</div><div class="gr" data-scroll="t" style="overflow:auto">${THREAD(c)}</div>${CHATFOOT(c)}</div>`}<aside class="chside st g16"><span class="lbl">Yoʻl</span><ol class="jl">${JNODES().map(n => `<li class="${n.c}"><i></i><div><b>${n.b}</b><span>${n.s}</span></div></li>`).join('')}</ol></aside></div>`, {fix:true});
  return SHELL(c, `<div class="chC">${blocked ? `<div class="gr">${blocked}</div>` : `<div class="chcol">${`<div class="chh rw g12">${AV(d.ini)}<div class="gr"><b>${d.name}</b><div class="sm mu">${sub}</div></div>${CH(SC2ST() || 'chat')}<span class="num xs mu2">№ 2026-000124</span></div>`}<div class="gr" data-scroll="t" style="overflow:auto">${THREAD(c)}</div>${CHATFOOT(c)}</div>`}<aside class="chside"><section class="card st g12"><div class="cardh"><span class="h3">Konsultatsiya kartasi</span></div>${det}</section></aside></div>`, {fix:true, title:'Suhbat', crumb:'Bemor · Konsultatsiyalar · №2026-000124'});
}

/* ================= RECORDS / RECORD ================= */
function P_records(c){
  const list = [['r1','12.11.2026','Dr Nazirjonov, nevropatolog','G44.2','Tarang tipidagi bosh ogʻrigʻi','v1'],['r0','05.08.2026','Yusupova Malika, terapevt','J06.9','Oʻtkir respirator infeksiya','v2 · tuzatilgan']].filter(x => x[0] === 'r0' || ['done','clinic'].includes(S.sc));
  const sb = stateBlock('rec');
  const rows = sb || list.map(([id, d, doc, code, dx, v]) => `<button type="button" class="li lrow" data-a="rec:${id}"><span class="lic">${I('doc')}</span><span class="gr st g4"><b>${dx}</b><span class="sm mu tn">${d} · ${doc}</span></span><span class="st g4" style="align-items:flex-end"><span class="num xs">${code}</span><span class="xs mu2">${v}</span></span></button>`).join('');
  const body = `<div class="st g16" style="${c.ph ? 'padding:4px 18px 24px' : 'padding:32px 40px;max-width:900px;margin:0 auto'}">${c.v === 'C' ? '' : `<h1 class="h1">Xulosalar</h1>`}<p class="sm mu">Imzolangan xulosalar oʻzgartirilmaydi. Tuzatish boʻlsa, yangi versiya qoʻshiladi.</p><div class="${c.v === 'B' ? 'st g10' : c.v === 'C' ? 'card' : ''}" style="${c.v === 'C' ? 'padding:4px 16px' : ''}">${rows}</div></div>`;
  return SHELL(c, body, {title:'Xulosalar'});
}
function P_record(c){
  const r = S.recId === 'r0' ? D.rec0 : D.rec;
  const body = c.v === 'A' ? REC_A(c, r) : c.v === 'B' ? REC_B(c, r) : REC_C(c, r);
  return SHELL(c, body, {noTab:false, back:'records', title:'Xulosa', sub:r.date});
}
function REC_A(c, r){
  const sec = (t, x) => `<section class="st g8" style="padding:20px 0;border-top:1px solid var(--line)"><span class="lbl">${t}</span>${x}</section>`;
  const meta = `<div class="st g4"><span class="lbl">Xulosa</span><span class="sm mu tn">${r.date} · ${r.time}</span><span class="sm mu">${r.doc}, ${r.sp}</span><span class="sm mu tn">№ ${r.no}${r.ver ? ' · v' + r.ver : ''}</span></div>`;
  const content = `<div class="st g4"><span class="tn mu" style="font-size:15px">${r.code}</span><h1 class="d1">${r.dx}</h1></div>${r.ver ? `<div class="note warn">${I('pen','s')}<span>Tuzatilgan versiya (v${r.ver}). Sabab: ${r.why}.</span></div>` : ''}${sec('Shikoyatlar', `<p>${r.compl}</p>`)}${sec('Anamnez', `<p>${r.anam}</p>`)}${sec('Tavsiya', `<ol class="st g8">${r.tx.map((t, i) => `<li class="rw top g12"><span class="tn mu2">0${i + 1}</span><span>${t}</span></li>`).join('')}</ol>`)}${r.fu ? sec('Qayta koʻrik', `<p class="h2" style="font-weight:400">${r.fu} · klinikada</p>`) : ''}<p class="sm mu" style="padding-top:20px;border-top:1px solid var(--ink)">Imzolandi: ${r.doc} · ${r.date}, ${r.time}. Oʻzgarmaydi; tuzatish — yangi versiya.</p>`;
  if (c.lp) return `<div class="wrapc" style="--mw:1000px;padding:56px 40px"><div class="cols" style="grid-template-columns:220px minmax(0,1fr);gap:64px">${meta}<div class="st g16" style="max-width:640px">${content}</div></div></div>`;
  return `<div class="st g16" style="padding:8px 24px 40px;${c.tb ? 'max-width:640px;margin:0 auto' : ''}">${meta}${content}</div>`;
}
function REC_B(c, r){
  const hero = `<section class="card st g12" style="background:#0F1726;color:#fff;padding:24px"><span class="rw g6 xs" style="color:#FFB07A;font-weight:700;letter-spacing:.08em">${I('check','xs')} IMZOLANGAN · ${r.date}</span><span class="num" style="opacity:.7">${r.code}</span><h1 class="d1" style="color:#fff;font-size:32px">${r.dx}</h1><div class="rw g10 sm" style="opacity:.85">${AV(r.doc === 'Dr Nazirjonov' ? 'DN' : 'YM','sm')}<span>${r.doc}, ${r.sp}</span></div></section>`;
  const todo = `<section class="st g10"><span class="lbl">Nima qilish kerak</span>${r.tx.map(t => `<div class="card rw g12" style="padding:14px 16px"><span class="tchk">${I('check','xs')}</span><span class="gr">${t}</span></div>`).join('')}</section>`;
  const fu = r.fu ? `<section class="card rw g16" style="padding:18px"><span class="dtile big"><b>19</b><span>NOY</span></span><div class="gr st g4"><b class="h3">Klinikada qayta koʻrik</b><span class="sm mu">Payshanba · 10:00</span><span class="xs mu2">Bir kun oldin eslatma keladi</span></div>${B('Batafsil','sec sm','go:clinic')}</section>` : '';
  const more = `<section class="card st g12"><span class="lbl">Shikoyat va anamnez</span><p class="sm">${r.compl}</p><p class="sm mu">${r.anam}</p>${r.ver ? `<div class="note warn">${I('pen','s')}<span>v${r.ver}: ${r.why}</span></div>` : ''}</section>`;
  if (c.lp) return `<div style="padding:40px 52px" class="cols"><div class="st g16">${hero}${todo}</div><div class="st g16">${fu}${more}</div></div>`;
  return `<div class="st g16" style="padding:6px 18px 30px;${c.tb ? 'max-width:640px;margin:0 auto' : ''}">${hero}${fu}${todo}${more}</div>`;
}
function REC_C(c, r){
  const docH = `<div class="docpaper doc"><header class="rw g12" style="padding-bottom:12px;border-bottom:2px solid var(--ink)"><svg style="width:40px;height:40px;color:var(--pri)"><use href="#i-seal"/></svg><div class="gr" style="font-family:var(--f)"><b style="letter-spacing:.16em;font-size:13px">DR NAZIRJONOV KLINIKASI</b><div class="sm mu">Onlayn konsultatsiya xulosasi</div></div>${r.ver ? `<span class="chip s-wait" style="font-family:var(--f)">v${r.ver} · tuzatilgan</span>` : ''}</header>
    <dl class="kv" style="--kvc:${c.lp ? 4 : 2};padding:14px 0;border-bottom:1px solid var(--line2);font-family:var(--f)"><div><dt>Reyestr №</dt><dd class="num">${r.no}</dd></div><div><dt>Sana</dt><dd class="num">${r.date}</dd></div><div><dt>Bemor</dt><dd>Karimov Anvar, 34</dd></div><div><dt>Shifokor</dt><dd>${r.doc}</dd></div></dl>
    ${[['Shikoyatlar', r.compl],['Anamnez', r.anam],['Tashxis', `<b class="code">${r.code}</b> ${r.dx}`],['Tavsiya', r.tx.join('; ') + '.']].concat(r.fu ? [['Qayta koʻrik', r.fu + ' · klinikada']] : []).map(([t, x]) => `<section style="padding-top:12px"><h4 class="lbl" style="color:var(--pri);font-family:var(--f)">${t}</h4><p style="margin-top:4px;font-size:15px;line-height:1.55">${x}</p></section>`).join('')}
    <footer class="rw g16" style="margin-top:16px;padding-top:12px;border-top:1px solid var(--line2);font-family:var(--f)"><span style="transform:rotate(-8deg)">${SEAL(78, 'DR NAZIRJONOV · IMZOLANGAN · 2026 ·', r.no.slice(5))}</span><div class="st g4"><b>Imzolandi</b><span class="num sm">${r.date} · ${r.time}</span><span class="xs mu2">Oʻzgarmaydi; tuzatish — yangi versiya.</span></div></footer></div>`;
  if (c.lp) return `<div class="cols" style="padding:24px;--side:300px">${docH}<section class="card st g10"><div class="cardh"><span class="h3">Versiyalar</span></div>${r.ver ? `<div class="rw g10 sm"><span class="chip s-wait">v2</span><span class="gr">${r.why}</span></div><div class="rw g10 sm mu"><span class="chip">v1</span><span class="gr">Asl imzolangan matn</span></div>` : `<div class="rw g10 sm"><span class="chip s-done">v1</span><span class="gr">Asl imzolangan matn</span></div>`}<p class="xs mu2">Eski versiyalar oʻchirilmaydi va arxivda qoladi.</p></section></div>`;
  return `<div class="pad">${docH}</div>`;
}

/* ================= CLINIC / NOTIF / DOCTORS / PROFILE ================= */
function P_clinic(c){
  const st = S.ps.clinic || 'wait';
  const head = `<div class="rw g16 top"><span class="dtile big"><b>19</b><span>NOY</span><em>10:00</em></span><div class="st g6 gr"><span>${CH(st, st === 'wait' ? 'Kutilmoqda' : st === 'in' ? 'Koʻrikda' : 'Kelmadi')}</span><h1 class="${c.v === 'A' ? 'd1' : 'h1'}" style="font-size:${c.v === 'A' ? '32px' : ''}">Klinikada qayta koʻrik</h1><p class="sm mu">Payshanba, 19-noyabr · Dr Nazirjonov</p></div></div>`;
  const rows = `<div class="hl"><dl><div><dt>Toʻlov</dt><dd>Ilovada toʻlov yoʻq</dd></div><div><dt>Eslatma</dt><dd>18-noyabr kuni keladi</dd></div><div><dt>Asos</dt><dd><button type="button" class="lnk sm" data-a="rec:r1">12.11 onlayn xulosasi</button></dd></div><div><dt>Klinika telefoni</dt><dd class="tn">${D.clinicPhone}</dd></div></dl></div>`;
  const cal = `<section class="${c.v === 'A' ? '' : 'card'} st g8"><div class="calh"><b>Noyabr 2026</b></div>${CAL(2026, 10, 19, {today:12, ev:[19]})}</section>`;
  const note = st === 'noshow' ? `<div class="note bad">${I('x','s')}<span>Siz koʻrikka kelmadingiz. Kerak boʻlsa, yangi onlayn konsultatsiya boshlang.</span></div>` : `<div class="note">${I('info','s')}<span>Kela olmasangiz, klinikaga oldindan qoʻngʻiroq qiling.</span></div>`;
  const body = c.lp ? `<div class="cols" style="padding:40px 48px;--side:380px;max-width:1100px;margin:0 auto"><div class="st g20">${head}${rows}${note}</div>${cal}</div>` : `<div class="st g20" style="padding:8px 20px 30px;${c.tb ? 'max-width:620px;margin:0 auto' : ''}">${head}${rows}${cal}${note}</div>`;
  return SHELL(c, body, {back:'home', title:'Qayta koʻrik', sub:'19.11.2026'});
}
function NOTIFS(c){
  if (c.role === 'admin') return [{ic:'alert', t:'Push yuborilmadi', s:'2 ta hodisa 8 urinishdan keyin toʻxtadi', tm:'08:12', u:true, go:'go:audit'},{ic:'key', t:'Parol kodi ishlatildi', s:'Bemor hisobi · 11.11 16:09', tm:'11.11', u:false, go:'go:audit'},{ic:'down', t:'Reyestr eksporti tayyor', s:'08.11–12.11 · tashxissiz', tm:'11.11', u:false, go:'go:registry'}];
  if (c.role === 'chief') return [{ic:'queue', t:'Yangi bemor navbatda', s:'Onlayn konsultatsiya', tm:'10:21', u:true, go:'go:work'},{ic:'chat', t:'Yangi xabar', s:'Karimov Anvar', tm:'10:01', u:true, go:'go:work'},{ic:'cal', t:'Klinikadagi koʻrik ertaga', s:'2 ta bemor · 19.11', tm:'18.11', u:false, go:'go:schedule'},{ic:'queue', t:'Yangi bemor navbatda', s:'Onlayn konsultatsiya', tm:'09:58', u:false, go:'go:work'}];
  if (c.role === 'spec') return [{ic:'refer', t:'Yangi bemor yoʻnaltirildi', s:'Bosh shifokordan', tm:'11:20', u:true, go:'go:work'},{ic:'chat', t:'Yangi xabar', s:'Hamidov Sherzod', tm:'10:05', u:true, go:'go:work'},{ic:'cal', t:'Klinikadagi koʻrik ertaga', s:'1 ta bemor · 20.11', tm:'19.11', u:false, go:'go:schedule'}];
  const a = [{ic:'chat', t:'Yangi xabar', s:'Onlayn konsultatsiya №2026-000124', tm:'10:04', u:true, go:'go:chat'},{ic:'check', t:'Shifokor suhbatni boshladi', s:'Onlayn konsultatsiya', tm:'09:41', u:true, go:'go:chat'},{ic:'card', t:'Toʻlov qabul qilindi', s:'120 000 soʻm · Payme', tm:'09:16', u:false, go:'go:detail'},{ic:'doc', t:'Shifokor xulosasi tayyor', s:'05.08.2026', tm:'05.08', u:false, go:'rec:r0'},{ic:'refer', t:'Sizga boshqa shifokor biriktirildi', s:'№2026-000098', tm:'05.08', u:false, go:'rec:r0'}];
  if (S.sc === 'clinic') a.unshift({ic:'cal', t:'Klinikadagi koʻrik ertaga', s:'19.11.2026 · 10:00', tm:'18.11', u:true, go:'go:clinic'});
  return a;
}
function P_notif(c){
  const list = NOTIFS(c), sb = stateBlock('notif');
  const rows = sb || list.map(n => `<button type="button" class="li nrow${n.u ? ' un' : ''}" data-a="${n.go}"><span class="lic">${I(n.ic)}</span><span class="gr st g4"><b>${n.t}</b><span class="sm mu">${n.s}</span></span><span class="st g6" style="align-items:flex-end"><span class="xs mu2 tn">${n.tm}</span>${n.u ? '<i class="udot"></i>' : ''}</span></button>`).join('');
  const off = c.role === 'patient' && S.ps.notif === 'off' ? `<div class="note warn">${I('bell','s')}<span class="gr">Bildirishnomalar oʻchirilgan. Shifokor javobini kechikib bilasiz.</span>${B('Yoqish','sec xs','go:push')}</div>` : '';
  const body = `<div class="st g16" style="${c.ph ? 'padding:4px 18px 24px' : 'padding:32px 40px;max-width:820px;margin:0 auto'}">${c.v === 'C' ? '' : `<h1 class="h1">Bildirishnomalar</h1>`}${off}<div class="${c.v === 'B' ? 'st g8' : c.v === 'C' ? 'card' : ''}" style="${c.v === 'C' ? 'padding:4px 16px' : ''}">${rows}</div><p class="xs mu2">Telefon ekranidagi bildirishnomada tibbiy maʼlumot koʻrsatilmaydi.</p></div>`;
  return SHELL(c, body, {back:c.ph ? (c.role === 'patient' ? 'home' : c.role === 'admin' ? 'report' : 'work') : '', title:'Bildirishnomalar'});
}
function P_doctors(c){
  const ds = D.docs.filter(d => d.on);
  const body = `<div class="st g16" style="${c.ph ? 'padding:4px 18px 24px' : 'padding:32px 40px;max-width:980px;margin:0 auto'}">${c.v === 'C' ? '' : `<h1 class="h1">Shifokorlar</h1>`}<div class="note">${I('info','s')}<span>Shifokorni siz tanlamaysiz: avval bosh shifokor koʻradi va kerak boʻlsa mutaxassisni suhbatga qoʻshadi.</span></div><div class="${c.lp ? 'cols2' : 'st g12'}">${ds.map(d => `<section class="${c.v === 'A' ? 'li' : 'card'} rw top g16" style="${c.v === 'A' ? '' : ''}">${AV(d.ini,'lg')}<div class="gr st g6"><div class="rw g8 wr"><b class="h3">${d.name}</b>${d.chief ? CH('done','Bosh shifokor') : ''}</div><span class="sm mu">${d.sp}</span><p class="sm">${d.bio}</p></div></section>`).join('')}</div></div>`;
  return SHELL(c, body, {back:'home', title:'Shifokorlar'});
}
/* Profile as an account page (DMED "Akkaunt"): a card with the person's chips, then settings rows; no ID numbers */
function P_profile(c){
  if (c.v === 'B') return PROFILE_B(c);
  const w = WHO[c.role], totp = !!S.totp;
  const isP = c.role === 'patient';
  const sec = (t, x) => `<section class="${c.v === 'A' ? '' : 'card'} st g12"><span class="lbl">${t}</span>${x}</section>`;
  const info = isP ? `<dl class="kv"><div><dt>Toʻliq ism</dt><dd>${D.me.name}</dd></div><div><dt>Telefon</dt><dd class="tn">${D.me.phone}</dd></div><div><dt>Tugʻilgan sana</dt><dd class="tn">${D.me.birth} · 34 yosh</dd></div><div><dt>Jins</dt><dd>Erkak</dd></div></dl>${B(I('pen','s') + ' Tahrirlash','sec sm','ov:modal:edit')}`
    : `<dl class="kv"><div><dt>Toʻliq ism</dt><dd>${w.name}</dd></div><div><dt>Lavozim</dt><dd>${w.sub}</dd></div><div><dt>Telefon</dt><dd class="tn">${c.role === 'admin' ? '+998 90 000 30 01' : '+998 90 000 10 01'}</dd></div></dl>`;
  const sec2 = `<div class="rw g12"><span class="gr st g4"><b>Ikki bosqichli himoya (TOTP)</b><span class="sm mu">${totp ? 'Yoqilgan · Authenticator ilovasi' : isP ? 'Ixtiyoriy. Kirishda 6 xonali kod soʻraladi.' : 'Xodimlar uchun tavsiya etiladi: siz tibbiy maʼlumot bilan ishlaysiz.'}</span></span>${SW(totp, totp ? 'totp:off' : 'ov:modal:totp')}</div>${!isP && !totp ? `<div class="note warn">${I('shield','s')}<span>Himoya oʻchiq. Hisobingizni TOTP bilan himoyalang.</span></div>` : ''}<div class="rw g12"><span class="gr st g4"><b>Parol</b><span class="sm mu">Parolni unutsangiz, klinika admini bir martalik kod beradi.</span></span></div>`;
  const notif = isP ? `<div class="rw g12"><span class="gr st g4"><b>Bildirishnomalar</b><span class="sm mu">Yangi xabar, xulosa va eslatma</span></span>${SW(true,'go:push')}</div><button type="button" class="li" data-a="go:push" style="padding:6px 0"><span class="gr sm">Bildirishnoma kechikadimi?</span>${I('chev','s')}</button>` : '';
  const docs = isP ? `<div class="rw g12 sm"><span class="gr">Shaxsiy maʼlumotlarni qayta ishlash roziligi</span><span class="mu tn">v1 · 02.11.2026</span></div>` : '';
  const out = `<div class="st g8">${B(I('out','s') + ' Chiqish','sec blk','ov:modal:logout')}${isP ? B('Hisobni yopish','gh blk','ov:modal:close', 'style="color:var(--bad)"') : ''}</div>`;
  const head = `<div class="rw g16">${AV(w.ini,'xl')}<div class="st g4"><b class="h2">${w.name}</b><span class="sm mu">${w.sub}</span></div></div>`;
  const body = c.lp ? `<div class="wrapc" style="--mw:1000px;padding:40px"><div class="st g24">${head}<div class="cols2" style="gap:20px">${sec('Shaxsiy maʼlumotlar', info)}${sec('Xavfsizlik', sec2)}${isP ? sec('Bildirishnomalar', notif) + sec('Hujjatlar', docs) : ''}</div>${out}</div></div>`
    : `<div class="st g16" style="padding:6px 18px 30px;${c.tb ? 'max-width:620px;margin:0 auto' : ''}">${head}${sec('Shaxsiy maʼlumotlar', info)}${sec('Xavfsizlik', sec2)}${isP ? sec('Bildirishnomalar', notif) + sec('Hujjatlar', docs) : ''}${out}</div>`;
  return SHELL(c, body, {title:'Profil'});
}

function PROFILE_B(c){
  const w = WHO[c.role], totp = !!S.totp, isP = c.role === 'patient';
  const l = LANGS.find(x => x[0] === LANG) || LANGS[0], on = S.ps.notif !== 'off', chev = I('chev','s');
  const txt = (t, s) => `<span class="gr st g4"><b>${t}</b>${s ? `<span class="sm mu">${s}</span>` : ''}</span>`;
  const row = (ic, t, s, right, a, x='') => `<button type="button" class="setrow${x ? ' ' + x : ''}" data-a="${a}"><span class="si">${I(ic,'s')}</span>${txt(t, s)}${right}</button>`;
  const line = (ic, t, s, right) => `<div class="setrow"><span class="si">${I(ic,'s')}</span>${txt(t, s)}${right}</div>`;
  const group = (t, rows) => `<section class="st g8"><span class="lbl">${t}</span><div class="setlist">${rows}</div></section>`;
  const phone = isP ? D.me.phone : c.role === 'admin' ? '+998 90 000 30 01' : c.role === 'spec' ? '+998 90 000 10 02' : '+998 90 000 10 01';
  const chips = isP ? `<span class="pchip">${I('user','xs')}Erkak</span><span class="pchip tn">${I('cal','xs')}${D.me.birth} · 34 yosh</span><span class="pchip tn">${I('phone','xs')}${phone}</span>`
    : `<span class="pchip">${I(c.role === 'admin' ? 'shield' : 'pulse','xs')}${c.role === 'admin' ? 'Admin' : c.role === 'spec' ? 'Mutaxassis' : 'Bosh shifokor'}</span><span class="pchip tn">${I('phone','xs')}${phone}</span>`;
  const card = `<section class="card acard st g16"><div class="rw g16">${AV(w.ini,'xl')}<div class="gr st g4"><b class="h2">${w.name}</b><span class="sm mu">${isP ? 'Bemor' : w.sub}</span></div></div><div class="rw g8 wr">${chips}</div>${isP ? `<div>${B(I('pen','s') + ' Tahrirlash','sec sm','ov:modal:edit')}</div>` : ''}</section>`;
  const settings = group('Sozlamalar', row('globe','Ilova tili','', `<span class="sv" translate="no">${l[1]}</span>${chev}`, 'ov:sheet:lang')
    + (isP ? line('bell','Bildirishnomalar', on ? 'Yangi xabar, xulosa va eslatma' : 'Oʻchirilgan: javobni kechikib bilasiz', SW(on, on ? 'notif:off' : 'notif:on')) + row('alert','Bildirishnoma kechikadimi?','Batareya cheklovini oʻchirish', chev, 'go:push') : ''));
  const security = group('Xavfsizlik', line('shield','Ikki bosqichli himoya (TOTP)', totp ? 'Yoqilgan · Authenticator ilovasi' : isP ? 'Ixtiyoriy. Kirishda 6 xonali kod soʻraladi.' : 'Xodimlar uchun tavsiya etiladi: siz tibbiy maʼlumot bilan ishlaysiz.', SW(totp, totp ? 'totp:off' : 'ov:modal:totp'))
    + line('key','Parol','Parolni unutsangiz, klinika admini bir martalik kod beradi.', '')) + (!isP && !totp ? `<div class="note warn">${I('shield','s')}<span>Himoya oʻchiq. Hisobingizni TOTP bilan himoyalang.</span></div>` : '');
  const help = isP ? group('Yordam', row('users','Shifokorlar','Bosh shifokor va mutaxassislar', chev, 'go:doctors') + row('phone','Klinika bilan aloqa', `<span class="tn">${D.clinicPhone}</span>`, I('copy','s'), 'copy:' + D.clinicPhone) + row('doc','Maʼlumotlarni qayta ishlash roziligi','v1 · 02.11.2026', chev, 'ov:modal:consent')) : '';
  const out = `<div class="setlist">${row('out','Chiqish','', '', 'ov:modal:logout', 'dgr')}${isP ? row('lock','Hisobni yopish','Tibbiy yozuvlar oʻchirilmaydi', '', 'ov:modal:close', 'dgr') : ''}</div>`;
  const body = c.lp
    ? `<div class="wrapc" style="--mw:1060px;padding:40px"><div class="st g20"><h1 class="h1">Profil</h1><div class="cols" style="--side:540px;align-items:start;gap:28px"><div class="st g20">${card}${help}</div><div class="st g20">${settings}${security}${out}</div></div></div></div>`
    : `<div class="st g20" style="padding:6px 18px 30px;${c.tb ? 'max-width:620px;margin:0 auto;padding-top:28px' : ''}"><h1 class="h1">Profil</h1>${card}${settings}${security}${help}${out}</div>`;
  return SHELL(c, body, {title:'Profil'});
}

/* ================= overlays (shared + patient) ================= */
function OVL(c, kind, title, body, foot, o={}){
  const k = c.ph ? 'sheet' : kind === 'drw' ? 'drw' : '';
  return `<div class="ovl ${k}" data-a="close"><div class="mdl" data-stop style="${o.w ? `--mdw:${o.w}px` : ''}">${title ? `<div class="mh"><b class="h2">${title}</b>${IB('x','close','Yopish')}</div>` : ''}<div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}</div></div>`;
}
function OV_P(c, id){
  if (id === 'cancel') return OVL(c,'modal','Konsultatsiyani bekor qilasizmi?', `<p class="mu">${S.sc === 'queue' ? 'Toʻlangan 120 000 soʻm qaytariladi. Qaytarishni klinika admini amalga oshiradi.' : 'Toʻlanmagan buyurtma yopiladi.'}</p>`, B('Yoʻq, qolsin','sec','close') + B('Bekor qilish','dg','do:cancel'));
  if (id === 'consent') return OVL(c,'modal','Rozilik matni', `<p class="sm mu">Yurist tasdiqlagan matn shu yerga qoʻyiladi (PDF: rozilik turi va versiyasi saqlanadi).</p><div class="note">${I('doc','s')}<span>Versiya 1 · Shaxsga doir maʼlumotlarni, jumladan sogʻliq maʼlumotini tibbiy xizmat koʻrsatish uchun qayta ishlash.</span></div>`, B('Tushunarli','pri','close'));
  if (id === 'attach') return OVL(c,'modal','Fayl yuborish', `${[['img','Rasm yoki skrinshot','JPEG, PNG, WEBP'],['file','PDF hujjat','Tahlil, MRT xulosasi'],['mic','Audio fayl','AAC, M4A, Ogg']].map(([ic, t, s]) => `<button type="button" class="li" data-a="ov:sheet:filepv">${`<span class="lic">${I(ic)}</span>`}<span class="gr st g4"><b>${t}</b><span class="sm mu">${s}</span></span>${I('chev','s')}</button>`).join('')}<p class="xs mu2">Bitta fayl 25 MB gacha.</p>`, '');
  if (id === 'filepv') return OVL(c,'modal','Yuborishdan oldin tekshiring', `<div class="fprev"><span class="fpimg">${I('img','xl')}</span><div class="st g4"><b>qon_tahlili.jpg</b><span class="sm mu tn">2,4 MB · rasm</span></div></div><div class="note warn">${I('alert','s')}<span>Yuborilgan faylni oʻchirib boʻlmaydi: u tibbiy hujjatning bir qismi boʻladi.</span></div>`, B('Bekor qilish','sec','close') + B('Yuborish','pri','send:file'));
  if (id === 'totp') return OVL(c,'modal','Ikki bosqichli himoya', `<p class="sm mu">Authenticator ilovasida QR kodni skanerlang, keyin 6 xonali kodni kiriting.</p><div class="rw g16 wr"><span class="qr">${QR()}</span><div class="st g6"><span class="lbl">Yoki kalitni kiriting</span><b class="num">JBSW Y3DP EHPK 3PXP</b><span class="xs mu2">Namuna kalit</span></div></div><div class="otp"><span>1</span><span>8</span><span>4</span><span>0</span><span>7</span><span class="f"></span></div>`, B('Bekor qilish','sec','close') + B('Yoqish','pri','totp:on'));
  if (id === 'logout') return OVL(c,'modal','Chiqasizmi?', `<p class="mu">Bu telefonga bildirishnoma kelmaydi. Qayta kirish uchun telefon va parol kerak boʻladi.</p>`, B('Qolish','sec','close') + B('Chiqish','pri','logout'));
  if (id === 'close') return OVL(c,'modal','Hisobni yopish', `<p class="mu">Maʼlumotlaringiz va tibbiy yozuvlaringiz oʻchirilmaydi, lekin ilovaga kira olmaysiz. Qayta ochish uchun klinikaga murojaat qilasiz.</p><label class="rw g10 sm">${CB(!!S.closeOk,'closeok')}Tushundim, hisobimni yopaman</label>`, B('Bekor qilish','sec','close') + B('Hisobni yopish','dg','logout', S.closeOk ? '' : 'disabled'));
  if (id === 'edit') return OVL(c,'modal','Maʼlumotlarni tahrirlash', `<div class="cols2" style="gap:12px">${F({id:'ed-l', label:'Familiya', val:'Karimov'})}${F({id:'ed-n', label:'Ism', val:'Anvar'})}</div>${F({id:'ed-m', label:'Otasining ismi (ixtiyoriy)', val:'', ph:'Masalan: Rustamovich'})}${F({id:'ed-b', label:'Tugʻilgan sana', val:D.me.birth})}<div class="note">${I('info','s')}<span>Reyestrdagi eski yozuvlar oʻzgarmaydi: ularda toʻlov kunidagi maʼlumot qoladi.</span></div>`, B('Bekor qilish','sec','close') + B('Saqlash','pri','toastc:Saqlandi'));
  if (id === 'lang') return OVL(c,'modal','Ilova tili', `${LANGOPTS('setlang')}<p class="xs mu2">Interfeys darhol tanlangan tilga oʻtadi.</p>`, '');
  if (id === 'cinfo'){ const d = DOCHEAD(); return OVL(c,'modal','Konsultatsiya', `<div class="rw g12">${AV(d.ini,'lg')}<div><b class="h3">${d.name}</b><div class="sm mu">${d.sp}</div></div></div><dl class="kv"><div><dt>Raqam</dt><dd class="num">2026-000124</dd></div><div><dt>Holat</dt><dd>${CH(SC2ST() || 'chat')}</dd></div><div><dt>Toʻlov</dt><dd class="tn">120 000 soʻm</dd></div><div><dt>Fayllar</dt><dd>1 ta</dd></div></dl>${B('Tafsilotlar','sec blk','go:detail')}`, ''); }
  return '';
}
function QR(){ let h = ''; for (let i = 0; i < 121; i++){ const x = i % 11, y = (i / 11) | 0; const corner = (x < 3 && y < 3) || (x > 7 && y < 3) || (x < 3 && y > 7); const on = corner ? !(x % 10 === 1 && y % 10 === 1) && !((x === 1 && y === 1) || (x === 9 && y === 1) || (x === 1 && y === 9)) : ((x * 7 + y * 13 + x * y) % 3 === 0); h += `<i class="${on ? 'on' : ''}"></i>`; } return h; }
