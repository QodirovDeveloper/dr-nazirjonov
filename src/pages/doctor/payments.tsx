/* The chief's payment receipts (manual payment mode, docs MANUAL-PAYMENT-FRONTEND.md §4): consultation receipts waiting
   for a decision, oldest first. Approving makes the consultation paid (it joins the queue: accept / refer as usual);
   rejecting asks for a reason the patient sees. Phone and tablet: the list, then one receipt per screen. Laptop: side by side. */
import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { api, errorCode, errorText } from '../../api'
import type { PaymentReview } from '../../api/types'
import { Shell } from '../../layout/Shell'
import { sexText, useNow } from '../../lib/doctor'
import { useDevice } from '../../lib/device'
import { dateTime, dayLabel, initials, minutes, som } from '../../lib/format'
import { REJECT_REASONS } from '../../lib/pay'
import { toast, useAuth, useData } from '../../stores/app'
import { useDoctor } from '../../stores/doctor'
import { Icon } from '../../ui/Icon'
import { Avatar, Button, Empty, ErrorBlock, Note, Skeleton, TextArea } from '../../ui/kit'
import { Overlay } from '../../ui/Overlay'
import { Bubble } from '../chat'
import { ReceiptPreview } from '../pay'

const ago = (iso: string, now: number) => { const m = (now - Date.parse(iso)) / 60000; return m < 1 ? 'hozir' : `${minutes(m)} oldin` }

export function PaymentReviews() {
  const { id } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const me = useAuth(s => s.doctor)
  const reviews = useDoctor(s => s.reviews)
  const off = useDoctor(s => s.reviewsOff)
  const err = useDoctor(s => s.reviewsError)
  const load = useDoctor(s => s.loadReviews)
  const now = useNow(30_000)
  useEffect(() => { void load() }, [load])
  if (me && !me.is_chief) return <Navigate to="/doctor" replace />
  const lp = dc === 'lp'
  const sel = id ? reviews?.find(r => r.id === id) ?? null : lp ? reviews?.[0] ?? null : null
  /* after a decision: the next receipt (the list is oldest first), or the list */
  const done = (left: PaymentReview[]) => nav(left.length && (lp || id) ? `/doctor/payments/${left[0].id}` : '/doctor/payments', { replace: true })

  let list: ReactNode
  if (off) list = <Empty icon="card" title="Cheklar boʻlimi yopiq" text="Serverda onlayn toʻlov rejimi: bemorlar Payme yoki Click orqali toʻlaydi." />
  else if (err && !reviews) list = <ErrorBlock text={err} onRetry={() => void load()} />
  else if (!reviews) list = <Skeleton rows={4} />
  else if (!reviews.length) list = <Empty icon="check" tone="ok" title="Tekshiriladigan chek yoʻq" text="Bemor chek yuborganda shu yerda chiqadi va xabar keladi." />
  else list = (
    <div className="st g10">
      {reviews.map(r => (
        <button key={r.id} type="button" className={`li lrow${sel?.id === r.id ? ' on' : ''}`} onClick={() => nav(`/doctor/payments/${r.id}`)} aria-current={sel?.id === r.id || undefined}>
          <Avatar ini={initials(r.patient.full_name)} />
          <span className="gr st g4"><b>{r.patient.full_name}</b><span className="sm mu tn">{som(r.amount_tiyin)} · {ago(r.created_at, now)}</span></span>
          {r.duplicate && <span className="chip s-pay">Takroriy</span>}
          <Icon name="chev" size="s" />
        </button>
      ))}
    </div>
  )
  const count = reviews?.length ? <span className="tn mu">{reviews.length} ta</span> : null

  if (lp) {
    return (
      <Shell>
        <div className="wrapc" style={{ ['--mw' as string]: '1180px', padding: '36px 44px' }}>
          <div className="rw bt" style={{ marginBottom: 18 }}><h1 className="h1">Toʻlov cheklari</h1>{count}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '360px minmax(0,1fr)', gap: 28, alignItems: 'start' }}>
            <div className="st g10">{list}</div>
            {sel ? <ReviewPanel key={sel.id} r={sel} onDone={done} /> : id && reviews ? <Gone /> : null}
          </div>
        </div>
      </Shell>
    )
  }
  if (id) {
    if (!reviews) return <Shell noTab back="/doctor/payments" title="Toʻlov cheki">{err ? <ErrorBlock text={err} onRetry={() => void load()} /> : <div className="padx"><Skeleton /></div>}</Shell>
    if (!sel) return <Shell noTab back="/doctor/payments" title="Toʻlov cheki"><Gone /></Shell>
    return <ReviewPanel key={sel.id} r={sel} onDone={done} screen />
  }
  return (
    <Shell title="Cheklar">
      <div className="st g12" style={dc === 'tb' ? { padding: '28px 20px 24px', maxWidth: 680, margin: '0 auto' } : { padding: '6px 20px 24px' }}>
        <div className="rw bt"><h1 className="h1">Toʻlov cheklari</h1>{count}</div>
        <p className="sm mu">Eng eski chek birinchi. Tasdiqlangan konsultatsiya navbatingizga tushadi.</p>
        {list}
      </div>
    </Shell>
  )
}

