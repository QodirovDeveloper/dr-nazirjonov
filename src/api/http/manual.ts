/* Manual payment on the real server (docs MANUAL-PAYMENT-FRONTEND.md v1.0, openapi.json of 2026-12-03): the patient
   transfers money to the clinic card and sends a receipt; the chief approves consultation receipts, the admin video ones.
   schema.ts was generated before this part existed, so the server shapes are written out here. */
import type { MockApi } from '../mock/server'
import type {
  AdminManualPayment, ConsultationPayState, ManualFilter, ManualPayment, ManualStatus, ManualSummary, ManualTarget, PaymentInfo, PaymentReview,
  PaymentSettings, PaymentSettingsInput, VideoAccess, VideoSubscription,
} from '../types'
import { assetUrl } from '../config'
import { ApiError, get, post, put, transfer } from './client'

/* ---------- server shapes ---------- */
interface PaymentInfoOut { card_number: string; card_holder: string; chat_message_limit: number }
interface ManualPaymentOut {
  id: string; target: string; consultation_id: string | null; section_id: string | null; amount_tiyin: number; status: string
  reject_reason: string | null; receipt_mime: string; receipt_size: number; receipt_url: string; created_at: string; reviewed_at: string | null
}
interface ConsultationPaymentOut { payment: ManualPaymentOut | null; messages_left: number | null }
interface PaymentReviewOut {
  id: string; consultation_id: string; patient: { id: string; full_name: string }; service: { id: string; title: string }
  amount_tiyin: number; receipt_mime: string; receipt_url: string; created_at: string; duplicate: boolean
}
interface AdminManualPaymentOut extends ManualPaymentOut {
  patient: { id: string; full_name: string; phone: string }; reviewed_by_type: string | null; reviewed_by: string | null; updated_at: string; duplicate: boolean
}
interface PageAdminManualPaymentOut { items: AdminManualPaymentOut[]; total: number }
export interface SectionAccessOut { active: boolean; active_until: string | null; payment_status: string | null }
interface VideoSubscriptionOut { section: { id: string; title: string; image: string | null }; active_until: string; is_active: boolean }

/* ---------- adapters ---------- */
const STATUSES: ManualStatus[] = ['pending', 'approved', 'rejected', 'refund_pending', 'refunded', 'refund_not_needed']
/* An unknown status (a newer server) reads as "being checked": the screen then waits instead of offering a second receipt. */
const statusOf = (s: string | null): ManualStatus => (STATUSES.includes(s as ManualStatus) ? s as ManualStatus : 'pending')
const manualOf = (p: ManualPaymentOut): ManualPayment => ({
  id: p.id, target: (p.target === 'video_section' ? 'video_section' : 'consultation') as ManualTarget, consultation_id: p.consultation_id, section_id: p.section_id,
  amount_tiyin: p.amount_tiyin, status: statusOf(p.status), reject_reason: p.reject_reason, receipt_mime: p.receipt_mime, receipt_size: p.receipt_size,
  created_at: p.created_at, reviewed_at: p.reviewed_at,
})
const adminManualOf = (p: AdminManualPaymentOut): AdminManualPayment => ({
  ...manualOf(p), patient: p.patient, reviewed_by_type: p.reviewed_by_type, reviewed_by: p.reviewed_by, updated_at: p.updated_at, duplicate: p.duplicate,
})
/** `access` of a video section (manual mode only; online mode has none and every patient watches). */
export const accessOf = (a: SectionAccessOut | null | undefined): VideoAccess | null =>
  a ? { active: a.active, active_until: a.active_until, payment_status: a.payment_status ? statusOf(a.payment_status) : null } : null

/** Multipart `file` with progress and no fixed time limit (a PDF on a slow line), like chat files. */
const sendReceipt = async (url: string, file: File, onProgress?: (pct: number | null) => void) => {
  const fd = new FormData(); fd.append('file', file)
  return manualOf(await transfer<ManualPaymentOut>({ method: 'post', url, data: fd, headers: { 'Content-Type': 'multipart/form-data' } }, onProgress))
}
const isCode = (e: unknown, ...codes: string[]) => e instanceof ApiError && codes.includes(e.code)

