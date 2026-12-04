/* The admin panel on the real backend (/admin/*, openapi.json): the same shapes the mock returns.
   Lists ask for up to 100 rows (the server maximum); the panel filters on the client. */
import type { MockApi } from '../mock/server'
import type { AdminDoctor, AdminDoctorInput, AdminPatient, AdminPayment, AdminService, AdminServicePatch, ReportSummary, ResetCode, Specialty } from '../types'
import { assetUrl } from '../config'
import { del, get, patch, post } from './client'
import { adminVideos } from './videos'
import { manualAdmin } from './manual'
import type { AdminMeOut, AdminPaymentOut, AdminServiceOut as ServiceOut, DoctorOut, PageAdminPaymentOut, PageDoctorOut, PagePatientOut, PageServiceOut, PatientOut, ResetCodeOut } from './schema'

const doctorOf = (d: DoctorOut): AdminDoctor => ({ id: d.id, full_name: d.full_name, phone: d.phone, bio: d.bio ?? null, specialty: d.specialty as Specialty, is_chief: d.is_chief, is_active: d.is_active, created_at: d.created_at, image: assetUrl(d.image) })
const serviceOf = (s: ServiceOut): AdminService => ({ ...s, kind: s.kind === 'clinic' ? 'clinic' : 'online' })
const patientOf = (p: PatientOut): AdminPatient => ({ ...p, gender: p.gender === 'female' ? 'female' : 'male' })
const paymentOf = (p: AdminPaymentOut): AdminPayment => ({ ...p, status: p.status as AdminPayment['status'] })
const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export const adminSide: MockApi['admin'] = {
  me: async () => { const m = await get<AdminMeOut>('/me/'); return { id: m.id, full_name: m.full_name, phone: m.phone } },
  summary: async (days = 30) => get<ReportSummary>('/admin/reports/summary/', { date_from: ymd(Date.now() - (days - 1) * 864e5), date_to: ymd(Date.now()) }),
  doctors: {
    list: async () => (await get<PageDoctorOut>('/admin/doctors/', { limit: 100 })).items.map(doctorOf),
    create: async (input: AdminDoctorInput) => doctorOf(await post<DoctorOut>('/admin/doctors/', input)),
    update: async (id: string, p: Partial<AdminDoctorInput> & { is_active?: boolean }) => doctorOf(await patch<DoctorOut>(`/admin/doctors/${id}/`, p)),
  },
  services: {
    list: async () => (await get<PageServiceOut>('/admin/services/', { limit: 100 })).items.map(serviceOf),
    update: async (id: string, p: AdminServicePatch) => serviceOf(await patch<ServiceOut>(`/admin/services/${id}/`, p)),
  },
  patients: {
    list: async (q = '') => (await get<PagePatientOut>('/admin/patients/', { q: q.trim() || undefined, limit: 100 })).items.map(patientOf),
    update: async (id: string, p: { is_active?: boolean; phone?: string }) => { await patch(`/admin/patients/${id}/`, p); return { ok: true } },
  },
  payments: {
    list: async () => (await get<PageAdminPaymentOut>('/admin/payments/', { limit: 100 })).items.map(paymentOf),
    refund: async (id: string) => { await post(`/admin/payments/${id}/refund/`); return { ok: true } },
  },
  resetCode: async (account_type: 'patient' | 'doctor', account_id: string): Promise<ResetCode> => {
    const r = await post<ResetCodeOut>('/admin/password-reset-codes/', { account_type, account_id })
    return { code: r.code, expires_at: r.expires_at, account_type: r.account_type, account_id: r.account_id }
  },
  /** DELETE /admin/telegram-links/{type}/{id}/: unlinks Telegram and signs the account out on every device (404: not linked). */
  telegramUnlink: async (account_type: 'patient' | 'doctor', account_id: string) => { await del(`/admin/telegram-links/${account_type}/${account_id}/`); return { ok: true } },
  videos: adminVideos,
  /* manual mode: the clinic card, receipts, refunds and the report (manual.ts) */
  ...manualAdmin,
}
