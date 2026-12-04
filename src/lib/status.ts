import type { Consultation, ConsultationPayState, PayMode } from '../api/types'
import { countdown, date, dateTime, isTomorrow, longDate, som, time, weekday } from './format'
import { expiryOf, PROVIDER_NAME } from './pay'

/** Manual payment mode: the mode and the receipt state of this consultation, when known (stores/pay.ts). */
export interface PayView { mode: PayMode | null; state: ConsultationPayState | null }

/** Chip keys and labels of the Design System (StatusChip). */
export const CHIP = {
  pay: 'Toʻlov kutilmoqda', queue: 'Navbatda', chat: 'Suhbatda', ref: 'Yoʻnaltirildi', done: 'Xulosa tayyor', clinic: 'Klinika koʻrigi',
  exp: 'Muddati oʻtdi', can: 'Bekor qilindi', wait: 'Kutilmoqda', in: 'Koʻrikda', fin: 'Yakunlandi', noshow: 'Kelmadi', uns: 'Imzolanmagan',
  on: 'Faol', off: 'Faol emas', sent: 'Yuborildi',
} as const
export type ChipKey = keyof typeof CHIP

/** Patient-side stage of one consultation: the same nine stages the prototype showed. */
export type Stage = 'pay' | 'queue' | 'chat' | 'ref' | 'done' | 'clinic' | 'exp' | 'can'

export function stageOf(c: Consultation, visit?: Consultation | null): Stage {
  switch (c.status) {
    case 'pending_payment': return 'pay'
    case 'paid': return 'queue'
    case 'in_progress': return c.referred ? 'ref' : 'chat'
    case 'completed': return visit && visit.status !== 'completed' && visit.status !== 'cancelled' ? 'clinic' : 'done'
    case 'expired': return 'exp'
    case 'cancelled': return 'can'
  }
}
export function chipOf(c: Consultation): ChipKey {
  if (c.kind === 'clinic') return c.status === 'in_progress' ? 'in' : c.status === 'completed' ? 'fin' : c.status === 'cancelled' ? (c.cancel_reason === 'no_show' ? 'noshow' : 'can') : 'wait'
  const s = stageOf(c)
  return s === 'clinic' ? 'done' : s
}

export interface JourneyNode { c: 'd' | 'n' | 'x' | 'o' | 'f'; b: string; s: string }

/** The journey line (vertical on phones, horizontal on wide screens). */
export function journey(c: Consultation | null, visit: Consultation | null, unread: number, pv?: PayView): JourneyNode[] {
  const pay = c?.payment?.status === 'paid' && c.payment.paid_at
    ? [som(c.price_tiyin), c.payment.provider ? PROVIDER_NAME[c.payment.provider] : '', `${date(c.payment.paid_at).slice(0, 5)} ${time(c.payment.paid_at)}`].filter(Boolean).join(' · ') : ''
  const L: [string, string][] = [['Shikoyat yuborildi', c ? short(c.complaint) : ''], ['Toʻlov qabul qilindi', pay], ['Bosh shifokor', 'Dr Nazirjonov, nevropatolog'],
    ['Mutaxassis', 'Kerak boʻlsa, shu suhbatga qoʻshiladi'], ['Xulosa', 'Imzolangach shu yerda chiqadi'], ['Klinikada koʻrik', 'Kerak boʻlsa, sana qoʻyiladi']]
  if (!c) {
    L[0] = ['Shikoyatingiz', '1–3 gap kifoya']; L[1] = ['Toʻlov', 'karta orqali']
    return L.map((x, i) => ({ c: (['x', 'x', 'x', 'o', 'x', 'o'] as const)[i], b: x[0], s: x[1] }))
  }
  const st = stageOf(c, visit)
  const M: Record<Stage, JourneyNode['c'][]> = {
    pay: ['d', 'n', 'x', 'o', 'x', 'o'], queue: ['d', 'd', 'n', 'o', 'x', 'o'], chat: ['d', 'd', 'n', 'o', 'x', 'o'], ref: ['d', 'd', 'd', 'n', 'x', 'o'],
    done: ['d', 'd', 'd', 'o', 'n', 'o'], clinic: ['d', 'd', 'd', 'o', 'd', 'n'], exp: ['d', 'f', 'x', 'o', 'x', 'o'], can: ['d', 'd', 'f', 'o', 'x', 'o'],
  }
  const until = expiryOf(c, pv?.state)
  const left = until ? countdown(until - Date.now()) : ''
  const receipt = pv?.mode === 'manual' ? pv.state?.payment ?? null : null
  const spec = c.doctors.find(d => !d.is_chief)
  const signed = c.completed_at ? `${date(c.completed_at)} · ${time(c.completed_at)}` : ''
  const over: Partial<Record<number, [string, string]>> = ({
    pay: { 1: receipt?.status === 'pending' ? ['Chek tekshirilmoqda', 'Bosh shifokor tasdiqlaydi'] : receipt?.status === 'rejected' ? ['Chek tasdiqlanmadi', `Yangi chek yuboring${left ? ` · ${left} qoldi` : ''}`] : ['Toʻlov kutilmoqda', [left && `${left} qoldi`, som(c.price_tiyin)].filter(Boolean).join(' · ')] },
    queue: { 2: ['Bosh shifokor navbatida', 'Tahlil va rasmlarni hozir yuborishingiz mumkin'] },
    chat: { 2: ['Bosh shifokor bilan suhbat', unread ? `${unread} ta yangi xabar` : 'Dr Nazirjonov, nevropatolog'] },
    ref: { 2: ['Bosh shifokor', spec ? `${cap(spec.specialty)}ga yoʻnaltirdi` : 'Yoʻnaltirdi'], 3: [spec ? `${cap(spec.specialty)} bilan suhbat` : 'Mutaxassis bilan suhbat', spec ? `${spec.full_name}${unread ? ` · ${unread} ta yangi xabar` : ''}` : ''] },
    done: { 4: ['Xulosa tayyor', signed] },
    clinic: { 4: ['Xulosa', signed], 5: ['Klinikada koʻrik', visit?.scheduled_at ? `${isTomorrow(visit.scheduled_at) ? 'Ertaga' : weekday(visit.scheduled_at)} · ${date(visit.scheduled_at).slice(0, 5)} · ${time(visit.scheduled_at)}` : ''] },
    exp: { 1: ['Toʻlov qilinmadi', '24 soat ichida toʻlanmadi'] },
    can: { 2: ['Bekor qilindi', c.cancel_reason === 'refund' ? 'Toʻlangan summa qaytariladi' : 'Buyurtma yopildi'] },
  } as Record<Stage, Partial<Record<number, [string, string]>>>)[st]
  if (st === 'can' && !c.payment?.paid_at) { M.can = ['d', 'f', 'x', 'o', 'x', 'o']; over[1] = ['Bekor qilindi', refundText(receipt?.status) ?? 'Toʻlanmagan buyurtma yopildi']; delete over[2] }
  return L.map((x, i) => { const o = over[i] ?? x; return { c: M[st][i], b: o[0], s: o[1] } })
}