function Gone() {
  const nav = useNavigate()
  return <Empty icon="check" title="Chek koʻrib chiqilgan" text="Bu chek boshqa bosh shifokor tomonidan koʻrib chiqilgan yoki buyurtma yopilgan." action={<Button kind="sec" onClick={() => nav('/doctor/payments')}>Roʻyxatga qaytish</Button>} />
}

/** One receipt: the picture (or PDF), the sum to compare, the patient's messages before approval, approve / reject. */
function ReviewPanel({ r, onDone, screen }: { r: PaymentReview; onDone: (left: PaymentReview[]) => void; screen?: boolean }) {
  const dc = useDevice()
  const cid = r.consultation_id
  const cs = useDoctor(s => s.cases[cid])
  const loadCase = useDoctor(s => s.loadCase)
  const msgs = useData(s => s.messages[cid])
  const msgErr = useData(s => s.messagesError[cid])
  const loadMessages = useData(s => s.loadMessages)
  useEffect(() => { void loadCase(cid); void loadMessages(cid) }, [cid, loadCase, loadMessages])
  const [dlg, setDlg] = useState<'ok' | 'no' | null>(null)
  const picture = <ReceiptPreview p={{ id: r.id, receipt_mime: r.receipt_mime, receipt_size: 0, created_at: r.created_at }} alt={`${r.patient.full_name} toʻlov cheki`} />
  const patientMsgs = (msgs ?? []).filter(m => m.sender_type === 'patient')
  const thread = msgErr && !msgs ? <ErrorBlock text={msgErr} onRetry={() => void loadMessages(cid)} />
    : !msgs ? <Skeleton rows={2} />
    : !patientMsgs.length ? <p className="sm mu">Bemor tasdiqgacha xabar yozmagan.</p>
    : (
      <div className="thread rthread">
        {patientMsgs.map((m, i) => (
          <div key={m.seq} className="st g6">
            {(i === 0 || dayLabel(m.created_at) !== dayLabel(patientMsgs[i - 1].created_at)) && <span className="dayc">{dayLabel(m.created_at)}</span>}
            <Bubble m={m} out={false} />
          </div>
        ))}
      </div>
    )
  const actions = (
    <>
      <Button kind="dgo" className="gr" onClick={() => setDlg('no')}><Icon name="x" size="s" /> Rad etish</Button>
      <Button className="gr" onClick={() => setDlg('ok')}><Icon name="check" size="s" /> Tasdiqlash</Button>
    </>
  )
  const body = (
    <div className="st g16">
      <div className="rw g12">
        <Avatar ini={initials(r.patient.full_name)} size="lg" />
        <div className="gr st g4"><b className="h3">{r.patient.full_name}</b><span className="sm mu">{[r.service.title, cs ? `${cs.patient.age} yosh, ${sexText(cs.patient.gender)}` : ''].filter(Boolean).join(' · ')}</span></div>
      </div>
      {r.duplicate && <Note tone="warn" icon="alert"><b>Takroriy chek.</b> Xuddi shu fayl boshqa toʻlovda ham yuborilgan. Diqqat bilan tekshiring.</Note>}
      <section className="card st g12">
        <div className="rw bt"><span className="lbl">Toʻlov cheki</span><span className="xs mu2 tn">{dateTime(r.created_at)}</span></div>
        <div className="payamt"><span className="gr st g4"><span className="xs mu">Kutilgan summa</span><b className="tn">{som(r.amount_tiyin)}</b></span><Icon name="card" /></div>
        {picture}
        <p className="xs mu2">Chekdagi summa, qabul qiluvchi karta va sanani solishtiring.</p>
      </section>
      {cs?.complaint && <Note icon="doc"><b>Shikoyat:</b> {cs.complaint}</Note>}
      <section className="card st g10"><span className="lbl">Bemor xabarlari{patientMsgs.length ? ` · ${patientMsgs.length}` : ''}</span>{thread}</section>
      {!screen && <div className="rw g8">{actions}</div>}
    </div>
  )
  const dialogs = (
    <>
      {dlg === 'ok' && <ApproveDialog r={r} onClose={() => setDlg(null)} onDone={onDone} />}
      {dlg === 'no' && <RejectDialog r={r} onClose={() => setDlg(null)} onDone={onDone} />}
    </>
  )
  if (!screen) return <section className="card" style={{ ['--cp' as string]: '24px' }}>{body}{dialogs}</section>
  return (
    <Shell noTab back="/doctor/payments" title="Toʻlov cheki" sub={som(r.amount_tiyin)} foot={<div className="actfoot">{actions}</div>}>
      <div className="st g16" style={dc === 'ph' ? { padding: '6px 18px 24px' } : { padding: 32, maxWidth: 640, margin: '0 auto' }}>{body}</div>
      {dialogs}
    </Shell>
  )
}

