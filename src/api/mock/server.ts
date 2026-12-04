/* In-browser stand-in for the FastAPI backend: the same endpoints and shapes as the PDF (section 7).
   The data lives in localStorage, so the patient app and the doctor panel can run in two tabs of one
   browser and see each other's changes; each tab keeps its own login (sessionStorage), like two devices.
   When no doctor is signed in, the chief accepts a paid consultation by himself after ~15 s, so the
   patient side can be tried alone. Replace with the real client when the backend is ready. */
import type {
  AdminDoctor, AdminDoctorInput, AdminMe, AdminPatient, AdminPayment, AdminService, AdminServicePatch, ApiError, AppNotification, CasePatient, Consultation, ConsultationStatus, Doctor, DoctorCase, DoctorMe, DoctorQueue,
  FileMeta, MedicalRecord, Message, Outcome, Patient, Payment, PaymentProvider, RecordDraft, RecordVersion,
  RegisterInput, RegistryEntry, RegistryFilter, ReportSummary, ResetCode, Service, ServerEvent, Session, TelegramAccount, TelegramStatus,
  AdminVideo, AdminVideoSection, Playback, VideoInput, VideoItem, VideoPatch, VideoSection, VideoSectionDetail, VideoSectionInput, VideoStatus,
  AdminManualPayment, ConsultationPayState, ManualFilter, ManualPayment, ManualStatus, ManualSummary, ManualTarget, PaymentInfo, PaymentReview, PaymentSettings,
  PaymentSettingsInput, PayMode, TargetTotals, VideoAccess, VideoSubscription,
} from '../types'
import { AMEND_WINDOW_MS, RECEIPT_MAX, RECEIPT_TYPES, VIDEO_MAX_BYTES } from '../types'
import { loginStore } from '../../lib/platform'
import { MOCK_RENDITIONS, mockMasterUrl, mockSeconds, mockStreamLoader, mockTusStack, type StreamLoaderClass, type StreamVerdict, type TusCall, type TusReply } from './stream'
import type { HttpStack } from 'tus-js-client'

const LS_DB = 'drn-mock-db-v3'
const SS_TOKEN = 'drn-session'
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
export const TEST_LOGIN = { phone: '+998900004567', password: 'parol1234', resetCode: '39174205' }
export const TEST_ADMIN = { phone: '+998900000001', password: 'admin1234' }
export const TEST_STAFF = { chief: { phone: '+998900001001', password: 'parol1234' }, specialist: { phone: '+998900001002', password: 'parol1234' } }

const DOCTOR_SEED: (Omit<Doctor, 'image'> & { phone: string })[] = [
  { id: 'dn', full_name: 'Dr Nazirjonov', specialty: 'nevropatolog', is_chief: true, is_active: true, phone: '+998900001001', bio: 'Bosh shifokor. Har bir yangi murojaatni birinchi boʻlib koʻradi, kerak boʻlsa mutaxassisga yoʻnaltiradi.' },
  { id: 'rd', full_name: 'Rahimova Dilnoza', specialty: 'kardiolog', is_chief: false, is_active: true, phone: '+998900001002', bio: 'Yurak urishi, qon bosimi va yurak-qon tomir muammolari.' },
  { id: 'tb', full_name: 'Toshmatov Bekzod', specialty: 'endokrinolog', is_chief: false, is_active: true, phone: '+998900001003', bio: 'Qandli diabet va qalqonsimon bez kasalliklari.' },
  { id: 'ym', full_name: 'Yusupova Malika', specialty: 'terapevt', is_chief: false, is_active: true, phone: '+998900001004', bio: 'Shamollash, gripp va umumiy kasalliklar.' },
  { id: 'sr', full_name: 'Saidov Rustam', specialty: 'gastroenterolog', is_chief: false, is_active: true, phone: '+998900001005', bio: 'Oshqozon va ichak kasalliklari.' },
  { id: 'qu', full_name: 'Qosimov Ulugʻbek', specialty: 'terapevt', is_chief: false, is_active: false, phone: '+998900001006', bio: '2025-yilda ishdan ketgan. Arxivdagi yozuvlari saqlanadi.' },
]
const SERVICE_SEED: Service[] = [
  { id: 'svc-online', code: 'online', kind: 'online', name: 'Onlayn konsultatsiya', price_tiyin: 12_000_000, is_active: true },
  { id: 'svc-clinic', code: 'clinic', kind: 'clinic', name: 'Klinikada qayta koʻrik', price_tiyin: 0, is_active: true },
]
interface ServiceRow extends Service { ikpu_code: string | null; package_code: string | null; vat_percent: number; created_at: string; updated_at: string }
interface AdminRow extends AdminMe { password: string }
/** Clinic slots the sign dialog offers (09:00–17:00 with a lunch break). */
export const VISIT_TIMES = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30']

interface PatientRow extends Omit<Patient, 'age'> { password: string }
interface DoctorRow extends Omit<Doctor, 'image'> { phone: string; password: string; totp_enabled: boolean; /** data: URL of the uploaded photo (mock only) */ image?: string | null }
interface ConsultationRow {
  id: string; patient_id: string; kind: 'online' | 'clinic'; parent_id: string | null; service_id: string
  status: ConsultationStatus; outcome: Outcome | null; cancel_reason: Consultation['cancel_reason']
  complaint: string; price_tiyin: number; doctor_id: string | null; doctor_ids: string[]
  scheduled_at: string | null; created_at: string; paid_at: string | null; completed_at: string | null
  reg_number: string | null; last_seq: number; patient_read_seq: number; doctor_reads: Record<string, number>
  record_id: string | null; accept_due: number | null; refer_note: string | null; draft: RecordDraft | null
}
interface PaymentRow extends Payment { provider_active: boolean; complete_due: number | null; created_at?: string; cancelled_at?: string | null }
interface NotificationRow extends AppNotification { account: string }
/* video lessons: sections, videos (with the mock's transcode clock), watch sessions and tus uploads */
type VideoSectionRow = Omit<AdminVideoSection, 'video_count'>
interface VideoRow extends AdminVideo {
  /** when the upload finished or reprocess was asked: queued for a moment, then "transcoding" */
  queued_at?: number | null
  processing_at?: number | null
  /** the uploaded file's length, read on the device (mock only) */
  probed_seconds?: number | null
}
/** One device watching: the stream token, its end, and the last request seen (the two-device rule counts recent ones). */
interface StreamRow { account: string; device: string; video_id: string; token: string; expires_at: number; seen_at: number }
interface UploadRow { id: string; video_id: string; length: number; offset: number; created_at: number; probed_seconds: number | null }
/** A Telegram user tied to a clinic account (one per account and bot); doctors confirm with the password every 30 days. */
interface TgLinkRow { account_type: TelegramAccount; account_id: string; tg_user_id: number; notify: boolean; can_write: boolean; confirmed_at: number }
/** A receipt (manual payment): the file is kept as a data: URL (photos shrunk to fit localStorage); hash marks the same file sent twice. */
interface ManualRow extends ManualPayment { patient_id: string; receipt: string; hash: string; reviewed_by_type: string | null; reviewed_by: string | null; updated_at: string }
/** A patient's paid month of a video section; warned: the "3 days left" notice went out. */
interface SubRow { patient_id: string; section_id: string; active_until: string; warned?: boolean }
interface DB {
  v: 3
  services: ServiceRow[]
  admins: AdminRow[]
  patients: PatientRow[]
  doctors: DoctorRow[]
  consultations: ConsultationRow[]
  messages: Message[]
  payments: PaymentRow[]
  records: MedicalRecord[]
  notifications: NotificationRow[]
  reg_counter: number
  next_msg_id: number
  failed_logins: { phone: string; at: number }[]
  read_due: { consultation_id: string; seq: number; at: number }[]
  doctor_seen_at: number
  video_sections: VideoSectionRow[]
  videos: VideoRow[]
  streams: StreamRow[]
  uploads: UploadRow[]
  tg_links: TgLinkRow[]
  payment_settings: PaymentSettings
  manual_payments: ManualRow[]
  video_subs: SubRow[]
}

const iso = (t: number) => new Date(t).toISOString()
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))
const pub = (d: DoctorRow | (Omit<Doctor, 'image'> & { image?: string | null; phone?: string })): Doctor => ({ id: d.id, full_name: d.full_name, bio: d.bio, specialty: d.specialty, is_chief: d.is_chief, is_active: d.is_active, image: d.image ?? null })

