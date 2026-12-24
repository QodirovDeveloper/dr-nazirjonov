<div align="center">

# Dr Nazirjonov — Online Medical Consultations

**A telemedicine platform for a neurology clinic: patients consult doctors by chat, doctors write signed diagnoses, the clinic runs everything from an admin panel.**

One React codebase → web app · Android app · Telegram Mini App

![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-119EFF?logo=capacitor&logoColor=white)
![Telegram](https://img.shields.io/badge/Telegram_Mini_App-26A5E4?logo=telegram&logoColor=white)

<img src="docs/screenshots/patient-home.png" alt="Patient home screen" width="100%">

</div>

---

## Overview

Patients describe their complaint, pay, and talk to the clinic's chief doctor from their phone, without coming to the clinic. The chief doctor can bring in a specialist (cardiologist, endocrinologist…) to the same chat, write a diagnosis with an ICD-10 code, sign it, and book a follow-up visit at the clinic.

The app has **three separate roles**, each with its own sign-in, navigation and permissions:

| Role | What they do |
| --- | --- |
| 🧑 **Patient** | Sign up, pick a doctor, send a complaint, pay, chat (text, voice, photos, camera, PDF), read signed diagnoses, watch paid video lessons |
| 🩺 **Doctor** | Work the patient queue, chat, refer to a specialist, write and sign diagnoses, manage the clinic schedule and registry, approve payment receipts |
| 🛠️ **Admin** | Revenue and consultation reports, manage doctors, patients, services and prices, payments and refunds, upload video courses |

> **Privacy by design:** the admin panel never sees medical data — no complaints, diagnoses or chat messages.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/doctor-queue-chat.png" alt="Doctor queue and chat"><br><sub><b>Doctor</b> — patient queue with live status, chat side by side</sub></td>
    <td width="50%"><img src="docs/screenshots/patient-diagnosis.png" alt="Signed diagnosis"><br><sub><b>Patient</b> — signed diagnosis with ICD-10 code and care plan</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/admin-dashboard.png" alt="Admin dashboard"><br><sub><b>Admin</b> — revenue and consultation report, no medical data</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-home.png" alt="Mobile home" width="30%">
  &nbsp;
  <img src="docs/screenshots/mobile-diagnoses.png" alt="Mobile diagnoses" width="30%">
  &nbsp;
  <img src="docs/screenshots/mobile-videos.png" alt="Mobile video lessons" width="30%">
</p>
<p align="center"><sub>Phone layout — bottom navigation, same code as the web and Android app</sub></p>

## Features

**Consultation flow**
- Complaint → payment → chief doctor → optional specialist → signed diagnosis → clinic follow-up, shown to the patient as a progress timeline
- Signed diagnoses are immutable; a correction creates a new version (`v2 · corrected`)
- ICD-10 code search for doctors

**Chat**
- Text, voice messages, photos, camera capture, PDF files with in-app viewer
- Upload progress, automatic retry when the connection drops, edit or delete within 1 minute

**Payments**
- Card transfer + receipt upload, reviewed by the chief doctor; a limited number of messages is allowed before approval
- Payme / Click online mode with fiscal data (IKPU) support
- Refunds tracked in the admin panel

**Video lessons**
- Paid monthly subscriptions per course
- Encrypted HLS streaming (hls.js), adaptive quality, 0.5×–2× speed, moving watermark, one active device per account
- Admin uploads up to 5 GB with resumable **tus** uploads and picks a thumbnail from any frame

**Platforms**
- **Web** — responsive: bottom nav on phones, side rail on tablets and laptops; light and dark theme
- **Android** — Capacitor wrapper with screenshot protection (native `FLAG_SECURE` plugin), local notifications, file opener
- **Telegram Mini App** — two bots (patients and doctors), sign in once and the account is linked to Telegram

## Architecture

```
src/
├── api/
│   ├── index.ts        ← the only thing pages import
│   ├── mock/           ← in-browser fake backend (localStorage)
│   └── http/           ← real REST client: axios, token refresh, polling
├── pages/              ← patient screens, doctor/, admin
├── stores/             ← Zustand: session & roles, doctor queue, payments
├── ui/                 ← design-system components (Button, Field, Overlay, VideoPlayer…)
├── layout/Shell.tsx    ← role-based navigation, adapts to screen size
└── styles/tokens.css   ← colors, radii, shadows, fonts; dark mode
```

**Mock / real switch.** Pages call one `api` object and never know who answers. With `VITE_API_MODE=mock` a complete fake backend runs inside the browser — payments, roles, video tokens and the two-device rule included — so the whole product can be demoed with no server. With `real` the same calls go to the production Python (FastAPI) backend.

**Auth.** Short-lived access token (15 min) with refresh-token rotation; role is carried in the token.

## Tech stack

| Area | Tools |
| --- | --- |
| UI | React 19, TypeScript (strict), Tailwind CSS 4, Motion |
| State & routing | Zustand, React Router |
| Media | hls.js, tus-js-client, pdf.js |
| Mobile | Capacitor 8 (Android), custom Java plugin |
| Build & deploy | Vite, Vercel |
| Fonts | Commissioner, Source Code Pro — chosen because they render Uzbek `ʻ` / `ʼ` correctly |

## Run locally

```bash
npm install
cp .env.example .env.local   # VITE_API_MODE=mock — works without a server
npm run dev                  # http://localhost:5650
```

In mock mode the sign-in pages have **"Sinov…" (test)** buttons that fill in demo accounts. Open three tabs — `/login`, `/staff/login`, `/admin/login` — to play patient, doctor and admin at the same time.

```bash
npm run build      # type-check + production build → dist/
npm run apk        # Android debug APK (needs Android SDK and JDK 21)
```

## My role

Frontend developer: UI/UX design, the design system, all three panels, the mock backend, integration with the clinic's REST API, the Android build and the Telegram Mini App. The backend was built by our team, MemorTech.

---

<sub>The interface is in Uzbek, for the clinic's patients. Detailed developer notes in Uzbek: <a href="docs/README.uz.md">docs/README.uz.md</a>. All names and data in the screenshots are demo data.</sub>
