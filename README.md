# Dr Nazirjonov — onlayn konsultatsiya platformasi

Bitta veb-ilova, uchta alohida qism. Har birining oʻz kirish sahifasi va menyusi bor:

| Qism | Manzil | Nima qiladi |
| --- | --- | --- |
| Bemor | `/login`, `/` | Roʻyxatdan oʻtish, shifokorlar, yangi konsultatsiya va toʻlov (karta oʻtkazmasi va chek), suhbat (matn, ovoz, rasm, kamera, PDF), xulosalar, klinikadagi qayta koʻrik, video darslar (`/videos`, pullik boʻlim 1 oyga), profil |
| Shifokor | `/staff/login`, `/doctor` | Navbat (bosh shifokor) yoki yoʻnaltirilganlar (mutaxassis), toʻlov cheklari (bosh shifokor, `/doctor/payments`), suhbat, xulosa yozish va imzolash, yoʻnaltirish, klinika jadvali, reyestr |
| Admin | `/admin/login`, `/admin` | Hisobot (daromad, konsultatsiyalar), shifokorlar (qoʻshish, tahrirlash, oʻchirish, bosh shifokor), bemorlar (raqam, yopish), toʻlovlar (klinika kartasi, cheklar, video cheklarini tasdiqlash, pulni qaytarish; Payme/Click), xizmatlar (narx, IKPU, qadoq kodi), parolni tiklash kodi, video darslar (`/admin/videos`: boʻlim, video, fayl yuklash) |

Admin panelida tibbiy maʼlumot (shikoyat, tashxis, xabarlar) koʻrinmaydi.

## Ishga tushirish

```bash
npm install
npm run dev      # http://localhost:5650
npm run build    # tsc + vite build → dist/
```

## Ikki rejim: mock va real

`.env.local` faylidagi `VITE_API_MODE` tanlaydi (namuna: `.env.example`):

- **`mock`** — brauzer ichidagi soxta backend (`src/api/mock/server.ts`, maʼlumot localStorage’da). Hammasi toʻliq ishlaydi, toʻlov ham. Koʻrsatish (demo) uchun.
- **`real`** — Python backend (`VITE_API_URL`, standart `https://api.drnazirjonov.memortech.uz`), `/api/v1`. Klient: `src/api/http/` (axios, access token 15 daqiqa, refresh token aylanishi, 8 soniyalik soʻrov WebSocket oʻrniga).

Sahifalar faqat `api` ni chaqiradi va qaysi rejim javob berayotganini bilmaydi.

### Mock’dagi sinov hisoblari

Kirish sahifalarida «Sinov…» tugmalari ularni toʻldiradi (faqat mock rejimida):

- Bemor: `TEST_LOGIN`; parolni tiklash kodi ham shu yerda.
- Bosh shifokor va kardiolog: `TEST_STAFF`.
- Admin: `TEST_ADMIN`.

Namuna maʼlumot: 6 shifokor, 12 bemor, oxirgi 4 haftadagi konsultatsiyalar, toʻlovlar va bitta qaytarilgan toʻlov. Shifokor profilidagi «Namunani tiklash» hammasini boshlangʻich holatga qaytaradi.

### Demo uchun

1. Brauzerda uchta tab oching: `/login`, `/staff/login`, `/admin/login`. Har bir tab oʻz sessiyasini saqlaydi.
2. Bemor buyurtma beradi, kartaga oʻtkazib chek yuboradi → bosh shifokor «Cheklar»da tasdiqlaydi → bemor navbatda paydo boʻladi → qabul qiladi, yozishadi, xulosani imzolaydi → bemor xulosani oladi → admin hisobotida daromad oshadi.
3. Kamera va mikrofon `localhost` da ishlaydi; boshqa manzilda HTTPS kerak.

## Android va iOS ilova (Capacitor)

Xuddi shu React kod telefon ilovasiga oʻraladi. Ilovada bemor va shifokor bor: ochilganda bemor kirishi, shifokor esa oʻng yuqoridagi ⋯ menyudan «Shifokormisiz? Xodimlar kirishi» ni tanlaydi. Admin faqat web-saytda.

```bash
npm run build:app   # mobil build (.env.mobile) + android/ ga koʻchirish
npm run apk         # debug APK: android/app/build/outputs/apk/debug/app-debug.apk
```

