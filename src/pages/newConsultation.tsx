import { useEffect, useRef, useState } from 'react'
import { m as motion } from 'motion/react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { create } from 'zustand'
import { api, errorText, IS_MOCK } from '../api'
import type { Payment, PaymentProvider } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { countdown, dateTime, som } from '../lib/format'
import { payPath } from '../lib/pay'
import { POP_SPRING } from '../lib/motion'
import { TG } from '../lib/telegram'
import type { JourneyNode } from '../lib/status'
import { toast, useData } from '../stores/app'
import { usePay, usePayMode } from '../stores/pay'
import { Icon } from '../ui/Icon'
import { Button, JourneyH, JourneyV, Note, Radio, Skeleton, TextArea } from '../ui/kit'
import { useConsultations, useOnlineService } from './common'

const WIZ = ['Xizmat', 'Shikoyat', 'Toʻlov']
const WIZQ = ['Qaysi xizmat kerak?', 'Nima bezovta qilyapti?', 'Toʻlovni tasdiqlang']
/* manual payment mode: the last step places the order, the payment screen then shows the card and takes the receipt */
const WIZQ_MANUAL = 'Buyurtmani tasdiqlang'
const QUICK = ['Qachondan beri?', 'Qayerda?', 'Nimadan kuchayadi?', 'Dori ichdingizmi?']

const useDraft = create<{ complaint: string; provider: PaymentProvider; set: (p: Partial<{ complaint: string; provider: PaymentProvider }>) => void }>(set => ({
  complaint: '', provider: 'payme', set: p => set(p),
}))

