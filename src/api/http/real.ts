/* The real backend behind the same `api` interface as the mock, so the pages do not change.
   Patient and doctor sides are wired; only the mock's test helpers (simulate.*) answer "not_ready".
   Fields the server does not return are filled with neutral values (see the note below). */
import type { MockApi } from '../mock/server'
import type {
  AppNotification, Consultation, ConsultationStatus, Doctor, DoctorCase, DoctorMe, DoctorQueue, FileMeta, MedicalRecord, Message, NotificationType, Outcome,
  Patient, Payment, PaymentProvider, RecordDraft, RecordVersion, RegisterInput, RegistryEntry, RegistryFilter, Service, ServerEvent, Session, Specialty,
} from '../types'
import { ApiError, del, get, getTokens, http, patch, post, put, transfer } from './client'
import { adminSide } from './admin'
import { videoSide } from './videos'
import { telegramSide } from './telegram'
import { manualDoctor, manualPayments } from './manual'
import { login, logout, register, resetPassword, sessionType } from './auth'
import type {
  CatalogServiceOut, ConsultationDetailOut, DoctorMeOut, DoctorRecordOut, PageRegistryEntryOut, QueueItemOut, QueueOut, RecordDraftOut, SignedRecordOut, DoctorBrief, DoctorPublicOut, FileBrief, FileOut, HistoryItemOut, MedicalDoctorBrief, MessageListOut,
  MessageOut, NotificationOut, PageConsultationOut, PageHistoryItemOut, PageNotificationOut, PatientMeOut, PatientRecordOut, PaymentCreateOut, PaymentOut,
  RecordVersionOut, UnreadCountOut,
} from './schema'
import { loginStore } from '../../lib/platform'
import { realtimeOpen, startRealtime, stopRealtime } from './realtime'
import { assetUrl } from '../config'

/* What the server does not provide (listed in the README): reg_number in consultations, the doctors' read seq
   (double tick), sender names, voice duration, payment details inside a consultation, editing name / birth date,
   TOTP setup and disable without a password. */

const notReady = (): never => { throw new ApiError(501, 'not_ready', 'Bu boʻlim hali serverga ulanmagan.') }
const DAY = 864e5

/* ---------- small caches: doctors (for is_chief and names), me, payment → consultation ---------- */
let doctorsCache: Doctor[] | null = null
async function doctors(): Promise<Doctor[]> {
  doctorsCache ??= (await get<DoctorPublicOut[]>('/doctors/')).map(d => ({ id: d.id, full_name: d.full_name, bio: d.bio ?? null, specialty: d.specialty as Specialty, is_chief: d.is_chief, is_active: true, image: assetUrl(d.image) }))
  return doctorsCache
}
let meCache: Patient | null = null
const PAY_KEY = 'drn-pay-map'
function payMap(): Record<string, string> { try { return JSON.parse(loginStore().getItem(PAY_KEY) ?? '{}') } catch { return {} } }
function rememberPay(pid: string, cid: string) { try { loginStore().setItem(PAY_KEY, JSON.stringify({ ...payMap(), [pid]: cid })) } catch { /* ignore */ } }