- Kerak: Android SDK va **JDK 21**. Java 25 bilan Gradle 8.14 ishlamaydi. Bu kompyuterda JDK 21: `C:\Users\Intel\.jdks\jdk-21.0.13+9`. PowerShell'da: `$env:JAVA_HOME="$env:USERPROFILE\.jdks\jdk-21.0.13+9"; npm run apk`.
- Ikonka va ochilish ekrani: logotip fayllari `assets/app-icon/` da (1024 px asosiy, Android uchun 48–192 px, Play Market uchun 512 px). Ularni almashtirib, `python scripts/make_app_icons.py` ni ishga tushiring.
- Ilova **real serverga** ulangan (`https://api.drnazirjonov.memortech.uz`, `.env.mobile`). Web-saytdagi hisoblar ilovada ham ishlaydi. Serversiz demo APK kerak boʻlsa, `.env.mobile` da `VITE_API_MODE=mock` qiling.
- Server onlayn (Payme/Click) rejimida boʻlsa, toʻlov IKPU kiritilmaguncha ishlamaydi va Payme/Click'dan ilovaga qaytish hali yoʻq. Karta va chek rejimida bu kerak emas. Kirish tokeni hozircha ilovaning oddiy xotirasida (Keystore'ga oʻtkazish kerak).
- iOS uchun Mac (yoki bulutli build) kerak.

## Toʻlov: karta va chek

Server `PAYMENT_MODE=manual` da bemor klinika kartasiga istalgan toʻlov ilovasida pul oʻtkazadi va chekni (skrinshot yoki PDF, 10 MB gacha) yuboradi. Payme/Click tugmalari koʻrinmaydi. Qoʻllanma: backend repo'dagi `docs/MANUAL-PAYMENT-FRONTEND.md` (v1.0).

- **Rejim:** `GET /payment-info/` — 200 yoki 409 `payment_card_not_configured` → karta va chek; 409 `manual_payment_disabled` → eski Payme/Click oqimi (u ham ishlaydi). `src/stores/pay.ts`.
- **Bemor:** buyurtma → `/consultations/:id/pay` (karta, summa, nusxa olish, chek, holati). Chek tekshirilguncha buyurtma yopilmaydi; rad etilsa sabab koʻrinadi va 24 soat ichida yangi chek yuboriladi. Tasdiqgacha suhbatda admin belgilagan sondagi xabar yozish mumkin, keyin kiritish yopiladi.
- **Bosh shifokor:** `/doctor/payments` — kutilayotgan cheklar (eng eskisi birinchi, «takroriy» belgisi), chek rasmi, bemor xabarlari, tasdiqlash yoki sabab bilan rad etish.
- **Video:** pullik boʻlim chek admin tomonidan tasdiqlangach 1 oyga ochiladi (`/videos/:sid/pay`); muddat tugasa pleyer toʻxtaydi va toʻlov ekraniga yoʻl koʻrsatadi. «Obunalarim» roʻyxati yashirilgan boʻlimga ham olib boradi.
- **Admin:** «Toʻlovlar» → «Cheklar»: klinika kartasi va tasdiqgacha xabar limiti, barcha cheklar (holat va tur boʻyicha), video chekini tasdiqlash yoki rad etish, pulni qaytarish («Pul qaytarildi» / «Pul kelmagan»). Panelda cheklar boʻyicha tushum va kutayotgan ishlar.
- **Chek fayli** Authorization bilan olinadi va faqat xotirada turadi (object URL), diskka yozilmaydi. Istisno: ilovada PDF chek telefon PDF-koʻrgichida ochilganda vaqtincha ilova keshiga yoziladi.
- **Mock:** odatda karta va chek rejimi; localStorage `drn-mock-pay-mode=online` — Payme/Click rejimi.

## Video darslar

- **Bemor** (sayt va ilova): Asosiy sahifadagi «Video darslar» → boʻlim → dars → pleyer. Karta va chek rejimida pullik boʻlim oylik obuna bilan ochiladi (yuqoridagi «Toʻlov» boʻlimi), bepul boʻlim hammaga ochiq; Payme/Click rejimida har bir bemor koʻradi. Shifokorlarga video boʻlimi koʻrsatilmaydi.
- **Pleyer** (`src/ui/VideoPlayer.tsx`, `src/lib/player.ts`): `POST /videos/{id}/playback/` → `master_url` → hls.js (stream soʻrovlarida Authorization yoʻq). 401/403 kelsa playback qayta chaqiriladi va oʻsha soniyadan davom etadi; `409 too_many_streams` — «Boshqa qurilmada tomosha qilinmoqda». Sifat avtomatik, menyu `renditions` dan; tezlik 0,5x–2x; watermark yarim shaffof, har 20–40 soniyada joyi oʻzgaradi. Ilovada toʻliq ekran: tizim panellari yashiriladi, ekran landshaftga buriladi; telefon yonboshlansa oʻzi toʻliq ekranga oʻtadi.
- **Admin** (`src/pages/adminVideos.tsx`): boʻlim (rasm, narx, tartib, yashirish), video (nom, tavsif, thumbnail, nashr, boshqa boʻlimga koʻchirish, oʻchirish). Thumbnail: «Kadr tanlash» — pleyer va vaqt chizigʻi bilan videoning istalgan kadri, «Thumbnail sifatida saqlash»; tanlanmasa, 3-soniyadagi kadr (3 soniyadan qisqa videoda oʻrtasi) avtomatik qoʻyiladi, admin tanlagani almashtirilmaydi. Fayl tus bilan yuklanadi (`src/lib/videoUpload.ts`): 20 MB boʻlaklar, har soʻrovda yangi token, internet uzilsa qolgan joyidan davom etadi, 5 GB gacha. Holat har 4 soniyada `GET /admin/videos/{id}/` bilan yangilanadi; tayyor videoni «Koʻrish» bilan tekshirish mumkin.
- **Mock**: kichik shifrlangan HLS namunasi `public/mock-hls/` da (`python scripts/make_mock_hls.py <ffmpeg>`), mock uni video uzunligigacha takrorlaydi; token, ikki qurilma qoidasi va tus ham serverdagidek.