export function NewConsultation() {
  const dc = useDevice()
  const nav = useNavigate()
  const [qs, setQs] = useSearchParams()
  const n = Math.min(2, Math.max(0, +(qs.get('step') ?? 0)))
  const orderId = qs.get('order')
  const svc = useOnlineService()
  const { list } = useConsultations()
  const draft = useDraft()
  const mode = usePayMode()
  const infoError = usePay(s => s.infoError)
  const manual = mode === 'manual'
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const pending = list?.find(c => c.status === 'pending_payment' && c.kind === 'online') ?? null
  const order = orderId ? list?.find(c => c.id === orderId) ?? null : null
  useEffect(() => { if (order && !draft.complaint) draft.set({ complaint: order.complaint }) }, [order, draft])
  const price = order ? som(order.price_tiyin) : svc ? som(svc.price_tiyin) : ''
  const go = (step: number) => setQs(p => { const x = new URLSearchParams(p); x.set('step', String(step)); return x })

  /* manual mode: placing the order leads to its payment screen (card and receipt) */
  const order_ = async () => {
    setBusy(true); setErr(null)
    try {
      if (!order && pending) { toast('Sizda toʻlanmagan buyurtma bor: avval uni toʻlang yoki bekor qiling', 'info'); nav(payPath(pending.id)); return }
      const c = order?.status === 'pending_payment' ? order : await api.consultations.create(svc?.id ?? 'svc-online', draft.complaint)
      await useData.getState().loadConsultations()
      draft.set({ complaint: '' })
      nav(payPath(c.id), { replace: true })
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }
  const pay = async () => {
    if (manual) { await order_(); return }
    if (!mode) { setErr(infoError ?? 'Toʻlov usuli hali aniqlanmadi. Bir oz kuting.'); void usePay.getState().loadInfo(true); return }
    setBusy(true); setErr(null)
    try {
      /* one unpaid order at a time (the server answers 409 to a second one): pay the open order, and keep a new
         order's id in the URL so a failed payment is retried on it instead of creating another */
      if (!order && pending) {
        setQs({ step: '2', order: pending.id }, { replace: true })
        setErr('Sizda toʻlanmagan buyurtma bor. Avval uni toʻlang yoki bekor qiling.')
        return
      }
      let c = order?.status === 'pending_payment' ? order : null
      if (!c) {
        c = await api.consultations.create(svc?.id ?? 'svc-online', draft.complaint)
        const id = c.id
        setQs(p => { const x = new URLSearchParams(p); x.set('order', id); return x }, { replace: true })
        void useData.getState().loadConsultations()
      }
      const p = await api.payments.create(c.id, draft.provider)
      await useData.getState().loadConsultations()
      /* the mock, and a server in TEST payment mode, answer "paid" at once with no checkout page */
      if (IS_MOCK || p.status === 'paid' || !p.checkout_url) nav(`/pay/${p.id}`)
      else window.location.assign(p.checkout_url)
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }
  const next = () => {
    if (n === 1 && draft.complaint.trim().length < 3) { setErr('Shikoyatingizni qisqa yozing: 1–3 gap kifoya.'); return }
    setErr(null)
    if (n < 2) go(n + 1); else pay()
  }
  const ctaText = n < 2 ? 'Davom etish' : manual ? 'Buyurtma berish' : `${price} toʻlash`
  const left = pending?.expires_at ? countdown(Date.parse(pending.expires_at) - Date.now()) : ''
  const pendNote = pending && n < 2 && !orderId ? (
    <div className="note warn"><Icon name="clock" size="s" /><span className="gr">Toʻlanmagan buyurtmangiz bor · <b className="tn">{left}</b> qoldi</span><Button kind="sec" size="xs" onClick={() => (manual ? nav(payPath(pending.id)) : setQs({ step: '2', order: pending.id }))}>Davom ettirish</Button></div>
  ) : null

  let step
  if (n === 0) {
    step = (
      <>
        {pendNote}
        <button type="button" className="svc on" aria-pressed="true">
          <Radio on />
          <span className="gr st g4"><b className="h3">{svc?.name ?? 'Onlayn konsultatsiya'}</b><span className="sm mu">Bosh shifokor — nevrolog — birinchi boʻlib koʻradi. Kerak boʻlsa, mutaxassis shu suhbatga qoʻshiladi.</span><span className="xs mu2">Matn, ovozli xabar va fayl orqali</span></span>
          <span className="st g4" style={{ alignItems: 'flex-end' }}><b className="tn" style={{ fontSize: 18 }}>{price.replace(' soʻm', '')}</b><span className="xs mu">soʻm</span></span>
        </button>
        <Note icon="info">Shifokorni tanlash shart emas: yoʻnaltirish suhbat ichida boʻladi.</Note>
      </>
    )
  } else if (n === 1) {
    step = (
      <>
        {pendNote}
        <TextArea label="Shikoyatingiz" rows={5} value={draft.complaint} onChange={v => draft.set({ complaint: v })} maxLength={1000} error={err}
          hint="1–3 gap kifoya. Batafsilini toʻlovdan keyin chatda, ovozli xabar bilan aytasiz." />
        <div className="st g8"><span className="fl">Tez qoʻshish</span>
          <div className="rw wr g8">{QUICK.map(q => <button key={q} type="button" className="pill" onClick={() => draft.set({ complaint: (draft.complaint.trim() + ' ' + q).trim() })}><Icon name="plus" size="xs" />{q}</button>)}</div>
        </div>
      </>
    )
  } else if (manual || !mode) {
    step = (
      <>
        <section className="card st g12">
          <div className="rw bt"><span className="sm mu">{svc?.name ?? 'Onlayn konsultatsiya'}</span><b className="tn">{price}</b></div>
          <div className="rw top g10"><span className="gr st g4"><span className="xs mu2">Shikoyat</span><span className="sm ell2">{draft.complaint || order?.complaint}</span></span>{!order && <Button kind="gh" size="xs" onClick={() => go(1)}>Tahrirlash</Button>}</div>
        </section>
        {manual ? (
          <section className="card st g12"><span className="lbl">Toʻlov qanday boʻladi</span>
            <ol className="steps">
              <li><span className="sn">1</span><span className="sm">Buyurtma berasiz — klinika kartasi raqami chiqadi.</span></li>
              <li><span className="sn">2</span><span className="sm">Istalgan toʻlov ilovasida <b className="tn">{price}</b> ni shu kartaga oʻtkazasiz.</span></li>
              <li><span className="sn">3</span><span className="sm">Chekni (skrinshot yoki PDF) yuborasiz. Bosh shifokor tasdiqlagach, suhbat ochiladi.</span></li>
            </ol>
          </section>
        ) : infoError ? <Note tone="bad" icon="alert">{infoError} <Button kind="gh" size="xs" onClick={() => void usePay.getState().loadInfo(true)}>Qayta urinish</Button></Note> : <Skeleton rows={2} />}
        {err && <Note tone="bad" icon="alert">{err}</Note>}
        <p className="xs mu2">Buyurtma 24 soat ichida chek yuborilmasa, avtomatik yopiladi.</p>
      </>
    )
  } else {
    step = (
      <>
        <section className="card st g12">
          <div className="rw bt"><span className="sm mu">{svc?.name ?? 'Onlayn konsultatsiya'}</span><b className="tn">{price}</b></div>
          <div className="rw top g10"><span className="gr st g4"><span className="xs mu2">Shikoyat</span><span className="sm ell2">{draft.complaint || order?.complaint}</span></span>{!order && <Button kind="gh" size="xs" onClick={() => go(1)}>Tahrirlash</Button>}</div>
        </section>
        <div className="st g8" role="radiogroup" aria-label="Toʻlov usuli"><span className="fl">Toʻlov usuli</span>
          {([['payme', 'Payme'], ['click', 'Click']] as const).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={draft.provider === k} className={`payo${draft.provider === k ? ' on' : ''}`} onClick={() => draft.set({ provider: k })}>
              <Radio on={draft.provider === k} /><b>{l}</b><span className="sm mu">karta orqali</span>
            </button>
          ))}
        </div>
        <Note tone="ok" icon="shield">Karta maʼlumotlari faqat {draft.provider === 'payme' ? 'Payme' : 'Click'} sahifasida kiritiladi. Biz karta raqamini koʻrmaymiz.</Note>
        {err && <Note tone="bad" icon="alert">{err}</Note>}
        <p className="xs mu2">Buyurtma 24 soat ichida toʻlanmasa, avtomatik bekor boʻladi.</p>
      </>
    )
  }
  if (manual && n === 2 && order?.status === 'pending_payment') return <Navigate to={payPath(order.id)} replace />
  const nodes: JourneyNode[] = WIZ.concat(['Shifokor']).map((w, i) => ({ c: i < n ? 'd' : i === n ? 'n' : 'x', b: w, s: '' }))
  const back = () => (n > 0 ? go(n - 1) : nav('/'))

  if (dc === 'ph') {
    return (
      <Shell noTab back={n > 0 ? `/new?step=${n - 1}${orderId ? `&order=${orderId}` : ''}` : '/'} title="Yangi konsultatsiya" right=""
        foot={<div className="fbar"><span className="st"><span className="xs" style={{ opacity: 0.7 }}>Jami</span><b className="tn">{price}</b></span><Button kind="sig" loading={busy} onClick={next}>{ctaText}</Button></div>}>
        <div className="st g16" style={{ padding: '4px 18px 120px' }}>
          <JourneyH nodes={nodes} small />
          <h1 className="h1">{n === 2 && manual ? WIZQ_MANUAL : WIZQ[n]}</h1>
          {step}
        </div>
      </Shell>
    )
  }
  const side = ['Onlayn · ' + price, '1–3 gap', manual ? 'Karta oʻtkazmasi va chek' : 'Payme yoki Click', 'Toʻlovdan keyin yozishadi']
  return (
    <Shell>
      <div className={dc === 'lp' ? 'cols' : 'st'} style={dc === 'lp' ? { padding: '44px 52px', gap: 40, gridTemplateColumns: '300px minmax(0,1fr)' } : { padding: 32, gap: 24 }}>
        <div className="st g16">
          <h1 className="d1" style={{ fontSize: 32 }}>Yangi konsultatsiya</h1>
          <JourneyV nodes={WIZ.concat(['Bosh shifokor']).map((w, i) => ({ c: i < n ? 'd' : i === n ? 'n' : 'x', b: w, s: side[i] }))} />
        </div>
        <section className="card st g20" style={{ padding: 28, maxWidth: 640 }}>
          <h2 className="h1">{n === 2 && manual ? WIZQ_MANUAL : WIZQ[n]}</h2>
          {step}
          <div className="rw g8">{n > 0 && <Button kind="sec" onClick={back}>Orqaga</Button>}<span className="sp" /><Button loading={busy} onClick={next}>{ctaText}</Button></div>
        </section>
      </div>
    </Shell>
  )
}