/* ---------- seed: one patient's story plus the doctors' working day ---------- */
function seed(): DB {
  const now = Date.now()
  const year = new Date(now).getFullYear()
  const at = (dayOffset: number, hh: number, mm: number) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(hh, mm, 0, 0); return d.getTime() }
  const db: DB = {
    v: 3,
    services: SERVICE_SEED.map(s => ({ ...s, ikpu_code: s.kind === 'online' ? '10801001002000000' : null, package_code: s.kind === 'online' ? '1501455' : null, vat_percent: 0, created_at: iso(now - 90 * DAY), updated_at: iso(now - 90 * DAY) })),
    admins: [{ id: 'adm-1', full_name: 'Klinika admini', phone: TEST_ADMIN.phone, password: TEST_ADMIN.password }],
    patients: [], doctors: DOCTOR_SEED.map(d => ({ ...d, password: 'parol1234', totp_enabled: false })), consultations: [], messages: [], payments: [],
    records: [], notifications: [], reg_counter: 131, next_msg_id: 1, failed_logins: [], read_due: [], doctor_seen_at: 0, tg_links: [],
    payment_settings: DEMO_CARD(now), manual_payments: [], video_subs: [],
    ...seedVideos(now),
  }
  /* sign-up dates spread over the last ~3 months, so the admin's "new patients" figure is not empty */
  const P = (id: string, full_name: string, phone: string, birth_date: string, gender: 'male' | 'female') =>
    db.patients.push({ id, full_name, phone, birth_date, gender, totp_enabled: false, is_active: true, consent_version: 1, consent_accepted_at: iso(now - (104 - db.patients.length * 8) * DAY), password: id === 'p-karimov' ? TEST_LOGIN.password : 'parol-' + id })
  P('p-karimov', 'Karimov Anvar', TEST_LOGIN.phone, '1992-03-14', 'male')
  P('p-yusupova', 'Yusupova Madina', '+998930003120', '1974-05-02', 'female')
  P('p-ergashev', 'Ergashev Jasur', '+998910002077', '1999-01-20', 'male')
  P('p-toxtayeva', 'Toʻxtayeva Gulnora', '+998950001145', '1981-07-09', 'female')
  P('p-sobirov', 'Sobirov Otabek', '+998900007703', '1963-02-11', 'male')
  P('p-mirzayeva', 'Mirzayeva Lola', '+998970004418', '1988-04-30', 'female')
  P('p-rasulov', 'Rasulov Akmal', '+998990003105', '1965-09-17', 'male')
  P('p-abdullayeva', 'Abdullayeva Nigora', '+998930001234', '1985-06-21', 'female')
  P('p-hamidov', 'Hamidov Sherzod', '+998900005612', '1970-03-03', 'male')
  P('p-ismoilova', 'Ismoilova Zuhra', '+998930001840', '1977-08-12', 'female')
  P('p-qodirova', 'Qodirova Feruza', '+998940002233', '1968-01-25', 'female')
  P('p-normatov', 'Normatov Sardor', '+998880001590', '1997-10-05', 'male')

  const C = (o: Partial<ConsultationRow> & { id: string; patient_id: string; complaint: string; created: number; paid?: number | null; reg?: number | null; provider?: PaymentProvider }): ConsultationRow => {
    const c: ConsultationRow = {
      kind: 'online', parent_id: null, service_id: o.kind === 'clinic' ? 'svc-clinic' : 'svc-online', status: 'paid', outcome: null, cancel_reason: null,
      price_tiyin: o.kind === 'clinic' ? 0 : 12_000_000, doctor_id: null, doctor_ids: [], scheduled_at: null, completed_at: null,
      last_seq: 0, patient_read_seq: 0, doctor_reads: {}, record_id: null, accept_due: null, refer_note: null, draft: null,
      ...o, created_at: iso(o.created), paid_at: o.paid ? iso(o.paid) : null, reg_number: o.reg ? `${year}-${String(o.reg).padStart(6, '0')}` : null,
    }
    db.consultations.push(c)
    if (c.paid_at && c.price_tiyin > 0) db.payments.push({ id: 'pay-' + c.id, order_no: 'O-' + c.id, consultation_id: c.id, provider: o.provider ?? 'payme', amount_tiyin: c.price_tiyin, status: 'paid', paid_at: c.paid_at, checkout_url: '', provider_active: false, complete_due: null, created_at: iso(o.created) })
    return c
  }
  const M = (c: ConsultationRow, t: number, who: 'patient' | 'doctor', sender: string, kind: Message['kind'], body: string | null, file: FileMeta | null = null) => {
    c.last_seq += 1
    const name = who === 'patient' ? db.patients.find(p => p.id === sender)!.full_name : db.doctors.find(d => d.id === sender)!.full_name
    db.messages.push({ id: db.next_msg_id++, consultation_id: c.id, seq: c.last_seq, sender_type: who, sender_id: sender, sender_name: name, kind, body, file, client_msg_id: uid(), created_at: iso(t), edited_at: null, deleted_at: null })
  }
  const R = (c: ConsultationRow, by: string, t: number, code: string, text: string, treatment: string, anamnesis: string, followUp: number | null) => {
    const author = pub(db.doctors.find(d => d.id === by)!)
    const r: MedicalRecord = { id: 'r-' + c.id, consultation_id: c.id, reg_number: c.reg_number ?? '', signed_at: iso(t), current_version: 1,
      versions: [{ version: 1, complaints: c.complaint, anamnesis, diagnosis_code: code, diagnosis_text: text, treatment, follow_up_at: followUp ? iso(followUp) : null, author, reason: null, created_at: iso(t) }] }
    db.records.push(r)
    Object.assign(c, { status: 'completed', completed_at: iso(t), outcome: followUp ? 'clinic_follow_up' : 'treated_online', record_id: r.id, doctor_id: by })
    if (!c.doctor_ids.includes(by)) c.doctor_ids.push(by)
    M(c, t, 'doctor', by, 'record', null)
    c.patient_read_seq = c.last_seq; c.doctor_reads[by] = c.last_seq
    return r
  }
  const V = (parent: ConsultationRow, by: string, when: number, reg: number, status: ConsultationStatus = 'paid', cancel: Consultation['cancel_reason'] = null) =>
    C({ id: 'v-' + parent.id, patient_id: parent.patient_id, kind: 'clinic', parent_id: parent.id, complaint: parent.complaint, created: Date.parse(parent.completed_at!), paid: Date.parse(parent.completed_at!), reg,
      doctor_id: by, doctor_ids: [by], scheduled_at: iso(when), status, cancel_reason: cancel })

  /* Karimov Anvar — the patient app's own account */
  const c1 = C({ id: 'c1', patient_id: 'p-karimov', status: 'in_progress', doctor_id: 'dn', doctor_ids: ['dn'], created: now - 75 * MIN, paid: now - 69 * MIN, reg: 124,
    complaint: 'Uch haftadan beri ertalab boshim ogʻriyapti, ensa tomonda. Baʼzan koʻz oldim qorongʻilashadi.' })
  M(c1, now - 65 * MIN, 'patient', 'p-karimov', 'file', null, { id: 'f-mrt', name: 'MRT_xulosa.pdf', mime: 'application/pdf', size: 1_258_291 })
  M(c1, now - 42 * MIN, 'doctor', 'dn', 'text', 'Vaalaykum assalom, Anvar aka. MRT xulosangizni koʻrdim. Ogʻriq kunning qaysi vaqtida kuchayadi?')
  M(c1, now - 40 * MIN, 'patient', 'p-karimov', 'text', 'Asosan ertalab, ensa tomonda. Baʼzan koʻz oldim qorongʻilashadi.')
  M(c1, now - 38 * MIN, 'patient', 'p-karimov', 'voice', null, { id: 'f-v1', name: 'ovoz.m4a', mime: 'audio/mp4', size: 168_000, duration_s: 42 })
  M(c1, now - 33 * MIN, 'doctor', 'dn', 'text', 'Bosimingizni oʻlchab, natijani yozib yuboring.')
  M(c1, now - 24 * MIN, 'patient', 'p-karimov', 'text', 'Rahmat, doktor. Bosimim 125/80.')
  c1.patient_read_seq = 1; c1.doctor_reads = { dn: 5 }
  c1.draft = { complaints: c1.complaint, anamnesis: 'Kuniga 9–10 soat kompyuterda ishlaydi, uyqu 5–6 soat. MRT xulosasida oʻzgarish yoʻq. AQB 125/80.', diagnosis_code: 'G44.2', diagnosis_text: 'Tarang tipidagi bosh ogʻrigʻi',
    treatment: 'Uyqu 7–8 soat, har kuni bir xil vaqtda yotish\nHar soatda 5 daqiqa boʻyin mashqi\nBir hafta ogʻriq kundaligini yuritish', saved_at: iso(now - 20 * MIN) }
  const c0 = C({ id: 'c0', patient_id: 'p-karimov', doctor_ids: ['dn'], created: Date.parse('2026-08-05T09:02:00Z'), paid: Date.parse('2026-08-05T09:05:00Z'), reg: 98, price_tiyin: 10_000_000,
    complaint: 'Tana harorati 37,8, tomoq ogʻrigʻi, burun bitishi, 2 kundan beri.', status: 'in_progress' })
  M(c0, Date.parse('2026-08-05T09:10:00Z'), 'doctor', 'dn', 'text', 'Assalomu alaykum, Anvar aka. Holatingizni terapevtimiz koʻradi: Yusupova Malikaga yoʻnaltirdim.')
  c0.doctor_ids.push('ym'); c0.doctor_id = 'ym'
  M(c0, Date.parse('2026-08-05T09:25:00Z'), 'doctor', 'ym', 'text', 'Assalomu alaykum. Harorat necha kundan beri bor?')
  M(c0, Date.parse('2026-08-05T09:31:00Z'), 'patient', 'p-karimov', 'text', 'Ikki kundan beri, kechqurun koʻtariladi.')
  M(c0, Date.parse('2026-08-05T10:38:00Z'), 'doctor', 'ym', 'text', 'Rahmat. Xulosani yozdim, quyida koʻrasiz.')
  const r0 = R(c0, 'ym', Date.parse('2026-08-05T10:40:00Z'), 'J06.9', 'Oʻtkir respirator infeksiya', 'Koʻp suyuqlik ichish\n3–5 kun uy rejimi\nHarorat 3 kundan oshsa, qayta murojaat qilish (xato)', 'Oilada shamollaganlar bor. Surunkali kasalliklari yoʻq.', null)
  const v2: RecordVersion = { ...r0.versions[0], version: 2, treatment: 'Koʻp suyuqlik ichish\n3–5 kun uy rejimi\nHarorat 3 kundan oshsa, qayta murojaat qilish', reason: 'Tavsiya matnidagi xato tuzatildi', created_at: '2026-08-06T07:15:00.000Z' }
  r0.versions.push(v2); r0.current_version = 2
  C({ id: 'cx', patient_id: 'p-karimov', status: 'expired', created: Date.parse('2026-06-02T05:00:00Z'), price_tiyin: 10_000_000, complaint: 'Bel ogʻrigʻi, ertalab kuchli.' })

  /* the chief's queue: paid, waiting */
  const q127 = C({ id: 'q127', patient_id: 'p-yusupova', created: now - 37 * MIN, paid: now - 34 * MIN, reg: 127, complaint: 'Bosh aylanishi, quloq shangʻillashi, bir haftadan beri' })
  M(q127, now - 30 * MIN, 'patient', 'p-yusupova', 'text', 'Bosh aylanishi ertalab, oʻrindan turganda kuchliroq.')
  C({ id: 'q128', patient_id: 'p-ergashev', created: now - 14 * MIN, paid: now - 12 * MIN, reg: 128, complaint: 'Uyqusizlik, ikki oydan beri' })
  C({ id: 'q129', patient_id: 'p-toxtayeva', created: now - 5 * MIN, paid: now - 3 * MIN, reg: 129, complaint: 'Qoʻl barmoqlari uvishishi, ertalab kuchli' })

  /* the chief's chats */
  const a121 = C({ id: 'a121', patient_id: 'p-sobirov', status: 'in_progress', doctor_id: 'dn', doctor_ids: ['dn'], created: now - 2 * DAY, paid: now - 2 * DAY + 4 * MIN, reg: 121, complaint: 'Bel ogʻrigʻi, oyoqqa tarqaladi' })
  M(a121, now - 2 * DAY + 20 * MIN, 'doctor', 'dn', 'text', 'Assalomu alaykum! Batafsilroq yozing yoki ovozli xabar yuboring.')
  M(a121, now - 2 * DAY + 31 * MIN, 'patient', 'p-sobirov', 'voice', null, { id: 'f-v2', name: 'ovoz.m4a', mime: 'audio/mp4', size: 140_000, duration_s: 35 })
  M(a121, now - 18 * MIN, 'doctor', 'dn', 'text', 'Bel suratini (MRT) bugun kechqurun yozib yuboring.')
  a121.patient_read_seq = 2; a121.doctor_reads = { dn: 3 }
  const a122 = C({ id: 'a122', patient_id: 'p-mirzayeva', status: 'in_progress', doctor_id: 'dn', doctor_ids: ['dn'], created: now - DAY, paid: now - DAY + 3 * MIN, reg: 122, complaint: 'Bosh ogʻrigʻi, koʻngil aynishi' })
  M(a122, now - DAY + 30 * MIN, 'doctor', 'dn', 'text', 'Assalomu alaykum. Ogʻriq bir tomondami yoki butun boshda?')
  M(a122, now - DAY + 41 * MIN, 'patient', 'p-mirzayeva', 'text', 'Chap tomonda, yorugʻlikka qarasam kuchayadi.')
  M(a122, now - 70 * MIN, 'doctor', 'dn', 'text', 'Dorini kechqurun iching, ertaga holatingizni yozing.')
  M(a122, now - 61 * MIN, 'patient', 'p-mirzayeva', 'text', 'Bugun ancha yaxshi, rahmat.')
  a122.patient_read_seq = 4; a122.doctor_reads = { dn: 4 }
  const a120 = C({ id: 'a120', patient_id: 'p-rasulov', status: 'in_progress', doctor_id: 'dn', doctor_ids: ['dn'], created: now - 2 * DAY - 2 * 60 * MIN, paid: now - 2 * DAY - 110 * MIN, reg: 120, complaint: 'Qoʻl-oyoq uvishishi, chanqash' })
  M(a120, now - 2 * DAY - 80 * MIN, 'doctor', 'dn', 'text', 'Assalomu alaykum. Qondagi qand tahlilini topshiring va natijasini yuboring.')
  M(a120, now - 50 * MIN, 'patient', 'p-rasulov', 'file', null, { id: 'f-qon', name: 'qon_tahlili.jpg', mime: 'image/jpeg', size: 2_516_582 })
  a120.patient_read_seq = 1; a120.doctor_reads = { dn: 1 }

  /* referred to the cardiologist */
  const r131 = C({ id: 'r131', patient_id: 'p-abdullayeva', status: 'in_progress', doctor_id: 'rd', doctor_ids: ['dn', 'rd'], created: now - 130 * MIN, paid: now - 125 * MIN, reg: 131,
    complaint: 'Yurak urishi tezlashishi, bosh aylanishi', refer_note: 'Taxikardiya shikoyati, nevrologik belgilar yoʻq. Kardiolog koʻrigi kerak.' })
  M(r131, now - 100 * MIN, 'patient', 'p-abdullayeva', 'text', 'Assalomu alaykum. Ikki haftadan beri boshim aylanadi, yuragim tez-tez uradi.')
  M(r131, now - 72 * MIN, 'doctor', 'dn', 'text', 'Nigora opa, sizni kardiologimizga yoʻnaltiryapman. U shu suhbatda davom ettiradi.')
  r131.patient_read_seq = 2; r131.doctor_reads = { dn: 2 }
  const r130 = C({ id: 'r130', patient_id: 'p-hamidov', status: 'in_progress', doctor_id: 'rd', doctor_ids: ['dn', 'rd'], created: now - 6 * 60 * MIN, paid: now - 5 * 60 * MIN, reg: 130,
    complaint: 'Koʻkrakda bosim, hansirash', refer_note: 'Zoʻriqishda koʻkrakda bosim. EKG soʻraldi.' })
  M(r130, now - 290 * MIN, 'patient', 'p-hamidov', 'text', 'Zinadan chiqsam koʻkragimda bosim boʻladi.')
  M(r130, now - 250 * MIN, 'doctor', 'dn', 'text', 'Sizni kardiologga yoʻnaltirdim, u shu yerda yozadi.')
  M(r130, now - 200 * MIN, 'doctor', 'rd', 'text', 'Assalomu alaykum. EKG natijasini yuboring, iltimos.')
  M(r130, now - 40 * MIN, 'patient', 'p-hamidov', 'file', null, { id: 'f-ekg', name: 'EKG_natija.pdf', mime: 'application/pdf', size: 839_680 })
  r130.patient_read_seq = 3; r130.doctor_reads = { dn: 3, rd: 3 }
  const r119 = C({ id: 'r119', patient_id: 'p-ismoilova', status: 'in_progress', doctor_id: 'rd', doctor_ids: ['dn', 'rd'], created: now - 3 * DAY, paid: now - 3 * DAY + 5 * MIN, reg: 119,
    complaint: 'Qon bosimi oshishi', refer_note: 'Bosim 160/100 gacha. Kardiolog kuzatuvi kerak.' })
  M(r119, now - 3 * DAY + 40 * MIN, 'doctor', 'rd', 'text', 'Assalomu alaykum. Bosimni kuniga ikki marta oʻlchab yozing.')
  M(r119, now - 3 * DAY + 90 * MIN, 'patient', 'p-ismoilova', 'text', 'Ertalab 150/95, kechqurun 140/90.')
  M(r119, now - 22 * MIN, 'doctor', 'rd', 'text', 'Bosimni ertalab va kechqurun oʻlchang, bir haftalik jadvalini yuboring.')
  r119.patient_read_seq = 2; r119.doctor_reads = { rd: 3 }

  /* finished consultations with clinic follow-ups (the schedule) */
  const d123 = C({ id: 'd123', patient_id: 'p-qodirova', status: 'in_progress', doctor_id: 'dn', doctor_ids: ['dn'], created: now - DAY - 4 * 60 * MIN, paid: now - DAY - 230 * MIN, reg: 123, complaint: 'Boʻyin ogʻrigʻi, yelkaga tarqaladi' })
  M(d123, now - DAY - 200 * MIN, 'patient', 'p-qodirova', 'text', 'Boʻynim ogʻriydi, chap yelkaga tarqaladi.')
  R(d123, 'dn', now - DAY - 120 * MIN, 'M54.2', 'Servikalgiya', 'Boʻyin uchun mashqlar, kuniga 2 marta\nIssiq kompress\nKlinikada koʻrikdan oʻtish', 'Kompyuterda koʻp ishlaydi. Travma boʻlmagan.', at(0, 14, 30))
  V(d123, 'dn', at(0, 14, 30), 125)
  const d118 = C({ id: 'd118', patient_id: 'p-normatov', status: 'in_progress', doctor_id: 'dn', doctor_ids: ['dn'], created: now - 5 * DAY, paid: now - 5 * DAY + 4 * MIN, reg: 118, complaint: 'Bosh ogʻrigʻi, haftada 2–3 marta' })
  R(d118, 'dn', now - 5 * DAY + 3 * 60 * MIN, 'G43.9', 'Migren, aniqlanmagan', 'Ogʻriq kundaligi\nUyqu tartibi\nKlinikada nevrologik koʻrik', 'Ogʻriq bir tomonlama, koʻngil aynishi bilan.', at(-1, 16, 0))
  V(d118, 'dn', at(-1, 16, 0), 126, 'cancelled', 'no_show')
  const o104 = C({ id: 'o104', patient_id: 'p-mirzayeva', status: 'in_progress', doctor_id: 'dn', doctor_ids: ['dn'], created: now - 9 * DAY, paid: now - 9 * DAY + 3 * MIN, reg: 104, complaint: 'Bosh ogʻrigʻi, uyqu buzilishi' })
  R(o104, 'dn', now - 9 * DAY + 2 * 60 * MIN, 'G47.0', 'Uyqu buzilishi', 'Uxlashdan 2 soat oldin ekransiz\nKechki choy va qahvani toʻxtatish', 'Ish stressi, uyqu 4–5 soat.', at(1, 11, 0))
  V(o104, 'dn', at(1, 11, 0), 113)
  const o089 = C({ id: 'o089', patient_id: 'p-sobirov', status: 'in_progress', doctor_id: 'dn', doctor_ids: ['dn'], created: now - 20 * DAY, paid: now - 20 * DAY + 2 * MIN, reg: 89, complaint: 'Bel ogʻrigʻi' })
  R(o089, 'dn', now - 20 * DAY + 90 * MIN, 'M54.5', 'Bel ogʻrigʻi (lyumbago)', 'Ogʻir koʻtarmaslik\nBel uchun mashqlar', 'Ogʻir yuk koʻtargandan keyin boshlangan.', at(2, 11, 30))
  V(o089, 'dn', at(2, 11, 30), 112)
  const o110 = C({ id: 'o110', patient_id: 'p-ismoilova', status: 'in_progress', doctor_id: 'rd', doctor_ids: ['dn', 'rd'], created: now - 6 * DAY, paid: now - 6 * DAY + 2 * MIN, reg: 110, complaint: 'Yurak sohasida noxushlik' })
  R(o110, 'rd', now - 6 * DAY + 3 * 60 * MIN, 'I10', 'Essensial gipertenziya', 'Tuzni kamaytirish\nBosim kundaligi\nKlinikada EKG', 'Onasida ham gipertenziya bor.', at(0, 15, 0))
  V(o110, 'rd', at(0, 15, 0), 115)

  /* the last four weeks of finished online consultations (the admin's figures and the registry) */
  const H: [string, string, number, string, string, string, PaymentProvider][] = [
    ['p-ergashev', 'ym', 27, 'J02.9', 'Oʻtkir faringit', 'Tomoq ogʻrigʻi, harorat 37,5', 'payme'],
    ['p-toxtayeva', 'dn', 24, 'G56.0', 'Karpal kanal sindromi', 'Barmoqlar uvishishi kechasi', 'click'],
    ['p-rasulov', 'tb', 22, 'E11.9', 'Qandli diabet, 2-tur', 'Chanqash, tez-tez siyish', 'payme'],
    ['p-hamidov', 'rd', 19, 'I20.8', 'Zoʻriqish stenokardiyasi', 'Zinadan chiqqanda koʻkrakda bosim', 'click'],
    ['p-qodirova', 'sr', 16, 'K29.7', 'Gastrit', 'Ovqatdan keyin oshqozon ogʻrigʻi', 'payme'],
    ['p-abdullayeva', 'ym', 13, 'J20.9', 'Oʻtkir bronxit', 'Yoʻtal, bir haftadan beri', 'payme'],
    ['p-normatov', 'dn', 10, 'G44.2', 'Tarang tipidagi bosh ogʻrigʻi', 'Kechqurun bosh ogʻrigʻi', 'click'],
    ['p-yusupova', 'tb', 8, 'E03.9', 'Gipotireoz', 'Holsizlik, vazn ortishi', 'payme'],
    ['p-sobirov', 'sr', 6, 'K21.9', 'Gastroezofageal reflyuks', 'Jigʻildon qaynashi', 'payme'],
    ['p-ismoilova', 'ym', 4, 'J06.9', 'Oʻtkir respirator infeksiya', 'Burun bitishi, harorat', 'click'],
    ['p-mirzayeva', 'dn', 2, 'G47.0', 'Uyqu buzilishi', 'Uxlay olmaslik', 'payme'],
  ]
  H.forEach(([pid, by, ago, code, text, complaint, provider], i) => {
    const t0 = at(-ago, 9 + (i % 6), 15)
    const h = C({ id: 'h' + (80 + i), patient_id: pid, status: 'in_progress', doctor_id: by, doctor_ids: by === 'dn' ? ['dn'] : ['dn', by], created: t0, paid: t0 + 3 * MIN, reg: 80 + i, complaint, provider })
    M(h, t0 + 20 * MIN, 'patient', pid, 'text', complaint + '.')
    R(h, by, t0 + 3 * 60 * MIN, code, text, 'Tavsiyalar xulosada', 'Surunkali kasalliklari yoʻq.', null)
  })
  /* a refund the admin finished, and an unpaid order that was cancelled */
  const rf = C({ id: 'h79', patient_id: 'p-ergashev', status: 'cancelled', cancel_reason: 'refund', created: at(-12, 9, 0), paid: at(-12, 9, 4), complaint: 'Bel ogʻrigʻi', provider: 'click' })
  Object.assign(db.payments.find(x => x.consultation_id === rf.id)!, { status: 'refunded', cancelled_at: iso(at(-11, 12, 0)) })
  db.payments.push({ id: 'pay-x1', order_no: 'O-x1', consultation_id: 'cx', provider: 'payme', amount_tiyin: 10_000_000, status: 'cancelled', paid_at: null, checkout_url: '', provider_active: false, complete_due: null, created_at: '2026-06-02T05:01:00.000Z', cancelled_at: '2026-06-03T05:01:00.000Z' })

  /* in-app notifications (push text is neutral) */
  const N = (account: string, type: AppNotification['type'], title: string, body: string, cid: string | null, t: number | string, read: boolean) =>
    db.notifications.push({ id: uid(), account, type, title, body, consultation_id: cid, section_id: null, created_at: typeof t === 'number' ? iso(t) : t, read_at: read ? (typeof t === 'number' ? iso(t) : t) : null })
  N('patient:p-karimov', 'message.new', 'Yangi xabar', 'Ilovani ochib oʻqing', 'c1', now - 33 * MIN, false)
  N('patient:p-karimov', 'consultation.accepted', 'Shifokor suhbatni boshladi', 'Ilovani ochib oʻqing', 'c1', now - 48 * MIN, false)
  N('patient:p-karimov', 'payment.paid', 'Toʻlov qabul qilindi', '120 000 soʻm', 'c1', now - 69 * MIN, true)
  N('patient:p-karimov', 'record.signed', 'Shifokor xulosasi tayyor', 'Ilovani ochib oʻqing', 'c0', '2026-08-05T10:40:00.000Z', true)
  N('patient:p-karimov', 'consultation.referred', 'Sizga boshqa shifokor biriktirildi', 'Ilovani ochib oʻqing', 'c0', '2026-08-05T09:10:00.000Z', true)
  N('doctor:dn', 'payment.paid', 'Yangi bemor navbatda', 'Onlayn konsultatsiya', 'q129', now - 3 * MIN, false)
  N('doctor:dn', 'message.new', 'Yangi xabar', 'Ilovani ochib oʻqing', 'a120', now - 50 * MIN, false)
  N('doctor:dn', 'payment.paid', 'Yangi bemor navbatda', 'Onlayn konsultatsiya', 'q128', now - 12 * MIN, true)
  N('doctor:dn', 'payment.paid', 'Yangi bemor navbatda', 'Onlayn konsultatsiya', 'q127', now - 34 * MIN, true)
  N('doctor:rd', 'consultation.referred', 'Yangi bemor yoʻnaltirildi', 'Bosh shifokordan', 'r131', now - 72 * MIN, false)
  N('doctor:rd', 'message.new', 'Yangi xabar', 'Ilovani ochib oʻqing', 'r130', now - 40 * MIN, false)
  seedManual(db, now)
  return db
}

