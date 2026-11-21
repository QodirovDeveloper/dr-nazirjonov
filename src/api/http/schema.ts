/* Generated from openapi.json ("Dr Nazirjonov API" 1.0.0) by a one-off script; do not edit by hand.
   Shapes of the real FastAPI server. The pages use src/api/types.ts; src/api/http maps between them. */

export type AccountType = "patient" | "doctor" | "admin"
export type ActorType = "patient" | "doctor" | "admin" | "system"
export interface AdminCreate {
  full_name: string
  phone: string
  password: string
}
export interface AdminMeOut {
  account_type?: "admin"
  id: string
  full_name: string
  phone: string
  totp_enabled: boolean
  created_at: string
}
export interface AdminOut {
  id: string
  full_name: string
  phone: string
  is_active: boolean
  created_at: string
}
export interface AdminPaymentOut {
  id: string
  order_no: string
  provider: PaymentProvider
  amount_tiyin: number
  status: PaymentStatus
  consultation_id: string
  paid_at: string | null
  cancelled_at: string | null
  created_at: string
}
export interface AdminUpdate {
  full_name?: string | null
  phone?: string | null
  password?: string | null
  is_active?: boolean | null
}
export interface AuditOut {
  id: string
  actor_type: string
  actor_id: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  ip: string | null
  details: Record<string, unknown> | null
  created_at: string
}
export interface Bodyuploadfileapiv1filespost {
  consultation_id: string
  file: string
}
export interface ConsultationCreate {
  service_id: string
  complaint: string
}
export interface ConsultationDetailOut {
  id: string
  kind: string
  status: string
  outcome: string | null
  cancel_reason: string | null
  service: ServiceBrief
  price_tiyin: number
  patient: PatientBrief
  doctor: DoctorBrief | null
  parent_id: string | null
  scheduled_at: string | null
  paid_at: string | null
  completed_at: string | null
  created_at: string
  last_seq: number
  unread_count: number
  complaint: string | null
}
export interface ConsultationOut {
  id: string
  kind: string
  status: string
  outcome: string | null
  cancel_reason: string | null
  service: ServiceBrief
  price_tiyin: number
  patient: PatientBrief
  doctor: DoctorBrief | null
  parent_id: string | null
  scheduled_at: string | null
  paid_at: string | null
  completed_at: string | null
  created_at: string
  last_seq: number
  unread_count: number
}
export interface ConsultationStats {
  total: number
  by_status: Record<string, number>
  by_kind: Record<string, number>
}
export type ConsultationStatus = "pending_payment" | "paid" | "in_progress" | "completed" | "expired" | "cancelled"
export interface DeviceIn {
  push_id: string
  platform: DevicePlatform
}
export interface DeviceOut {
  id: string
  platform: DevicePlatform
  last_seen_at: string
}
export type DevicePlatform = "android" | "ios" | "web"
export interface DoctorBrief {
  id: string
  full_name: string
  specialty: string
  /** Photo link (GET /doctors/{id}/photo/), null when there is no photo. Added 2026-11-17. */
  image: string | null
}
export interface DoctorCreate {
  full_name: string
  phone: string
  password: string
  specialty: Specialty
  bio?: string | null
  is_chief?: boolean
}
export interface DoctorMeOut {
  account_type?: "doctor"
  id: string
  full_name: string
  phone: string
  bio: string | null
  specialty: Specialty
  is_chief: boolean
  totp_enabled: boolean
  created_at: string
  specialty_label: string
  /** Photo link (GET /doctors/{id}/photo/), null when there is no photo. Added 2026-11-17. */
  image: string | null
}
export interface DoctorOut {
  id: string
  full_name: string
  phone: string
  bio: string | null
  specialty: string
  is_chief: boolean
  is_active: boolean
  created_at: string
  specialty_label: string
  /** Photo link (GET /doctors/{id}/photo/), null when there is no photo. Added 2026-11-17. */
  image: string | null
}
export interface DoctorPublicOut {
  id: string
  full_name: string
  bio: string | null
  specialty: Specialty
  is_chief: boolean
  specialty_label: string
  /** Photo link (GET /doctors/{id}/photo/), null when there is no photo. Added 2026-11-17. */
  image: string | null
}
export interface DoctorRecordOut {
  consultation_id: string
  draft: RecordDraftOut
  current_version: number
  signed_at: string | null
  versions: RecordVersionOut[]
}
export interface DoctorUpdate {
  full_name?: string | null
  phone?: string | null
  password?: string | null
  specialty?: Specialty | null
  bio?: string | null
  is_chief?: boolean | null
  is_active?: boolean | null
}
export interface ErrorOut {
  code: string
  detail: string
}
export interface FileBrief {
  id: string
  mime: string
  size: number
  original_name: string | null
}
export interface FileOut {
  id: string
  mime: string
  size: number
  original_name: string | null
  created_at: string
}
export type Gender = "male" | "female"
export interface HistoryItemOut {
  consultation_id: string
  kind: string
  service_name: string
  doctor: MedicalDoctorBrief | null
  signed_at: string
  version: RecordVersionOut
}
export interface LoginIn {
  phone: string
  password: string
  totp_code?: string | null
}
export interface MedicalDoctorBrief {
  id: string
  full_name: string
  specialty: string
  specialty_label: string
  /** Photo link (GET /doctors/{id}/photo/), null when there is no photo. Added 2026-11-17. */
  image: string | null
}
export interface MessageCreate {
  client_msg_id: string
  kind: "text" | "voice" | "file"
  body?: string | null
  file_id?: string | null
}
export interface MessageListOut {
  items: MessageOut[]
  last_seq: number
}
export interface MessageOut {
  id: number
  seq: number
  sender_type: string
  sender_id: string
  kind: string
  body: string | null
  file: FileBrief | null
  client_msg_id: string
  created_at: string
  /** Added 2026-11-18: the patient edited / deleted it within 1 minute. */
  edited_at: string | null
  deleted_at: string | null
}
export interface MessageEdit { body: string }
export interface ReadOut { read_seq: number }
export interface WsTicketOut { ticket: string; expires_in: number }
export interface NotificationOut {
  id: string
  type: string
  title: string
  body: string
  data: Record<string, unknown>
  read_at: string | null
  created_at: string
}
export interface OutboxStats {
  pending: number
  failed: number
}
export interface PageAdminOut {
  items: AdminOut[]
  total: number
}
export interface PageAdminPaymentOut {
  items: AdminPaymentOut[]
  total: number
}
export interface PageAuditOut {
  items: AuditOut[]
  total: number
}
export interface PageConsultationOut {
  items: ConsultationOut[]
  total: number
}
export interface PageDoctorOut {
  items: DoctorOut[]
  total: number
}
export interface PageHistoryItemOut {
  items: HistoryItemOut[]
  total: number
}
export interface PageNotificationOut {
  items: NotificationOut[]
  total: number
}
export interface PagePatientOut {
  items: PatientOut[]
  total: number
}
export interface PageRegistryEntryAdminOut {
  items: RegistryEntryAdminOut[]
  total: number
}
export interface PageRegistryEntryOut {
  items: RegistryEntryOut[]
  total: number
}
export interface PageServiceOut {
  items: AdminServiceOut[]
  total: number
}
export interface PasswordChangeIn {
  current_password: string
  new_password: string
}
export interface PasswordResetIn {
  account_type: AccountType
  phone: string
  code: string
  new_password: string
}
export interface PatientBrief {
  id: string
  full_name: string
  age: number
  gender: string
}
export interface PatientMeOut {
  account_type?: "patient"
  id: string
  full_name: string
  phone: string
  birth_date: string
  age: number
  gender: Gender
  totp_enabled: boolean
  created_at: string
}
export interface PatientOut {
  id: string
  full_name: string
  phone: string
  birth_date: string
  age: number
  gender: string
  is_active: boolean
  created_at: string
}
export interface PatientRecordOut {
  consultation_id: string
  current_version: number
  signed_at: string
  version: RecordVersionOut
}
export interface PatientUpdate {
  is_active?: boolean | null
  phone?: string | null
}
export interface PaymentBucket {
  count: number
  amount_tiyin: number
}
export interface PaymentCreateIn {
  provider: PaymentProvider
}
export interface PaymentCreateOut {
  id: string
  order_no: string
  provider: PaymentProvider
  amount_tiyin: number
  status: PaymentStatus
  checkout_url?: string | null
  created_at: string
}
export interface PaymentOut {
  id: string
  order_no: string
  provider: PaymentProvider
  amount_tiyin: number
  status: PaymentStatus
  paid_at: string | null
  cancelled_at: string | null
  created_at: string
  checkout_url?: string | null
}
export type PaymentProvider = "payme" | "click"
export interface PaymentStats {
  paid: PaymentBucket
  refunded: PaymentBucket
  refund_pending_count: number
}
export type PaymentStatus = "pending" | "paid" | "cancelled" | "refund_pending" | "refunded"
export interface QueueItemOut {
  id: string
  kind: string
  status: string
  outcome: string | null
  cancel_reason: string | null
  service: ServiceBrief
  price_tiyin: number
  patient: PatientBrief
  doctor: DoctorBrief | null
  parent_id: string | null
  scheduled_at: string | null
  paid_at: string | null
  completed_at: string | null
  created_at: string
  last_seq: number
  unread_count: number
  complaint_preview: string
  waiting_minutes: number
  waiting_alert: boolean
  patient_unread_alert: boolean
}
export interface QueueOut {
  new: QueueItemOut[]
  active: QueueItemOut[]
  clinic: QueueItemOut[]
}
export interface ReadIn {
  seq: number
}
export interface ReadOut {
  read_seq: number
}
export interface RecordCorrectionIn {
  complaints?: string | null
  anamnesis?: string | null
  diagnosis_code?: string | null
  diagnosis_text?: string | null
  treatment?: string | null
  follow_up_at?: string | null
  reason: string
}
export interface RecordDraftIn {
  complaints?: string | null
  anamnesis?: string | null
  diagnosis_code?: string | null
  diagnosis_text?: string | null
  treatment?: string | null
  follow_up_at?: string | null
}
export interface RecordDraftOut {
  complaints?: string | null
  anamnesis?: string | null
  diagnosis_code?: string | null
  diagnosis_text?: string | null
  treatment?: string | null
  follow_up_at?: string | null
}
export interface RecordSignIn {
  follow_up_service_id?: string | null
}
export interface RecordVersionOut {
  id: string
  version: number
  complaints: string | null
  anamnesis: string | null
  diagnosis_code: string | null
  diagnosis_text: string
  treatment: string | null
  follow_up_at: string | null
  reason: string | null
  author: MedicalDoctorBrief | null
  created_at: string
}
export interface ReferIn {
  doctor_id: string
  note?: string | null
}
export interface RefreshIn {
  refresh_token: string
}
export interface RegisterIn {
  full_name: string
  phone: string
  birth_date: string
  gender: Gender
  password: string
  consent: boolean
  consent_given_by?: string | null
}
export interface RegistryEntryAdminOut {
  id: string
  reg_number: string
  registered_at: string
  consultation_id: string
  patient_id: string
  patient_name: string
  patient_age: number
  patient_gender: string
  service_kind: string
  doctor: MedicalDoctorBrief | null
}
export interface RegistryEntryOut {
  id: string
  reg_number: string
  registered_at: string
  consultation_id: string
  patient_id: string
  patient_name: string
  patient_age: number
  patient_gender: string
  service_kind: string
  doctor: MedicalDoctorBrief | null
  diagnosis_code: string | null
  diagnosis_text: string | null
  record_version: number | null
}
export interface ReportSummary {
  date_from: string
  date_to: string
  consultations: ConsultationStats
  payments: PaymentStats
  new_patients: number
  active_doctors: number
  outbox: OutboxStats
  unanswered_messages: number
}
export interface ResetCodeCreate {
  account_type: AccountType
  account_id: string
}
export interface ResetCodeOut {
  code: string
  expires_at: string
  account_type: AccountType
  account_id: string
}
export interface ServiceBrief {
  id: string
  code: string
  name: string
  kind: string
}
export interface ServiceCreate {
  code: string
  kind: ServiceKind
  name: string
  price_tiyin: number
  ikpu_code?: string | null
  package_code?: string | null
  vat_percent?: number
  is_active?: boolean
}
export type ServiceKind = "online" | "clinic"
export interface ServiceUpdate {
  name?: string | null
  price_tiyin?: number | null
  ikpu_code?: string | null
  package_code?: string | null
  vat_percent?: number | null
  is_active?: boolean | null
}
export interface SignedRecordOut {
  consultation_id: string
  draft: RecordDraftOut
  current_version: number
  signed_at: string | null
  versions: RecordVersionOut[]
  outcome: string
  follow_up_consultation_id: string | null
}
export type Specialty = "nevropatolog" | "kardiolog" | "endokrinolog" | "terapevt" | "pediatr" | "ginekolog" | "urolog" | "gastroenterolog" | "dermatolog" | "lor" | "oftalmolog" | "travmatolog" | "pulmonolog" | "psixoterapevt"
export interface SpecialtyOut {
  value: string
  label: string
}
export interface TokenPairOut {
  access_token: string
  refresh_token: string
  token_type: "bearer"
  expires_in: number
  account_type: AccountType
  account_id: string
}
export interface TotpConfirmIn {
  code: string
}
export interface TotpDisableIn {
  password: string
  code: string
}
export interface TotpSetupIn {
  password: string
}
export interface TotpSetupOut {
  secret: string
  otpauth_uri: string
}
export interface UnreadCountOut {
  count: number
}
export interface WsTicketOut {
  ticket: string
  expires_in: number
}
export interface AdminServiceOut {
  id: string
  code: string
  kind: string
  name: string
  price_tiyin: number
  ikpu_code: string | null
  package_code: string | null
  vat_percent: number
  is_active: boolean
  created_at: string
  updated_at: string
}
export interface CatalogServiceOut {
  id: string
  code: string
  kind: ServiceKind
  name: string
  price_tiyin: number
}