/* ---------- adapters ---------- */
function doctorOf(b: DoctorBrief | MedicalDoctorBrief | null): Doctor | null {
  if (!b) return null
  const known = doctorsCache?.find(d => d.id === b.id)
  return known ?? { id: b.id, full_name: b.full_name, specialty: b.specialty as Specialty, bio: null, is_chief: false, is_active: true, image: assetUrl(b.image) }
}
function patientOf(p: PatientMeOut): Patient {
  return { id: p.id, full_name: p.full_name, phone: p.phone, birth_date: p.birth_date, gender: p.gender, age: p.age, totp_enabled: p.totp_enabled, is_active: true, consent_version: 1, consent_accepted_at: p.created_at }
}
function consultationOf(c: ConsultationDetailOut): Consultation {
  const doctor = doctorOf(c.doctor)
  const status = c.status as ConsultationStatus
  return {
    id: c.id, kind: c.kind === 'clinic' ? 'clinic' : 'online', parent_id: c.parent_id, service_id: c.service.id, service_name: c.service.name,
    status, outcome: c.outcome as Outcome | null, cancel_reason: c.cancel_reason as Consultation['cancel_reason'], complaint: c.complaint ?? '', price_tiyin: c.price_tiyin,
    doctor, doctors: doctor ? [doctor] : [], referred: !!doctor && !doctor.is_chief,
    scheduled_at: c.scheduled_at, created_at: c.created_at, expires_at: status === 'pending_payment' ? new Date(Date.parse(c.created_at) + DAY).toISOString() : null,
    completed_at: c.completed_at, reg_number: null,
    /* the server does not say how it was paid (Payme, Click or a card receipt) */
    payment: c.paid_at ? { id: '', provider: null, status: 'paid', provider_active: false, paid_at: c.paid_at } : null,
    last_seq: c.last_seq, patient_read_seq: Math.max(0, c.last_seq - c.unread_count), peer_read_seq: 0, unread_count: c.unread_count,
    record_id: status === 'completed' && c.kind !== 'clinic' ? c.id : null,
  }
}
/* No url: the bytes are behind the Bearer token, so lib/files.ts loads them on its own (never inside a message list). */
const fileOf = (f: FileBrief | FileOut): FileMeta => ({ id: f.id, name: f.original_name ?? 'fayl', mime: f.mime, size: f.size })
function versionOf(v: RecordVersionOut): RecordVersion {
  return {
    version: v.version, complaints: v.complaints ?? '', anamnesis: v.anamnesis ?? '', diagnosis_code: v.diagnosis_code ?? '', diagnosis_text: v.diagnosis_text,
    treatment: v.treatment ?? '', follow_up_at: v.follow_up_at, reason: v.reason, created_at: v.created_at,
    author: doctorOf(v.author) ?? { id: '', full_name: '—', specialty: 'nevropatolog', bio: null, is_chief: false, is_active: true, image: null },
  }
}
/** The server keeps one record per consultation; the app uses the consultation id as the record id. */
function recordOf(cid: string, signed: string, current: number, v: RecordVersionOut): MedicalRecord {
  return { id: cid, consultation_id: cid, reg_number: '', signed_at: signed, current_version: current, versions: [versionOf(v)] }
}

function messageOf(m: MessageOut, cid: string, doctorName: string | undefined): Message {
  return {
    id: m.id, consultation_id: cid, seq: m.seq, sender_type: m.sender_type === 'patient' ? 'patient' : 'doctor', sender_id: m.sender_id,
    sender_name: m.sender_type === 'patient' ? (meCache?.full_name ?? '') : (doctorsCache?.find(d => d.id === m.sender_id)?.full_name ?? doctorName ?? 'Shifokor'),
    kind: m.kind as Message['kind'], body: m.body, file: m.file ? fileOf(m.file) : null, client_msg_id: m.client_msg_id, created_at: m.created_at,
    edited_at: m.edited_at ?? null, deleted_at: m.deleted_at ?? null,
  }
}
function notificationOf(n: NotificationOut): AppNotification {
  const cid = typeof n.data?.consultation_id === 'string' ? n.data.consultation_id : null
  const sid = typeof n.data?.section_id === 'string' ? n.data.section_id : null
  return { id: n.id, type: n.type as NotificationType, title: n.title, body: n.body, consultation_id: cid, section_id: sid, created_at: n.created_at, read_at: n.read_at }
}
const session = (): Session => ({ account_type: getTokens()!.account, access_token: getTokens()!.access })

/* ---------- events: the WebSocket (realtime.ts) while signed in, plus a poll as a safety net ---------- */
type Listener = (e: ServerEvent) => void
const listeners = new Set<Listener>()
const emitAll = (e: ServerEvent) => listeners.forEach(fn => fn(e))
export function subscribeReal(fn: Listener) { listeners.add(fn); return () => { listeners.delete(fn) } }
let lastPoll = 0
/* Every 4 s: keep the socket up while signed in. Poll every 8 s without a socket, every 30 s with one
   (the socket does not guarantee delivery). Hidden tabs do not poll. */
