/* API shapes from "Backend arxitekturasi" v1.3 (sections 6–10). Prefix /api/v1, JSON, money in tiyin. */

export type AccountType = 'patient' | 'doctor' | 'admin'
export type Gender = 'male' | 'female'
export type Specialty = 'nevropatolog' | 'kardiolog' | 'endokrinolog' | 'terapevt' | 'pediatr' | 'ginekolog' | 'urolog' | 'gastroenterolog' | 'dermatolog' | 'lor' | 'oftalmolog' | 'travmatolog' | 'pulmonolog' | 'psixoterapevt'

export interface ApiError {
  code: string
  detail: string
}

export interface Session {
  account_type: AccountType
  access_token: string
}

/** GET /me/ for a patient. Age is computed by the backend from birth_date. */
export interface Patient {
  id: string
  full_name: string
  phone: string
  birth_date: string
  gender: Gender
  age: number
  totp_enabled: boolean
  is_active: boolean
  consent_version: number
  consent_accepted_at: string
}

/** GET /doctors/: name, bio, specialty. No photo column exists. */
export interface Doctor {
  id: string
  full_name: string
  bio: string | null
  specialty: Specialty
  is_chief: boolean
  is_active: boolean
  /** Photo URL, null: no photo (the initials avatar shows instead). */
  image: string | null
}

export interface Service {
  id: string
  code: string
  kind: 'online' | 'clinic'
  name: string
  price_tiyin: number
  is_active: boolean
}

export type ConsultationStatus = 'pending_payment' | 'paid' | 'in_progress' | 'completed' | 'expired' | 'cancelled'
export type Outcome = 'treated_online' | 'clinic_follow_up'
export type PaymentProvider = 'payme' | 'click'

export interface PaymentSummary {
  id: string
  /** card: a transfer with a receipt (manual mode); null: the server does not say */
  provider: PaymentProvider | 'card' | null
  status: 'pending' | 'paid' | 'cancelled'
  /** Payme state 1: an active transaction blocks cancelling the order. */
  provider_active: boolean
  paid_at: string | null
}

/** GET /consultations/{id}/ as the patient sees it. */
export interface Consultation {
  id: string
  kind: 'online' | 'clinic'
  parent_id: string | null
  service_id: string
  service_name: string
  status: ConsultationStatus
  outcome: Outcome | null
  cancel_reason: 'no_show' | 'patient' | 'refund' | null
  complaint: string
  price_tiyin: number
  /** Current responsible doctor (chief until referred). */
  doctor: Doctor | null
  /** Chief doctor first, then referred specialists (consultation_doctors). */
  doctors: Doctor[]
  referred: boolean
  scheduled_at: string | null
  created_at: string
  expires_at: string | null
  completed_at: string | null
  reg_number: string | null
  payment: PaymentSummary | null
  last_seq: number
  patient_read_seq: number
  /** Highest seq any participating doctor has read: drives the double tick. */
  peer_read_seq: number
  /** Doctor messages after patient_read_seq. */
  unread_count: number
  record_id: string | null
}

export interface FileMeta {
  id: string
  name: string
  mime: string
  size: number
  duration_s?: number
  url?: string
}

export type MessageKind = 'text' | 'voice' | 'file' | 'record'

export interface Message {
  id: number
  consultation_id: string
  seq: number
  sender_type: 'patient' | 'doctor'
  sender_id: string
  sender_name: string
  kind: MessageKind
  body: string | null
  file: FileMeta | null
  client_msg_id: string
  created_at: string
  /** Set when the patient edited the text (allowed for 1 minute after sending). */
  edited_at: string | null
  /** Set when the patient deleted it (1 minute); body and file are gone, the chat shows "Bu xabar oʻchirildi". */
  deleted_at: string | null
}

/** The patient may edit (text) or delete (any kind) their own message for this long after sending. */
export const AMEND_WINDOW_MS = 60_000

export interface Payment {
  id: string
  order_no: string
  consultation_id: string
  provider: PaymentProvider
  amount_tiyin: number
  status: 'pending' | 'paid' | 'cancelled'
  paid_at: string | null
  checkout_url: string
}