/* a decision another chief made first, or an order that closed meanwhile: say so and go on with the fresh list */
async function afterConflict(e: unknown, onDone: (left: PaymentReview[]) => void): Promise<boolean> {
  const code = errorCode(e)
  if (code !== 'already_reviewed' && code !== 'invalid_transition' && code !== 'not_found') return false
  toast(errorText(e), 'info')
  await useDoctor.getState().loadReviews()
  onDone(useDoctor.getState().reviews ?? [])
  return true
}

function ApproveDialog({ r, onClose, onDone }: { r: PaymentReview; onClose: () => void; onDone: (left: PaymentReview[]) => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const go = async () => {
    setBusy(true); setErr(null)
    try {
      await api.doctor.approvePayment(r.id)
      toast('Toʻlov tasdiqlandi: bemor navbatingizda')
      const left = (useDoctor.getState().reviews ?? []).filter(x => x.id !== r.id)
      useDoctor.setState({ reviews: left })
      void useDoctor.getState().load()
      onClose(); onDone(left)
    } catch (e) {
      if (await afterConflict(e, onDone)) { onClose(); return }
      setErr(errorText(e))
    } finally { setBusy(false) }
  }
  return (
    <Overlay title="Toʻlovni tasdiqlaysizmi?" onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Yoʻq</Button><Button loading={busy} onClick={go}>Ha, tasdiqlash</Button></>}>
      <p className="mu">{r.patient.full_name} · <b className="tn">{som(r.amount_tiyin)}</b>. Konsultatsiya toʻlangan boʻladi va navbatingizga tushadi.</p>
      {r.duplicate && <Note tone="warn" icon="alert">Bu fayl boshqa toʻlovda ham yuborilgan.</Note>}
      {err && <Note tone="bad" icon="alert">{err}</Note>}
    </Overlay>
  )
}

function RejectDialog({ r, onClose, onDone }: { r: PaymentReview; onClose: () => void; onDone: (left: PaymentReview[]) => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const text = reason.trim()
  const go = async () => {
    if (text.length < 3) { setErr('Sababni yozing: kamida 3 belgi.'); return }
    setBusy(true); setErr(null)
    try {
      await api.doctor.rejectPayment(r.id, text)
      toast('Chek rad etildi: bemor sababni koʻradi')
      const left = (useDoctor.getState().reviews ?? []).filter(x => x.id !== r.id)
      useDoctor.setState({ reviews: left })
      onClose(); onDone(left)
    } catch (e) {
      if (await afterConflict(e, onDone)) { onClose(); return }
      setErr(errorText(e))
    } finally { setBusy(false) }
  }
  return (
    <Overlay title="Chekni rad etish" onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button kind="dg" loading={busy} onClick={go}>Rad etish</Button></>}>
      <p className="sm mu">Bemor sababni ilovada koʻradi va 24 soat ichida yangi chek yuborishi mumkin.</p>
      <div className="rw wr g8">{REJECT_REASONS.map(t => <button key={t} type="button" className={`pill${reason === t ? ' on' : ''}`} onClick={() => { setReason(t); setErr(null) }}>{t}</button>)}</div>
      <TextArea label="Sabab" rows={3} value={reason} onChange={v => { setReason(v); setErr(null) }} maxLength={500} error={err} hint="3–500 belgi. Tibbiy maʼlumot yozmang." />
    </Overlay>
  )
}

/** The chief's queue: a line about receipts waiting (manual mode), above the list. */
export function ReviewsBanner() {
  const nav = useNavigate()
  const n = useDoctor(s => s.reviews?.length ?? 0)
  if (!n) return null
  return (
    <button type="button" className="note warn rbanner" onClick={() => nav('/doctor/payments')}>
      <Icon name="card" size="s" /><span className="gr"><b className="tn">{n} ta toʻlov cheki</b> tekshiruvni kutmoqda</span><Icon name="chev" size="s" />
    </button>
  )
}
