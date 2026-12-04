/* /videos/:sid/pay — a month of a paid video section in manual mode (docs MANUAL-PAYMENT-FRONTEND.md §5): the clinic
   card, the receipt and its state. The admin approves video receipts; then the month runs from the later of now and
   the end of the current one. The patient only learns the latest receipt's state (access.payment_status), so a
   receipt sent from this screen is kept for the session, to show it while it waits. */
import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { api, errorCode } from '../api'
import type { ManualPayment, VideoSectionDetail } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { longDate, som, time } from '../lib/format'
import { onSignOut, toast } from '../stores/app'
import { usePay, usePayMode } from '../stores/pay'
import { Icon } from '../ui/Icon'
import { Button, Empty, ErrorBlock, Note, Skeleton } from '../ui/kit'
import { CardBox, PayHead, PayResult, PaySteps, ReceiptFile, ReceiptPicker } from './pay'
import { Cover, lessons, useSection } from './videos'

const sent = new Map<string, ManualPayment>()
onSignOut(() => sent.clear())

/** What the month buys: the section, its lessons and the price. */
function SectionRow({ s }: { s: VideoSectionDetail }) {
  return (
    <div className="li lrow">
      <span className="vd-sthumb"><Cover src={s.image} /></span>
      <span className="gr st g4" style={{ minWidth: 0 }}>
        <b className="ell">{s.title}</b>
        <span className="xs mu">{lessons(s.video_count)} · 1 oy · <span className="tn">{som(s.price_tiyin)}</span></span>
      </span>
    </div>
  )
}