## Telegram Mini App

- Ikki bot — ikki Mini App, bitta saytning oʻzi:
  - bemorlar: @drnazirjonovbot → `https://dr-nazirjonov.vercel.app/tg/patient`;
  - shifokorlar: @drnazirjonov_bot → `https://dr-nazirjonov.vercel.app/tg/doctor`.
  - Admin Mini App orqali kirmaydi.
- **Kirish tartibi:**
  - Birinchi marta telefon va parol soʻraladi, Telegram hisobga ulanadi.
  - Keyin ilova Telegramda parolsiz ochiladi.
  - Shifokordan parol 30 kunda bir marta qayta soʻraladi.
  - Ulangach, bot yozishi uchun ruxsat soʻraladi.
- **Profil → Telegram:**
  - ulanish holati;
  - Telegramdan xabarnoma (yoqish/oʻchirish);
  - bot uchun ruxsat;
  - «Telegramni uzish».
- **Admin:** bemor yoki shifokor qatorida «Telegramni uzish». Foydalanuvchi barcha qurilmalardan chiqariladi.
- **Kod:** `src/lib/telegram.ts` (kirish, CloudStorage, ruxsat), `src/pages/telegram.tsx` (sahifalar).
- **Lokal sinov:** mock rejimda `http://localhost:5650/tg/patient?tgshim` (shifokor: `/tg/doctor?tgshim=42`). Telegram oʻrnini `src/lib/tgShim.ts` bosadi, u faqat dev rejimda bor. Haqiqiy kirishni faqat saytni joylagandan keyin Telegramning oʻzida tekshirish mumkin.

## Real serverda hali yoʻq yoki kutilayotgan narsalar

- **Toʻlov (Payme/Click rejimi):** xizmatga IKPU kodi va qadoq kodi qoʻyilmaguncha server `fiscal_data_missing` qaytaradi. Admin → Xizmatlar sahifasida kiritiladi. Karta va chek rejimida bu kerak emas.
- Server qaytarmaydigan maydonlar (neytral qiymat bilan toʻldiriladi): konsultatsiyadagi reyestr raqami, shifokorlar oʻqigan belgisi, xabar yuboruvchi ismi, ovoz davomiyligi.
- WebSocket, FCM push (`PUT /me/devices/`), reyestrni Excel’ga eksport (`/registry/export/`), admin panelida audit jurnali va admin hisoblari.

## Stack

React 19, TypeScript (strict), Vite, Tailwind CSS 4, Zustand, React Router. Shriftlar: Commissioner va Source Code Pro (oʻzbek ʻ va ʼ belgilari bor). Yorugʻ va qorongʻi rejim (`src/lib/theme.ts`).

## Tuzilma

| Papka | Nima |
| --- | --- |
| `src/styles/tokens.css` | Rang, radius, soya, shrift tokenlari; `.viewport.dark` — qorongʻi rejim |
| `src/styles/ui.css` | Komponent uslublari, faqat tokenlar bilan |
| `src/ui/` | Button, Field, Chip, Overlay (modal / pastki varaq), Toast, ikonlar |
| `src/layout/Shell.tsx` | Rolga qarab menyu: telefonda pastki menyu, planshet va noutbukda chap rail |
| `src/pages/` | Bemor ekranlari; `doctor/` — shifokor paneli; `admin.tsx` — admin paneli. Karta va chek: `pay.tsx` (bemor), `videoPay.tsx`, `doctor/payments.tsx`, `adminPay.tsx` |
| `src/api/types.ts` | Ilova ichidagi maʼlumot shakllari |
| `src/api/mock/server.ts` | Soxta backend |
| `src/api/http/` | Real backend klienti; `schema.ts` openapi.json’dan yaratilgan (karta va chek qismi undan keyin chiqdi: `manual.ts`) |
| `src/stores/` | Sessiya va rollar (`app.ts`), shifokor navbati (`doctor.ts`), toʻlov rejimi va cheklar holati (`pay.ts`) |

Ekran turi `useDevice()` dan keladi: `ph` < 768 ≤ `tb` < 1024 ≤ `lp`.