/* ---------- manual payment: a card transfer and a receipt (docs MANUAL-PAYMENT-FRONTEND.md, v1.0) ---------- */
/** The server's payment mode: `manual` (card + receipt, Payme/Click hidden) or `online` (the Payme/Click flow). */
export type PayMode = 'manual' | 'online'
/** GET /payment-info/: 200 or 409 payment_card_not_configured mean manual (the card is null in the second case); 409 manual_payment_disabled means online. */
export interface PaymentInfo { mode: PayMode; card_number: string | null; card_holder: string | null; chat_message_limit: number }
export type ManualStatus = 'pending' | 'approved' | 'rejected' | 'refund_pending' | 'refunded' | 'refund_not_needed'
export type ManualTarget = 'consultation' | 'video_section'
/** One receipt (ManualPaymentOut). The receipt file is behind the Bearer token (api.payments.receipt). */
export interface ManualPayment {
  id: string
  target: ManualTarget
  consultation_id: string | null
  section_id: string | null
  amount_tiyin: number
  status: ManualStatus
  reject_reason: string | null
  receipt_mime: string
  receipt_size: number
  created_at: string
  reviewed_at: string | null
}
/** GET /consultations/{id}/manual-payment/: the latest receipt, and how many messages the patient may still send before approval
 *  (null: no limit, paid or in progress; 0 on a closed chat). */
export interface ConsultationPayState { payment: ManualPayment | null; messages_left: number | null }
/** Receipts and the chat-before-approval limit: JPEG, PNG, WEBP or PDF up to 10 MB (the server reads the type from the content). */
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
export const RECEIPT_MAX = 10 * 1024 * 1024
/** GET /doctor/payment-reviews/ (the chief): a consultation receipt waiting for a decision, oldest first. */
export interface PaymentReview {
  id: string
  consultation_id: string
  patient: { id: string; full_name: string }
  service: { id: string; title: string }
  amount_tiyin: number
  receipt_mime: string
  created_at: string
  /** the same file was sent with another payment too (any status): a warning, the chief decides */
  duplicate: boolean
}

/** medical_record_versions: a signed version never changes; a correction is a new version with a reason. */
export interface RecordVersion {
  version: number
  complaints: string
  anamnesis: string
  diagnosis_code: string
  diagnosis_text: string
  treatment: string
  follow_up_at: string | null
  author: Doctor
  reason: string | null
  created_at: string
}

export interface MedicalRecord {
  id: string
  consultation_id: string
  reg_number: string
  signed_at: string
  current_version: number
  versions: RecordVersion[]
}

export type NotificationType = 'payment.paid' | 'consultation.accepted' | 'consultation.referred' | 'message.new' | 'record.signed' | 'visit.reminder'
  | 'manual_payment.submitted' | 'manual_payment.approved' | 'manual_payment.rejected' | 'manual_payment.video_submitted' | 'manual_payment.refund_required'
  | 'video_subscription.activated' | 'video_subscription.expiring'

/** Push text never carries medical data; the in-app list shows the same neutral text. */
export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  body: string
  consultation_id: string | null
  /** video receipts and subscriptions name the section instead */
  section_id: string | null
  created_at: string
  read_at: string | null
}

export interface RegisterInput {
  full_name: string
  phone: string
  birth_date: string
  gender: Gender
  password: string
  consent: boolean
  consent_given_by: 'self' | 'parent' | 'guardian' | 'representative'
}

/* ---------- doctor side ---------- */

/** GET /me/ for a doctor. */
export interface DoctorMe extends Doctor {
  phone: string
  totp_enabled: boolean
}

export interface CasePatient {
  id: string
  full_name: string
  age: number
  gender: Gender
  phone: string
}

/** One consultation as a doctor sees it in the queue, the chat list and the schedule. */
export interface DoctorCase {
  id: string
  kind: 'online' | 'clinic'
  parent_id: string | null
  status: ConsultationStatus
  outcome: Outcome | null
  cancel_reason: Consultation['cancel_reason']
  complaint: string
  price_tiyin: number
  reg_number: string | null
  created_at: string
  paid_at: string | null
  scheduled_at: string | null
  completed_at: string | null
  patient: CasePatient
  doctor: Doctor | null
  doctors: Doctor[]
  referred: boolean
  /** The chief's note to the specialist (doctors only). */
  refer_note: string | null
  /** Minutes in the chief's queue since payment. */
  wait_min: number | null
  /** Patient messages after this doctor's last read. */
  unread: number
  last: { kind: MessageKind; body: string | null; at: string; from: 'patient' | 'doctor'; mine: boolean } | null
  /** Minutes the patient has not read this doctor's last message. */
  patient_unseen_min: number | null
  my_read_seq: number
  patient_read_seq: number
  last_seq: number
  record_id: string | null
  /** Referred to me and I have not written yet. */
  new_referral: boolean
  /** Clinic visit: the online conclusion it follows. */
  basis: { date: string; code: string | null } | null
}