export function VideoPay() {
  const { sid = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const { data, err, load, put } = useSection(sid)
  const mode = usePayMode()
  const info = usePay(s => s.info)
  const infoError = usePay(s => s.infoError)
  const loadInfo = usePay(s => s.loadInfo)
  /* a receipt waited while this screen was open: its approval shows as a result, not as the form again */
  const [waited, setWaited] = useState(false)
  /* the card as it is now (the admin may have changed it) */
  useEffect(() => { void loadInfo(true) }, [loadInfo])
  const a = data?.access ?? null
  const pending = a?.payment_status === 'pending'
  useEffect(() => { if (pending) setWaited(true) }, [pending])
  /* while it waits: the section again every 20 s when the screen is in front (a notification also reads it) */
  useEffect(() => {
    if (!pending) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') load() }, 20_000)
    return () => clearInterval(t)
  }, [pending, load])

  const back = `/videos/${sid}`
  /* online mode: every patient watches, nothing to pay here */
  if (mode === 'online') return <Navigate to={back} replace />
  const shell = (body: ReactNode) => <Shell noTab back={back} title="Boʻlimni ochish" sub={data?.title}>{body}</Shell>
  if (err && !data) {
    return shell(err.missing
      ? <Empty icon="video" title="Boʻlim topilmadi" text="U yashirilgan yoki oʻchirilgan boʻlishi mumkin." action={<Button kind="sec" size="sm" onClick={() => nav('/videos')}>Barcha darslar</Button>} />
      : <ErrorBlock text={err.text} onRetry={load} />)
  }
  if (!data) return shell(<div className="padx"><Skeleton /></div>)
  if (!info) return shell(infoError ? <ErrorBlock text={infoError} onRetry={() => void loadInfo(true)} /> : <div className="padx"><Skeleton /></div>)
  const watch = <Button size="lg" block onClick={() => nav(back)}>Darslarni koʻrish</Button>
  if (data.price_tiyin <= 0 || !a) return shell(<PayResult icon="video" title="Bu boʻlim ochiq" text="Darslarni toʻlovsiz koʻrishingiz mumkin.">{watch}</PayResult>)
  if (waited && a.active && a.payment_status === 'approved') {
    return shell(<PayResult icon="ok" title="Boʻlim ochildi" text={a.active_until ? `Darslar ${longDate(a.active_until)}gacha ochiq.` : 'Darslar ochiq.'}>{watch}</PayResult>)
  }

  const price = data.price_tiyin
  const row = <SectionRow s={data} />
  let head: ReactNode, main: ReactNode, extra: ReactNode
  if (pending) {
    const mine = sent.get(sid)
    const receipt = mine?.status === 'pending' ? mine : null
    head = <PayHead title="Chek tekshirilmoqda" sub={`${data.title} · ${som(price)}`} />
    main = (
      <section className="card st g16" aria-live="polite">
        <div className="rw g12">
          <span className="lic tint-info"><Icon name="clock" /></span>
          <div className="gr st g4"><b>Chek tekshirilmoqda</b><span className="sm mu tn">{receipt ? `${time(receipt.created_at)} da yuborildi · ${som(receipt.amount_tiyin)}` : 'Admin chekni koʻrib chiqadi'}</span></div>
        </div>
        {receipt && <ReceiptFile p={receipt} />}
        <Note icon="info">Tasdiqlangach boʻlim 1 oyga ochiladi va xabar keladi.</Note>
      </section>
    )
    extra = (
      <>
        {a.active && a.active_until && <Note tone="ok" icon="check">Hozircha darslar {longDate(a.active_until)}gacha ochiq.</Note>}
        <Button kind="sec" block onClick={() => nav(back)}>Boʻlimga qaytish</Button>
      </>
    )
  } else {
    const rejected = a.payment_status === 'rejected'
    const send = async (f: File, onProgress: (pct: number | null) => void) => {
      try {
        const r = await api.videos.submitReceipt(sid, f, onProgress)
        sent.set(sid, r)
        put({ ...data, access: { ...a, payment_status: 'pending' } })
        toast('Chek yuborildi')
        load()
      } catch (e) {
        /* a receipt sent from another device, or the section hidden or made free: show it as it is now */
        if (['receipt_pending', 'payment_not_required', 'not_found'].includes(errorCode(e) ?? '')) load()
        throw e
      }
    }
    head = <PayHead title={rejected ? 'Yangi chek yuboring' : a.active ? 'Obunani uzaytirish' : 'Boʻlimni 1 oyga ochish'} sub={`${data.title} · oyiga ${som(price)}`} />
    main = (
      <div className="st g16">
        {rejected && <Note tone="bad" icon="alert"><b>Chek tasdiqlanmadi.</b> Summa va karta raqamini tekshirib, yangi chek yuboring. Savolingiz boʻlsa, klinikaga murojaat qiling.</Note>}
        {a.active && a.active_until && <Note tone="ok" icon="check">Obuna {longDate(a.active_until)}gacha faol. Yangi toʻlov tasdiqlansa, muddat yana 1 oyga uzayadi.</Note>}
        <CardBox info={info} amount={price} />
        {info.card_number && <section className="card st g16"><span className="lbl">Qanday toʻlanadi</span><PaySteps amount={price} after="Admin tekshiradi, tasdiqlangach boʻlim 1 oyga ochiladi." /></section>}
      </div>
    )
    extra = info.card_number && <section className="card st g12"><span className="lbl">Toʻlov cheki</span><ReceiptPicker send={send} again={rejected} /></section>
  }

  if (dc === 'lp') {
    return (
      <Shell>
        <div className="wrapc st g20" style={{ ['--mw' as string]: '1040px', padding: '40px 48px' }}>
          <Button kind="gh" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => nav(back)}><Icon name="back" size="s" /> {data.title}</Button>
          {head}
          <div className="cols2" style={{ gap: 28, alignItems: 'start' }}>{main}<div className="st g12">{row}{extra}</div></div>
        </div>
      </Shell>
    )
  }
  return (
    <Shell noTab back={back} title="Toʻlov" sub={data.title}>
      <div className="st g16" style={dc === 'ph' ? { padding: '6px 18px 32px' } : { padding: 32, maxWidth: 600, margin: '0 auto' }}>
        {head}{row}{main}{extra}
      </div>
    </Shell>
  )
}
