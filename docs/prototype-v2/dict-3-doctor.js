'use strict';
/* ===== doctor panel: workplace, report form, refer, sign, schedule, registry ===== */
T([
/* workplace table, cards and the side panel */
['Konsultatsiyalar','Консультации','Consultations'],['Yoʻnaltirilgan bemorlar','Направленные пациенты','Referred patients'],['Bemor va shikoyat','Пациент и жалоба','Patient and complaint'],
['Diqqat talab qiladi','Требуют внимания','Needs attention'],['Bugun klinikada','Сегодня в клинике','In the clinic today'],['bajarildi','выполнено','done'],['hozir','сейчас','now'],['diqqat','внимание','attention'],
['Qabul qilish','Принять','Accept'],['Javob kutilmoqda','Ждёт ответа','Awaiting reply'],['Bemor oʻqimadi','Пациент не прочитал','The patient hasn’t read it'],['Kardiologda','У кардиолога','With the cardiologist'],
['Yangi yoʻnaltirildi','Новое направление','Newly referred'],['Keldi','Пришёл','Arrived'],['Yoʻnaltirish','Направить','Refer'],['Imzolash','Подписать','Sign'],['Xulosa yozish','Написать заключение','Write the report'],
['Amallar','Действия','Actions'],['Raqamni nusxalash','Скопировать номер','Copy the number'],['yangi','новое','new'],['Siz suhbatni boshladingiz','Вы начали чат','You started the chat'],
['Yoʻnaltirildi → kardiolog','Направлен → кардиолог','Referred → cardiologist'],['Siz: Natijani kechqurun yozib yuboring','Вы: Напишите результат вечером','You: Send me the result this evening'],
['Siz: Bosimni ertalab va kechqurun oʻlchang','Вы: Измеряйте давление утром и вечером','You: Measure your blood pressure morning and evening'],['Bugun ancha yaxshi, rahmat.','Сегодня намного лучше, спасибо.','Much better today, thank you.'],
['Qabul qilsangiz, bemorga “Shifokor suhbatni boshladi” bildirishnomasi boradi. Bemor navbatda yuborgan fayllar suhbatda koʻrinadi.','Когда вы примете пациента, ему придёт уведомление «Врач начал чат». Файлы, отправленные в очереди, будут видны в чате.','When you accept, the patient gets the notification “The doctor started the chat”. Files sent while in the queue appear in the chat.'],
['Navbatda bemor yoʻq. Yangi bemor toʻlov qilganda shu yerda paydo boʻladi va sizga bildirishnoma keladi.','В очереди нет пациентов. Новый пациент появится здесь после оплаты, и вам придёт уведомление.','No patients in the queue. A new patient appears here after paying, and you get a notification.'],
['navbatda yuborilgan','отправлен в очереди','sent while in the queue'],
/* report form and history */
['Kasallik tarixi, oʻlchovlar','История болезни, измерения','History, measurements'],['Kod','Код','Code'],['Tashxis kodi','Код диагноза','Diagnosis code'],['Tashxis matni','Текст диагноза','Diagnosis text'],
['Kod hozircha qoʻlda yoziladi; ICD-10 lugʻati keyingi bosqichda.','Код пока вводится вручную; справочник МКБ-10 появится на следующем этапе.','For now the code is typed by hand; the ICD-10 list comes in the next stage.'],
['Davolash va tavsiyalar','Лечение и рекомендации','Treatment and advice'],['Qoralama saqlandi ·','Черновик сохранён ·','Draft saved ·'],['bemor qoralamani koʻrmaydi','пациент не видит черновик','the patient can’t see the draft'],
['Avvalgi xulosa yoʻq','Предыдущих заключений нет','No previous reports'],['Bemorning imzolangan xulosalari shu yerda chiqadi.','Здесь появятся подписанные заключения пациента.','The patient’s signed reports appear here.'],
['Oʻqish audit jurnaliga yoziladi.','Просмотр записывается в журнал аудита.','Viewing is recorded in the audit log.'],['Bu oʻqish audit jurnaliga yoziladi.','Этот просмотр записывается в журнал аудита.','This view is recorded in the audit log.'],
['Avvalgi xulosalar','Предыдущие заключения','Previous reports'],['Qoralama','Черновик','Draft'],
['Tuzatish sababi','Причина исправления','Reason for the correction'],['Tuzatish kiritish','Внести исправление','Add a correction'],['Tuzatish (yangi versiya)','Исправление (новая версия)','Correction (new version)'],
['Imzolangan matn oʻzgarmaydi. Tuzatish v3 sifatida qoʻshiladi, eski versiyalar arxivda qoladi.','Подписанный текст не меняется. Исправление добавится как v3, старые версии останутся в архиве.','The signed text stays as is. The correction is added as v3; older versions stay in the archive.'],
['Masalan: tavsiyadagi xato','Например: ошибка в рекомендациях','e.g. a mistake in the advice'],['Sababni yozing: u versiya bilan saqlanadi.','Укажите причину: она сохраняется вместе с версией.','Write the reason: it’s saved with the version.'],
['Tavsiya (yangi matn)','Рекомендации (новый текст)','Recommendations (new text)'],['v3 sifatida saqlash','Сохранить как v3','Save as v3'],
/* refer */
['Mutaxassisga yoʻnaltirish','Направить к специалисту','Refer to a specialist'],
['Mutaxassis shu suhbatga qoʻshiladi va avvalgi yozishmani koʻradi. Bemor uchun suhbat uzilmaydi.','Специалист присоединится к этому чату и увидит переписку. Для пациента чат не прерывается.','The specialist joins this chat and sees the earlier messages. The chat continues for the patient.'],
['Izoh (mutaxassis uchun)','Комментарий (для специалиста)','Note (for the specialist)'],['Taxikardiya shikoyati, nevrologik belgilar yoʻq.','Жалобы на тахикардию, неврологических признаков нет.','Complains of a fast heartbeat; no neurological signs.'],
/* sign with a clinic visit */
['Xulosani imzolash','Подписать заключение','Sign the report'],['Onlayn davolandi','Вылечен онлайн','Treated online'],['Tavsiya chatda, konsultatsiya yopiladi','Рекомендации в чате, консультация закрывается','Advice in the chat; the consultation closes'],
['Sana qoʻyasiz, bemorga eslatma boradi','Вы назначаете дату, пациенту придёт напоминание','You set a date; the patient gets a reminder'],['Oldingi oy','Предыдущий месяц','Previous month'],['Keyingi oy','Следующий месяц','Next month'],
['Tanlandi:','Выбрано:','Selected:'],['nuqta — shu kuni boshqa koʻriklar bor, chizilgan vaqt band.','точка — в этот день есть другие осмотры, зачёркнутое время занято.','a dot means other visits that day; crossed-out times are taken.'],
['Imzolangandan keyin matnni oʻzgartirib boʻlmaydi. Tuzatish — sabab bilan yangi versiya.','После подписи текст изменить нельзя. Исправление — новая версия с причиной.','After signing, the text can’t be changed. A correction is a new version with a reason.'],
['Xulosa imzolandi','Заключение подписано','Report signed'],['bemorga “Shifokor xulosasi tayyor” bildirishnomasi bordi.','пациенту отправлено уведомление «Заключение врача готово».','the patient got the notification “The doctor’s report is ready”.'],
['Klinika konsultatsiyasi ochildi:','Открыт визит в клинику:','Clinic visit created:'],['. Bemorga bir kun oldin eslatma boradi.','. Пациенту придёт напоминание за день.','. The patient gets a reminder a day before.'],
/* no-show, visit, actions, export */
['Bemor kelmadimi?','Пациент не пришёл?','Didn’t the patient come?'],['kelmadi','не пришёл','no-show'],['Kelmadi deb belgilash','Отметить неявку','Mark as no-show'],['Ortga','Назад','Back'],
['Suhbat boshlangan — bekor qilib boʻlmaydi','Чат начат — отменить нельзя','The chat has started and can’t be cancelled'],['Excelga eksport','Экспорт в Excel','Export to Excel'],['Davr','Период','Period'],
['Yozuvlar','Записи','Records'],['Ustunlar','Столбцы','Columns'],['hammasi, tashxis bilan','все, с диагнозом','all, with diagnosis'],['№, sana, bemor, yosh, jins, xizmat, shifokor','№, дата, пациент, возраст, пол, услуга, врач','No., date, patient, age, sex, service, doctor'],
['Eksport audit jurnaliga yoziladi: kim, qachon, IP.','Экспорт записывается в журнал аудита: кто, когда, IP.','The export is recorded in the audit log: who, when, IP.'],['Admin eksportida tashxis ustuni boʻlmaydi.','В экспорте админа нет столбца диагноза.','The admin export has no diagnosis column.'],
['Yuklab olish','Скачать','Download'],
/* schedule */
['Oldingi hafta','Предыдущая неделя','Previous week'],['Bu hafta','Эта неделя','This week'],['Keyingi hafta','Следующая неделя','Next week'],['Tanlangan koʻrik','Выбранный осмотр','Selected visit'],['Bemor keldi','Пациент пришёл','Patient arrived'],
/* registry */
['Faqat sizning bemorlaringiz','Только ваши пациенты','Only your patients'],['Tashxis koʻrsatilmaydi','Диагноз не показывается','Diagnosis hidden'],['Bemor ismi','Имя пациента','Patient name'],['Tashxis yoki kod','Диагноз или код','Diagnosis or code'],
['Tozalash','Сбросить','Clear'],['Qoʻllash','Применить','Apply'],['Filtrlarni tozalash','Сбросить фильтры','Clear filters'],
['Tanlangan filtrlar boʻyicha yozuv topilmadi. Sana oraligʻini kengaytirib koʻring.','По выбранным фильтрам записей нет. Попробуйте расширить период.','No records match these filters. Try a wider date range.'],
['Essensial gipertenziya','Эссенциальная гипертензия','Essential hypertension'],['Qandli diabet, 2-tip','Сахарный диабет 2 типа','Type 2 diabetes'],['Gastrit','Гастрит','Gastritis'],['Servikalgiya','Цервикалгия','Cervicalgia'],

/* sample content: complaints and messages */
['Bosh aylanishi, quloq shangʻillashi, bir haftadan beri','Головокружение и шум в ушах уже неделю','Dizziness and ringing in the ears for a week'],
['Bosh aylanishi, quloq shangʻillashi, bir haftadan beri.','Головокружение и шум в ушах уже неделю.','Dizziness and ringing in the ears for a week.'],
['Uyqusizlik, ikki oydan beri','Бессонница два месяца','Insomnia for two months'],['Uyqusizlik, ikki oydan beri.','Бессонница два месяца.','Insomnia for two months.'],
['Qoʻl barmoqlari uvishishi, ertalab kuchli','Онемение пальцев рук, сильнее утром','Numb fingers, worse in the morning'],['Qoʻl barmoqlari uvishishi, ertalab kuchli.','Онемение пальцев рук, сильнее утром.','Numb fingers, worse in the morning.'],
['Uch haftadan beri ertalabki bosh ogʻrigʻi, ensa sohasida','Три недели утренняя головная боль в области затылка','Morning headaches at the back of the head for three weeks'],
['Bel ogʻrigʻi, oyoqqa tarqaladi','Боль в пояснице, отдаёт в ногу','Lower back pain spreading to the leg'],['Bel ogʻrigʻi, oyoqqa tarqaladi.','Боль в пояснице, отдаёт в ногу.','Lower back pain spreading to the leg.'],
['Bosh ogʻrigʻi, koʻngil aynishi','Головная боль, тошнота','Headache and nausea'],['Bosh ogʻrigʻi, koʻngil aynishi.','Головная боль, тошнота.','Headache and nausea.'],
['Qoʻl-oyoq uvishishi, chanqash','Онемение рук и ног, жажда','Numb hands and feet, thirst'],['Qoʻl-oyoq uvishishi, chanqash.','Онемение рук и ног, жажда.','Numb hands and feet, thirst.'],
['Yurak urishi tezlashishi, bosh aylanishi','Учащённое сердцебиение, головокружение','Fast heartbeat and dizziness'],['Yurak urishi tezlashishi, bosh aylanishi.','Учащённое сердцебиение, головокружение.','Fast heartbeat and dizziness.'],
['Koʻkrakda bosim, hansirash','Давление в груди, одышка','Chest pressure and shortness of breath'],['Koʻkrakda bosim, hansirash.','Давление в груди, одышка.','Chest pressure and shortness of breath.'],
['Qon bosimi oshishi','Повышенное давление','High blood pressure'],['Qon bosimi oshishi.','Повышенное давление.','High blood pressure.'],
['Assalomu alaykum! Batafsilroq yozing yoki ovozli xabar yuboring.','Здравствуйте! Опишите подробнее или отправьте голосовое сообщение.','Hello! Please tell me more, in writing or as a voice message.'],
['Assalomu alaykum. Ikki haftadan beri boshim aylanadi, yuragim tez-tez uradi.','Здравствуйте. Две недели кружится голова и часто бьётся сердце.','Hello. For two weeks I’ve felt dizzy and my heart has been racing.'],
['Nigora opa, sizni kardiologimizga yoʻnaltiryapman. U shu suhbatda davom ettiradi.','Нигора-опа, направляю вас к нашему кардиологу. Она продолжит в этом чате.','Nigora, I’m referring you to our cardiologist. She will continue in this chat.'],
['Assalomu alaykum, Nigora opa. Bosimingiz va yurak urishingizni oʻlchab yuboring, iltimos.','Здравствуйте, Нигора-опа. Измерьте, пожалуйста, давление и пульс и отправьте.','Hello, Nigora. Please measure your blood pressure and heart rate and send them.'],
]);