export interface DoctorQueue {
  queue: DoctorCase[]
  active: DoctorCase[]
  visits: DoctorCase[]
}

/** GET/PUT /consultations/{id}/record/ — the draft only the doctor sees. */
export interface RecordDraft {
  complaints: string
  anamnesis: string
  diagnosis_code: string
  diagnosis_text: string
  treatment: string
  saved_at: string | null
}

export interface RegistryEntry {
  reg_number: string
  consultation_id: string
  registered_at: string
  patient_name: string
  patient_age: number
  patient_gender: Gender
  service_kind: 'online' | 'clinic'
  doctor: Doctor | null
  diagnosis_code: string | null
  diagnosis_text: string | null
  record_id: string | null
}

export interface RegistryFilter {
  days: number | null
  doctor_id: string | null
  service: 'online' | 'clinic' | null
  q: string
  diagnosis: string
}

export type ServerEvent =
  | { type: 'sync' }
  | { type: 'message.new'; consultation_id: string; seq: number }
  | { type: 'message.read'; consultation_id: string; /** the reader's last read seq, when the server says it */ read_seq?: number; /** who read; the server only tells the other side, so it may be missing */ by?: 'patient' | 'doctor' }
  | { type: 'message.updated'; consultation_id: string; message_id?: number }
  | { type: 'message.deleted'; consultation_id: string; message_id?: number }
  | { type: 'consultation.status'; consultation_id: string }
  | { type: 'notification.new' }
  | { type: 'payment.status'; payment_id: string }

/* ---------- admin panel (/admin/*): no medical data here ---------- */
export interface AdminMe { id: string; full_name: string; phone: string }
export interface AdminDoctor extends Doctor { phone: string; created_at: string }
export interface AdminDoctorInput { full_name: string; phone: string; password?: string; specialty: Specialty; bio: string | null; is_chief: boolean }
export interface AdminService extends Service { ikpu_code: string | null; package_code: string | null; vat_percent: number; created_at: string; updated_at: string }
export type AdminServicePatch = Partial<Pick<AdminService, 'name' | 'price_tiyin' | 'ikpu_code' | 'package_code' | 'vat_percent' | 'is_active'>>
export interface AdminPatient { id: string; full_name: string; phone: string; birth_date: string; age: number; gender: Gender; is_active: boolean; created_at: string }
export type AdminPaymentStatus = 'pending' | 'paid' | 'cancelled' | 'refund_pending' | 'refunded'
export interface AdminPayment {
  id: string; order_no: string; provider: PaymentProvider; amount_tiyin: number; status: AdminPaymentStatus
  consultation_id: string; paid_at: string | null; cancelled_at: string | null; created_at: string
}
export interface ReportSummary {
  date_from: string; date_to: string
  consultations: { total: number; by_status: Record<string, number>; by_kind: Record<string, number> }
  payments: { paid: { count: number; amount_tiyin: number }; refunded: { count: number; amount_tiyin: number }; refund_pending_count: number }
  new_patients: number; active_doctors: number; unanswered_messages: number
}
export interface ResetCode { code: string; expires_at: string; account_type: 'patient' | 'doctor' | 'admin'; account_id: string }
/** GET/PUT /admin/payment-settings/: the clinic card (16 digits, Luhn), its holder (3–100) and the chat limit before approval (0–50). */
export interface PaymentSettings { card_number: string | null; card_holder: string | null; chat_message_limit: number; updated_at: string | null; updated_by: string | null }
export interface PaymentSettingsInput { card_number: string; card_holder: string; chat_message_limit: number }
/** GET /admin/manual-payments/: newest first. */
export interface AdminManualPayment extends ManualPayment {
  patient: { id: string; full_name: string; phone: string }
  reviewed_by_type: string | null
  reviewed_by: string | null
  updated_at: string
  duplicate: boolean
}
export interface ManualFilter { status?: ManualStatus; target?: ManualTarget; limit?: number; offset?: number }
export interface Totals { count: number; amount_tiyin: number }
export interface TargetTotals { consultation: Totals; video_section: Totals; total: Totals }
/** GET /admin/manual-payments/summary/: by the day the receipt was sent (Tashkent), each receipt counted by its current status. */
export interface ManualSummary { date_from: string | null; date_to: string | null; approved: TargetTotals; refunded: TargetTotals; refund_pending: TargetTotals }