/** Return page after the provider (Payme / Click). The webhook is the source of truth, so we poll the payment. */
/** Payment accepted: the green circle pops in, then the tick draws itself. */
export function PaidBadge() {
  return (
    <motion.span className="pres ok" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={POP_SPRING}>
      <svg className="i xl" viewBox="0 0 24 24" aria-hidden="true">
        <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.2, duration: 0.4, ease: 'easeOut' }} />
      </svg>
    </motion.span>
  )
}

export function PaymentResult() {
  const { id = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const [p, setP] = useState<Payment | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [slow, setSlow] = useState(false)
  const started = useRef(Date.now())
  const { list } = useConsultations()
  useEffect(() => {
    let stop = false
    const poll = async () => {
      try { const x = await api.payments.get(id); if (stop) return; setP(x); setErr(null); if (x.status === 'pending') { if (Date.now() - started.current > 20000) setSlow(true); setTimeout(poll, 1500) } }
      catch (e) { if (!stop) setErr(errorText(e)) }
    }
    poll()
    return () => { stop = true }
  }, [id])
  const c = list?.find(x => x.id === p?.consultation_id) ?? null
  const prov = p?.provider === 'click' ? 'Click' : 'Payme'
  const st = err ? 'err' : !p || (p.status === 'pending' && !slow) ? 'check' : p.status === 'paid' ? 'ok' : p.status === 'cancelled' ? 'fail' : 'wait'
  const left = c?.expires_at ? countdown(Date.parse(c.expires_at) - Date.now()) : ''
  const home = <Button kind="gh" block onClick={() => nav('/')}>Asosiyga qaytish</Button>
  const M = {
    check: { ic: null, t: 'Toʻlov tekshirilmoqda', s: `${prov} tasdiqlashini kutyapmiz. Odatda bir necha soniya. Sahifani yopsangiz ham toʻlov yoʻqolmaydi.`, a: home },
    ok: { ic: 'check', t: 'Toʻlov qabul qilindi', s: p ? `${som(p.amount_tiyin)} · ${prov} · ${p.paid_at ? dateTime(p.paid_at) : ''}. Siz bosh shifokor navbatidasiz.` : '', a: <><Button size="lg" block onClick={() => nav(`/consultations/${p?.consultation_id}/chat`)}>Suhbatni ochish</Button>{!TG && <Button kind="gh" block onClick={() => nav('/push')}>Bildirishnomalarni yoqish</Button>}</> },
    wait: { ic: 'clock', t: 'Toʻlov hali tasdiqlanmadi', s: `${prov} sahifasida toʻlagan boʻlsangiz, bir necha daqiqada yangilanadi. Bu xato emas.`, a: <><Button kind="sec" size="lg" block onClick={() => { started.current = Date.now(); setSlow(false) }}><Icon name="refresh" size="s" /> Qayta tekshirish</Button>{home}</> },
    fail: { ic: 'x', t: 'Toʻlov bekor qilindi', s: `Kartadan pul yechilmadi.${left ? ` Buyurtma yana ${left} davomida ochiq turadi.` : ''}`, a: <><Button size="lg" block onClick={() => nav(`/new?step=2&order=${p?.consultation_id}`)}>Qayta toʻlash</Button>{home}</> },
    err: { ic: 'wifi', t: 'Toʻlov holatini olib boʻlmadi', s: err ?? '', a: <><Button kind="sec" size="lg" block onClick={() => window.location.reload()}><Icon name="refresh" size="s" /> Qayta urinish</Button>{home}</> },
  } as const
  const m = M[st]
  return (
    <Shell noTab back="/" title="Toʻlov">
      <div className="st g16 ctr" style={{ alignItems: 'center', padding: dc === 'ph' ? '56px 24px 30px' : '96px 24px', maxWidth: 460, margin: '0 auto' }} aria-live="polite">
        {st === 'ok' ? <PaidBadge /> : m.ic ? <span className={`pres ${st === 'fail' || st === 'err' ? 'bad' : ''}`}><Icon name={m.ic} size="xl" /></span> : <span className="pres spin" role="progressbar" aria-label="Tekshirilmoqda" />}
        <h1 className="d1" style={{ fontSize: 32 }}>{m.t}</h1>
        <p className="mu">{m.s}</p>
        <div className="st g8" style={{ width: '100%', marginTop: 8 }}>{m.a}</div>
      </div>
    </Shell>
  )
}