/* ---------- manual payment: the clinic card, sample receipts and video months ---------- */
/** A demo card (it passes the Luhn check, like the server requires); the admin changes it in "Toʻlovlar". */
const DEMO_CARD = (now: number): PaymentSettings => ({ card_number: '8600314159265356', card_holder: 'NAZIRJONOV KLINIKASI', chat_message_limit: 5, updated_at: iso(now - 30 * DAY), updated_by: 'adm-1' })
const money = (tiyin: number) => String(Math.round(tiyin / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' soʻm'
/** A picture for the seeded receipts, clearly marked as a sample (the mock moves no money). */
function sampleReceipt(amount: number, at: number, tx: string): string {
  try {
    const c = document.createElement('canvas')
    c.width = 360; c.height = 520
    const g = c.getContext('2d')
    if (!g) return ''
    const d = new Date(at), p = (n: number) => String(n).padStart(2, '0')
    g.fillStyle = '#e9eef5'; g.fillRect(0, 0, 360, 520)
    g.fillStyle = '#ffffff'; g.fillRect(18, 18, 324, 484)
    g.fillStyle = '#1d6fd8'; g.fillRect(18, 18, 324, 58)
    g.fillStyle = '#ffffff'; g.font = 'bold 19px system-ui, sans-serif'; g.fillText('NAMUNA CHEK (demo)', 36, 54)
    const row = (label: string, value: string, y: number, big = false) => {
      g.fillStyle = '#66768a'; g.font = '14px system-ui, sans-serif'; g.fillText(label, 36, y)
      g.fillStyle = '#0e1a2b'; g.font = big ? 'bold 28px system-ui, sans-serif' : '600 17px system-ui, sans-serif'; g.fillText(value, 36, y + (big ? 34 : 24))
    }
    row('Kartadan kartaga oʻtkazma', money(amount), 112, true)
    row('Qabul qiluvchi karta', '8600 •••• •••• 5356', 190)
    row('Karta egasi', 'NAZIRJONOV KLINIKASI', 248)
    row('Sana va vaqt', `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}  ${p(d.getHours())}:${p(d.getMinutes())}`, 306)
    row('Tranzaksiya', tx, 364)
    g.fillStyle = '#1f9d55'; g.font = 'bold 17px system-ui, sans-serif'; g.fillText('✓ Bajarildi', 36, 452)
    return c.toDataURL('image/png')
  } catch { return '' }
}
/** Receipts for the chief and the admin to try: two waiting (one a duplicate), one to refund, history, and Karimov's video months. */
function seedManual(db: DB, now: number) {
  const P = (id: string, full_name: string, phone: string, birth_date: string, gender: 'male' | 'female') => {
    if (!db.patients.some(x => x.id === id)) db.patients.push({ id, full_name, phone, birth_date, gender, totp_enabled: false, is_active: true, consent_version: 1, consent_accepted_at: iso(now - 2 * DAY), password: 'parol-' + id })
  }
  P('p-aliyeva', 'Aliyeva Shahnoza', '+998935550142', '1990-11-08', 'female')
  P('p-xolmatov', 'Xolmatov Bobur', '+998977770318', '1983-04-16', 'male')
  P('p-sodiqova', 'Sodiqova Dilfuza', '+998941112650', '1995-02-27', 'female')
  const C = (id: string, patient_id: string, complaint: string, created: number, status: ConsultationStatus = 'pending_payment'): ConsultationRow => {
    const c: ConsultationRow = { id, patient_id, kind: 'online', parent_id: null, service_id: 'svc-online', status, outcome: null, cancel_reason: status === 'cancelled' ? 'refund' : null,
      complaint, price_tiyin: 12_000_000, doctor_id: null, doctor_ids: [], scheduled_at: null, created_at: iso(created), paid_at: null, completed_at: null, reg_number: null,
      last_seq: 0, patient_read_seq: 0, doctor_reads: {}, record_id: null, accept_due: null, refer_note: null, draft: null }
    db.consultations.push(c)
    return c
  }
  const say = (c: ConsultationRow, t: number, body: string) => {
    c.last_seq += 1
    const p = db.patients.find(x => x.id === c.patient_id)!
    db.messages.push({ id: db.next_msg_id++, consultation_id: c.id, seq: c.last_seq, sender_type: 'patient', sender_id: p.id, sender_name: p.full_name, kind: 'text', body, file: null, client_msg_id: uid(), created_at: iso(t), edited_at: null, deleted_at: null })
    c.patient_read_seq = c.last_seq
  }
  const R = (o: { id: string; patient_id: string; target?: ManualTarget; cid?: string | null; sid?: string | null; amount: number; status: ManualStatus; at: number; reviewed?: number | null; reason?: string | null; hash?: string; by?: [string, string] | null }) => {
    const pic = sampleReceipt(o.amount, o.at - 4 * MIN, 'TX' + String(o.at).slice(-8))
    db.manual_payments.push({
      id: o.id, patient_id: o.patient_id, target: o.target ?? 'consultation', consultation_id: o.cid ?? null, section_id: o.sid ?? null, amount_tiyin: o.amount, status: o.status,
      reject_reason: o.reason ?? null, receipt_mime: 'image/png', receipt_size: Math.round(pic.length * 0.75), receipt: pic, hash: o.hash ?? 'h-' + o.id,
      created_at: iso(o.at), reviewed_at: o.reviewed ? iso(o.reviewed) : null, reviewed_by_type: o.by?.[0] ?? null, reviewed_by: o.by?.[1] ?? null, updated_at: iso(o.reviewed ?? o.at),
    })
  }
  const a = C('c-mp1', 'p-aliyeva', 'Bosh ogʻrigʻi 3 kundan beri, ayniqsa ertalab. Koʻz oldi qorongʻilashadi.', now - 46 * MIN)
  say(a, now - 30 * MIN, 'Assalomu alaykum. Toʻlovni qildim, chekni yubordim.')
  say(a, now - 28 * MIN, 'Bosimni oʻlchadim: 150/95. Dori ichmadim hali.')
  R({ id: 'mp-1', patient_id: 'p-aliyeva', cid: a.id, amount: 12_000_000, status: 'pending', at: now - 31 * MIN })
  const b = C('c-mp2', 'p-xolmatov', 'Bel ogʻrigʻi, oyoqqa tarqaladi. Ikki haftadan beri.', now - 20 * MIN)
  say(b, now - 9 * MIN, 'Chekni yubordim, tekshirib bering.')
  R({ id: 'mp-2', patient_id: 'p-xolmatov', cid: b.id, amount: 12_000_000, status: 'pending', at: now - 11 * MIN, hash: 'h-same' })
  /* the same file was approved for another order a week ago: the chief sees "takroriy chek" */
  const old = C('c-mp0', 'p-xolmatov', 'Uyqusizlik.', now - 8 * DAY, 'cancelled')
  R({ id: 'mp-0', patient_id: 'p-xolmatov', cid: old.id, amount: 12_000_000, status: 'refunded', at: now - 8 * DAY, reviewed: now - 7 * DAY, hash: 'h-same', by: ['admin', 'adm-1'] })
  const r = C('c-mp3', 'p-sodiqova', 'Tomoq ogʻrigʻi va yoʻtal.', now - 5 * HOUR, 'cancelled')
  R({ id: 'mp-3', patient_id: 'p-sodiqova', cid: r.id, amount: 12_000_000, status: 'refund_pending', at: now - 5 * HOUR + 6 * MIN })
  R({ id: 'mp-4', patient_id: 'p-sodiqova', target: 'video_section', sid: 'vs-head', amount: 4_900_000, status: 'rejected', at: now - 3 * DAY, reviewed: now - 3 * DAY + HOUR, reason: 'Chekdagi summa boʻlim narxiga mos emas.', by: ['admin', 'adm-1'] })
  /* Karimov (the demo patient): one section paid for a month, a receipt for another waiting for the admin */
  R({ id: 'mp-5', patient_id: 'p-karimov', target: 'video_section', sid: 'vs-back', amount: 4_900_000, status: 'approved', at: now - 12 * DAY, reviewed: now - 12 * DAY + 2 * HOUR, by: ['admin', 'adm-1'] })
  db.video_subs.push({ patient_id: 'p-karimov', section_id: 'vs-back', active_until: iso(now + 18 * DAY) })
  R({ id: 'mp-6', patient_id: 'p-karimov', target: 'video_section', sid: 'vs-head', amount: 4_900_000, status: 'pending', at: now - 40 * MIN })
  db.notifications.unshift(
    { id: uid(), account: 'doctor:dn', type: 'manual_payment.submitted', title: 'Yangi toʻlov cheki', body: 'Ilovani ochib koʻring', consultation_id: b.id, section_id: null, created_at: iso(now - 11 * MIN), read_at: null },
    { id: uid(), account: 'doctor:dn', type: 'manual_payment.submitted', title: 'Yangi toʻlov cheki', body: 'Ilovani ochib koʻring', consultation_id: a.id, section_id: null, created_at: iso(now - 31 * MIN), read_at: null },
  )
}

/** Sample art for the seeded sections and lessons (an <img src>, like the server's open links). */
function art(a: string, b: string, play: boolean) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`
    + `<rect width="320" height="180" fill="url(#g)"/><circle cx="268" cy="30" r="78" fill="#fff" fill-opacity=".1"/><circle cx="34" cy="176" r="58" fill="#fff" fill-opacity=".08"/>`
    + (play ? `<circle cx="160" cy="90" r="25" fill="#fff" fill-opacity=".92"/><path d="M153 77v26l21-13z" fill="${a}"/>` : '') + '</svg>'
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}
/** Video lessons: three open sections with ready lessons, a draft, a failed transcode, and one hidden section. */
function seedVideos(now: number): Pick<DB, 'video_sections' | 'videos' | 'streams' | 'uploads'> {
  const t = (daysAgo: number) => iso(now - daysAgo * DAY)
  const S = (id: string, title: string, description: string, price: number, sort: number, active: boolean, image: string | null): VideoSectionRow =>
    ({ id, title, description, image, price_tiyin: price, sort_order: sort, is_active: active, created_at: t(40 - sort), updated_at: t(10 - sort) })
  let n = 0
  const inSection: Record<string, number> = {}
  const V = (sid: string, title: string, description: string | null, secs: number, thumb: string | null, o: Partial<VideoRow> = {}): VideoRow => {
    const k = (inSection[sid] = (inSection[sid] ?? 0) + 1)
    n++
    return {
      id: `vid-${sid}-${k}`, section_id: sid, title, description, thumbnail: thumb, status: 'ready', progress: 100, error: null, duration_seconds: mockSeconds(secs),
      renditions: MOCK_RENDITIONS, source_size: Math.round(secs * 610_000), sort_order: k, is_published: true, attempts: 1,
      created_at: t(30 - n), updated_at: t(20 - n), processed_at: t(20 - n), ...o,
    }
  }
  return {
    video_sections: [
      S('vs-back', 'Bel va boʻyin ogʻrigʻi', 'Uyda bajariladigan mashqlar, toʻgʻri oʻtirish va yurish.', 4_900_000, 1, true, art('#123b68', '#2696e8', false)),
      S('vs-head', 'Bosh ogʻrigʻi va uyqu', 'Migren, tarang bosh ogʻrigʻi va sogʻlom uyqu tartibi.', 4_900_000, 2, true, art('#1d55b3', '#49b9f5', false)),
      S('vs-bp', 'Qon bosimi nazorati', 'Bosimni toʻgʻri oʻlchash va kundalik yuritish.', 0, 3, true, null),
      S('vs-preg', 'Homiladorlik davrida mashqlar', 'Tayyorlanmoqda.', 4_900_000, 4, false, null),
    ],
    videos: [
      V('vs-back', 'Boʻyin uchun 5 daqiqalik mashq', 'Kompyuterda ishlaydiganlar uchun: har soatda bir marta bajaring.', 312, art('#123b68', '#2696e8', true)),
      V('vs-back', 'Bel ogʻrigʻida toʻgʻri oʻtirish', 'Stul, stol va ekran balandligini qanday sozlash kerak.', 428, null),
      V('vs-back', 'Ertalabki choʻzilish mashqlari', 'Uygʻongandan keyin 10 daqiqa: bel va boʻyin uchun.', 604, art('#0f4c81', '#4c9bff', true)),
      V('vs-back', 'Ogʻir yuk koʻtarish qoidalari', 'Belni asrash uchun oddiy qoidalar.', 360, null, { is_published: false }),
      V('vs-back', 'Skolioz: kuzatuv va mashqlar', null, 0, null, { status: 'failed', progress: 0, duration_seconds: null, renditions: [], processed_at: null, error: 'Transkod xatosi: fayl oxirigacha oʻqilmadi.', source_size: 734_003_200 }),
      V('vs-head', 'Bosh ogʻrigʻi kundaligini yuritish', 'Ogʻriq qachon, qayerda va nimadan keyin boshlanishini yozib boring.', 276, art('#1d55b3', '#49b9f5', true)),
      V('vs-head', 'Uyqu gigiyenasi: 7 ta qoida', 'Uxlashdan oldingi 2 soat, xona va ekranlar.', 488, null),
      V('vs-head', 'Migren: qachon shifokorga murojaat qilish kerak', 'Xavfli belgilar va kundalik tavsiyalar.', 352, art('#2a3f8f', '#7fb8ff', true)),
      V('vs-bp', 'Bosimni uyda toʻgʻri oʻlchash', 'Manjet, qoʻl holati va oʻlchash vaqti.', 244, art('#0b5e4a', '#4cc38a', true)),
      V('vs-bp', 'Tuz va bosim', 'Kundalik ovqatda tuzni qanday kamaytirish mumkin.', 400, null),
      V('vs-preg', 'Kirish darsi', null, 0, null, { status: 'awaiting_upload', progress: 0, duration_seconds: null, renditions: [], source_size: null, processed_at: null, is_published: false, attempts: 0 }),
    ],
    streams: [],
    uploads: [],
  }
}

let db: DB = load()
function load(): DB {
  try {
    const raw = localStorage.getItem(LS_DB)
    /* a saved database from before the video lessons gets the sample lessons (and before Telegram, no links); everything else stays */
    if (raw) {
      const d = JSON.parse(raw) as DB
      if (d && d.v === 3) {
        d.tg_links ??= []
        const out = d.video_sections ? d : { ...d, ...seedVideos(Date.now()) }
        /* before manual payment: the demo card and the sample receipts, saved at once (the drawing runs once) */
        if (!out.manual_payments) {
          Object.assign(out, { payment_settings: DEMO_CARD(Date.now()), manual_payments: [], video_subs: [] })
          seedManual(out, Date.now())
          try { localStorage.setItem(LS_DB, JSON.stringify(out)) } catch { /* private mode */ }
        }
        return out
      }
    }
  } catch { /* storage blocked: fall back to fresh data */ }
  const fresh = seed()
  try { localStorage.setItem(LS_DB, JSON.stringify(fresh)) } catch { /* private mode */ }
  return fresh
}
function save() { try { localStorage.setItem(LS_DB, JSON.stringify(db)) } catch { /* private mode */ } }

/* ---------- events (stand-in for the WebSocket); another tab's write arrives as "sync" ---------- */
type Listener = (e: ServerEvent) => void
const listeners = new Set<Listener>()
export function subscribe(fn: Listener) { listeners.add(fn); return () => { listeners.delete(fn) } }
function emit(e: ServerEvent) { listeners.forEach(fn => { try { fn(e) } catch (err) { console.error(err) } }) }
window.addEventListener('storage', e => { if (e.key === LS_DB) { db = load(); emit({ type: 'sync' }) } })

/* ---------- helpers ---------- */
class HttpError extends Error {
  status: number
  body: ApiError
  constructor(status: number, body: ApiError) { super(body.detail); this.status = status; this.body = body }
}
export function isApiError(e: unknown): e is HttpError { return e instanceof HttpError }
const fail = (status: number, code: string, detail: string): never => { throw new HttpError(status, { code, detail }) }
const delay = (ms = 240 + Math.random() * 200) => new Promise(r => setTimeout(r, ms))

type Who = { type: 'patient' | 'doctor' | 'admin'; id: string }
function session(): Who | null {
  try {
    const t = loginStore().getItem(SS_TOKEN)
    const m = t && t.match(/^mock:(patient|doctor|admin):(.+)$/)
    return m ? { type: m[1] as Who['type'], id: m[2] } : null
  } catch { return null }
}
function setSession(w: Who | null) {
  try { if (w) loginStore().setItem(SS_TOKEN, `mock:${w.type}:${w.id}`); else loginStore().removeItem(SS_TOKEN) } catch { /* ignore */ }
  const t = w ? `mock:${w.type}:${w.id}` : null
  tokenListeners.forEach(fn => { try { fn(t) } catch { /* a listener's failure is its own */ } })
}
/* The Telegram Mini App keeps the mock session in CloudStorage, as it keeps the real refresh token. */
const tokenListeners = new Set<(token: string | null) => void>()
export function onMockToken(fn: (token: string | null) => void) { tokenListeners.add(fn); return () => { tokenListeners.delete(fn) } }

/* ---------- Telegram Mini App ---------- */
const TG_BOT: Record<TelegramAccount, string> = { patient: 'drnazirjonovbot', doctor: 'drnazirjonov_bot' }
const TG_STALE = 'Telegram maʼlumoti eskirgan. Mini Appni yopib, qayta oching.'
/** The Telegram user id in initData. The mock trusts the string; the server checks the bot's signature and that it is under an hour old. */
function tgUser(initData: string): number | null {
  try {
    const q = new URLSearchParams(initData)
    const auth = Number(q.get('auth_date'))
    const user = JSON.parse(q.get('user') ?? 'null') as { id?: unknown } | null
    if (!q.get('hash') || !auth || Date.now() / 1000 - auth > 3600 || typeof user?.id !== 'number') return null
    return user.id
  } catch { return null }
}
function tgMe(): { type: TelegramAccount; id: string } {
  const s = session()
  if (s?.type === 'patient') { me(); return { type: 'patient', id: s.id } }
  if (s?.type === 'doctor') { meDoctor(); return { type: 'doctor', id: s.id } }
  return fail(s ? 403 : 401, s ? 'forbidden' : 'not_authenticated', s ? 'Admin Telegram orqali kirmaydi.' : 'Qayta kiring.')
}
const tgLinkOf = (s: { type: TelegramAccount; id: string }) => db.tg_links.find(l => l.account_type === s.type && l.account_id === s.id)
const tgStatus = (l: TgLinkRow | undefined, type: TelegramAccount): TelegramStatus => ({ linked: !!l, notify: l?.notify ?? false, can_write: l?.can_write ?? false, bot_username: TG_BOT[type] })
function me(): PatientRow {
  const s = session()
  const p = s?.type === 'patient' ? db.patients.find(x => x.id === s.id) : null
  if (!p) return fail(401, 'not_authenticated', 'Qayta kiring.')
  if (!p.is_active) return fail(403, 'account_closed', 'Hisob yopilgan.')
  return p
}
function meDoctor(): DoctorRow {
  const s = session()
  const d = s?.type === 'doctor' ? db.doctors.find(x => x.id === s.id) : null
  if (!d) return fail(401, 'not_authenticated', 'Qayta kiring.')
  if (!d.is_active) return fail(403, 'account_inactive', 'Hisob faol emas. Admin bilan bogʻlaning.')
  db.doctor_seen_at = Date.now()
  return d
}
const ymdLocal = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
function meAdmin(): AdminRow {
  const s = session()
  const a = s?.type === 'admin' ? db.admins.find(x => x.id === s.id) : null
  return a ?? fail(401, 'not_authenticated', 'Qayta kiring.')
}
const serviceOut = (s: ServiceRow): Service => ({ id: s.id, code: s.code, kind: s.kind, name: s.name, price_tiyin: s.price_tiyin, is_active: s.is_active })
type DoctorAt = DoctorRow & { created_at?: string }
const adminDoctorOut = (d: DoctorAt): AdminDoctor => ({ ...pub(d), phone: d.phone, created_at: d.created_at ?? '2025-09-01T08:00:00.000Z' })
function checkDoctor(d: { full_name: string; phone: string }, id: string | null) {
  if (d.full_name.trim().split(/\s+/).length < 2) fail(422, 'name_required', 'Familiya va ismni yozing.')
  if (!PHONE_RE.test(d.phone)) fail(422, 'phone_invalid', 'Raqam toʻliq emas: 9 ta raqam kiriting.')
  if (db.doctors.some(x => x.phone === d.phone && x.id !== id)) fail(409, 'phone_taken', 'Bu raqam bilan boshqa shifokor bor.')
}
function age(birth: string) {
  const b = new Date(birth + 'T00:00:00'), n = new Date()
  let a = n.getFullYear() - b.getFullYear()
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--
  return a
}
const doctor = (id: string | null): Doctor | null => { const d = db.doctors.find(x => x.id === id); return d ? pub(d) : null }
const peerRead = (c: ConsultationRow) => Math.max(0, ...Object.values(c.doctor_reads))
function patientOut(p: PatientRow): Patient { const { password: _pw, ...rest } = p; void _pw; return { ...rest, age: age(p.birth_date) } }
function doctorMeOut(d: DoctorRow): DoctorMe { return { ...pub(d), phone: d.phone, totp_enabled: d.totp_enabled } }
function consultationOut(c: ConsultationRow): Consultation {
  const pay = [...db.payments].reverse().find(x => x.consultation_id === c.id) ?? null
  const card = c.paid_at ? lastReceipt(c.id) : undefined
  const ends = expiryOf(c)
  return {
    id: c.id, kind: c.kind, parent_id: c.parent_id, service_id: c.service_id, service_name: db.services.find(s => s.id === c.service_id)?.name ?? '',
    status: c.status, outcome: c.outcome, cancel_reason: c.cancel_reason, complaint: c.complaint, price_tiyin: c.price_tiyin,
    doctor: doctor(c.doctor_id), doctors: c.doctor_ids.map(doctor).filter((d): d is Doctor => !!d), referred: c.doctor_ids.length > 1,
    scheduled_at: c.scheduled_at, created_at: c.created_at,
    expires_at: ends ? iso(ends) : null,
    completed_at: c.completed_at, reg_number: c.reg_number,
    payment: card ? { id: card.id, provider: 'card', status: 'paid', provider_active: false, paid_at: c.paid_at }
      : pay ? { id: pay.id, provider: pay.provider, status: pay.status, provider_active: pay.provider_active, paid_at: pay.paid_at } : null,
    last_seq: c.last_seq, patient_read_seq: c.patient_read_seq, peer_read_seq: peerRead(c),
    unread_count: db.messages.filter(m => m.consultation_id === c.id && m.sender_type === 'doctor' && m.seq > c.patient_read_seq).length,
    record_id: c.record_id,
  }
}
function casePatient(id: string): CasePatient {
  const p = db.patients.find(x => x.id === id)!
  return { id: p.id, full_name: p.full_name, age: age(p.birth_date), gender: p.gender, phone: p.phone }
}
function caseOut(c: ConsultationRow, viewer: string): DoctorCase {
  const now = Date.now()
  const msgs = db.messages.filter(m => m.consultation_id === c.id).sort((a, b) => a.seq - b.seq)
  const myRead = c.doctor_reads[viewer] ?? 0
  const last = msgs[msgs.length - 1]
  const myLast = [...msgs].reverse().find(m => m.sender_type === 'doctor' && m.sender_id === viewer && m.kind !== 'record')
  const parent = c.parent_id ? db.consultations.find(x => x.id === c.parent_id) : null
  const prec = parent?.record_id ? db.records.find(r => r.id === parent.record_id) : null
  return {
    id: c.id, kind: c.kind, parent_id: c.parent_id, status: c.status, outcome: c.outcome, cancel_reason: c.cancel_reason, complaint: c.complaint,
    price_tiyin: c.price_tiyin, reg_number: c.reg_number, created_at: c.created_at, paid_at: c.paid_at, scheduled_at: c.scheduled_at, completed_at: c.completed_at,
    patient: casePatient(c.patient_id), doctor: doctor(c.doctor_id), doctors: c.doctor_ids.map(doctor).filter((d): d is Doctor => !!d),
    referred: c.doctor_ids.length > 1, refer_note: c.refer_note,
    wait_min: c.status === 'paid' && c.kind === 'online' && c.paid_at ? Math.max(0, Math.floor((now - Date.parse(c.paid_at)) / MIN)) : null,
    unread: msgs.filter(m => m.sender_type === 'patient' && m.seq > myRead).length,
    last: last ? { kind: last.kind, body: last.body, at: last.created_at, from: last.sender_type, mine: last.sender_type === 'doctor' && last.sender_id === viewer } : null,
    patient_unseen_min: c.status === 'in_progress' && myLast && myLast.seq > c.patient_read_seq ? Math.floor((now - Date.parse(myLast.created_at)) / MIN) : null,
    my_read_seq: myRead, patient_read_seq: c.patient_read_seq, last_seq: c.last_seq, record_id: c.record_id,
    new_referral: c.status === 'in_progress' && c.doctor_id === viewer && c.doctor_ids.length > 1 && !msgs.some(m => m.sender_type === 'doctor' && m.sender_id === viewer),
    basis: parent ? { date: parent.completed_at ?? parent.created_at, code: prec ? prec.versions[prec.versions.length - 1].diagnosis_code : null } : null,
  }
}
/** Who may open a consultation: its patient, its doctors, and the chief for the paid queue. */
function access(id: string): { c: ConsultationRow; who: Who } {
  const s = session()
  if (!s) return fail(401, 'not_authenticated', 'Qayta kiring.')
  const c = db.consultations.find(x => x.id === id)
  if (!c) return fail(404, 'not_found', 'Konsultatsiya topilmadi.')
  if (s.type === 'patient') { if (c.patient_id !== me().id) fail(404, 'not_found', 'Konsultatsiya topilmadi.') }
  else {
    const d = meDoctor()
    /* the chief also reads an unpaid order whose receipt waits for him (the messages written before approval) */
    const review = d.is_chief && c.status === 'pending_payment' && lastReceipt(c.id)?.status === 'pending'
    const ok = c.doctor_ids.includes(d.id) || c.doctor_id === d.id || (d.is_chief && c.kind === 'online' && c.status === 'paid') || review
    if (!ok) fail(403, 'forbidden', 'Bu bemor sizga biriktirilmagan.')
  }
  return { c, who: s }
}
/** The server's rules for editing and deleting: the patient, their own message, 1 minute, open chat, not deleted yet. */
function amendable(cid: string, mid: number): Message {
  const { c, who } = access(cid)
  if (who.type !== 'patient') fail(403, 'forbidden', 'Faqat bemor oʻz xabarini oʻzgartira oladi.')
  const m = db.messages.find(x => x.consultation_id === cid && x.id === mid) ?? fail(404, 'not_found', 'Xabar topilmadi.')
  if (m.sender_type !== 'patient' || m.sender_id !== who.id) fail(403, 'forbidden', 'Faqat oʻz xabaringizni oʻzgartira olasiz.')
  if (m.deleted_at) fail(409, 'deleted', 'Bu xabar allaqachon oʻchirilgan.')
  if (!['paid', 'in_progress'].includes(c.status) && !(c.status === 'pending_payment' && payMode() === 'manual')) fail(409, 'chat_closed', 'Suhbat yopilgan.')
  if (Date.now() - Date.parse(m.created_at) > AMEND_WINDOW_MS) fail(409, 'edit_window_passed', '1 daqiqa oʻtdi: endi bu xabar tibbiy hujjatning bir qismi.')
  return m
}
function own(id: string) { const { c, who } = access(id); if (who.type !== 'patient') fail(403, 'forbidden', 'Faqat bemor uchun.'); return c }
function mine(id: string) { const { c, who } = access(id); if (who.type !== 'doctor') fail(403, 'forbidden', 'Faqat shifokor uchun.'); return { c, d: meDoctor() } }
function notify(account: string, type: AppNotification['type'], title: string, body: string, cid: string | null, sid: string | null = null) {
  db.notifications.unshift({ id: uid(), account, type, title, body, consultation_id: cid, section_id: sid, created_at: iso(Date.now()), read_at: null })
  emit({ type: 'notification.new' })
}
function addMessage(c: ConsultationRow, who: 'patient' | 'doctor', senderId: string, name: string, kind: Message['kind'], body: string | null, file: FileMeta | null, clientId = uid()) {
  c.last_seq += 1
  const msg: Message = { id: db.next_msg_id++, consultation_id: c.id, seq: c.last_seq, sender_type: who, sender_id: senderId, sender_name: name, kind, body, file, client_msg_id: clientId, created_at: iso(Date.now()), edited_at: null, deleted_at: null }
  db.messages.push(msg)
  if (who === 'doctor') c.doctor_reads[senderId] = c.last_seq
  if (who === 'patient' && !doctorOnline()) db.read_due.push({ consultation_id: c.id, seq: msg.seq, at: Date.now() + 4000 })
  if (who === 'patient' && c.doctor_id) notify('doctor:' + c.doctor_id, 'message.new', 'Yangi xabar', 'Ilovani ochib oʻqing', c.id)
  if (who === 'doctor' && kind !== 'record') notify('patient:' + c.patient_id, 'message.new', 'Yangi xabar', 'Ilovani ochib oʻqing', c.id)
  emit({ type: 'message.new', consultation_id: c.id, seq: msg.seq })
  return msg
}
const doctorOnline = () => Date.now() - db.doctor_seen_at < 10 * MIN
const nextReg = () => `${new Date().getFullYear()}-${String(++db.reg_counter).padStart(6, '0')}`
const chief = () => db.doctors.find(d => d.is_chief && d.is_active)!

/* ---------- manual payment helpers ---------- */
/** The mock follows the real server: manual payment (card + receipt). localStorage drn-mock-pay-mode=online brings the Payme/Click flow back for testing. */
function payMode(): PayMode { try { return localStorage.getItem('drn-mock-pay-mode') === 'online' ? 'online' : 'manual' } catch { return 'manual' } }
/** The admin's manual payment endpoints in online mode: 409 manual_payment_disabled, as the server answers. */
function meAdminManual() { const a = meAdmin(); if (payMode() !== 'manual') fail(409, 'manual_payment_disabled', 'Serverda onlayn toʻlov rejimi.'); return a }
const lastReceipt = (cid: string) => [...db.manual_payments].reverse().find(r => r.target === 'consultation' && r.consultation_id === cid)
const isDuplicate = (r: ManualRow) => db.manual_payments.some(x => x.id !== r.id && x.hash === r.hash)
function manualOut(r: ManualRow): ManualPayment {
  return { id: r.id, target: r.target, consultation_id: r.consultation_id, section_id: r.section_id, amount_tiyin: r.amount_tiyin, status: r.status, reject_reason: r.reject_reason,
    receipt_mime: r.receipt_mime, receipt_size: r.receipt_size, created_at: r.created_at, reviewed_at: r.reviewed_at }
}
function adminManualOut(r: ManualRow): AdminManualPayment {
  const p = db.patients.find(x => x.id === r.patient_id)
  return { ...manualOut(r), patient: { id: r.patient_id, full_name: p?.full_name ?? '—', phone: p?.phone ?? '' }, reviewed_by_type: r.reviewed_by_type, reviewed_by: r.reviewed_by, updated_at: r.updated_at, duplicate: isDuplicate(r) }
}
/** Patient messages before approval: every one counts (a deleted one too); the receipt is not a message. */
const sentBeforePay = (c: ConsultationRow) => db.messages.filter(m => m.consultation_id === c.id && m.sender_type === 'patient').length
/** Files uploaded in pending_payment but not sent yet: each holds a place in the limit (kept per tab, like an upload in flight). */
const heldFiles = new Map<string, Set<string>>()
function messagesLeft(c: ConsultationRow): number | null {
  if (c.status === 'paid' || c.status === 'in_progress') return null
  if (c.status !== 'pending_payment' || payMode() !== 'manual') return 0
  return Math.max(0, db.payment_settings.chat_message_limit - sentBeforePay(c))
}
/** When an unpaid order closes. Manual mode: never while a receipt waits, 24 h after a rejection, otherwise 24 h after the order. */
function expiryOf(c: ConsultationRow): number | null {
  if (c.status !== 'pending_payment') return null
  if (payMode() === 'manual') {
    const r = lastReceipt(c.id)
    if (r?.status === 'pending') return null
    if (r?.status === 'rejected' && r.reviewed_at) return Date.parse(r.reviewed_at) + DAY
  }
  return Date.parse(c.created_at) + DAY
}
const luhn = (s: string) => { let sum = 0; for (let i = 0; i < s.length; i++) { let d = +s[s.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9 } sum += d } return sum % 10 === 0 }
function checkReceipt(file: File) {
  if (!RECEIPT_TYPES.includes(file.type)) fail(415, 'unsupported_file_type', 'Chek JPEG, PNG, WEBP rasm yoki PDF boʻlsin.')
  if (file.size > RECEIPT_MAX) fail(413, 'file_too_large', 'Chek 10 MB dan katta.')
}
/** The receipt as a data: URL: a photo is stored at most 1000 px wide (localStorage holds about 5 MB); a big PDF only lives in this tab. */
async function receiptData(file: File): Promise<string> {
  if (file.type.startsWith('image/') && file.size > 150_000) {
    try {
      const bmp = await createImageBitmap(file)
      const k = Math.min(1, 1000 / bmp.width), c = document.createElement('canvas')
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
      c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
      bmp.close()
      return c.toDataURL('image/jpeg', 0.8)
    } catch { /* keep the original below */ }
  }
  if (file.size > 1_500_000) return URL.createObjectURL(file)
  return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(file) })
}
async function fileHash(file: File): Promise<string> {
  try { const h = await crypto.subtle.digest('SHA-256', await file.arrayBuffer()); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('') }
  catch { return `${file.size}:${file.name}` }
}
const addMonths = (t: number, n: number) => { const d = new Date(t); d.setMonth(d.getMonth() + n); return d.getTime() }
const subOf = (pid: string, sid: string) => db.video_subs.find(s => s.patient_id === pid && s.section_id === sid)
/** The patient's access to a section in manual mode: a free section is open; otherwise a paid month. */
function accessOf(s: VideoSectionRow, pid: string): VideoAccess {
  const sub = subOf(pid, s.id)
  const last = [...db.manual_payments].reverse().find(r => r.target === 'video_section' && r.section_id === s.id && r.patient_id === pid)
  return { active: s.price_tiyin === 0 || (!!sub && Date.parse(sub.active_until) > Date.now()), active_until: sub?.active_until ?? null, payment_status: last?.status ?? null }
}
/** The signed-in patient in manual mode (video access applies to patients only). */
const manualPatient = () => { const s = session(); return payMode() === 'manual' && s?.type === 'patient' ? me() : null }
function newReceipt(o: { patient_id: string; target: ManualTarget; cid: string | null; sid: string | null; amount: number; file: File; data: string; hash: string }): ManualRow {
  const now = iso(Date.now())
  const r: ManualRow = { id: 'mp-' + uid().slice(0, 8), patient_id: o.patient_id, target: o.target, consultation_id: o.cid, section_id: o.sid, amount_tiyin: o.amount, status: 'pending',
    reject_reason: null, receipt_mime: o.file.type, receipt_size: o.file.size, receipt: o.data, hash: o.hash, created_at: now, reviewed_at: null, reviewed_by_type: null, reviewed_by: null, updated_at: now }
  db.manual_payments.push(r)
  return r
}
const findReceipt = (id: string) => db.manual_payments.find(r => r.id === id) ?? fail(404, 'not_found', 'Chek topilmadi.')
const reasonOf = (reason: string) => { const t = reason.trim(); if (t.length < 3 || t.length > 500) fail(422, 'validation_error', 'Sababni 3–500 belgida yozing.'); return t }
function review(r: ManualRow, status: 'approved' | 'rejected', by: [string, string], reason: string | null) {
  if (r.status !== 'pending') fail(409, 'already_reviewed', 'Bu chek allaqachon koʻrib chiqilgan. Roʻyxat yangilandi.')
  const now = iso(Date.now())
  Object.assign(r, { status, reject_reason: reason, reviewed_at: now, reviewed_by_type: by[0], reviewed_by: by[1], updated_at: now })
}
/** A video month approved: max(now, active_until) + 1 month. */
function extendSub(r: ManualRow) {
  const sub = subOf(r.patient_id, r.section_id!) ?? (db.video_subs.push({ patient_id: r.patient_id, section_id: r.section_id!, active_until: iso(Date.now()) }), subOf(r.patient_id, r.section_id!)!)
  sub.active_until = iso(addMonths(Math.max(Date.now(), Date.parse(sub.active_until)), 1)); sub.warned = false
}

/* ---------- time-driven transitions: payment webhook, the chief alone, expiry, the other side reading ---------- */
function tick() {
  const now = Date.now()
  let changed = false
  for (const pay of db.payments) {
    if (pay.status === 'pending' && pay.complete_due && pay.complete_due <= now) {
      const c = db.consultations.find(x => x.id === pay.consultation_id)
      if (!c || c.status !== 'pending_payment') { pay.status = 'cancelled'; pay.complete_due = null; continue }
      pay.status = 'paid'; pay.paid_at = iso(now); pay.provider_active = false; pay.complete_due = null
      c.status = 'paid'; c.paid_at = pay.paid_at; c.reg_number = nextReg()
      c.accept_due = now + 15_000
      notify('patient:' + c.patient_id, 'payment.paid', 'Toʻlov qabul qilindi', `${String(pay.amount_tiyin / 100).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} soʻm`, c.id)
      notify('doctor:' + chief().id, 'payment.paid', 'Yangi bemor navbatda', 'Onlayn konsultatsiya', c.id)
      emit({ type: 'payment.status', payment_id: pay.id }); emit({ type: 'consultation.status', consultation_id: c.id })
      changed = true
    }
  }
  for (const c of db.consultations) {
    if (c.status === 'paid' && c.kind === 'online' && c.accept_due && c.accept_due <= now && !doctorOnline()) {
      const ch = chief()
      c.status = 'in_progress'; c.doctor_id = ch.id; c.doctor_ids = [ch.id]; c.accept_due = null
      addMessage(c, 'doctor', ch.id, ch.full_name, 'text', 'Assalomu alaykum. Murojaatingizni oʻqidim. Bir nechta savol beraman.', null)
      notify('patient:' + c.patient_id, 'consultation.accepted', 'Shifokor suhbatni boshladi', 'Ilovani ochib oʻqing', c.id)
      emit({ type: 'consultation.status', consultation_id: c.id })
      changed = true
    }
    const ends = expiryOf(c)
    if (ends !== null && ends <= now) {
      c.status = 'expired'; emit({ type: 'consultation.status', consultation_id: c.id }); changed = true
    }
  }
  /* a video month ends in 3 days: one notice */
  for (const s of db.video_subs ?? []) {
    const left = Date.parse(s.active_until) - now
    if (!s.warned && left > 0 && left <= 3 * DAY) {
      s.warned = true
      notify('patient:' + s.patient_id, 'video_subscription.expiring', 'Obunangiz tugayapti', 'Ilovani ochib koʻring', null, s.section_id)
      changed = true
    }
  }
  const due = db.read_due.filter(r => r.at <= now)
  if (due.length) {
    db.read_due = db.read_due.filter(r => r.at > now)
    for (const r of due) {
      const c = db.consultations.find(x => x.id === r.consultation_id)
      if (c && c.status === 'in_progress' && c.doctor_id && r.seq > (c.doctor_reads[c.doctor_id] ?? 0)) { c.doctor_reads[c.doctor_id] = r.seq; emit({ type: 'message.read', consultation_id: c.id, read_seq: r.seq, by: 'doctor' }) }
    }
    changed = true
  }
  if (tickVideos(now)) changed = true
  return changed
}
/** The transcoder: a finished upload waits in the queue a few seconds, then "processes" with progress, then is ready. */
const QUEUE_MS = 3000
const PROCESS_MS = 18_000
function tickVideos(now: number) {
  let changed = false
  for (const v of db.videos ?? []) {
    if (v.status === 'queued' && v.queued_at && now - v.queued_at >= QUEUE_MS) {
      Object.assign(v, { status: 'processing', progress: 0, processing_at: now, updated_at: iso(now) }); changed = true
    }
    if (v.status === 'processing' && v.processing_at) {
      const pct = Math.min(100, Math.floor(((now - v.processing_at) / PROCESS_MS) * 100))
      if (pct >= 100) {
        Object.assign(v, { status: 'ready', progress: 100, processing_at: null, queued_at: null, renditions: MOCK_RENDITIONS, processed_at: iso(now), updated_at: iso(now),
          duration_seconds: mockSeconds(v.probed_seconds ?? 180 + Math.floor(Math.random() * 420)) })
        changed = true
      } else if (pct !== v.progress) { v.progress = pct; changed = true }
    }
  }
  return changed
}
setInterval(() => { db = load(); if (tick()) save() }, 1000)

async function call<T>(fn: () => T, ms?: number): Promise<T> {
  await delay(ms)
  db = load(); tick()
  const out = fn(); save()
  return structuredClone(out)
}

/* ---------- endpoints ---------- */
const PHONE_RE = /^\+998\d{9}$/
/** Temporary demo switch: payments in the mock skip the IKPU check and are paid at once (see payments.create). */
const MOCK_INSTANT_PAY = true
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const PHOTO_MAX = 5 * 1024 * 1024
function checkLogin(phone: string, ok: boolean) {
  const now = Date.now()
  db.failed_logins = db.failed_logins.filter(f => now - f.at < 15 * MIN)
  const fails = db.failed_logins.filter(f => f.phone === phone)
  if (fails.length >= 5) {
    const until = new Date(fails[0].at + 15 * MIN)
    fail(429, 'too_many_attempts', `${until.getHours()}:${String(until.getMinutes()).padStart(2, '0')}`)
  }
  if (!ok) { db.failed_logins.push({ phone, at: now }); fail(401, 'invalid_credentials', String(4 - fails.length)) }
}
function signRecord(c: ConsultationRow, d: DoctorRow, outcome: Outcome, followUp: string | null) {
  const dr = c.draft
  if (!dr || !dr.diagnosis_code.trim() || !dr.diagnosis_text.trim() || !dr.treatment.trim()) fail(422, 'draft_incomplete', 'Avval tashxis kodi, tashxis matni va tavsiyani yozing.')
  if (outcome === 'clinic_follow_up' && (!followUp || Date.parse(followUp) <= Date.now())) fail(422, 'follow_up_required', 'Qayta koʻrik sanasi va vaqtini tanlang.')
  const t = iso(Date.now())
  const r: MedicalRecord = { id: 'r-' + uid(), consultation_id: c.id, reg_number: c.reg_number ?? '', signed_at: t, current_version: 1,
    versions: [{ version: 1, complaints: dr!.complaints.trim(), anamnesis: dr!.anamnesis.trim(), diagnosis_code: dr!.diagnosis_code.trim().toUpperCase(), diagnosis_text: dr!.diagnosis_text.trim(),
      treatment: dr!.treatment.trim(), follow_up_at: outcome === 'clinic_follow_up' ? followUp : null, author: pub(d), reason: null, created_at: t }] }
  db.records.push(r)
  c.status = 'completed'; c.completed_at = t; c.outcome = outcome; c.record_id = r.id; c.draft = null
  addMessage(c, 'doctor', d.id, d.full_name, 'record', null, null)
  let visit: ConsultationRow | null = null
  if (outcome === 'clinic_follow_up' && followUp) {
    visit = { id: 'v-' + uid(), patient_id: c.patient_id, kind: 'clinic', parent_id: c.id, service_id: 'svc-clinic', status: 'paid', outcome: null, cancel_reason: null,
      complaint: c.complaint, price_tiyin: db.services.find(s => s.kind === 'clinic')?.price_tiyin ?? 0, doctor_id: d.id, doctor_ids: [d.id], scheduled_at: followUp, created_at: t, paid_at: t, completed_at: null,
      reg_number: nextReg(), last_seq: 0, patient_read_seq: 0, doctor_reads: {}, record_id: null, accept_due: null, refer_note: null, draft: null }
    db.consultations.push(visit)
  }
  notify('patient:' + c.patient_id, 'record.signed', 'Shifokor xulosasi tayyor', 'Ilovani ochib oʻqing', c.id)
  emit({ type: 'consultation.status', consultation_id: c.id })
  return { record_id: r.id, reg_number: c.reg_number, visit_at: visit?.scheduled_at ?? null }
}

/* ---------- video lessons ---------- */
/** Two devices of one account may watch at once (VIDEO_MAX_CONCURRENT_STREAMS); a device counts while it asked for
 *  something in the last STREAM_ACTIVE_MS. Stream tokens live STREAM_TTL_MS (short, so the player's renewal gets used). */
const MAX_STREAMS = 2
const STREAM_ACTIVE_MS = 30_000
const STREAM_TTL_MS = 3 * MIN
const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
const TOO_MANY = { code: 'too_many_streams', detail: 'Bu hisobdan bir vaqtda 2 ta qurilmada koʻrish mumkin.' }
const masked = (p: string) => { const d = p.replace(/\D/g, '').replace(/^998/, ''); return `+998 ${d.slice(0, 2)} *** ${d.slice(5, 7)} ${d.slice(7, 9)}` }
/** Anyone signed in and active may watch (no subscription yet); the admin also previews unpublished videos. */
function viewer(): { account: string; mark: string; admin: boolean } {
  const s = session()
  if (s?.type === 'patient') { const p = me(); return { account: 'patient:' + p.id, mark: `${p.full_name} · ${masked(p.phone)}`, admin: false } }
  if (s?.type === 'doctor') { const d = meDoctor(); return { account: 'doctor:' + d.id, mark: `${d.full_name} · ${masked(d.phone)}`, admin: false } }
  if (s?.type === 'admin') { const a = meAdmin(); return { account: 'admin:' + a.id, mark: `${a.full_name} · ${masked(a.phone)}`, admin: true } }
  return fail(401, 'not_authenticated', 'Avval tizimga kiring.')
}
/** This browser tab (or the installed app) as one "device" of the account. */
function deviceId() {
  const store = loginStore()
  let id = store.getItem('drn-mock-device')
  if (!id) { id = uid(); try { store.setItem('drn-mock-device', id) } catch { /* private mode */ } }
  return id
}
const activeDevices = (account: string, now: number) =>
  [...new Set(db.streams.filter(s => s.account === account && s.expires_at > now && now - s.seen_at < STREAM_ACTIVE_MS).map(s => s.device))]
/** Every request to the mock stream: the token must be known and fresh; a device that went quiet while two others
 *  started watching gets 409 too_many_streams on its next segment, like on the real server. */
function streamVerdict(videoId: string, token: string): StreamVerdict {
  db = load()
  const now = Date.now()
  const s = token ? db.streams.find(x => x.token === token) : undefined
  if (!s) return { status: 401, code: 'not_authenticated', detail: 'Stream tokeni notoʻgʻri.' }
  if (s.video_id !== videoId) return { status: 403, code: 'forbidden', detail: 'Bu token boshqa video uchun.' }
  if (s.expires_at <= now) return { status: 403, code: 'stream_token_expired', detail: 'Stream tokeni eskirgan.' }
  const v = db.videos.find(x => x.id === videoId)
  /* manual payment: the patient's month of a paid section is checked on the stream requests too (it may end mid-lesson) */
  const sec = v ? db.video_sections.find(x => x.id === v.section_id) : undefined
  if (sec && s.account.startsWith('patient:') && payMode() === 'manual' && !accessOf(sec, s.account.slice(8)).active) {
    return { status: 403, code: 'subscription_required', detail: 'Bu boʻlim darslari oylik obuna bilan ochiladi.' }
  }
  if (now - s.seen_at >= STREAM_ACTIVE_MS && activeDevices(s.account, now).filter(d => d !== s.device).length >= MAX_STREAMS) return { status: 409, ...TOO_MANY }
  s.seen_at = now
  save()
  return { status: 200, seconds: v?.duration_seconds ?? 60 }
}
const bySort = <T extends { sort_order: number; created_at: string }>(a: T, b: T) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
const watchable = (sid: string) => db.videos.filter(v => v.section_id === sid && v.status === 'ready' && v.is_published).sort(bySort)
const sectionOut = (s: VideoSectionRow): VideoSection => ({ id: s.id, title: s.title, description: s.description, image: s.image, price_tiyin: s.price_tiyin, video_count: watchable(s.id).length })
const adminSectionOut = (s: VideoSectionRow): AdminVideoSection => ({ ...s, video_count: db.videos.filter(v => v.section_id === s.id).length })
const itemOut = (v: VideoRow): VideoItem => ({ id: v.id, title: v.title, description: v.description, thumbnail: v.thumbnail, duration_seconds: v.duration_seconds })
function videoOut(v: VideoRow): AdminVideo {
  const { queued_at: _q, processing_at: _p, probed_seconds: _s, ...out } = v; void _q; void _p; void _s
  return { ...out, renditions: [...out.renditions] }
}
function checkSection(x: Partial<VideoSectionInput>) {
  if (x.title !== undefined && (x.title.trim().length < 2 || x.title.trim().length > 150)) fail(422, 'validation_error', 'Boʻlim nomi 2–150 belgi boʻlsin.')
  if (x.description && x.description.length > 2000) fail(422, 'validation_error', 'Tavsif 2000 belgidan oshmasin.')
  if (x.price_tiyin !== undefined && (!Number.isInteger(x.price_tiyin) || x.price_tiyin < 0)) fail(422, 'validation_error', 'Narx manfiy boʻlmaydi.')
  if (x.sort_order !== undefined && (!Number.isInteger(x.sort_order) || Math.abs(x.sort_order) > 1_000_000)) fail(422, 'validation_error', 'Tartib raqami notoʻgʻri.')
}
function checkVideo(x: Partial<VideoInput>) {
  if (x.title !== undefined && (x.title.trim().length < 2 || x.title.trim().length > 200)) fail(422, 'validation_error', 'Video nomi 2–200 belgi boʻlsin.')
  if (x.description && x.description.length > 5000) fail(422, 'validation_error', 'Tavsif 5000 belgidan oshmasin.')
  if (x.sort_order !== undefined && (!Number.isInteger(x.sort_order) || Math.abs(x.sort_order) > 1_000_000)) fail(422, 'validation_error', 'Tartib raqami notoʻgʻri.')
}
/** Section images and thumbnails: JPEG, PNG or WEBP up to 5 MB (the type is read from the content on the server). */
async function imageData(file: File, onProgress?: (pct: number) => void): Promise<string> {
  if (!PHOTO_TYPES.includes(file.type)) fail(415, 'unsupported_file_type', 'Faqat JPEG, PNG yoki WEBP rasm yuklang.')
  if (file.size > PHOTO_MAX) fail(413, 'file_too_large', 'Rasm 5 MB dan katta.')
  /* the mock keeps images in localStorage (about 5 MB in all): a big one is stored at most 640 px wide */
  let url = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(file) })
  if (file.size > 120_000) {
    try {
      const bmp = await createImageBitmap(file)
      const k = Math.min(1, 640 / bmp.width), c = document.createElement('canvas')
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
      c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
      bmp.close()
      url = c.toDataURL('image/jpeg', 0.82)
    } catch { /* keep the original */ }
  }
  for (const pct of [30, 65, 90]) { await delay(110); onProgress?.(pct) }
  return url
}
const findSection = (id: string) => db.video_sections.find(s => s.id === id) ?? fail(404, 'not_found', 'Boʻlim topilmadi.')
const findVideo = (id: string) => db.videos.find(v => v.id === id) ?? fail(404, 'not_found', 'Video topilmadi.')

/* tus (Admin: video yuklash): the same rules and answers as the server, over mockTusStack. The "network" carries
   TUS_SPEED bytes a second and drops while the browser is offline, so pause, retry and resume can be tried. */
const TUS_BASE = 'https://mock.drnazirjonov.local/api/v1'
const TUS_SPEED = 12 * 1024 * 1024
const TUS = { 'Tus-Resumable': '1.0.0' }
const online = () => typeof navigator === 'undefined' || navigator.onLine !== false
function tusMeta(h: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const pair of (h ?? '').split(',')) {
    const [k, v] = pair.trim().split(' ')
    if (!k) continue
    try { out[k] = v ? new TextDecoder().decode(Uint8Array.from(atob(v), ch => ch.charCodeAt(0))) : '' } catch { out[k] = '' }
  }
  return out
}
/** The length of an uploaded video, read from its first chunk on this device (works for most phone and camera files). */
function probeSeconds(blob: Blob): Promise<number | null> {
  return new Promise(done => {
    const v = document.createElement('video'), url = URL.createObjectURL(blob)
    const end = (s: number | null) => { clearTimeout(t); URL.revokeObjectURL(url); v.removeAttribute('src'); done(s) }
    const t = setTimeout(() => end(null), 2500)
    v.preload = 'metadata'
    v.onloadedmetadata = () => end(Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : null)
    v.onerror = () => end(null)
    v.src = url
  })
}
async function tusHandle(c: TusCall): Promise<TusReply> {
  if (!online()) throw new Error('offline')
  const path = new URL(c.url).pathname
  const create = path.match(/\/admin\/videos\/([^/]+)\/upload\/$/)
  const one = path.match(/\/admin\/video-uploads\/([^/]+)\/$/)
  const reply = (status: number, headers: Record<string, string> = {}): TusReply => ({ status, headers: { ...TUS, ...headers } })
  try {
    if (c.headers['tus-resumable'] !== '1.0.0') fail(412, 'tus_resumable_required', 'Tus-Resumable: 1.0.0 sarlavhasi yoʻq.')
    if (c.method === 'POST' && create) {
      return await call(() => {
        meAdmin()
        const v = findVideo(create[1])
        if (v.status === 'ready' || v.status === 'processing') fail(409, 'invalid_state', 'Video tayyor yoki qayta ishlanmoqda: yangi fayl yuklab boʻlmaydi.')
        const length = Number(c.headers['upload-length'])
        if (!Number.isInteger(length) || length <= 0) fail(422, 'validation_error', 'Upload-Length kerak.')
        if (length > VIDEO_MAX_BYTES) fail(413, 'file_too_large', 'Fayl 5 GB dan katta.')
        tusMeta(c.headers['upload-metadata'])
        db.uploads = db.uploads.filter(u => u.video_id !== v.id) /* the previous session is cancelled */
        const u: UploadRow = { id: uid(), video_id: v.id, length, offset: 0, created_at: Date.now(), probed_seconds: null }
        db.uploads.push(u)
        Object.assign(v, { status: 'uploading', progress: 0, error: null, source_size: length, updated_at: iso(Date.now()) })
        return reply(201, { Location: `${TUS_BASE}/admin/video-uploads/${u.id}/` })
      }, 120)
    }
    if (!one) fail(404, 'not_found', 'Topilmadi.')
    const uid_ = one![1]
    const upload = () => db.uploads.find(u => u.id === uid_) ?? fail(404, 'not_found', 'Yuklash topilmadi yoki bekor qilingan.')
    if (c.method === 'HEAD') return await call(() => { meAdmin(); const u = upload(); return reply(200, { 'Upload-Offset': String(u.offset), 'Upload-Length': String(u.length), 'Cache-Control': 'no-store' }) }, 90)
    if (c.method === 'DELETE') {
      return await call(() => {
        meAdmin(); const u = upload()
        db.uploads = db.uploads.filter(x => x !== u)
        const v = db.videos.find(x => x.id === u.video_id)
        if (v?.status === 'uploading') Object.assign(v, { status: 'awaiting_upload', progress: 0, updated_at: iso(Date.now()) })
        return reply(204)
      }, 120)
    }
    if (c.method === 'PATCH') {
      if (c.headers['content-type'] !== 'application/offset+octet-stream') fail(415, 'unsupported_media_type', 'Content-Type: application/offset+octet-stream boʻlsin.')
      const at = Number(c.headers['upload-offset'])
      const size = c.body?.size ?? 0
      await call(() => { meAdmin(); const u = upload(); if (u.offset !== at) fail(409, 'offset_mismatch', 'Upload-Offset mos kelmadi.'); if (at + size > u.length) fail(413, 'file_too_large', 'Fayl eʼlon qilingan hajmdan katta.') }, 40)
      /* the bytes travel: progress, pause (abort) and a dropped connection */
      for (let sent = 0; sent < size;) {
        await new Promise(r => setTimeout(r, 100))
        if (c.signal.aborted) throw new Error('aborted')
        if (!online()) throw new Error('offline')
        sent = Math.min(size, sent + TUS_SPEED / 10)
        c.onProgress(sent)
      }
      const seconds = at === 0 && c.body ? await probeSeconds(c.body) : null
      return await call(() => {
        meAdmin(); const u = upload()
        if (u.offset !== at) fail(409, 'offset_mismatch', 'Upload-Offset mos kelmadi.')
        u.offset += size
        if (seconds) u.probed_seconds = seconds
        const v = db.videos.find(x => x.id === u.video_id)
        if (u.offset >= u.length) {
          db.uploads = db.uploads.filter(x => x !== u)
          if (v) Object.assign(v, { status: 'queued', progress: 0, queued_at: Date.now(), probed_seconds: u.probed_seconds, attempts: v.attempts + 1, updated_at: iso(Date.now()) })
        }
        return reply(204, { 'Upload-Offset': String(u.offset) })
      }, 40)
    }
    return fail(405, 'method_not_allowed', 'Bu amal qoʻllanmaydi.')
  } catch (e) {
    if (isApiError(e)) return { status: e.status, headers: TUS, body: JSON.stringify(e.body) }
    throw e
  }
}
const tusStack = mockTusStack(tusHandle)
/** Where tus-js-client sends a video file: the creation URL, the HTTP stack (the mock's own), and the token to send. */
export interface TusTarget { endpoint: string; httpStack?: HttpStack; token: () => Promise<string | null>; renew: () => Promise<boolean> }

export const mock = {
  auth: {
    /** POST /auth/patient/login/ — 5 failed attempts in 15 minutes lock the phone. */
    login: (phone: string, password: string, totp?: string) => call((): Session | { totp_required: true } => {
      const p = db.patients.find(x => x.phone === phone)
      checkLogin(phone, !!p && p.password === password)
      if (!p!.is_active) fail(403, 'account_closed', 'Hisob yopilgan. Qayta ochish uchun klinikaga murojaat qiling.')
      if (p!.totp_enabled && !totp) return { totp_required: true }
      if (p!.totp_enabled && !/^\d{6}$/.test(totp ?? '')) fail(401, 'invalid_totp', 'Kod notoʻgʻri.')
      setSession({ type: 'patient', id: p!.id })
      return { account_type: 'patient', access_token: 'mock' }
    }),
    /** POST /auth/doctor/login/ — same rules, the doctors table. */
    doctorLogin: (phone: string, password: string, totp?: string) => call((): Session | { totp_required: true } => {
      const d = db.doctors.find(x => x.phone === phone)
      checkLogin(phone, !!d && d.password === password)
      if (!d!.is_active) fail(403, 'account_inactive', 'Hisob faol emas. Admin bilan bogʻlaning.')
      if (d!.totp_enabled && !totp) return { totp_required: true }
      if (d!.totp_enabled && !/^\d{6}$/.test(totp ?? '')) fail(401, 'invalid_totp', 'Kod notoʻgʻri.')
      setSession({ type: 'doctor', id: d!.id }); db.doctor_seen_at = Date.now()
      return { account_type: 'doctor', access_token: 'mock' }
    }),
    /** POST /auth/patient/register/ — the phone is not verified. */
    register: (input: RegisterInput) => call((): Session => {
      if (!PHONE_RE.test(input.phone)) fail(422, 'phone_invalid', 'Raqam toʻliq emas: 9 ta raqam kiriting.')
      if (input.password.length < 8) fail(422, 'password_short', 'Parol kamida 8 belgidan iborat boʻlsin.')
      if (!input.consent) fail(422, 'consent_required', 'Davom etish uchun rozilikni belgilang.')
      if (db.patients.some(x => x.phone === input.phone)) fail(409, 'phone_taken', 'Bu raqam bilan hisob bor. Kiring yoki parolni tiklang.')
      const p: PatientRow = { id: 'p-' + uid(), full_name: input.full_name.trim(), phone: input.phone, birth_date: input.birth_date, gender: input.gender,
        totp_enabled: false, is_active: true, consent_version: 1, consent_accepted_at: iso(Date.now()), password: input.password }
      db.patients.push(p)
      setSession({ type: 'patient', id: p.id })
      return { account_type: 'patient', access_token: 'mock' }
    }),
    /** POST /auth/password/reset/ — the one-time code comes from the clinic admin, valid 15 minutes. */
    resetPassword: (phone: string, code: string, password: string, account: 'patient' | 'doctor' = 'patient') => call(() => {
      const acc = account === 'doctor' ? db.doctors.find(x => x.phone === phone) : db.patients.find(x => x.phone === phone)
      if (!acc || code !== TEST_LOGIN.resetCode) fail(400, 'invalid_code', 'Kod notoʻgʻri yoki eskirgan. Klinikadan yangi kod soʻrang.')
      if (password.length < 8) fail(422, 'password_short', 'Parol kamida 8 belgidan iborat boʻlsin.')
      acc!.password = password
      return { ok: true }
    }),
    logout: () => call(() => { setSession(null); return { ok: true } }, 150),
    /** POST /auth/admin/login/ — the admins table. */
    adminLogin: (phone: string, password: string) => call((): Session => {
      const a = db.admins.find(x => x.phone === phone)
      checkLogin(phone, !!a && a.password === password)
      setSession({ type: 'admin', id: a!.id })
      return { account_type: 'admin', access_token: 'mock' }
    }),
    sessionType: (): 'patient' | 'doctor' | 'admin' | null => session()?.type ?? null,
  },
  /** Telegram Mini App ("Telegram" in openapi.json). */
  telegram: {
    /** Mini App opened: the saved token first (the real app sends its refresh token), else initData —
     *  404 telegram_not_linked (patient), 401 telegram_relogin_required (doctor: not linked or 30 days since the password), 401 invalid_telegram_data. */
    signIn: (account: TelegramAccount, initData: string, saved: string | null) => call((): Session => {
      const m = saved?.match(/^mock:(patient|doctor):(.+)$/)
      if (m && m[1] === account) {
        const ok = account === 'patient' ? db.patients.some(p => p.id === m[2] && p.is_active) : db.doctors.some(d => d.id === m[2] && d.is_active)
        if (ok) { setSession({ type: account, id: m[2] }); return { account_type: account, access_token: 'mock' } }
      }
      const tgId = tgUser(initData) ?? fail(401, 'invalid_telegram_data', TG_STALE)
      const link = db.tg_links.find(l => l.account_type === account && l.tg_user_id === tgId)
      if (!link) return account === 'patient' ? fail(404, 'telegram_not_linked', 'Telegram hisobingizga ulanmagan.') : fail(401, 'telegram_relogin_required', 'Shifokor hisobingiz bilan kiring.')
      if (account === 'doctor' && Date.now() - link.confirmed_at > 30 * DAY) fail(401, 'telegram_relogin_required', 'Xavfsizlik uchun 30 kunda bir marta parol bilan kiring.')
      const acc = account === 'patient' ? db.patients.find(p => p.id === link.account_id) : db.doctors.find(d => d.id === link.account_id)
      if (!acc) return fail(404, 'telegram_not_linked', 'Telegram hisobingizga ulanmagan.')
      if (!acc.is_active) fail(403, account === 'patient' ? 'account_closed' : 'account_inactive', account === 'patient' ? 'Hisob yopilgan. Qayta ochish uchun klinikaga murojaat qiling.' : 'Hisob faol emas. Admin bilan bogʻlaning.')
      setSession({ type: account, id: link.account_id })
      if (account === 'doctor') db.doctor_seen_at = Date.now()
      return { account_type: account, access_token: 'mock' }
    }),
    /** What the Mini App keeps in CloudStorage (the real one keeps the refresh token). */
    token: (): string | null => { const s = session(); return s ? `mock:${s.type}:${s.id}` : null },
    /** GET /me/telegram/ */
    status: () => call((): TelegramStatus => { const s = tgMe(); return tgStatus(tgLinkOf(s), s.type) }, 120),
    /** POST /me/telegram/ — the password again (no TOTP); one Telegram per account, one account per Telegram and bot. */
    link: (initData: string, password: string) => call((): TelegramStatus => {
      const s = tgMe()
      const acc = s.type === 'patient' ? db.patients.find(p => p.id === s.id) : db.doctors.find(d => d.id === s.id)
      if (!acc || acc.password !== password) fail(401, 'invalid_credentials', 'Parol notoʻgʻri.')
      const tgId = tgUser(initData) ?? fail(401, 'invalid_telegram_data', TG_STALE)
      if (db.tg_links.some(l => l.account_type === s.type && l.tg_user_id === tgId && l.account_id !== s.id)) fail(409, 'telegram_already_linked', 'Bu Telegram boshqa hisobga ulangan.')
      const old = tgLinkOf(s)
      if (old) Object.assign(old, { tg_user_id: tgId, confirmed_at: Date.now() })
      else db.tg_links.push({ account_type: s.type, account_id: s.id, tg_user_id: tgId, notify: true, can_write: false, confirmed_at: Date.now() })
      return tgStatus(tgLinkOf(s), s.type)
    }),
    /** PATCH /me/telegram/ — bot messages on or off; can_write after requestWriteAccess. */
    update: (p: { notify?: boolean; can_write?: boolean }) => call((): TelegramStatus => {
      const s = tgMe()
      const l = tgLinkOf(s) ?? fail(404, 'telegram_not_linked', 'Telegram ulanmagan.')
      if (p.notify !== undefined) l.notify = p.notify
      if (p.can_write !== undefined) l.can_write = p.can_write
      return tgStatus(l, s.type)
    }),
    /** DELETE /me/telegram/ */
    unlink: () => call(() => { const s = tgMe(); db.tg_links = db.tg_links.filter(l => l !== tgLinkOf(s)); return { ok: true } }),
  },
  me: {
    get: () => call(() => patientOut(me()), 150),
    update: (patch: { full_name: string; birth_date: string }) => call(() => { const p = me(); p.full_name = patch.full_name.trim(); p.birth_date = patch.birth_date; return patientOut(p) }),
    close: () => call(() => { const p = me(); p.is_active = false; setSession(null); return { ok: true } }),
    totpSetup: () => call(() => ({ secret: 'JBSW Y3DP EHPK 3PXP' })),
    totpEnable: (code: string) => call(() => { if (!/^\d{6}$/.test(code)) fail(422, 'invalid_totp', '6 xonali kodni kiriting.'); const p = me(); p.totp_enabled = true; return patientOut(p) }),
    totpDisable: () => call(() => { const p = me(); p.totp_enabled = false; return patientOut(p) }),
  },
  services: { list: () => call(() => db.services.filter(s => s.is_active).map(serviceOut), 120) },
  doctors: { list: () => call(() => db.doctors.filter(d => d.is_active).map(pub), 150) },
  consultations: {
    list: () => call(() => { const p = me(); return db.consultations.filter(c => c.patient_id === p.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(consultationOut) }, 200),
    get: (id: string) => call(() => consultationOut(own(id)), 150),
    /** POST /consultations/ — status pending_payment; one open order per service. */
    create: (service_id: string, complaint: string) => call(() => {
      const p = me()
      const svc = db.services.find(s => s.id === service_id && s.is_active) ?? fail(404, 'service_not_found', 'Xizmat topilmadi.')
      if (complaint.trim().length < 3) fail(422, 'complaint_required', 'Shikoyatingizni qisqa yozing.')
      const open = db.consultations.find(c => c.patient_id === p.id && c.service_id === service_id && c.status === 'pending_payment')
      if (open) { open.complaint = complaint.trim(); return consultationOut(open) }
      const c: ConsultationRow = { id: 'c-' + uid(), patient_id: p.id, kind: 'online', parent_id: null, service_id, status: 'pending_payment', outcome: null, cancel_reason: null,
        complaint: complaint.trim(), price_tiyin: svc.price_tiyin, doctor_id: null, doctor_ids: [], scheduled_at: null, created_at: iso(Date.now()), paid_at: null,
        completed_at: null, reg_number: null, last_seq: 0, patient_read_seq: 0, doctor_reads: {}, record_id: null, accept_due: null, refer_note: null, draft: null }
      db.consultations.push(c)
      emit({ type: 'consultation.status', consultation_id: c.id })
      return consultationOut(c)
    }),
    /** POST /consultations/{id}/cancel/ — only before the chat starts; an active Payme transaction blocks it.
     *  A receipt waiting or approved becomes refund_pending: the admin returns the money. */
    cancel: (id: string) => call(() => {
      const c = own(id)
      if (!['pending_payment', 'paid'].includes(c.status)) fail(409, 'chat_started', 'Suhbat boshlangan: endi bekor qilib boʻlmaydi.')
      const active = db.payments.find(x => x.consultation_id === id && x.status === 'pending' && x.provider_active)
      if (active) fail(409, 'payment_in_progress', 'Payme sahifasida toʻlov boshlangan. Hozir bekor qilib boʻlmaydi.')
      db.payments.filter(x => x.consultation_id === id && x.status === 'pending').forEach(x => { x.status = 'cancelled'; x.complete_due = null })
      const r = lastReceipt(id)
      const refund = r?.status === 'pending' || r?.status === 'approved'
      if (r && refund) { r.status = 'refund_pending'; r.updated_at = iso(Date.now()) }
      c.status = 'cancelled'; c.cancel_reason = c.paid_at || refund ? 'refund' : 'patient'
      emit({ type: 'consultation.status', consultation_id: c.id })
      return consultationOut(c)
    }),
    /** POST /consultations/{id}/read/ — the patient's or this doctor's last read seq. */
    markRead: (id: string, seq: number) => call(() => {
      const { c, who } = access(id)
      if (who.type === 'patient') { if (seq > c.patient_read_seq) { c.patient_read_seq = Math.min(seq, c.last_seq); emit({ type: 'message.read', consultation_id: c.id, read_seq: c.patient_read_seq, by: 'patient' }) } }
      else if (seq > (c.doctor_reads[who.id] ?? 0)) { c.doctor_reads[who.id] = Math.min(seq, c.last_seq); emit({ type: 'message.read', consultation_id: c.id, read_seq: c.doctor_reads[who.id], by: 'doctor' }) }
      return { ok: true }
    }, 60),
  },
  payments: {
    /** POST /consultations/{id}/payments/ — returns the provider checkout link.
     *  Demo, for now (2026-11-18): no IKPU check and the "webhook" lands at once, so pressing pay means paid.
     *  The real server still requires IKPU and the package code; set MOCK_INSTANT_PAY to false to mirror it again. */
    create: (consultation_id: string, provider: PaymentProvider) => call((): Payment => {
      const c = own(consultation_id)
      if (payMode() === 'manual') fail(409, 'online_payment_disabled', 'Onlayn toʻlov oʻchirilgan: kartaga oʻtkazib, chekni yuboring.')
      if (c.status !== 'pending_payment') fail(409, 'not_payable', 'Bu buyurtma toʻlovni kutmayapti.')
      const svc = db.services.find(s => s.id === c.service_id)
      if (!MOCK_INSTANT_PAY && svc && (!svc.ikpu_code || !svc.package_code)) fail(409, 'fiscal_data_missing', 'Xizmatda fiskal maʼlumot (IKPU va qadoq kodi) yoʻq. Administratorga murojaat qiling.')
      const p: PaymentRow = { id: 'pay-' + uid(), order_no: 'O-' + c.id.slice(-6), consultation_id: c.id, provider, amount_tiyin: c.price_tiyin, status: 'pending', paid_at: null,
        checkout_url: provider === 'payme' ? 'https://checkout.paycom.uz/' : 'https://my.click.uz/services/pay', provider_active: provider === 'payme', complete_due: Date.now() + (MOCK_INSTANT_PAY ? 0 : 3000) }
      p.created_at = iso(Date.now())
      db.payments.push(p)
      const { provider_active: _a, complete_due: _d, ...out } = p; void _a; void _d
      return out
    }),
    get: (id: string) => call((): Payment => {
      const p = db.payments.find(x => x.id === id) ?? fail(404, 'not_found', 'Toʻlov topilmadi.')
      own(p.consultation_id)
      const { provider_active: _a, complete_due: _d, ...out } = p; void _a; void _d
      return out
    }, 120),
    /** GET /payment-info/ — the mode, the clinic card and the chat limit before approval. */
    info: () => call((): PaymentInfo => {
      if (!session()) fail(401, 'not_authenticated', 'Qayta kiring.')
      const s = db.payment_settings
      return payMode() === 'online' ? { mode: 'online', card_number: null, card_holder: null, chat_message_limit: 0 } : { mode: 'manual', card_number: s.card_number, card_holder: s.card_holder, chat_message_limit: s.chat_message_limit }
    }, 120),
    /** GET /consultations/{id}/manual-payment/ — the latest receipt and the messages left before approval. */
    manual: (cid: string) => call((): ConsultationPayState => {
      const c = own(cid)
      if (payMode() !== 'manual') fail(409, 'manual_payment_disabled', 'Serverda onlayn toʻlov rejimi.')
      const r = lastReceipt(cid)
      return { payment: r ? manualOut(r) : null, messages_left: messagesLeft(c) }
    }, 140),
    /** POST /consultations/{id}/manual-payment/ (multipart `file`) — a receipt for the chief to check. */
    submitReceipt: async (cid: string, file: File, onProgress?: (pct: number | null) => void): Promise<ManualPayment> => {
      checkReceipt(file)
      const data = await receiptData(file), hash = await fileHash(file)
      for (const pct of [25, 60, 90]) { await delay(120); onProgress?.(pct) }
      return call((): ManualPayment => {
        const c = own(cid)
        if (payMode() !== 'manual') fail(409, 'manual_payment_disabled', 'Serverda onlayn toʻlov rejimi.')
        if (!db.payment_settings.card_number) fail(409, 'payment_card_not_configured', 'Toʻlov vaqtincha mavjud emas, klinikaga murojaat qiling.')
        if (c.status !== 'pending_payment' || c.price_tiyin <= 0) fail(409, 'payment_not_required', 'Bu buyurtma toʻlovni kutmayapti.')
        if (lastReceipt(cid)?.status === 'pending') fail(409, 'receipt_pending', 'Chek tekshirilmoqda: javobni kuting.')
        const r = newReceipt({ patient_id: c.patient_id, target: 'consultation', cid, sid: null, amount: c.price_tiyin, file, data, hash })
        notify('doctor:' + chief().id, 'manual_payment.submitted', 'Yangi toʻlov cheki', 'Ilovani ochib koʻring', cid)
        emit({ type: 'consultation.status', consultation_id: cid })
        onProgress?.(100)
        return manualOut(r)
      }, 200)
    },
    /** GET /manual-payments/{id}/receipt/ — the file, for its patient, the chief (consultation receipts) and the admin; others get 404. */
    receipt: async (id: string): Promise<Blob> => {
      const url = await call((): string => {
        const s = session(), r = db.manual_payments.find(x => x.id === id)
        const allowed = !!r && !!s && (s.type === 'admin' || (s.type === 'patient' && r.patient_id === s.id) || (s.type === 'doctor' && r.target === 'consultation' && !!db.doctors.find(d => d.id === s.id)?.is_chief))
        if (!allowed || !r!.receipt) fail(404, 'not_found', 'Chek fayli topilmadi.')
        return r!.receipt
      }, 160)
      try { return await (await fetch(url)).blob() } catch { return fail(404, 'not_found', 'Chek fayli bu qurilmada saqlanmagan.') }
    },
  },
  messages: {
    /** GET /consultations/{id}/messages/?after_seq= — any participant. */
    list: (cid: string, after_seq = 0) => call(() => { access(cid); return db.messages.filter(m => m.consultation_id === cid && m.seq > after_seq).sort((a, b) => a.seq - b.seq).map(m => ({ ...m, edited_at: m.edited_at ?? null, deleted_at: m.deleted_at ?? null })) }, 160),
    /** PATCH /consultations/{id}/messages/{mid}/ — the patient's own text, within 1 minute, while the chat is open. */
    edit: (cid: string, mid: number, body: string) => call((): Message => {
      const m = amendable(cid, mid)
      if (m.kind !== 'text') fail(409, 'not_editable', 'Faqat matnli xabarni tahrirlash mumkin.')
      const text = body.trim()
      if (!text) fail(422, 'empty', 'Xabar boʻsh boʻlmasin.')
      m.body = text.slice(0, 4000); m.edited_at = iso(Date.now())
      emit({ type: 'message.updated', consultation_id: cid, message_id: m.id })
      return { ...m, deleted_at: null }
    }, 220),
    /** DELETE /consultations/{id}/messages/{mid}/ — the patient's own message of any kind, within 1 minute; only the mark stays. */
    remove: (cid: string, mid: number) => call(() => {
      const m = amendable(cid, mid)
      m.body = null; m.file = null; m.deleted_at = iso(Date.now())
      emit({ type: 'message.deleted', consultation_id: cid, message_id: m.id })
      return { ok: true }
    }, 220),
    /** POST /consultations/{id}/messages/ — the patient from paid on, a doctor while in_progress; read-only after completed.
     *  Manual payment: before approval (pending_payment) the patient sends up to chat_message_limit messages. A repeated client_msg_id
     *  (a retry after a dropped connection) returns the message already there, whatever the limit. */
    send: (cid: string, input: { client_msg_id: string; kind: 'text' | 'voice' | 'file'; body?: string; file?: FileMeta }) => call(() => {
      const { c, who } = access(cid)
      const dup = db.messages.find(m => m.consultation_id === cid && m.client_msg_id === input.client_msg_id)
      if (dup) return dup
      const beforePay = who.type === 'patient' && c.status === 'pending_payment' && payMode() === 'manual'
      const open = who.type === 'patient' ? ['paid', 'in_progress'].includes(c.status) || beforePay : c.status === 'in_progress'
      if (!open) fail(409, 'chat_closed', c.status === 'completed' ? 'Konsultatsiya yakunlangan: suhbat faqat oʻqish uchun.' : who.type === 'patient' ? 'Suhbat toʻlovdan keyin ochiladi.' : 'Avval bemorni qabul qiling.')
      if (beforePay && !messagesLeft(c)) fail(409, 'chat_limit_reached', 'Toʻlov tasdiqlangach yozishingiz mumkin.')
      if (input.file?.id) heldFiles.get(cid)?.delete(input.file.id)
      if (who.type === 'patient') { const p = me(); return addMessage(c, 'patient', p.id, p.full_name, input.kind, input.body?.trim() || null, input.file ?? null, input.client_msg_id) }
      const d = meDoctor()
      if (!c.doctor_ids.includes(d.id)) fail(403, 'forbidden', 'Bu bemor sizga biriktirilmagan.')
      return addMessage(c, 'doctor', d.id, d.full_name, input.kind, input.body?.trim() || null, input.file ?? null, input.client_msg_id)
    }, 380),
  },
  files: {
    /** POST /files/ — JPEG, PNG, WEBP, PDF, AAC/M4A, Ogg/Opus; 25 MB. */
    /* Small files (voice notes, photos) are kept as data: URLs so they still open after a reload and in the other tab;
       a blob: link only lives as long as the page that made it. */
    upload: async (file: File, consultationId: string, onProgress?: (pct: number | null) => void) => {
      const url = file.size <= 1_500_000 ? await new Promise<string>(res => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(URL.createObjectURL(file)); r.readAsDataURL(file) }) : URL.createObjectURL(file)
      for (const pct of [20, 55, 85, 100]) { await delay(90); onProgress?.(pct) }
      return call((): FileMeta => {
        if (!consultationId) fail(422, 'validation_error', 'consultation_id kerak.')
        const { c, who } = access(consultationId)
        const type = file.type.split(';')[0]
        const ok = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'audio/aac', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/webm'].includes(type)
        if (!ok) fail(415, 'file_type', 'Bu turdagi fayl qabul qilinmaydi: rasm yoki PDF yuboring.')
        if (file.size > 25 * 1024 * 1024) fail(413, 'file_too_large', 'Fayl 25 MB dan katta.')
        const id = 'f-' + uid()
        /* before approval an uploaded, not yet sent file holds a place: the next upload past the limit is refused (sending text is not) */
        if (who.type === 'patient' && c.status === 'pending_payment' && payMode() === 'manual') {
          const held = heldFiles.get(c.id) ?? new Set<string>()
          if (sentBeforePay(c) + held.size >= db.payment_settings.chat_message_limit) fail(409, 'chat_limit_reached', 'Toʻlov tasdiqlangach yozishingiz mumkin.')
          held.add(id); heldFiles.set(c.id, held)
        }
        return { id, name: file.name, mime: type, size: file.size, url }
      }, 600)
    },
    /** GET /files/{id}/ — mock files carry their own data:/blob: url; one without it is gone (a blob: link dies with its page). */
    download: (id: string, _onProgress?: (pct: number | null) => void): Promise<Blob> => call((): Blob => fail(404, 'not_found', `Fayl topilmadi (${id}).`), 120),
  },
  records: {
    /** GET /patients/{id}/history/ — only signed records reach the patient. */
    history: () => call(() => { const p = me(); const ids = db.consultations.filter(c => c.patient_id === p.id).map(c => c.id); return db.records.filter(r => ids.includes(r.consultation_id)).sort((a, b) => b.signed_at.localeCompare(a.signed_at)) }, 200),
    get: (id: string) => call(() => { const r = db.records.find(x => x.id === id) ?? fail(404, 'not_found', 'Xulosa topilmadi.'); access(r.consultation_id); return r }, 160),
  },
  notifications: {
    list: () => call(() => { const s = session(); const acc = s ? `${s.type}:${s.id}` : ''; return db.notifications.filter(n => n.account === acc).map(({ account: _a, ...n }) => { void _a; return n }) }, 160),
    unreadCount: () => call(() => { const s = session(); const acc = s ? `${s.type}:${s.id}` : ''; return db.notifications.filter(n => n.account === acc && !n.read_at).length }, 60),
    read: (id: string) => call(() => { const n = db.notifications.find(x => x.id === id); if (n && !n.read_at) n.read_at = iso(Date.now()); return { ok: true } }, 60),
  },
  /** Video lessons for anyone signed in (no subscription yet): sections, lessons, and the playback link. */
  videos: {
    /** GET /video-sections/ — active sections by sort_order; video_count = ready and published. Manual mode adds the patient's access. */
    sections: () => call((): VideoSection[] => {
      viewer()
      const p = manualPatient()
      return db.video_sections.filter(s => s.is_active).sort(bySort).map(s => (p ? { ...sectionOut(s), access: accessOf(s, p.id) } : sectionOut(s)))
    }, 180),
    /** GET /video-sections/{id}/ — only ready and published lessons; a hidden section is 404. Manual mode: without a paid month
     *  the lessons list is empty; a hidden section still opens for a patient whose month has not ended. */
    section: (id: string) => call((): VideoSectionDetail => {
      viewer()
      const p = manualPatient()
      const s = db.video_sections.find(x => x.id === id && (x.is_active || (!!p && accessOf(x, p.id).active && x.price_tiyin > 0))) ?? fail(404, 'not_found', 'Boʻlim topilmadi yoki yashirilgan.')
      if (!p) return { ...sectionOut(s), videos: watchable(s.id).map(itemOut) }
      const access = accessOf(s, p.id)
      return { ...sectionOut(s), access, videos: access.active ? watchable(s.id).map(itemOut) : [] }
    }, 160),
    /** POST /video-sections/{id}/manual-payment/ (multipart `file`) — a receipt for one month; the admin approves it. */
    submitReceipt: async (sid: string, file: File, onProgress?: (pct: number | null) => void): Promise<ManualPayment> => {
      checkReceipt(file)
      const data = await receiptData(file), hash = await fileHash(file)
      for (const pct of [25, 60, 90]) { await delay(120); onProgress?.(pct) }
      return call((): ManualPayment => {
        const p = me()
        if (payMode() !== 'manual') fail(409, 'manual_payment_disabled', 'Serverda onlayn toʻlov rejimi.')
        if (!db.payment_settings.card_number) fail(409, 'payment_card_not_configured', 'Toʻlov vaqtincha mavjud emas, klinikaga murojaat qiling.')
        const s = db.video_sections.find(x => x.id === sid && x.is_active) ?? fail(404, 'not_found', 'Boʻlim topilmadi yoki yashirilgan.')
        if (s.price_tiyin <= 0) fail(409, 'payment_not_required', 'Bu boʻlim bepul.')
        if (db.manual_payments.some(r => r.target === 'video_section' && r.section_id === sid && r.patient_id === p.id && r.status === 'pending')) fail(409, 'receipt_pending', 'Chek tekshirilmoqda: javobni kuting.')
        const r = newReceipt({ patient_id: p.id, target: 'video_section', cid: null, sid, amount: s.price_tiyin, file, data, hash })
        onProgress?.(100)
        return manualOut(r)
      }, 200)
    },
    /** GET /me/video-subscriptions/ — the patient's paid months, hidden sections included. */
    subscriptions: () => call((): VideoSubscription[] => {
      const p = me()
      return db.video_subs.filter(s => s.patient_id === p.id).map(s => {
        const sec = db.video_sections.find(x => x.id === s.section_id)
        return { section: { id: s.section_id, title: sec?.title ?? 'Boʻlim', image: sec?.image ?? null }, active_until: s.active_until, is_active: Date.parse(s.active_until) > Date.now() }
      }).sort((a, b) => b.active_until.localeCompare(a.active_until))
    }, 150),
    /** POST /videos/{id}/playback/ — ready and published (the admin previews any ready video); a third device gets 409 too_many_streams. */
    playback: (id: string) => call((): Playback => {
      const who = viewer()
      const v = db.videos.find(x => x.id === id)
      const sec = v ? db.video_sections.find(s => s.id === v.section_id) : undefined
      const p = manualPatient()
      const paid = !!p && !!sec && accessOf(sec, p.id).active
      if (!v || (!who.admin && (!v.is_published || (!sec?.is_active && !paid)))) fail(404, 'not_found', 'Video topilmadi.')
      if (p && !paid) fail(403, 'subscription_required', 'Bu boʻlim darslari oylik obuna bilan ochiladi.')
      if (v!.status !== 'ready') fail(409, 'video_not_ready', 'Video hali tayyor emas.')
      const now = Date.now(), device = deviceId()
      db.streams = db.streams.filter(s => s.expires_at > now)
      if (activeDevices(who.account, now).filter(d => d !== device).length >= MAX_STREAMS) fail(409, TOO_MANY.code, TOO_MANY.detail)
      db.streams = db.streams.filter(s => !(s.account === who.account && s.device === device))
      const token = uid().replace(/-/g, '')
      db.streams.push({ account: who.account, device, video_id: id, token, expires_at: now + STREAM_TTL_MS, seen_at: now })
      return { master_url: mockMasterUrl(id, token), expires_at: iso(now + STREAM_TTL_MS), watermark: who.mark, renditions: MOCK_RENDITIONS, playback_rates: PLAYBACK_RATES }
    }, 220),
    /** The stream itself (/stream/videos/…): an hls.js loader in the mock; the real server needs none. */
    streamLoader: (base: StreamLoaderClass): StreamLoaderClass | null => mockStreamLoader(base, streamVerdict),
  },
  doctor: {
    me: () => call(() => doctorMeOut(meDoctor()), 150),
    totpEnable: (code: string) => call(() => { if (!/^\d{6}$/.test(code)) fail(422, 'invalid_totp', '6 xonali kodni kiriting.'); const d = meDoctor(); d.totp_enabled = true; return doctorMeOut(d) }),
    totpDisable: () => call(() => { const d = meDoctor(); d.totp_enabled = false; return doctorMeOut(d) }),
    /** POST /me/photo/ — mirrors the server: JPEG, PNG or WEBP up to 5 MB; the photo is kept as a data: URL. */
    uploadPhoto: async (file: File, onProgress?: (pct: number) => void): Promise<DoctorMe> => {
      if (!PHOTO_TYPES.includes(file.type)) fail(415, 'unsupported_file_type', 'Faqat JPEG, PNG yoki WEBP rasm yuklang.')
      if (file.size > PHOTO_MAX) fail(413, 'file_too_large', 'Rasm 5 MB dan katta.')
      const url = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(file) })
      for (const pct of [25, 60, 90]) { await delay(120); onProgress?.(pct) }
      return call(() => { const d = meDoctor(); d.image = url; emit({ type: 'sync' }); onProgress?.(100); return doctorMeOut(d) }, 80)
    },
    /** DELETE /me/photo/ */
    deletePhoto: () => call(() => { const d = meDoctor(); d.image = null; emit({ type: 'sync' }); return doctorMeOut(d) }),
    /** GET /doctor/queue/ — the chief: new paid consultations; a specialist: referrals; both: chats and the clinic schedule. */
    queue: () => call((): DoctorQueue => {
      const d = meDoctor()
      const online = db.consultations.filter(c => c.kind === 'online')
      const out = (cs: ConsultationRow[]) => cs.map(c => caseOut(c, d.id))
      const mineActive = online.filter(c => c.status === 'in_progress' && c.doctor_ids.includes(d.id))
      const queue = d.is_chief
        ? online.filter(c => c.status === 'paid').sort((a, b) => (a.paid_at ?? '').localeCompare(b.paid_at ?? ''))
        : mineActive.filter(c => c.doctor_id === d.id && !db.messages.some(m => m.consultation_id === c.id && m.sender_type === 'doctor' && m.sender_id === d.id))
      const active = mineActive.filter(c => !queue.includes(c)).sort((a, b) => lastAt(b).localeCompare(lastAt(a)))
      const from = Date.now() - 7 * DAY, to = Date.now() + 21 * DAY
      const visits = db.consultations.filter(c => c.kind === 'clinic' && c.doctor_id === d.id && c.scheduled_at && Date.parse(c.scheduled_at) > from && Date.parse(c.scheduled_at) < to)
        .sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!))
      return { queue: out(queue), active: out(active), visits: out(visits) }
    }, 200),
    /** GET /doctor/payment-reviews/ — the chief only (others 403): consultation receipts waiting, oldest first (at most 200). */
    paymentReviews: () => call((): PaymentReview[] => {
      const d = meDoctor()
      if (!d.is_chief) fail(403, 'forbidden', 'Cheklarni faqat bosh shifokor koʻradi.')
      if (payMode() !== 'manual') fail(409, 'manual_payment_disabled', 'Serverda onlayn toʻlov rejimi.')
      return db.manual_payments.filter(r => r.target === 'consultation' && r.status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(0, 200).map(r => {
        const c = db.consultations.find(x => x.id === r.consultation_id), p = db.patients.find(x => x.id === r.patient_id), s = db.services.find(x => x.id === c?.service_id)
        return { id: r.id, consultation_id: r.consultation_id ?? '', patient: { id: r.patient_id, full_name: p?.full_name ?? '—' }, service: { id: s?.id ?? '', title: s?.name ?? 'Onlayn konsultatsiya' },
          amount_tiyin: r.amount_tiyin, receipt_mime: r.receipt_mime, created_at: r.created_at, duplicate: isDuplicate(r) }
      })
    }, 180),
    /** POST /doctor/payment-reviews/{id}/approve/ — the consultation becomes paid and joins the queue (then accept / refer as usual). */
    approvePayment: (id: string) => call((): ManualPayment => {
      const d = meDoctor()
      if (!d.is_chief) fail(403, 'forbidden', 'Cheklarni faqat bosh shifokor tasdiqlaydi.')
      const r = findReceipt(id)
      if (r.target !== 'consultation') fail(404, 'not_found', 'Chek topilmadi.')
      const c = db.consultations.find(x => x.id === r.consultation_id)
      if (r.status === 'pending' && c?.status !== 'pending_payment') fail(409, 'invalid_transition', 'Buyurtma bekor qilingan yoki muddati oʻtgan.')
      review(r, 'approved', ['doctor', d.id], null)
      const now = Date.now()
      Object.assign(c!, { status: 'paid', paid_at: iso(now), reg_number: nextReg(), accept_due: now + 15_000 })
      notify('patient:' + c!.patient_id, 'manual_payment.approved', 'Toʻlov tasdiqlandi', 'Ilovani ochib koʻring', c!.id)
      emit({ type: 'consultation.status', consultation_id: c!.id })
      return manualOut(r)
    }),
    /** POST /doctor/payment-reviews/{id}/reject/ {reason: 3–500} — the patient sees the reason in the app (not in the push). */
    rejectPayment: (id: string, reason: string) => call((): ManualPayment => {
      const d = meDoctor()
      if (!d.is_chief) fail(403, 'forbidden', 'Cheklarni faqat bosh shifokor koʻradi.')
      const text = reasonOf(reason)
      const r = findReceipt(id)
      if (r.target !== 'consultation') fail(404, 'not_found', 'Chek topilmadi.')
      const c = db.consultations.find(x => x.id === r.consultation_id)
      if (r.status === 'pending' && c?.status !== 'pending_payment') fail(409, 'invalid_transition', 'Buyurtma bekor qilingan yoki muddati oʻtgan.')
      review(r, 'rejected', ['doctor', d.id], text)
      notify('patient:' + c!.patient_id, 'manual_payment.rejected', 'Toʻlov tasdiqlanmadi', 'Ilovani ochib koʻring', c!.id)
      emit({ type: 'consultation.status', consultation_id: c!.id })
      return manualOut(r)
    }),
    get: (id: string) => call(() => { const { c, d } = mine(id); return caseOut(c, d.id) }, 120),
    /** POST /consultations/{id}/accept/ — the chief only; the case becomes in_progress with him. */
    accept: (id: string) => call(() => {
      const { c, d } = mine(id)
      if (!d.is_chief) fail(403, 'chief_only', 'Navbatdagi bemorni bosh shifokor qabul qiladi.')
      if (c.status !== 'paid' || c.kind !== 'online') fail(409, 'not_in_queue', 'Bu bemor navbatda emas.')
      c.status = 'in_progress'; c.doctor_id = d.id; c.doctor_ids = [d.id]; c.accept_due = null; c.doctor_reads[d.id] = c.last_seq
      notify('patient:' + c.patient_id, 'consultation.accepted', 'Shifokor suhbatni boshladi', 'Ilovani ochib oʻqing', c.id)
      emit({ type: 'consultation.status', consultation_id: c.id })
      return caseOut(c, d.id)
    }),
    /** POST /consultations/{id}/refer/ — doctor_id and a note; the specialist joins and sees the history. */
    refer: (id: string, to: string, note: string) => call(() => {
      const { c, d } = mine(id)
      if (!d.is_chief) fail(403, 'chief_only', 'Yoʻnaltirishni bosh shifokor qiladi.')
      if (c.status !== 'in_progress') fail(409, 'bad_state', 'Avval bemorni qabul qiling.')
      const spec = db.doctors.find(x => x.id === to && x.is_active && !x.is_chief) ?? fail(404, 'doctor_not_found', 'Mutaxassis topilmadi.')
      if (!c.doctor_ids.includes(spec.id)) c.doctor_ids.push(spec.id)
      c.doctor_id = spec.id; c.refer_note = note.trim() || null
      notify('patient:' + c.patient_id, 'consultation.referred', 'Sizga boshqa shifokor biriktirildi', 'Ilovani ochib oʻqing', c.id)
      notify('doctor:' + spec.id, 'consultation.referred', 'Yangi bemor yoʻnaltirildi', 'Bosh shifokordan', c.id)
      emit({ type: 'consultation.status', consultation_id: c.id })
      return caseOut(c, d.id)
    }),
    /** POST /consultations/{id}/start/ — the patient came to the clinic. */
    start: (id: string) => call(() => {
      const { c, d } = mine(id)
      if (c.kind !== 'clinic' || c.status !== 'paid') fail(409, 'bad_state', 'Bu koʻrik kutilayotgan holatda emas.')
      c.status = 'in_progress'
      emit({ type: 'consultation.status', consultation_id: c.id })
      return caseOut(c, d.id)
    }),
    /** POST /consultations/{id}/cancel/ with reason no_show. */
    noShow: (id: string) => call(() => {
      const { c, d } = mine(id)
      if (c.kind !== 'clinic' || c.status !== 'paid') fail(409, 'bad_state', 'Bu koʻrik kutilayotgan holatda emas.')
      c.status = 'cancelled'; c.cancel_reason = 'no_show'
      emit({ type: 'consultation.status', consultation_id: c.id })
      return caseOut(c, d.id)
    }),
    /** GET /consultations/{id}/record/ — the draft; the patient never sees it. */
    draft: (id: string) => call((): RecordDraft => {
      const { c } = mine(id)
      return c.draft ?? { complaints: c.complaint, anamnesis: '', diagnosis_code: '', diagnosis_text: '', treatment: '', saved_at: null }
    }, 120),
    /** PUT /consultations/{id}/record/ */
    saveDraft: (id: string, d: Omit<RecordDraft, 'saved_at'>) => call((): RecordDraft => {
      const { c } = mine(id)
      if (c.status === 'completed') fail(409, 'signed', 'Xulosa imzolangan: endi faqat tuzatish kiritiladi.')
      c.draft = { ...d, saved_at: iso(Date.now()) }
      return c.draft
    }, 200),
    /** POST /consultations/{id}/record/sign/ — signature, outcome and the clinic date. */
    sign: (id: string, outcome: Outcome, follow_up_at: string | null) => call(() => {
      const { c, d } = mine(id)
      if (c.status !== 'in_progress') fail(409, 'bad_state', 'Faqat suhbatdagi konsultatsiya imzolanadi.')
      if (c.doctor_id !== d.id) fail(403, 'not_responsible', 'Xulosani hozirgi masʼul shifokor imzolaydi.')
      return signRecord(c, d, outcome, follow_up_at)
    }, 700),
    /** GET /patients/{id}/history/ — reading is written to the audit log. */
    history: (patient_id: string) => call(() => {
      meDoctor()
      const ids = db.consultations.filter(c => c.patient_id === patient_id).map(c => c.id)
      return db.records.filter(r => ids.includes(r.consultation_id)).sort((a, b) => b.signed_at.localeCompare(a.signed_at))
    }, 180),
    /** POST /consultations/{id}/record/corrections/ — a new version with a reason; old versions stay. */
    correct: (record_id: string, patch: { reason: string; treatment: string }) => call(() => {
      const d = meDoctor()
      const r = db.records.find(x => x.id === record_id) ?? fail(404, 'not_found', 'Xulosa topilmadi.')
      access(r.consultation_id)
      if (patch.reason.trim().length < 3) fail(422, 'reason_required', 'Sababni yozing: u versiya bilan saqlanadi.')
      const last = r.versions[r.versions.length - 1]
      r.versions.push({ ...last, version: last.version + 1, treatment: patch.treatment.trim(), reason: patch.reason.trim(), author: pub(d), created_at: iso(Date.now()) })
      r.current_version = last.version + 1
      return r
    }),
    /** GET /registry/ — date range, doctor, service, name and diagnosis. A specialist sees only own patients. */
    registry: (f: RegistryFilter) => call((): RegistryEntry[] => {
      const d = meDoctor()
      const since = f.days ? Date.now() - f.days * DAY : 0
      return db.consultations.filter(c => c.reg_number && c.paid_at && Date.parse(c.paid_at) >= since)
        .filter(c => d.is_chief || c.doctor_ids.includes(d.id))
        .filter(c => !f.doctor_id || c.doctor_id === f.doctor_id)
        .filter(c => !f.service || c.kind === f.service)
        .map(c => {
          const p = db.patients.find(x => x.id === c.patient_id)!
          const r = c.record_id ? db.records.find(x => x.id === c.record_id) : null
          const v = r?.versions[r.versions.length - 1]
          return { reg_number: c.reg_number!, consultation_id: c.id, registered_at: c.paid_at!, patient_name: p.full_name, patient_age: age(p.birth_date), patient_gender: p.gender,
            service_kind: c.kind, doctor: doctor(c.doctor_id ?? chief().id), diagnosis_code: v?.diagnosis_code ?? null, diagnosis_text: v?.diagnosis_text ?? null, record_id: r?.id ?? null }
        })
        .filter(e => !f.q.trim() || e.patient_name.toLowerCase().includes(f.q.trim().toLowerCase()))
        .filter(e => !f.diagnosis.trim() || `${e.diagnosis_code ?? ''} ${e.diagnosis_text ?? ''}`.toLowerCase().includes(f.diagnosis.trim().toLowerCase()))
        .sort((a, b) => b.reg_number.localeCompare(a.reg_number))
    }, 220),
    /** Test panel only: the patient-side step the doctor panel cannot do itself. */
    simulateNewPatient: () => call(() => {
      const free = db.patients.filter(p => p.id !== 'p-karimov' && !db.consultations.some(c => c.patient_id === p.id && ['pending_payment', 'paid'].includes(c.status)))
      const p = free[Math.floor(Math.random() * free.length)] ?? fail(409, 'no_patient', 'Namuna bemorlar tugadi.')
      const t = Date.now()
      const c: ConsultationRow = { id: 'c-' + uid(), patient_id: p.id, kind: 'online', parent_id: null, service_id: 'svc-online', status: 'paid', outcome: null, cancel_reason: null,
        complaint: ['Bosh ogʻrigʻi, ikki kundan beri', 'Bosh aylanishi, ertalab kuchli', 'Qoʻl uvishishi, kechasi'][Math.floor(Math.random() * 3)], price_tiyin: 12_000_000,
        doctor_id: null, doctor_ids: [], scheduled_at: null, created_at: iso(t), paid_at: iso(t), completed_at: null, reg_number: nextReg(), last_seq: 0, patient_read_seq: 0,
        doctor_reads: {}, record_id: null, accept_due: null, refer_note: null, draft: null }
      db.consultations.push(c)
      db.payments.push({ id: 'pay-' + c.id, order_no: 'O-' + c.id.slice(-6), consultation_id: c.id, provider: 'click', amount_tiyin: c.price_tiyin, status: 'paid', paid_at: c.paid_at, checkout_url: '', provider_active: false, complete_due: null })
      notify('doctor:' + chief().id, 'payment.paid', 'Yangi bemor navbatda', 'Onlayn konsultatsiya', c.id)
      emit({ type: 'consultation.status', consultation_id: c.id })
      return { ok: true }
    }),
  },
  /** The admin panel (/admin/*): accounts, services, payments and figures — no medical data. */
  admin: {
    me: () => call((): AdminMe => { const a = meAdmin(); return { id: a.id, full_name: a.full_name, phone: a.phone } }, 120),
    /** GET /admin/reports/summary/ — default range: the last 30 days, today included. */
    summary: (days = 30) => call((): ReportSummary => {
      meAdmin()
      const to = Date.now(), from = new Date(to - (days - 1) * DAY); from.setHours(0, 0, 0, 0)
      const inRange = (s: string | null | undefined) => !!s && Date.parse(s) >= from.getTime() && Date.parse(s) <= to
      const cs = db.consultations.filter(c => inRange(c.created_at))
      const count = (f: (c: ConsultationRow) => string) => cs.reduce<Record<string, number>>((a, c) => { a[f(c)] = (a[f(c)] ?? 0) + 1; return a }, {})
      const paid = db.payments.filter(x => ['paid', 'refunded', 'refund_pending'].includes(x.status) && inRange(x.paid_at))
      const refunded = db.payments.filter(x => (x.status as string) === 'refunded' && inRange(x.cancelled_at))
      const unanswered = db.consultations.filter(c => c.status === 'in_progress' || c.status === 'paid').filter(c => {
        const last = [...db.messages].reverse().find(m => m.consultation_id === c.id)
        return last?.sender_type === 'patient'
      }).length
      return {
        date_from: ymdLocal(from.getTime()), date_to: ymdLocal(to),
        consultations: { total: cs.length, by_status: count(c => c.status), by_kind: count(c => c.kind) },
        payments: {
          paid: { count: paid.length, amount_tiyin: paid.reduce((s, x) => s + x.amount_tiyin, 0) },
          refunded: { count: refunded.length, amount_tiyin: refunded.reduce((s, x) => s + x.amount_tiyin, 0) },
          refund_pending_count: db.payments.filter(x => (x.status as string) === 'refund_pending').length,
        },
        new_patients: db.patients.filter(x => inRange(x.consent_accepted_at)).length,
        active_doctors: db.doctors.filter(d => d.is_active).length,
        unanswered_messages: unanswered,
      }
    }, 200),
    doctors: {
      list: () => call(() => { meAdmin(); return db.doctors.map(adminDoctorOut) }, 160),
      create: (input: AdminDoctorInput) => call((): AdminDoctor => {
        meAdmin(); checkDoctor(input, null)
        if (!input.password || input.password.length < 8) fail(422, 'password_short', 'Parol kamida 8 belgidan iborat boʻlsin.')
        if (input.is_chief) db.doctors.forEach(d => { d.is_chief = false })
        const d: DoctorAt = { id: 'd-' + uid().slice(0, 8), full_name: input.full_name.trim(), phone: input.phone, specialty: input.specialty, bio: input.bio?.trim() || null,
          is_chief: input.is_chief, is_active: true, password: input.password!, totp_enabled: false, created_at: iso(Date.now()) }
        db.doctors.push(d); emit({ type: 'sync' })
        return adminDoctorOut(d)
      }),
      update: (id: string, patch: Partial<AdminDoctorInput> & { is_active?: boolean }) => call((): AdminDoctor => {
        meAdmin()
        const d = db.doctors.find(x => x.id === id) ?? fail(404, 'not_found', 'Shifokor topilmadi.')
        checkDoctor({ full_name: patch.full_name ?? d.full_name, phone: patch.phone ?? d.phone }, id)
        if (patch.password !== undefined && patch.password.length < 8) fail(422, 'password_short', 'Parol kamida 8 belgidan iborat boʻlsin.')
        if (patch.is_chief === false && d.is_chief) fail(409, 'chief_required', 'Klinikada bosh shifokor boʻlishi kerak: avval boshqasini bosh shifokor qiling.')
        if (patch.is_active === false && d.is_chief) fail(409, 'chief_required', 'Bosh shifokorni oʻchirib boʻlmaydi: avval boshqasini bosh shifokor qiling.')
        if (patch.is_chief) db.doctors.forEach(x => { x.is_chief = false })
        const { password, bio, full_name, ...rest } = patch
        Object.assign(d, rest)
        if (full_name !== undefined) d.full_name = full_name.trim()
        if (bio !== undefined) d.bio = bio?.trim() || null
        if (password) d.password = password
        emit({ type: 'sync' })
        return adminDoctorOut(d)
      }),
    },
    services: {
      list: () => call((): AdminService[] => { meAdmin(); return db.services.map(s => ({ ...s })) }, 140),
      update: (id: string, patch: AdminServicePatch) => call((): AdminService => {
        meAdmin()
        const s = db.services.find(x => x.id === id) ?? fail(404, 'not_found', 'Xizmat topilmadi.')
        if (patch.ikpu_code && !/^\d{17}$/.test(patch.ikpu_code)) fail(422, 'ikpu_invalid', 'IKPU kodi 17 ta raqamdan iborat boʻladi.')
        if (patch.price_tiyin !== undefined && patch.price_tiyin < 0) fail(422, 'price_invalid', 'Narx manfiy boʻlmaydi.')
        if (patch.name !== undefined && !patch.name.trim()) fail(422, 'name_required', 'Xizmat nomini yozing.')
        Object.assign(s, patch, { updated_at: iso(Date.now()) })
        emit({ type: 'sync' })
        return { ...s }
      }),
    },
    patients: {
      list: (q = '') => call((): AdminPatient[] => {
        meAdmin()
        const k = q.trim().toLowerCase(), digits = q.replace(/\D/g, '')
        return db.patients.filter(p => !k || p.full_name.toLowerCase().includes(k) || (digits.length > 2 && p.phone.includes(digits)))
          .map(p => ({ id: p.id, full_name: p.full_name, phone: p.phone, birth_date: p.birth_date, age: age(p.birth_date), gender: p.gender, is_active: p.is_active, created_at: p.consent_accepted_at }))
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
      }, 160),
      update: (id: string, patch: { is_active?: boolean; phone?: string }) => call(() => {
        meAdmin()
        const p = db.patients.find(x => x.id === id) ?? fail(404, 'not_found', 'Bemor topilmadi.')
        if (patch.phone !== undefined) {
          if (!PHONE_RE.test(patch.phone)) fail(422, 'phone_invalid', 'Raqam toʻliq emas: 9 ta raqam kiriting.')
          if (db.patients.some(x => x.phone === patch.phone && x.id !== id)) fail(409, 'phone_taken', 'Bu raqam bilan boshqa hisob bor.')
          p.phone = patch.phone
        }
        if (patch.is_active !== undefined) p.is_active = patch.is_active
        return { ok: true }
      }),
    },
    payments: {
      list: () => call((): AdminPayment[] => {
        meAdmin()
        return db.payments.map(x => ({
          id: x.id, order_no: x.order_no, provider: x.provider, amount_tiyin: x.amount_tiyin, status: x.status as AdminPayment['status'], consultation_id: x.consultation_id,
          paid_at: x.paid_at, cancelled_at: x.cancelled_at ?? null, created_at: x.created_at ?? x.paid_at ?? iso(Date.now()),
        })).sort((a, b) => b.created_at.localeCompare(a.created_at))
      }, 160),
      /** POST /admin/payments/{id}/refund/ — marks a paid payment as refunded; an unfinished consultation is cancelled. */
      refund: (id: string) => call(() => {
        meAdmin()
        const x = db.payments.find(y => y.id === id) ?? fail(404, 'not_found', 'Toʻlov topilmadi.')
        if (x.status !== 'paid') fail(409, 'not_refundable', 'Faqat toʻlangan toʻlovni qaytarish mumkin.')
        const c = db.consultations.find(y => y.id === x.consultation_id)
        if (c?.status === 'completed') fail(409, 'not_refundable', 'Konsultatsiya yakunlangan: pulni qaytarib boʻlmaydi.')
        ;(x as { status: string }).status = 'refunded'
        x.cancelled_at = iso(Date.now())
        if (c && (c.status === 'paid' || c.status === 'in_progress')) { c.status = 'cancelled'; c.cancel_reason = 'refund'; emit({ type: 'consultation.status', consultation_id: c.id }) }
        return { ok: true }
      }),
    },
    /** GET/PUT /admin/payment-settings/ — all three fields required on save; the card: 16 digits (spaces and dashes dropped) and the Luhn check. */
    paymentSettings: {
      get: () => call((): PaymentSettings => { meAdminManual(); return { ...db.payment_settings } }, 120),
      save: (input: PaymentSettingsInput) => call((): PaymentSettings => {
        const a = meAdminManual()
        const card = input.card_number.replace(/[\s-]/g, '')
        if (!/^\d{16}$/.test(card) || !luhn(card)) fail(422, 'validation_error', 'Karta raqami notoʻgʻri: 16 ta raqamni tekshiring.')
        const holder = input.card_holder.trim()
        if (holder.length < 3 || holder.length > 100 || /[\u0000-\u001f\u007f]/.test(input.card_holder)) fail(422, 'validation_error', 'Karta egasi 3–100 belgi boʻlsin, bir qatorda.')
        const limit = input.chat_message_limit
        if (!Number.isInteger(limit) || limit < 0 || limit > 50) fail(422, 'validation_error', 'Xabar limiti 0 dan 50 gacha boʻlsin.')
        db.payment_settings = { card_number: card, card_holder: holder, chat_message_limit: limit, updated_at: iso(Date.now()), updated_by: a.id }
        return { ...db.payment_settings }
      }),
    },
    /** /admin/manual-payments/: every receipt, newest first. The admin decides video receipts and refunds; a consultation receipt is the chief's. */
    manualPayments: {
      list: (f: ManualFilter = {}) => call((): { items: AdminManualPayment[]; total: number } => {
        meAdminManual()
        const all = db.manual_payments.filter(r => (!f.status || r.status === f.status) && (!f.target || r.target === f.target)).sort((a, b) => b.created_at.localeCompare(a.created_at))
        const offset = f.offset ?? 0, limit = Math.min(100, f.limit ?? 50)
        return { items: all.slice(offset, offset + limit).map(adminManualOut), total: all.length }
      }, 180),
      approve: (id: string) => call((): AdminManualPayment => {
        const a = meAdminManual()
        const r = findReceipt(id)
        if (r.target === 'consultation') fail(409, 'chief_approval_required', 'Konsultatsiya chekini bosh shifokor tasdiqlaydi.')
        review(r, 'approved', ['admin', a.id], null)
        extendSub(r)
        notify('patient:' + r.patient_id, 'video_subscription.activated', 'Video boʻlim ochildi', 'Ilovani ochib koʻring', null, r.section_id)
        return adminManualOut(r)
      }),
      reject: (id: string, reason: string) => call((): AdminManualPayment => {
        const a = meAdminManual()
        const text = reasonOf(reason)
        const r = findReceipt(id)
        if (r.target === 'consultation') fail(409, 'chief_approval_required', 'Konsultatsiya chekini bosh shifokor koʻrib chiqadi.')
        review(r, 'rejected', ['admin', a.id], text)
        notify('patient:' + r.patient_id, 'manual_payment.rejected', 'Toʻlov tasdiqlanmadi', 'Ilovani ochib koʻring', null, r.section_id)
        return adminManualOut(r)
      }),
      /** The money went back: from refund_pending, or an approved video month (the month is taken off; one that ends in the past closes at once). */
      refunded: (id: string) => call((): AdminManualPayment => {
        const a = meAdminManual()
        const r = findReceipt(id)
        const video = r.target === 'video_section' && r.status === 'approved'
        if (r.status !== 'refund_pending' && !video) fail(409, 'refund_not_allowed', 'Bu holatda pulni qaytarib boʻlmaydi. Roʻyxat yangilandi.')
        if (video) { const sub = subOf(r.patient_id, r.section_id!); if (sub) sub.active_until = iso(Math.max(Date.now() - 1000, addMonths(Date.parse(sub.active_until), -1))) }
        Object.assign(r, { status: 'refunded', reviewed_by_type: 'admin', reviewed_by: a.id, updated_at: iso(Date.now()) })
        return adminManualOut(r)
      }),
      /** The money never arrived: from refund_pending only. */
      refundNotNeeded: (id: string) => call((): AdminManualPayment => {
        const a = meAdminManual()
        const r = findReceipt(id)
        if (r.status !== 'refund_pending') fail(409, 'refund_not_allowed', 'Bu holatda belgilab boʻlmaydi. Roʻyxat yangilandi.')
        Object.assign(r, { status: 'refund_not_needed', reviewed_by_type: 'admin', reviewed_by: a.id, updated_at: iso(Date.now()) })
        return adminManualOut(r)
      }),
      /** GET /admin/manual-payments/summary/?from=&to= (local dates, optional): by the day the receipt was sent, each by its current status. */
      summary: (from?: string, to?: string) => call((): ManualSummary => {
        meAdminManual()
        const inRange = (r: ManualRow) => { const d = ymdLocal(Date.parse(r.created_at)); return (!from || d >= from) && (!to || d <= to) }
        const totals = (status: ManualStatus): TargetTotals => {
          const rs = db.manual_payments.filter(r => r.status === status && inRange(r))
          const sum = (xs: ManualRow[]) => ({ count: xs.length, amount_tiyin: xs.reduce((s, x) => s + x.amount_tiyin, 0) })
          return { consultation: sum(rs.filter(r => r.target === 'consultation')), video_section: sum(rs.filter(r => r.target === 'video_section')), total: sum(rs) }
        }
        return { date_from: from ?? null, date_to: to ?? null, approved: totals('approved'), refunded: totals('refunded'), refund_pending: totals('refund_pending') }
      }, 160),
    },
    /** POST /admin/password-reset-codes/ — a one-time code for a patient or a doctor, shown once (15 minutes). */
    resetCode: (account_type: 'patient' | 'doctor', account_id: string) => call((): ResetCode => {
      meAdmin()
      const ok = account_type === 'patient' ? db.patients.some(p => p.id === account_id) : db.doctors.some(d => d.id === account_id)
      if (!ok) fail(404, 'not_found', 'Hisob topilmadi.')
      return { code: TEST_LOGIN.resetCode, expires_at: iso(Date.now() + 15 * MIN), account_type, account_id }
    }),
    /** DELETE /admin/telegram-links/{type}/{id}/ — 404 when the account has no Telegram link. */
    telegramUnlink: (account_type: 'patient' | 'doctor', account_id: string) => call(() => {
      meAdmin()
      const n = db.tg_links.length
      db.tg_links = db.tg_links.filter(l => !(l.account_type === account_type && l.account_id === account_id))
      if (db.tg_links.length === n) fail(404, 'telegram_not_linked', 'Bu hisob Telegramga ulanmagan.')
      return { ok: true }
    }),
    /** Video lessons (Admin: video darslar): sections, videos, images, and the tus upload target. */
    videos: {
      /** GET /admin/video-sections/?is_active= — every section by sort_order; video_count counts videos in any state. */
      sections: (active?: boolean) => call((): AdminVideoSection[] => { meAdmin(); return db.video_sections.filter(s => active === undefined || s.is_active === active).sort(bySort).map(adminSectionOut) }, 160),
      section: (id: string) => call((): AdminVideoSection => { meAdmin(); return adminSectionOut(findSection(id)) }, 120),
      /** POST /admin/video-sections/ */
      createSection: (input: VideoSectionInput) => call((): AdminVideoSection => {
        meAdmin(); checkSection(input)
        const now = iso(Date.now())
        const s: VideoSectionRow = { id: 'vs-' + uid().slice(0, 8), title: input.title.trim(), description: input.description?.trim() || null, image: null, price_tiyin: input.price_tiyin,
          sort_order: input.sort_order, is_active: input.is_active, created_at: now, updated_at: now }
        db.video_sections.push(s); emit({ type: 'sync' })
        return adminSectionOut(s)
      }),
      /** PATCH /admin/video-sections/{id}/ — only the fields sent; description null clears it. */
      updateSection: (id: string, patch: Partial<VideoSectionInput>) => call((): AdminVideoSection => {
        meAdmin(); checkSection(patch)
        const s = findSection(id)
        if (patch.title !== undefined) s.title = patch.title.trim()
        if (patch.description !== undefined) s.description = patch.description?.trim() || null
        if (patch.price_tiyin !== undefined) s.price_tiyin = patch.price_tiyin
        if (patch.sort_order !== undefined) s.sort_order = patch.sort_order
        if (patch.is_active !== undefined) s.is_active = patch.is_active
        s.updated_at = iso(Date.now()); emit({ type: 'sync' })
        return adminSectionOut(s)
      }),
      /** DELETE /admin/video-sections/{id}/ — not deleted: is_active=false, users stop seeing it. */
      hideSection: (id: string) => call(() => { meAdmin(); const s = findSection(id); s.is_active = false; s.updated_at = iso(Date.now()); emit({ type: 'sync' }); return { ok: true as const } }),
      /** POST /admin/video-sections/{id}/image/ — JPEG, PNG or WEBP up to 5 MB; replaces the old one. */
      uploadSectionImage: async (id: string, file: File, onProgress?: (pct: number) => void): Promise<AdminVideoSection> => {
        const url = await imageData(file, onProgress)
        return call(() => { meAdmin(); const s = findSection(id); s.image = url; s.updated_at = iso(Date.now()); onProgress?.(100); emit({ type: 'sync' }); return adminSectionOut(s) }, 80)
      },
      deleteSectionImage: (id: string) => call(() => { meAdmin(); const s = findSection(id); s.image = null; s.updated_at = iso(Date.now()); return { ok: true as const } }),
      /** GET /admin/video-sections/{id}/videos/ — every video of the section, any status. */
      list: (sectionId: string) => call((): AdminVideo[] => { meAdmin(); findSection(sectionId); return db.videos.filter(v => v.section_id === sectionId).sort(bySort).map(videoOut) }, 160),
      /** POST /admin/video-sections/{id}/videos/ — metadata only; the file goes through tus afterwards. */
      create: (sectionId: string, input: VideoInput) => call((): AdminVideo => {
        meAdmin(); checkVideo(input); findSection(sectionId)
        const now = iso(Date.now())
        const v: VideoRow = { id: 'vid-' + uid().slice(0, 8), section_id: sectionId, title: input.title.trim(), description: input.description?.trim() || null, thumbnail: null,
          status: 'awaiting_upload', progress: 0, error: null, duration_seconds: null, renditions: [], source_size: null, sort_order: input.sort_order,
          is_published: input.is_published, attempts: 0, created_at: now, updated_at: now, processed_at: null }
        db.videos.push(v)
        return videoOut(v)
      }),
      /** GET /admin/videos/{id}/ — status, progress (0–100), error and qualities: the panel polls it every few seconds. */
      get: (id: string) => call((): AdminVideo => { meAdmin(); return videoOut(findVideo(id)) }, 90),
      /** PATCH /admin/videos/{id}/ — metadata, publishing, or a move to another active section. */
      update: (id: string, patch: VideoPatch) => call((): AdminVideo => {
        meAdmin(); checkVideo(patch)
        const v = findVideo(id)
        if (patch.section_id !== undefined && patch.section_id !== v.section_id) {
          const to = findSection(patch.section_id)
          if (!to.is_active) fail(409, 'section_inactive', 'Faqat faol boʻlimga koʻchirish mumkin.')
          v.section_id = to.id
        }
        if (patch.title !== undefined) v.title = patch.title.trim()
        if (patch.description !== undefined) v.description = patch.description?.trim() || null
        if (patch.sort_order !== undefined) v.sort_order = patch.sort_order
        if (patch.is_published !== undefined) v.is_published = patch.is_published
        v.updated_at = iso(Date.now()); emit({ type: 'sync' })
        return videoOut(v)
      }),
      /** DELETE /admin/videos/{id}/ — the row and all its files, for good. */
      remove: (id: string) => call(() => {
        meAdmin(); findVideo(id)
        db.videos = db.videos.filter(v => v.id !== id); db.uploads = db.uploads.filter(u => u.video_id !== id); db.streams = db.streams.filter(s => s.video_id !== id)
        emit({ type: 'sync' })
        return { ok: true as const }
      }),
      /** POST /admin/videos/{id}/thumbnail/ — JPEG, PNG or WEBP up to 5 MB. */
      uploadThumbnail: async (id: string, file: File, onProgress?: (pct: number) => void): Promise<AdminVideo> => {
        const url = await imageData(file, onProgress)
        return call(() => { meAdmin(); const v = findVideo(id); v.thumbnail = url; v.updated_at = iso(Date.now()); onProgress?.(100); return videoOut(v) }, 80)
      },
      deleteThumbnail: (id: string) => call(() => { meAdmin(); const v = findVideo(id); v.thumbnail = null; v.updated_at = iso(Date.now()); return { ok: true as const } }),
      /** POST /admin/videos/{id}/reprocess/ — a failed video back into the queue (the original file is kept). */
      reprocess: (id: string) => call((): AdminVideo => {
        meAdmin()
        const v = findVideo(id)
        if (v.status !== 'failed') fail(409, 'invalid_state', 'Faqat xato bilan tugagan videoni qayta ishlash mumkin.')
        Object.assign(v, { status: 'queued' as VideoStatus, progress: 0, error: null, queued_at: Date.now(), attempts: v.attempts + 1, updated_at: iso(Date.now()) })
        return videoOut(v)
      }),
      /** tus: POST /admin/videos/{id}/upload/, then HEAD/PATCH/DELETE /admin/video-uploads/{upload_id}/ (here: the mock stack). */
      tus: (id: string): TusTarget => ({ endpoint: `${TUS_BASE}/admin/videos/${id}/upload/`, httpStack: tusStack, token: async () => 'mock', renew: async () => true }),
    },
  },
  /** Test panel only (patient app): the doctor-side steps for someone trying the patient app alone. */
  simulate: {
    refer: (cid: string) => call(() => {
      const c = own(cid)
      if (c.status !== 'in_progress') fail(409, 'bad_state', 'Avval shifokor suhbatni boshlashi kerak.')
      const rd = db.doctors.find(x => x.id === 'rd')!, ch = chief()
      if (!c.doctor_ids.includes(rd.id)) c.doctor_ids.push(rd.id)
      c.doctor_id = rd.id; c.refer_note = 'Kardiolog koʻrigi kerak.'
      addMessage(c, 'doctor', ch.id, ch.full_name, 'text', 'Sizni kardiologimiz Rahimova Dilnozaga yoʻnaltirdim. U shu suhbatda davom ettiradi.', null)
      addMessage(c, 'doctor', rd.id, rd.full_name, 'text', 'Assalomu alaykum. Yurak urishingizni ham oʻlchab yuboring.', null)
      notify('patient:' + c.patient_id, 'consultation.referred', 'Sizga boshqa shifokor biriktirildi', 'Ilovani ochib oʻqing', c.id)
      emit({ type: 'consultation.status', consultation_id: c.id })
      return consultationOut(c)
    }),
    sign: (cid: string, followUp: boolean) => call(() => {
      const c = own(cid)
      if (c.status !== 'in_progress') fail(409, 'bad_state', 'Avval shifokor suhbatni boshlashi kerak.')
      const d = db.doctors.find(x => x.id === c.doctor_id) ?? chief()
      if (!c.draft) c.draft = { complaints: c.complaint, anamnesis: 'Kuniga 9–10 soat kompyuterda ishlaydi, uyqu 5–6 soat. AQB 125/80.', diagnosis_code: 'G44.2', diagnosis_text: 'Tarang tipidagi bosh ogʻrigʻi',
        treatment: 'Uyqu 7–8 soat, har kuni bir xil vaqtda yotish\nHar soatda 5 daqiqa boʻyin mashqi\nBir hafta ogʻriq kundaligini yuritish', saved_at: null }
      const fu = followUp ? new Date(Date.now() + 7 * DAY) : null
      if (fu) fu.setHours(10, 0, 0, 0)
      addMessage(c, 'doctor', d.id, d.full_name, 'text', 'Xulosani yozdim, quyida koʻrasiz.', null)
      signRecord(c, d, followUp ? 'clinic_follow_up' : 'treated_online', fu ? iso(fu.getTime()) : null)
      return consultationOut(c)
    }),
    reset: () => call(() => { const s = session(); db = seed(); setSession(s); emit({ type: 'sync' }); return { ok: true } }),
  },
}
export type MockApi = typeof mock

function lastAt(c: ConsultationRow) {
  let t = c.paid_at ?? c.created_at
  for (const m of db.messages) if (m.consultation_id === c.id && m.created_at > t) t = m.created_at
  return t
}