/* Video lessons, copied from openapi.json on 2026-11-21 (tags "Video darslar", "Admin: video darslar", "Admin: video yuklash (tus)"). */
export interface RenditionOut {
  name: string
  width?: number | null
  height?: number | null
  bandwidth?: number | null
}
export interface VideoSectionOut {
  id: string
  title: string
  description: string | null
  image: string | null
  price_tiyin: number
  video_count: number
}
export interface VideoItemOut {
  id: string
  title: string
  description: string | null
  thumbnail: string | null
  duration_seconds: number | null
}
export interface VideoSectionDetailOut extends VideoSectionOut {
  videos: VideoItemOut[]
}
export interface PlaybackOut {
  master_url: string
  expires_at: string
  watermark: string
  renditions: RenditionOut[]
  playback_rates: number[]
}
export interface AdminVideoSectionOut {
  id: string
  title: string
  description: string | null
  image: string | null
  price_tiyin: number
  sort_order: number
  is_active: boolean
  video_count: number
  created_at: string
  updated_at: string
}
export interface PageAdminVideoSectionOut {
  items: AdminVideoSectionOut[]
  total: number
}
export interface VideoSectionCreate {
  title: string
  description?: string | null
  price_tiyin: number
  sort_order?: number
  is_active?: boolean
}
export interface VideoSectionUpdate {
  title?: string | null
  description?: string | null
  price_tiyin?: number | null
  sort_order?: number | null
  is_active?: boolean | null
}
export interface VideoAdminOut {
  id: string
  section_id: string
  title: string
  description: string | null
  thumbnail?: string | null
  status: string
  progress: number
  error: string | null
  duration_seconds: number | null
  renditions: RenditionOut[]
  source_size: number | null
  sort_order: number
  is_published: boolean
  attempts: number
  created_at: string
  updated_at: string
  processed_at: string | null
}
export interface VideoCreate {
  title: string
  description?: string | null
  sort_order?: number
  is_published?: boolean
}
export interface VideoUpdate {
  title?: string | null
  description?: string | null
  sort_order?: number | null
  is_published?: boolean | null
  section_id?: string | null
}
