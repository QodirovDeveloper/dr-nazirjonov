import { useEffect, useState } from 'react'
import { api, errorText } from '../api'
import type { AppNotification, Consultation, NotificationType, Service } from '../api/types'
import { som, stamp } from '../lib/format'
import { payPath, PROVIDER_NAME, refundOnCancel, videoPayPath } from '../lib/pay'
import { toast, useData } from '../stores/app'
import { usePay, usePayMode, usePayState } from '../stores/pay'
import type { IconName } from '../ui/Icon'
import { Button, Note } from '../ui/kit'
import { Overlay } from '../ui/Overlay'

let servicesCache: Service[] | null = null
export function useOnlineService(): Service | null {
  const [s, setS] = useState<Service[] | null>(servicesCache)
  useEffect(() => { if (!servicesCache) api.services.list().then(x => { servicesCache = x; setS(x) }).catch(() => setS([])) }, [])
  return s?.find(x => x.kind === 'online') ?? null
}

/** Load consultations once per screen (and keep them fresh through server events). */
export function useConsultations() {
  const list = useData(s => s.consultations)
  const error = useData(s => s.consultationsError)
  const load = useData(s => s.loadConsultations)
  useEffect(() => { load() }, [load])
  return { list, error, reload: load }
}

export function CancelDialog({ c, onClose }: { c: Consultation; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const load = useData(s => s.loadConsultations)
  /* manual mode: a receipt that waits or was approved means the money moved, and it comes back too */
  const mode = usePayMode()
  const pay = usePayState(c, mode)
  const paid = c.status === 'paid' || refundOnCancel(pay)
  const go = async () => {
    setBusy(true); setErr(null)
    try {
      await api.consultations.cancel(c.id); await load(); onClose(); toast('Konsultatsiya bekor qilindi')
      if (mode === 'manual') void usePay.getState().loadState(c.id)
    }
    catch (e) { setErr(errorText(e)) }
    finally { setBusy(false) }
  }
  return (
    <Overlay title="Konsultatsiyani bekor qilasizmi?" onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Yoʻq, qolsin</Button><Button kind="dg" loading={busy} onClick={go}>Bekor qilish</Button></>}>
      <p className="mu">{paid ? `Toʻlovingiz (${som(c.price_tiyin)}) qaytariladi. Qaytarishni klinika admini amalga oshiradi.` : 'Toʻlanmagan buyurtma yopiladi.'}</p>
      {err && <Note tone="bad" icon="lock">{err}</Note>}
    </Overlay>
  )
}

export interface NotifView { ic: IconName; t: string; s: string; tm: string; go: string }
export const NOTIF_ICON: Record<NotificationType, IconName> = {
  'message.new': 'chat', 'consultation.accepted': 'check', 'payment.paid': 'card', 'record.signed': 'doc', 'consultation.referred': 'refer', 'visit.reminder': 'cal',
  'manual_payment.submitted': 'card', 'manual_payment.approved': 'check', 'manual_payment.rejected': 'alert', 'manual_payment.video_submitted': 'card',
  'manual_payment.refund_required': 'refresh', 'video_subscription.activated': 'video', 'video_subscription.expiring': 'clock',
}
export function notifView(n: AppNotification, list: Consultation[] | null): NotifView {
  const c = list?.find(x => x.id === n.consultation_id)
  const ref = c?.reg_number ? `Onlayn konsultatsiya №${c.reg_number}` : 'Onlayn konsultatsiya'
  const ic = NOTIF_ICON[n.type] ?? 'bell'
  /* video receipts and subscriptions name a section, not a consultation */
  if (n.section_id && !n.consultation_id) {
    const go = n.type === 'manual_payment.rejected' ? videoPayPath(n.section_id) : `/videos/${n.section_id}`
    return { ic, t: n.title, s: 'Video darslar', tm: stamp(n.created_at), go }
  }
  const go = !c ? '/consultations'
    : n.type === 'record.signed' && c.record_id ? `/records/${c.record_id}`
    : n.type === 'payment.paid' ? `/consultations/${c.id}`
    : n.type === 'manual_payment.rejected' && c.status === 'pending_payment' ? payPath(c.id)
    : n.type === 'visit.reminder' ? `/clinic/${c.id}`
    : ['completed', 'expired', 'cancelled'].includes(c.status) && c.record_id ? `/records/${c.record_id}` : `/consultations/${c.id}/chat`
  const how = c?.payment?.provider ? PROVIDER_NAME[c.payment.provider] : ''
  return { ic, t: n.title, s: n.type === 'payment.paid' && how ? `${n.body} · ${how}` : ref, tm: stamp(n.created_at), go }
}