setInterval(() => {
  if (!getTokens()) { stopRealtime(); return }
  startRealtime(emitAll)
  if (document.visibilityState !== 'visible') return
  const every = realtimeOpen() ? 30_000 : 8000
  if (Date.now() - lastPoll >= every) { lastPoll = Date.now(); emitAll({ type: 'sync' }) }
}, 4000)

const patientSide: Omit<MockApi, 'doctor' | 'simulate' | 'admin' | 'videos' | 'telegram'> = {
  auth: {
    login: async (phone, password, totp) => ((await login('patient', phone, password, totp)) === 'totp' ? { totp_required: true as const } : session()),
    doctorLogin: async (phone, password, totp) => ((await login('doctor', phone, password, totp)) === 'totp' ? { totp_required: true as const } : session()),
    register: async (input: RegisterInput) => { await register({ ...input, consent_given_by: input.consent_given_by }); return session() },
    resetPassword: async (phone, code, password, account = 'patient') => { await resetPassword({ account_type: account, phone, code, new_password: password }); return { ok: true } },
    logout: async () => { await logout(); meCache = null; return { ok: true } },
    adminLogin: async (phone, password) => { await login('admin', phone, password); return session() },
    sessionType: () => sessionType(),
  },
  me: {
    get: async () => (meCache = patientOf(await get<PatientMeOut>('/me/'))),
    update: async () => notReady(),
    close: async () => { await http.delete('/me/'); return { ok: true } },
    totpSetup: async () => notReady(),
    totpEnable: async code => { await post('/auth/totp/confirm/', { code }); return (meCache = patientOf(await get<PatientMeOut>('/me/'))) },
    totpDisable: async () => notReady(),
  },
  services: { list: async () => (await get<CatalogServiceOut[]>('/services/')).map((s): Service => ({ id: s.id, code: s.code, kind: s.kind === 'clinic' ? 'clinic' : 'online', name: s.name, price_tiyin: s.price_tiyin, is_active: true })) },
  doctors: { list: () => doctors() },
  consultations: {
    list: async () => {
      await doctors().catch(() => null)
      const page = await get<PageConsultationOut>('/consultations/', { limit: 50 })
      const full = await Promise.all(page.items.map(c => get<ConsultationDetailOut>(`/consultations/${c.id}/`)))
      return full.map(consultationOf).sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    get: async id => consultationOf(await get<ConsultationDetailOut>(`/consultations/${id}/`)),
    create: async (service_id, complaint) => consultationOf(await post<ConsultationDetailOut>('/consultations/', { service_id, complaint })),
    cancel: async id => consultationOf(await post<ConsultationDetailOut>(`/consultations/${id}/cancel/`)),
    markRead: async (id, seq) => { await post(`/consultations/${id}/read/`, { seq }); return { ok: true } },
  },
  payments: {
    create: async (cid, provider: PaymentProvider) => {
      const p = await post<PaymentCreateOut>(`/consultations/${cid}/payments/`, { provider })
      rememberPay(p.id, cid)
      return { id: p.id, order_no: p.order_no, consultation_id: cid, provider: p.provider, amount_tiyin: p.amount_tiyin, status: p.status === 'paid' ? 'paid' : p.status === 'pending' ? 'pending' : 'cancelled', paid_at: null, checkout_url: p.checkout_url ?? '' } satisfies Payment
    },
    get: async id => {
      const p = await get<PaymentOut>(`/payments/${id}/`)
      return { id: p.id, order_no: p.order_no, consultation_id: payMap()[id] ?? '', provider: p.provider, amount_tiyin: p.amount_tiyin, status: p.status === 'paid' ? 'paid' : p.status === 'pending' ? 'pending' : 'cancelled', paid_at: p.paid_at, checkout_url: p.checkout_url ?? '' } satisfies Payment
    },
    /* manual mode: the clinic card, the receipt and its state (manual.ts) */
    ...manualPayments,
  },
  messages: {
    /* The list comes back at once; the files in it load separately (lib/files.ts), so one big PDF never holds up new messages. */
    list: async (cid, after_seq = 0) => {
      const r = await get<MessageListOut>(`/consultations/${cid}/messages/`, { after_seq, limit: 200 })
      return r.items.map(m => messageOf(m, cid, undefined))
    },
    send: async (cid, input) => messageOf(await post<MessageOut>(`/consultations/${cid}/messages/`, { client_msg_id: input.client_msg_id, kind: input.kind, body: input.body ?? null, file_id: input.file?.id ?? null }), cid, undefined),
    /** PATCH …/messages/{id}/ — the patient's own text, within 1 minute. The other side gets WS message.updated. */
    edit: async (cid, mid, body) => messageOf(await patch<MessageOut>(`/consultations/${cid}/messages/${mid}/`, { body }), cid, undefined),
    /** DELETE …/messages/{id}/ — within 1 minute; only the deleted mark stays. */
    remove: async (cid, mid) => { await del(`/consultations/${cid}/messages/${mid}/`); return { ok: true } },
  },
  files: {
    /** POST /files/ (multipart): the server requires both `consultation_id` and `file`, otherwise 422.
     *  No time limit, progress 0–100; a stalled upload fails as a network error and the message offers "Qayta yuborish". */
    upload: async (file: File, consultationId: string, onProgress?: (pct: number | null) => void) => {
      const fd = new FormData(); fd.append('consultation_id', consultationId); fd.append('file', file)
      return fileOf(await transfer<FileOut>({ method: 'post', url: '/files/', data: fd, headers: { 'Content-Type': 'multipart/form-data' } }, onProgress))
    },
    /** GET /files/{id}/ — the bytes, for an object URL (lib/files.ts: queue, retries, cache). */
    download: (id: string, onProgress?: (pct: number | null) => void) => transfer<Blob>({ method: 'get', url: `/files/${id}/`, responseType: 'blob' }, onProgress),
  },
  records: {
    history: async () => {
      const me = meCache ?? patientOf(await get<PatientMeOut>('/me/'))
      const page = await get<PageHistoryItemOut>(`/patients/${me.id}/history/`, { limit: 100 })
      return page.items.map((h: HistoryItemOut) => recordOf(h.consultation_id, h.signed_at, h.version.version, h.version))
    },
    /* GET /record/ answers by role: a patient gets the last signed version (`version`), a doctor the draft and
       every version (`versions`). The doctor's workplace reads it too (signed record, corrections, the chat card). */
    get: async id => {
      const r = await get<PatientRecordOut | DoctorRecordOut>(`/consultations/${id}/record/`)
      if (!('versions' in r)) return recordOf(r.consultation_id, r.signed_at, r.current_version, r.version)
      if (!r.signed_at || !r.versions.length) throw new ApiError(404, 'not_signed', 'Xulosa hali imzolanmagan.')
      const versions = [...r.versions].sort((a, b) => a.version - b.version).map(versionOf)
      return { id: r.consultation_id, consultation_id: r.consultation_id, reg_number: '', signed_at: r.signed_at, current_version: r.current_version, versions } satisfies MedicalRecord
    },
  },
  notifications: {
    list: async () => (await get<PageNotificationOut>('/notifications/', { limit: 50 })).items.map(notificationOf),
    unreadCount: async () => (await get<UnreadCountOut>('/notifications/unread-count/')).count,
    read: async id => { await post(`/notifications/${id}/read/`); return { ok: true } },
  },
}
/* ---------- doctor side ---------- */
let doctorMe: DoctorMe | null = null
function caseOf(c: QueueItemOut | ConsultationDetailOut, isNew = false): DoctorCase {
  const doctor = doctorOf(c.doctor)
  const q = 'waiting_minutes' in c ? c : null
  const status = c.status as ConsultationStatus
  return {
    id: c.id, kind: c.kind === 'clinic' ? 'clinic' : 'online', parent_id: c.parent_id, status, outcome: c.outcome as Outcome | null,
    cancel_reason: c.cancel_reason as DoctorCase['cancel_reason'], complaint: q ? q.complaint_preview : (c as ConsultationDetailOut).complaint ?? '',
    price_tiyin: c.price_tiyin, reg_number: null, created_at: c.created_at, paid_at: c.paid_at, scheduled_at: c.scheduled_at, completed_at: c.completed_at,
    /* PatientBrief has no phone (checked in openapi.json 04.12.2026), so '' and the pages leave the number out */
    patient: { id: c.patient.id, full_name: c.patient.full_name, age: c.patient.age, gender: c.patient.gender === 'female' ? 'female' : 'male', phone: '' },
    doctor, doctors: doctor ? [doctor] : [], referred: !!doctor && !doctor.is_chief, refer_note: null,
    wait_min: q && status === 'paid' ? q.waiting_minutes : null, unread: c.unread_count, last: null,
    /* the server only says "the patient has not read for a while" */
    patient_unseen_min: q?.patient_unread_alert ? 15 : null,
    my_read_seq: Math.max(0, c.last_seq - c.unread_count), patient_read_seq: 0, last_seq: c.last_seq,
    record_id: status === 'completed' ? c.id : null, new_referral: isNew && !doctorMe?.is_chief,
    basis: c.parent_id ? { date: c.paid_at ?? c.created_at, code: null } : null,
  }
}
const doctorMeOf = (d: DoctorMeOut): DoctorMe => ({ id: d.id, full_name: d.full_name, bio: d.bio, specialty: d.specialty as Specialty, is_chief: d.is_chief, is_active: true, phone: d.phone, totp_enabled: d.totp_enabled, image: assetUrl(d.image) })
const draftOf = (d: RecordDraftOut): RecordDraft => ({ complaints: d.complaints ?? '', anamnesis: d.anamnesis ?? '', diagnosis_code: d.diagnosis_code ?? '', diagnosis_text: d.diagnosis_text ?? '', treatment: d.treatment ?? '', saved_at: null })
const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

const doctorSide: MockApi['doctor'] = {
  me: async () => { await doctors().catch(() => null); return (doctorMe = doctorMeOf(await get<DoctorMeOut>('/me/'))) },
  totpEnable: async code => { await post('/auth/totp/confirm/', { code }); return (doctorMe = doctorMeOf(await get<DoctorMeOut>('/me/'))) },
  totpDisable: async () => notReady(),
  /** POST /me/photo/ (multipart `file`; JPEG, PNG or WEBP up to 5 MB). The answer is the profile with the new `image`. */
  uploadPhoto: async (file, onProgress) => {
    const form = new FormData()
    form.append('file', file)
    const r = await http.post<DoctorMeOut>('/me/photo/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: e => { if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100)) },
    })
    doctorsCache = null
    return (doctorMe = doctorMeOf(r.data))
  },
  /** DELETE /me/photo/ (204), then the fresh profile. */
  deletePhoto: async () => {
    await del('/me/photo/')
    doctorsCache = null
    return (doctorMe = doctorMeOf(await get<DoctorMeOut>('/me/')))
  },
  queue: async () => {
    await doctors().catch(() => null)
    const q = await get<QueueOut>('/doctor/queue/')
    return { queue: q.new.map(c => caseOf(c, true)), active: q.active.map(c => caseOf(c)), visits: q.clinic.map(c => caseOf(c)) } satisfies DoctorQueue
  },
  get: async id => caseOf(await get<ConsultationDetailOut>(`/consultations/${id}/`)),
  accept: async id => caseOf(await post<ConsultationDetailOut>(`/consultations/${id}/accept/`)),
  refer: async (id, to, note) => caseOf(await post<ConsultationDetailOut>(`/consultations/${id}/refer/`, { doctor_id: to, note: note.trim() || null })),
  start: async id => caseOf(await post<ConsultationDetailOut>(`/consultations/${id}/start/`)),
  /* a doctor's cancel of a clinic visit is recorded as no_show */
  noShow: async id => caseOf(await post<ConsultationDetailOut>(`/consultations/${id}/cancel/`)),
  draft: async id => draftOf((await get<DoctorRecordOut>(`/consultations/${id}/record/`)).draft),
  saveDraft: async (id, d) => ({ ...draftOf((await put<DoctorRecordOut>(`/consultations/${id}/record/`, d)).draft), saved_at: new Date().toISOString() }),
  /* The follow-up date travels in the draft, and PUT /record/ replaces the whole draft (checked on the server
     28.11: a PUT with only follow_up_at emptied the diagnosis and treatment, and signing then failed with 422
     record_incomplete). So the saved draft goes back whole, with the date for a clinic follow-up and null for
     "treated online" (a date left from an earlier try would otherwise open a clinic visit). The sign call names the clinic service. */
  sign: async (id, outcome, follow_up_at) => {
    const clinic = outcome === 'clinic_follow_up'
    const d = (await get<DoctorRecordOut>(`/consultations/${id}/record/`)).draft
    await put(`/consultations/${id}/record/`, {
      complaints: d.complaints, anamnesis: d.anamnesis, diagnosis_code: d.diagnosis_code, diagnosis_text: d.diagnosis_text, treatment: d.treatment,
      follow_up_at: clinic ? follow_up_at : null,
    })
    const service = clinic ? (await get<CatalogServiceOut[]>('/services/', { kind: 'clinic' }))[0]?.id ?? null : null
    const r = await post<SignedRecordOut>(`/consultations/${id}/record/sign/`, service ? { follow_up_service_id: service } : null)
    return { record_id: r.consultation_id, reg_number: null, visit_at: r.follow_up_consultation_id ? follow_up_at : null }
  },
  history: async pid => (await get<PageHistoryItemOut>(`/patients/${pid}/history/`, { limit: 100 })).items.map(h => recordOf(h.consultation_id, h.signed_at, h.version.version, h.version)),
  correct: async (rid, patch) => {
    const r = await post<DoctorRecordOut>(`/consultations/${rid}/record/corrections/`, { reason: patch.reason, treatment: patch.treatment })
    return { id: rid, consultation_id: rid, reg_number: '', signed_at: r.signed_at ?? '', current_version: r.current_version, versions: r.versions.map(versionOf) } satisfies MedicalRecord
  },
  registry: async (f: RegistryFilter) => {
    const page = await get<PageRegistryEntryOut>('/registry/', {
      date_from: f.days ? ymd(Date.now() - (f.days - 1) * DAY) : undefined, doctor_id: f.doctor_id ?? undefined, service: f.service ?? undefined,
      q: f.q.trim() || undefined, diagnosis: f.diagnosis.trim() || undefined, limit: 100,
    })
    return page.items.map((e): RegistryEntry => ({
      reg_number: e.reg_number, consultation_id: e.consultation_id, registered_at: e.registered_at, patient_name: e.patient_name, patient_age: e.patient_age,
      patient_gender: e.patient_gender === 'female' ? 'female' : 'male', service_kind: e.service_kind === 'clinic' ? 'clinic' : 'online', doctor: doctorOf(e.doctor),
      diagnosis_code: e.diagnosis_code, diagnosis_text: e.diagnosis_text, record_id: e.record_version ? e.consultation_id : null,
    }))
  },
  simulateNewPatient: async () => notReady(),
  /* the chief's receipt checks (manual.ts) */
  ...manualDoctor,
}

const stub = (keys: string[]) => Object.fromEntries(keys.map(k => [k, async () => notReady()]))
export const real: MockApi = {
  ...patientSide,
  telegram: telegramSide,
  videos: videoSide,
  doctor: doctorSide,
  admin: adminSide,
  simulate: stub(['refer', 'sign', 'reset']) as unknown as MockApi['simulate'],
}