/* ---------- Telegram Mini App (openapi.json: "Telegram") ---------- */
/** Which bot: patients use @drnazirjonovbot, doctors @drnazirjonov_bot. The admin never signs in through Telegram. */
export type TelegramAccount = 'patient' | 'doctor'
/** GET /me/telegram/ (also the answer of POST and PATCH). */
export interface TelegramStatus {
  linked: boolean
  /** bot messages on (only neutral text such as "Shifokor xulosasi tayyor"; details stay in the Mini App) */
  notify: boolean
  /** the user let the bot write to them (requestWriteAccess) */
  can_write: boolean
  /** the bot's name without @; null while the bot is not set up on the server */
  bot_username: string | null
}

/* ---------- video lessons (openapi.json: "Video darslar", "Admin: video darslar", "Admin: video yuklash (tus)") ---------- */
/** GET /video-sections/: active sections by sort_order. `image` is an open link (plain <img src>, no token). */
export interface VideoSection {
  id: string
  title: string
  description: string | null
  image: string | null
  /** Monthly price in tiyin. In manual payment mode a patient watches with a paid month (access); a free section is open to all. */
  price_tiyin: number
  /** Ready and published videos (the admin list counts every video). */
  video_count: number
  /** Manual mode only (the patient's own): without it, or in online mode, every signed-in user watches. */
  access?: VideoAccess | null
}
/** active: the month is paid (or the section is free). payment_status: the latest receipt for this section. */
export interface VideoAccess { active: boolean; active_until: string | null; payment_status: ManualStatus | null }
/** GET /me/video-subscriptions/ */
export interface VideoSubscription { section: { id: string; title: string; image: string | null }; active_until: string; is_active: boolean }
/** One lesson in GET /video-sections/{id}/: only ready and published ones, by sort_order. */
export interface VideoItem { id: string; title: string; description: string | null; thumbnail: string | null; duration_seconds: number | null }
export interface VideoSectionDetail extends VideoSection { videos: VideoItem[] }
/** A quality variant: name ("720p"), size and bandwidth (bit/s). */
export interface Rendition { name: string; width: number | null; height: number | null; bandwidth: number | null }
/** POST /videos/{id}/playback/: the HLS master link (stream token in ?t=), the watermark text, qualities and speeds. */
export interface Playback { master_url: string; expires_at: string; watermark: string; renditions: Rendition[]; playback_rates: number[] }

export interface AdminVideoSection extends VideoSection { sort_order: number; is_active: boolean; created_at: string; updated_at: string }
export interface VideoSectionInput { title: string; description: string | null; price_tiyin: number; sort_order: number; is_active: boolean }
export type VideoStatus = 'awaiting_upload' | 'uploading' | 'queued' | 'processing' | 'ready' | 'failed'
/** GET /admin/videos/{id}/: status, transcode progress (0–100), error and qualities. */
export interface AdminVideo {
  id: string
  section_id: string
  title: string
  description: string | null
  thumbnail: string | null
  status: VideoStatus
  progress: number
  error: string | null
  duration_seconds: number | null
  renditions: Rendition[]
  /** Size of the uploaded original, bytes. */
  source_size: number | null
  sort_order: number
  is_published: boolean
  attempts: number
  created_at: string
  updated_at: string
  processed_at: string | null
}
export interface VideoInput { title: string; description: string | null; sort_order: number; is_published: boolean }
/** PATCH /admin/videos/{id}/: only the fields sent change; section_id moves the video to another active section. */
export type VideoPatch = Partial<VideoInput> & { section_id?: string }
/** Largest video file the server takes (5 GB). */
export const VIDEO_MAX_BYTES = 5 * 1024 ** 3
