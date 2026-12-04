/* Manual payment (docs MANUAL-PAYMENT-FRONTEND.md): the patient transfers the sum to the clinic card in any payment app
   and sends the receipt; the chief approves consultation receipts, the admin video ones. Helpers shared by the screens. */
import { RECEIPT_MAX, RECEIPT_TYPES, type Consultation, type ConsultationPayState, type ManualStatus } from '../api/types'
import type { IconName } from '../ui/Icon'

/** 8600123456789012 → 8600 1234 5678 9012 */
export const cardText = (n: string) => n.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ')
/** The payment screen of one consultation. In online mode (Payme/Click) it sends on to the old checkout step. */
export const payPath = (cid: string) => `/consultations/${cid}/pay`
export const videoPayPath = (sid: string) => `/videos/${sid}/pay`
export const RECEIPT_ACCEPT = RECEIPT_TYPES.join(',')
/** How a paid consultation was paid; the real server does not say (null), the mock does. */
export const PROVIDER_NAME = { payme: 'Payme', click: 'Click', card: 'Karta oʻtkazmasi' } as const

export type Tone = 'info' | 'ok' | 'warn' | 'bad'
/** A receipt's state in the patient's words (the admin and the chief have their own, see the pages). */
export const MANUAL_TEXT: Record<ManualStatus, { label: string; tone: Tone; icon: IconName }> = {
  pending: { label: 'Chek tekshirilmoqda', tone: 'info', icon: 'clock' },
  approved: { label: 'Toʻlov tasdiqlandi', tone: 'ok', icon: 'check' },
  rejected: { label: 'Chek tasdiqlanmadi', tone: 'bad', icon: 'alert' },
  refund_pending: { label: 'Pul qaytariladi', tone: 'warn', icon: 'refresh' },
  refunded: { label: 'Pul qaytarildi', tone: 'ok', icon: 'check' },
  refund_not_needed: { label: 'Pul kelib tushmagan', tone: 'info', icon: 'info' },
}

/** Quick reasons for a rejected receipt (the chief, the admin); the patient sees the text. */
export const REJECT_REASONS = ['Summa mos emas', 'Chek oʻqilmaydi', 'Toʻlov kartaga kelib tushmagan', 'Boshqa kartaga oʻtkazilgan', 'Chek boshqa toʻlovga tegishli']

const DAY = 864e5
/** When an unpaid order closes: never while a receipt waits, 24 h after a rejection, otherwise 24 h after the order (ms, or null). */
export function expiryOf(c: Consultation, s: ConsultationPayState | null | undefined): number | null {
  if (c.status !== 'pending_payment') return null
  const p = s?.payment
  if (p?.status === 'pending') return null
  if (p?.status === 'rejected' && p.reviewed_at) return Date.parse(p.reviewed_at) + DAY
  return c.expires_at ? Date.parse(c.expires_at) : null
}

/** A receipt that waits or was approved means money moved: cancelling the order brings it back (the clinic refunds). */
export const refundOnCancel = (s: ConsultationPayState | null | undefined) => s?.payment?.status === 'pending' || s?.payment?.status === 'approved'

const BY_EXT: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' }
/** Longest side when a big photo is shrunk: the receipt text stays readable for the chief. */
const SIDE = 2560

/**
 * Checks a picked receipt (JPEG, PNG, WEBP or PDF up to 10 MB) and shrinks a photo that is bigger, on the device.
 * Some pickers give no type: the extension decides then. Throws an Error with a message for the user.
 */
export async function prepareReceipt(file: File): Promise<File> {
  const type = RECEIPT_TYPES.includes(file.type) ? file.type : (BY_EXT[file.name.split('.').pop()?.toLowerCase() ?? ''] ?? '')
  if (!type) throw new Error('Chek rasm (JPEG, PNG, WEBP) yoki PDF boʻlsin. Toʻlov ilovasidagi chekning skrinshotini yuboring.')
  if (file.size <= RECEIPT_MAX) return type === file.type ? file : new File([file], file.name, { type })
  if (type === 'application/pdf') throw new Error('PDF 10 MB dan katta. Chekning skrinshotini yuboring.')
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch { throw new Error('Rasmni ochib boʻlmadi. Boshqa rasm yoki skrinshot tanlang.') }
  const scale = Math.min(1, SIDE / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const g = canvas.getContext('2d')
  if (!g) { bmp.close(); throw new Error('Rasmni tayyorlab boʻlmadi.') }
  g.fillStyle = '#fff'
  g.fillRect(0, 0, w, h)
  g.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.88))
  if (!blob || blob.size > RECEIPT_MAX) throw new Error('Rasm 10 MB dan katta. Chekning skrinshotini yuboring.')
  return new File([blob], 'chek.jpg', { type: 'image/jpeg' })
}
