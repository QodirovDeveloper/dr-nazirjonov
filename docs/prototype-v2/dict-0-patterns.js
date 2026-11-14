'use strict';
/* ===== language-neutral text: names, codes, brands (kept as is; the checker skips them) ===== */
['Dr Nazirjonov','Rahimova Dilnoza','Toshmatov Bekzod','Yusupova Malika','Saidov Rustam','Qosimov Ulugʻbek','Karimov Anvar','Yusupova Madina','Ergashev Jasur',
 'Toʻxtayeva Gulnora','Sobirov Otabek','Mirzayeva Lola','Rasulov Akmal','Abdullayeva Nigora','Hamidov Sherzod','Ismoilova Zuhra','Normatov Sardor','Qodirova Feruza',
 'Aliyev Sanjar','Qosimova Dilfuza','Rahimova D.','Saidov R.','Toshmatov B.','Yusupova M.','Abdullayeva','Ergashev','Mirzayeva','Normatov','Rasulov','Sobirov','Karimov','Anvar',
 'Payme','Click','Excel','PDF','JPG','IP','UI kit','Design System','JBSW Y3DP EHPK 3PXP','JPEG, PNG, WEBP','AAC, M4A, Ogg','B · Modern & Creative ·','Push','Hover','Mini',
 'MRT_xulosa.pdf','qon_tahlili.jpg','EKG_natija.pdf','Oʻzbekcha','Русский','English',
 ...'home chat doc user users bell mic clip send play file img search filter down refer pen phone lock shield alert info grid queue hosp tag log key cal clock check checks copy out trash eye menu more path pulse refresh card wifi x plus back chev'.split(' ')
].forEach(s => KEEP.add(s));
const KEEPX = [/^[A-Z]\d\d(\.\d)?$/, /^[A-ZʻQ]{2}$/, /^v\d$/, /^\d+ px$/, /^--[\w-]+ #[0-9A-F]{6}$/, /^IP [\d.]+$/, /^\+998[\d ]+$/];

/* ===== patterns: numbers, dates, names inside a phrase (checked after the exact table) ===== */
const P = (re, fn) => TRX.push([re, fn]);
const SEX = {erkak:['муж.','male'], ayol:['жен.','female']};
const sexL = s => L2(...SEX[s]);
const yrs = n => L2(`${n} ${plRu(+n, 'год', 'года', 'лет')}`, `${n} y.o.`);
const MONRE = MON_UZ.join('|'), WDRE = WD_UZ.join('|');
const dayMon = (d, m) => L2(`${+d} ${MON_RU_G[monIdx(m)]}`, `${+d} ${MON_EN[monIdx(m)]}`);
const wdL = (w, capital) => { const i = wdIdx(w); const r = L2(WD_RU[i], WD_EN[i]); return capital ? cap1(r) : r; };

P(/^(\d+) ta$/, m => m[1]);
P(/^(\d+) yosh$/, m => yrs(m[1]));
P(/^(\d+) yosh · (erkak|ayol)( ·)?$/, m => `${yrs(m[1])} · ${sexL(m[2])}${m[3] || ''}`);
P(/^(\d+) · (erkak|ayol)$/, m => `${m[1]} · ${sexL(m[2])}`);
P(/^(\+998[\d ]+) · (\d+) yosh · (erkak|ayol)$/, m => `${m[1]} · ${yrs(m[2])} · ${sexL(m[3])}`);
P(/^(.+) · (\d+) yosh$/, m => `${m[1]} · ${yrs(m[2])}`);
P(/^Bir martalik kod · (.+)$/, m => L2('Одноразовый код · ', 'One-time code · ') + m[1]);
P(/^(.+) tizimga kira olmaydi, barcha sessiyalari bekor qilinadi\. Arxivdagi yozuvlari oʻchirilmaydi\.$/, m => L2(`${m[1]} не сможет войти в систему, все сеансы будут завершены. Записи в архиве не удаляются.`, `${m[1]} won't be able to sign in, and all sessions will end. Archived records stay.`));
P(/^(.+) kira olmaydi, sessiyalari bekor qilinadi\. Tibbiy yozuvlari va reyestr saqlanadi\. Keyin qayta ochish mumkin\.$/, m => L2(`${m[1]} не сможет войти, сеансы будут завершены. Медицинские записи и реестр сохраняются. Позже аккаунт можно открыть снова.`, `${m[1]} won't be able to sign in, and sessions will end. Medical records and the registry stay. The account can be reopened later.`));
P(/^(\d+) \/ 2000 belgi$/, m => L2(`${m[1]} / 2000 символов`, `${m[1]} / 2000 characters`));
P(/^Hozirgi narx: ([\d ]+) soʻm\. 0 boʻlsa, toʻlov soʻralmaydi\.$/, m => L2(`Текущая цена: ${money(m[1])}. Если 0, оплата не запрашивается.`, `Current price: ${money(m[1])}. If 0, no payment is asked.`));
P(/^([\d ]+) soʻm$/, m => money(m[1]));
P(/^([\d,]+) (MB|KB)$/, m => L2(`${m[1]} ${m[2] === 'MB' ? 'МБ' : 'КБ'}`, `${m[1].replace(',', '.')} ${m[2]}`));
P(/^(.+): (\d+) ta$/, m => `${part(m[1])}: ${m[2]}`);
P(/^(Bekor|Faol|Muddati oʻtgan|Yakunlangan): (\d+)$/, m => `${part(m[1])}: ${m[2]}`);
P(/^(\d+) ta yozuv$/, m => L2(`${m[1]} ${plRu(+m[1], 'запись', 'записи', 'записей')}`, `${m[1]} ${+m[1] === 1 ? 'record' : 'records'}`));
P(/^(\d+) ta toʻlov$/, m => L2(`${m[1]} ${plRu(+m[1], 'платёж', 'платежа', 'платежей')}`, `${m[1]} ${+m[1] === 1 ? 'payment' : 'payments'}`));
P(/^(\d+) ta yangi$/, m => L2(`${m[1]} ${plRu(+m[1], 'новое', 'новых', 'новых')}`, `${m[1]} new`));
P(/^(\d+) ta yangi xabar$/, m => L2(`${m[1]} ${plRu(+m[1], 'новое сообщение', 'новых сообщения', 'новых сообщений')}`, `${m[1]} new ${+m[1] === 1 ? 'message' : 'messages'}`));
P(/^(\d+) ta bemor · (\d\d\.\d\d)$/, m => L2(`${m[1]} ${plRu(+m[1], 'пациент', 'пациента', 'пациентов')} · ${m[2]}`, `${m[1]} ${+m[1] === 1 ? 'patient' : 'patients'} · ${m[2]}`));
P(/^(\d+) daq oʻqimadi · (\+998[\d ]+)$/, m => L2(`не прочитал ${m[1]} мин · ${m[2]}`, `unread for ${m[1]} min · ${m[2]}`));
P(/^(\d+) daq$/, m => L2(`${m[1]} мин`, `${m[1]} min`));
P(/^(\d+) daq navbatda$/, m => L2(`${m[1]} мин в очереди`, `${m[1]} min in queue`));
P(/^Bemor (\d+) daqiqadan beri oʻqimadi ·$/, m => L2(`Пациент не читает уже ${m[1]} мин ·`, `The patient hasn't read it for ${m[1]} min ·`));
P(/^(\d+:\d+) daqiqa amal qiladi$/, m => L2(`действует ещё ${m[1]}`, `valid for ${m[1]} more`));
P(/^(\d+:\d+) qoldi$/, m => L2(`осталось ${m[1]}`, `${m[1]} left`));
P(/^(\d\d:\d\d) (yuborilmadi|yuborilmoqda)$/, m => `${m[1]} ${part(m[2])}`);
P(/^(onlayn|klinika) (\d+)$/, m => `${L2(m[1] === 'onlayn' ? 'онлайн' : 'клиника', m[1] === 'onlayn' ? 'online' : 'clinic')} ${m[2]}`);
P(/^QQS (\d+)%$/, m => L2(`НДС ${m[1]}%`, `VAT ${m[1]}%`));
P(/^Versiya (\d+)$/, m => L2(`Версия ${m[1]}`, `Version ${m[1]}`));
P(/^Sarlavha (\d)$/, m => L2(`Заголовок ${m[1]}`, `Heading ${m[1]}`));
P(/^v(\d): (.+)$/, m => `v${m[1]}: ${tr(m[2])}`);
P(/^(\d)\/5 · (.+)$/, m => `${m[1]}/5 · ${tr(m[2])}`);
P(/^Fayl: (.+)$/, m => L2('Файл: ', 'File: ') + m[1]);
P(/^Shifokor: (.+)$/, m => L2('Врач: ', 'Doctor: ') + part(m[1]));
P(/^Xizmat: (.+)$/, m => L2('Услуга: ', 'Service: ') + part(m[1]));
P(/^(kons\.|fayl|yozuv|bemor) (\S+)$/, m => ({'kons.':L2('конс.', 'cons.'), fayl:L2('файл', 'file'), yozuv:L2('запись', 'record'), bemor:L2('пациент', 'patient')})[m[1]] + ' ' + m[2]);
P(/^Xulosa · (.+)$/, m => L2('Заключение · ', 'Report · ') + m[1]);
P(/^Onlayn konsultatsiya №(.+)$/, m => L2(`Онлайн-консультация №${m[1]}`, `Online consultation No. ${m[1]}`));
P(/^Bemor raqamini nusxalash · (.+)$/, m => L2('Скопировать номер пациента · ', "Copy the patient's number · ") + m[1]);
P(/^(.+) · (\d\d\.\d\d) · (\d\d:\d\d)\. Konsultatsiya bekor qilinadi, sabab:$/, m => L2(`${m[1]} · ${m[2]} · ${m[3]}. Консультация будет отменена, причина:`, `${m[1]} · ${m[2]} · ${m[3]}. The consultation will be cancelled. Reason:`));
P(/^(\d\d\.\d\d\.\d{4} \d\d:\d\d)\. Siz bosh shifokor navbatidasiz\.$/, m => L2(`${m[1]}. Вы в очереди к главному врачу.`, `${m[1]}. You're in the chief physician's queue.`));
P(/^(\d\d\.\d\d) (onlayn|klinika) xulosasi$/, m => m[2] === 'onlayn' ? L2(`онлайн-заключение от ${m[1]}`, `online report of ${m[1]}`) : L2(`заключение клиники от ${m[1]}`, `clinic report of ${m[1]}`));
P(/^(\d\d\.\d\d) onlayn$/, m => L2(`онлайн ${m[1]}`, `online ${m[1]}`));
P(/^Qayta koʻrik · (.+)$/, m => L2('Повторный осмотр · ', 'Follow-up · ') + tr(m[1]));
/* dates */
P(new RegExp(`^(\\d\\d\\.\\d\\d\\.\\d{4}) · (${WDRE})$`, 'i'), m => `${m[1]} · ${wdL(m[2], LANG === 'en')}`);
P(new RegExp(`^(\\d+)–(\\d+)-(${MONRE})$`, 'i'), m => L2(`${m[1]}–${m[2]} ${MON_RU_G[monIdx(m[3])]}`, `${m[1]}–${m[2]} ${MON_EN[monIdx(m[3])]}`));
P(new RegExp(`^(\\d+)-(${MONRE}), (${WDRE})$`, 'i'), m => L2(`${dayMon(m[1], m[2])}, ${wdL(m[3])}`, `${wdL(m[3], true)}, ${dayMon(m[1], m[2])}`));
P(new RegExp(`^(${WDRE}), (\\d+)-(${MONRE})$`, 'i'), m => `${wdL(m[1], true)}, ${dayMon(m[2], m[3])}`);
P(new RegExp(`^(\\d+)-(${MONRE}) kuni keladi$`, 'i'), m => L2(`придёт ${dayMon(m[1], m[2])}`, `arrives on ${dayMon(m[1], m[2])}`));
P(new RegExp(`^Bugun, (\\d+)-(${MONRE})$`, 'i'), m => L2(`Сегодня, ${dayMon(m[1], m[2])}`, `Today, ${dayMon(m[1], m[2])}`));
P(new RegExp(`^(\\d+)-(${MONRE})$`, 'i'), m => dayMon(m[1], m[2]));
P(new RegExp(`^(${MONRE}) (\\d{4})$`, 'i'), m => `${L2(MON_RU[monIdx(m[1])], MON_EN[monIdx(m[1])])} ${m[2]}`);
P(/^IMZOLANGAN · (.+)$/, m => L2('ПОДПИСАНО · ', 'SIGNED · ') + m[1]);
/* last: phrases joined by " · " are translated piece by piece */
P(/^(.+) ·$/, m => { const t = tr(m[1]); return t === m[1] ? null : t + ' ·'; });
P(/^· (.+)$/, m => { const t = tr(m[1]); return t === m[1] ? null : '· ' + t; });
P(/ · /, m => { const parts = m.input.split(' · '), out = parts.map(x => tr(x)); return out.some((x, i) => x !== parts[i]) ? out.join(' · ') : null; });