/** A cancelled order's money in manual mode (the receipt's refund state). */
function refundText(s: string | undefined): string | null {
  return s === 'refund_pending' ? 'Toʻlovingiz qaytariladi' : s === 'refunded' ? 'Toʻlovingiz qaytarildi' : s === 'refund_not_needed' ? 'Toʻlov kelib tushmagan' : null
}

/** Headline block for Home and Detail. */
export function headline(c: Consultation, visit: Consultation | null, pv?: PayView) {
  const st = stageOf(c, visit)
  const doc = c.doctor
  const spec = c.doctors.find(d => !d.is_chief)
  const receipt = pv?.mode === 'manual' ? pv.state?.payment ?? null : null
  switch (st) {
    case 'pay':
      if (receipt?.status === 'pending') return { title: 'Chek tekshirilmoqda', sub: 'Bosh shifokor chekni koʻrib chiqadi. Tasdiqlangach suhbat ochiladi.' }
      if (receipt?.status === 'rejected') return { title: 'Chek tasdiqlanmadi', sub: `${receipt.reject_reason ? `Sabab: ${receipt.reject_reason}. ` : ''}Yangi chek yuboring.` }
      if (pv?.mode === 'manual') return { title: 'Toʻlov kutilmoqda', sub: 'Kartaga oʻtkazing va chekni yuboring. 24 soat ichida yuborilmasa, buyurtma yopiladi.' }
      return { title: 'Toʻlov kutilmoqda', sub: 'Buyurtma 24 soat ichida toʻlanmasa, bekor boʻladi.' }
    case 'queue': return { title: 'Navbatdasiz', sub: 'Bosh shifokor tez orada qabul qiladi. Hozircha tahlil yoki rasm yuborishingiz mumkin.' }
    case 'chat': return { title: 'Shifokor siz bilan yozishmoqda', sub: `${doc?.full_name ?? 'Dr Nazirjonov'} · bosh shifokor, nevropatolog` }
    case 'ref': return { title: `Sizga ${spec?.specialty ?? 'mutaxassis'} biriktirildi`, sub: `${spec?.full_name ?? ''} shu suhbatda davom ettiradi.` }
    case 'done': return { title: 'Xulosa tayyor', sub: `${doc?.full_name ?? ''} xulosani imzoladi · ${c.completed_at ? dateTime(c.completed_at) : ''}` }
    case 'clinic': return { title: visit?.scheduled_at && isTomorrow(visit.scheduled_at) ? 'Ertaga klinikada qayta koʻrik' : 'Klinikada qayta koʻrik', sub: visit?.scheduled_at ? `${longDate(visit.scheduled_at)}, ${weekday(visit.scheduled_at).toLowerCase()} · ${time(visit.scheduled_at)} · ${visit.doctor?.full_name ?? ''}` : '' }
    case 'exp': return { title: 'Buyurtma muddati oʻtdi', sub: '24 soat ichida toʻlanmadi. Xohlasangiz, yangi konsultatsiya boshlang.' }
    case 'can': {
      const r = refundText(receipt?.status)
      if (r) return { title: 'Konsultatsiya bekor qilindi', sub: `${r}. Savolingiz boʻlsa, klinikaga qoʻngʻiroq qiling.` }
      return { title: 'Konsultatsiya bekor qilindi', sub: c.cancel_reason === 'refund' ? 'Toʻlangan summa qaytariladi. Savolingiz boʻlsa, klinikaga qoʻngʻiroq qiling.' : 'Toʻlanmagan buyurtma yopildi.' }
    }
  }
}

export function short(s: string, n = 46) { const t = s.trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t }
export function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1) }
export const CLINIC_PHONE = '+998 71 000 00 00'