export const manualPayments: Pick<MockApi['payments'], 'info' | 'manual' | 'submitReceipt' | 'receipt'> = {
  /* 200 or 409 payment_card_not_configured: manual mode (no card yet in the second case). 409 manual_payment_disabled: online mode,
     and so is 404 (a server from before this part). */
  info: async (): Promise<PaymentInfo> => {
    try {
      const r = await get<PaymentInfoOut>('/payment-info/')
      return { mode: 'manual', card_number: r.card_number, card_holder: r.card_holder, chat_message_limit: r.chat_message_limit }
    } catch (e) {
      if (isCode(e, 'payment_card_not_configured')) return { mode: 'manual', card_number: null, card_holder: null, chat_message_limit: 0 }
      if (isCode(e, 'manual_payment_disabled') || (e instanceof ApiError && e.status === 404 && e.code !== 'network')) return { mode: 'online', card_number: null, card_holder: null, chat_message_limit: 0 }
      throw e
    }
  },
  manual: async (cid): Promise<ConsultationPayState> => {
    const r = await get<ConsultationPaymentOut>(`/consultations/${cid}/manual-payment/`)
    return { payment: r.payment ? manualOf(r.payment) : null, messages_left: r.messages_left }
  },
  submitReceipt: (cid, file, onProgress) => sendReceipt(`/consultations/${cid}/manual-payment/`, file, onProgress),
  /* The file is behind the Bearer token (Cache-Control: private, no-store): fetched as a blob for an object URL, never cached to disk. */
  receipt: id => transfer<Blob>({ method: 'get', url: `/manual-payments/${id}/receipt/`, responseType: 'blob' }),
}

export const manualDoctor: Pick<MockApi['doctor'], 'paymentReviews' | 'approvePayment' | 'rejectPayment'> = {
  paymentReviews: async (): Promise<PaymentReview[]> => (await get<PaymentReviewOut[]>('/doctor/payment-reviews/')).map(r => ({
    id: r.id, consultation_id: r.consultation_id, patient: r.patient, service: r.service, amount_tiyin: r.amount_tiyin, receipt_mime: r.receipt_mime,
    created_at: r.created_at, duplicate: r.duplicate,
  })),
  approvePayment: async id => manualOf(await post<ManualPaymentOut>(`/doctor/payment-reviews/${id}/approve/`)),
  rejectPayment: async (id, reason) => manualOf(await post<ManualPaymentOut>(`/doctor/payment-reviews/${id}/reject/`, { reason: reason.trim() })),
}

export const manualVideos: Pick<MockApi['videos'], 'submitReceipt' | 'subscriptions'> = {
  submitReceipt: (sid, file, onProgress) => sendReceipt(`/video-sections/${sid}/manual-payment/`, file, onProgress),
  subscriptions: async (): Promise<VideoSubscription[]> => (await get<VideoSubscriptionOut[]>('/me/video-subscriptions/')).map(s => ({
    section: { id: s.section.id, title: s.section.title, image: assetUrl(s.section.image) }, active_until: s.active_until, is_active: s.is_active,
  })),
}

export const manualAdmin: Pick<MockApi['admin'], 'paymentSettings' | 'manualPayments'> = {
  paymentSettings: {
    get: () => get<PaymentSettings>('/admin/payment-settings/'),
    save: (input: PaymentSettingsInput) => put<PaymentSettings>('/admin/payment-settings/', input),
  },
  manualPayments: {
    list: async (f: ManualFilter = {}) => {
      const page = await get<PageAdminManualPaymentOut>('/admin/manual-payments/', { status: f.status, target: f.target, limit: Math.min(100, f.limit ?? 50), offset: f.offset ?? 0 })
      return { items: page.items.map(adminManualOf), total: page.total }
    },
    approve: async id => adminManualOf(await post<AdminManualPaymentOut>(`/admin/manual-payments/${id}/approve/`)),
    reject: async (id, reason) => adminManualOf(await post<AdminManualPaymentOut>(`/admin/manual-payments/${id}/reject/`, { reason: reason.trim() })),
    refunded: async id => adminManualOf(await post<AdminManualPaymentOut>(`/admin/manual-payments/${id}/refunded/`)),
    refundNotNeeded: async id => adminManualOf(await post<AdminManualPaymentOut>(`/admin/manual-payments/${id}/refund-not-needed/`)),
    summary: (from?: string, to?: string) => get<ManualSummary>('/admin/manual-payments/summary/', { from: from || undefined, to: to || undefined }),
  },
}
