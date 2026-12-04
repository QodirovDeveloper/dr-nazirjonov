/* The admin's side of manual payment (docs MANUAL-PAYMENT-FRONTEND.md §6): the clinic card and the chat limit, every
   receipt (video receipts are the admin's to approve, consultation ones the chief's), refunds and the report.
   Kept apart from pages/admin.tsx, which imports it (so nothing here imports from there). */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { api, errorCode, errorStatus, errorText, onServerEvent } from '../api'
import type { AdminManualPayment, ManualFilter, ManualStatus, ManualSummary, ManualTarget, PaymentSettings, PayMode } from '../api/types'
import { dateTime, phone as fmtPhone, som } from '../lib/format'
import { cardText, REJECT_REASONS } from '../lib/pay'
import { onSignOut, toast } from '../stores/app'
import { Icon } from '../ui/Icon'
import { Button, Empty, ErrorBlock, Field, Note, Segmented, Skeleton, TextArea } from '../ui/kit'
import { Overlay } from '../ui/Overlay'
import { ReceiptPreview } from './pay'

const chip = (tone: string, text: string) => <span className={`chip s-${tone}`}>{text}</span>
/** The server is in online mode (Payme/Click), or older than manual payment: the receipt screens step aside. */
const isOff = (e: unknown) => errorCode(e) === 'manual_payment_disabled' || (errorStatus(e) === 404 && errorCode(e) !== 'not_found')
const DAY = 864e5
let modeCache: PayMode | null = null
onSignOut(() => { modeCache = null })
/** The server's payment mode as the admin sees it: the card settings load in manual mode; 409 manual_payment_disabled
 *  (or 404 on an older server) means online. Another error leaves it manual: the receipts screen shows that error. */
export function useAdminPayMode(): PayMode | null {
  const [mode, setMode] = useState(modeCache)
  useEffect(() => {
    api.admin.paymentSettings.get().then(() => { modeCache = 'manual'; setMode('manual') }, e => { modeCache = isOff(e) ? 'online' : modeCache ?? 'manual'; setMode(modeCache) })
  }, [])
  return mode
}
const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/* ---------- the clinic card ---------- */
function luhn(d: string) {
  let sum = 0
  for (let i = 0; i < d.length; i++) { let x = Number(d[d.length - 1 - i]); if (i % 2) { x *= 2; if (x > 9) x -= 9 } sum += x }
  return sum % 10 === 0
}
function CardDialog({ s, onClose, onSaved }: { s: PaymentSettings | null; onClose: () => void; onSaved: (x: PaymentSettings) => void }) {
  const [card, setCard] = useState(s?.card_number ? cardText(s.card_number) : '')
  const [holder, setHolder] = useState(s?.card_holder ?? '')
  const [limit, setLimit] = useState(String(s?.chat_message_limit ?? 5))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<{ card?: string; holder?: string; limit?: string; all?: string }>({})
  const save = async () => {
    const digits = card.replace(/\D/g, ''), name = holder.trim(), n = Number(limit)
    const e: typeof err = {}
    if (digits.length !== 16) e.card = 'Karta raqami 16 ta raqamdan iborat.'
    else if (!luhn(digits)) e.card = 'Karta raqami notoʻgʻri: raqamlarni tekshiring.'
    if (name.length < 3 || name.length > 100) e.holder = 'Karta egasini 3–100 belgida yozing.'
    if (limit === '' || !Number.isInteger(n) || n < 0 || n > 50) e.limit = '0 dan 50 gacha son kiriting.'
    setErr(e)
    if (e.card || e.holder || e.limit) return
    setBusy(true)
    try {
      const x = await api.admin.paymentSettings.save({ card_number: digits, card_holder: name, chat_message_limit: n })
      toast('Klinika kartasi saqlandi')
      onSaved(x); onClose()
    } catch (ex) { setErr({ all: errorText(ex) }) } finally { setBusy(false) }
  }
  return (
    <Overlay title="Klinika kartasi" onClose={onClose} width={520}
      foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} onClick={save}>Saqlash</Button></>}>
      <div className="st g12">
        <p className="sm mu">Bemorlar pulni shu kartaga oʻtkazadi. Saqlangach yangi karta darhol hammaga koʻrinadi.</p>
        <Field label="Karta raqami" inputMode="numeric" autoComplete="off" placeholder="8600 0000 0000 0000" value={card} error={err.card}
          onChange={e => { setCard(cardText(e.target.value.replace(/\D/g, '').slice(0, 16))); setErr({}) }} />
        <Field label="Karta egasi" autoComplete="off" placeholder="NAZIRJONOV KLINIKASI" maxLength={100} value={holder} error={err.holder} hint="Bemor toʻlov ekranida shu nomni koʻradi"
          onChange={e => { setHolder(e.target.value.replace(/[\r\n\t]/g, ' ')); setErr({}) }} />
        <Field label="Tasdiqgacha xabarlar" inputMode="numeric" value={limit} error={err.limit} hint="Toʻlov tasdiqlanguncha bemor shifokorga nechta xabar yoza oladi (0–50)"
          onChange={e => { setLimit(e.target.value.replace(/\D/g, '').slice(0, 2)); setErr({}) }} />
        {err.all && <Note tone="bad" icon="alert">{err.all}</Note>}
      </div>
    </Overlay>
  )
}
/** The card patients pay to, with a way to change it; a warning while there is none. */
function CardSettings({ autoOpen }: { autoOpen?: boolean }) {
  const [s, setS] = useState<PaymentSettings | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [edit, setEdit] = useState(false)
  const load = useCallback(() => { setErr(null); api.admin.paymentSettings.get().then(x => { setS(x); if (autoOpen) setEdit(true) }, e => setErr(isOff(e) ? null : errorText(e))) }, [autoOpen])
  useEffect(load, [load])
  const dialog = edit && <CardDialog s={s} onClose={() => setEdit(false)} onSaved={setS} />
  if (err) return <ErrorBlock text={err} onRetry={load} />
  if (!s) return null
  if (!s.card_number) {
    return (
      <>
        <Note tone="warn" icon="alert"><b>Klinika kartasi kiritilmagan.</b> Bemorlar toʻlay olmaydi. <button type="button" className="lnk sm" onClick={() => setEdit(true)}>Kartani kiritish</button></Note>
        {dialog}
      </>
    )
  }
  return (
    <section className="card adm-row">
      <span className="lic"><Icon name="card" size="s" /></span>
      <span className="gr st g4" style={{ minWidth: 0 }}>
        <span className="xs mu">Klinika kartasi</span>
        <b className="tn">{cardText(s.card_number)}</b>
        <span className="sm mu">{s.card_holder} · tasdiqgacha {s.chat_message_limit} ta xabar</span>
        {s.updated_at && <span className="xs mu2 tn">Oʻzgartirildi: {dateTime(s.updated_at)}</span>}
      </span>
      <span className="adm-act"><Button kind="sec" size="sm" onClick={() => setEdit(true)}><Icon name="pen" size="s" /> Oʻzgartirish</Button></span>
      {dialog}
    </section>
  )
}

/* ---------- receipts ---------- */
const STATUS: Record<ManualStatus, [string, string]> = {
  pending: ['queue', 'Tekshiruvda'], approved: ['done', 'Tasdiqlangan'], rejected: ['can', 'Rad etilgan'],
  refund_pending: ['wait', 'Qaytarish kerak'], refunded: ['off', 'Qaytarilgan'], refund_not_needed: ['off', 'Pul kelmagan'],
}
type StatusF = ManualStatus | 'all'
type TargetF = ManualTarget | 'all'
const STATUS_TABS: [StatusF, string][] = [['pending', 'Tekshiruvda'], ['refund_pending', 'Qaytarish kerak'], ['approved', 'Tasdiqlangan'], ['rejected', 'Rad etilgan'], ['refunded', 'Qaytarilgan'], ['all', 'Hammasi']]
const TARGET_TABS: [TargetF, string][] = [['all', 'Hammasi'], ['video_section', 'Video'], ['consultation', 'Konsultatsiya']]
const asStatus = (x: string | null): StatusF => (STATUS_TABS.some(([k]) => k === x) ? x as StatusF : 'pending')
const asTarget = (x: string | null): TargetF => (TARGET_TABS.some(([k]) => k === x) ? x as TargetF : 'all')
const PAGE = 20
/** Something for the admin to do: a video receipt to decide, or money to give back. */
const todo = (p: AdminManualPayment) => p.status === 'refund_pending' || (p.status === 'pending' && p.target === 'video_section')
const whatOf = (p: AdminManualPayment, sections: Record<string, string>) => (p.target === 'video_section' ? `Video: ${sections[p.section_id ?? ''] ?? 'boʻlim'}` : 'Konsultatsiya')
const byText = (t: string | null) => (t === 'doctor' ? 'bosh shifokor' : t === 'admin' ? 'admin' : t === 'system' ? 'tizim' : '')

/** /admin/payments, "Cheklar": the card, the filters and the receipts, newest first. `status` and `target` come from the link. */
export function ManualReceipts({ status: s0, target: t0, card }: { status: string | null; target: string | null; card?: boolean }) {
  const [status, setStatus] = useState<StatusF>(() => asStatus(s0))
  const [target, setTarget] = useState<TargetF>(() => asTarget(t0))
  const [items, setItems] = useState<AdminManualPayment[] | null>(null)
  const [total, setTotal] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const [off, setOff] = useState(false)
  const [more, setMore] = useState(false)
  const [open, setOpen] = useState<AdminManualPayment | null>(null)
  const [sections, setSections] = useState<Record<string, string>>({})
  const gen = useRef(0)
  const tabs = useRef<HTMLDivElement>(null)
  useEffect(() => { tabs.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [])
  const filter = useCallback((offset: number): ManualFilter => ({ status: status === 'all' ? undefined : status, target: target === 'all' ? undefined : target, limit: PAGE, offset }), [status, target])
  const load = useCallback(() => {
    const g = ++gen.current
    setErr(null)
    api.admin.manualPayments.list(filter(0)).then(
      r => { if (g === gen.current) { setItems(r.items); setTotal(r.total); setOff(false) } },
      e => { if (g === gen.current) { if (isOff(e)) setOff(true); else setErr(errorText(e)) } },
    )
  }, [filter])
  useEffect(() => { setItems(null); load() }, [load])
  /* a new receipt or a refund to do arrives as a notification */
  useEffect(() => onServerEvent(e => { if (e.type === 'notification.new') load() }), [load])
  /* section titles for video receipts */
  useEffect(() => { api.admin.videos.sections().then(xs => setSections(Object.fromEntries(xs.map(x => [x.id, x.title]))), () => undefined) }, [])

  const loadMore = async () => {
    if (!items || more) return
    const g = gen.current
    setMore(true)
    try {
      const r = await api.admin.manualPayments.list(filter(items.length))
      if (g !== gen.current) return
      setItems(x => [...(x ?? []), ...r.items.filter(i => !x?.some(y => y.id === i.id))]); setTotal(r.total)
    } catch (e) { toast(errorText(e), 'bad') } finally { setMore(false) }
  }
  /* after a decision: the row takes its new state, or leaves a filter it no longer matches */
  const changed = (x: AdminManualPayment) => {
    const fits = (status === 'all' || x.status === status) && (target === 'all' || x.target === target)
    setItems(list => (list ?? []).flatMap(y => (y.id !== x.id ? [y] : fits ? [x] : [])))
    if (!fits) setTotal(t => Math.max(0, t - 1))
  }

  if (off) return <Empty icon="card" title="Cheklar oʻchirilgan" text="Server onlayn toʻlov rejimida: bemorlar Payme yoki Click orqali toʻlaydi." />
  let body: ReactNode
  if (err && !items) body = <ErrorBlock text={err} onRetry={load} />
  else if (!items) body = <Skeleton rows={4} />
  else if (!items.length) {
    body = <Empty icon="card" title={status === 'pending' ? 'Tekshiriladigan chek yoʻq' : status === 'refund_pending' ? 'Qaytariladigan toʻlov yoʻq' : 'Chek yoʻq'}
      text={status === 'pending' ? 'Bemor chek yuborganda shu yerda chiqadi.' : 'Boshqa holatni tanlang.'} />
  } else {
    body = (
      <>
        <span className="xs mu2 tn">{total} ta chek</span>
        <div className="st g10">
          {items.map(p => (
            <div key={p.id} className="card adm-row">
              <span className={`lic${todo(p) ? ' tint-warn' : ''}`}><Icon name={p.target === 'video_section' ? 'video' : 'chat'} size="s" /></span>
              <span className="gr st g4" style={{ minWidth: 0 }}>
                <b className="ell">{p.patient.full_name}</b>
                <span className="sm mu"><b className="tn">{som(p.amount_tiyin)}</b> · {whatOf(p, sections)}</span>
                <span className="rw g6 wr">{chip(...STATUS[p.status])}{p.duplicate && chip('pay', 'Takroriy chek')}<span className="xs mu2 tn">{dateTime(p.created_at)}</span></span>
              </span>
              <span className="adm-act">
                <Button kind={todo(p) ? 'pri' : 'sec'} size="sm" onClick={() => setOpen(p)}>
                  {p.status === 'refund_pending' ? <><Icon name="refresh" size="s" /> Qaytarish</> : todo(p) ? <><Icon name="eye" size="s" /> Tekshirish</> : <><Icon name="eye" size="s" /> Koʻrish</>}
                </Button>
              </span>
            </div>
          ))}
        </div>
        {items.length < total && <Button kind="sec" block loading={more} onClick={loadMore}>Yana koʻrsatish ({total - items.length})</Button>}
      </>
    )
  }
  return (
    <>
      <CardSettings autoOpen={card} />
      <div className="hsc" ref={tabs}><Segmented label="Holat" items={STATUS_TABS} value={status} onChange={setStatus} /></div>
      <div className="hsc"><Segmented label="Turi" items={TARGET_TABS} value={target} onChange={setTarget} /></div>
      {body}
      {open && <ReceiptDialog p={open} section={sections[open.section_id ?? '']} onClose={() => setOpen(null)} onChanged={changed} onStale={load} />}
    </>
  )
}

type Mode = 'view' | 'approve' | 'reject' | 'refunded' | 'not_needed'
/** One receipt: the file, the facts and what the admin may do with it in its state. */
function ReceiptDialog({ p, section, onClose, onChanged, onStale }: { p: AdminManualPayment; section: string | undefined; onClose: () => void; onChanged: (x: AdminManualPayment) => void; onStale: () => void }) {
  const [mode, setMode] = useState<Mode>('view')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const video = p.target === 'video_section'
  const what = video ? `Video: ${section ?? 'boʻlim'}` : 'Konsultatsiya'
  const go = (m: Mode) => { setMode(m); setErr(null) }
  const act = async (fn: () => Promise<AdminManualPayment>, done: string) => {
    setBusy(true); setErr(null)
    try { const x = await fn(); toast(done); onChanged(x); onClose() } catch (e) {
      /* someone decided first, the order closed, or it is the chief's: say so and show the list as it is now */
      if (['already_reviewed', 'refund_not_allowed', 'chief_approval_required', 'invalid_transition', 'not_found'].includes(errorCode(e) ?? '')) { toast(errorText(e), 'info'); onStale(); onClose(); return }
      setErr(errorText(e))
    } finally { setBusy(false) }
  }
  const reject = () => {
    const t = reason.trim()
    if (t.length < 3) { setErr('Sababni yozing: kamida 3 belgi.'); return }
    void act(() => api.admin.manualPayments.reject(p.id, t), 'Chek rad etildi')
  }
  const back = <Button kind="sec" onClick={() => go('view')}>Orqaga</Button>
  let title = 'Toʻlov cheki', body: ReactNode, foot: ReactNode
  if (mode === 'approve') {
    title = 'Chekni tasdiqlaysizmi?'
    body = <p className="mu">{p.patient.full_name} · <b className="tn">{som(p.amount_tiyin)}</b>. {section ? <>«{section}» boʻlimi</> : 'Video boʻlim'} bemorga 1 oyga ochiladi (obuna boʻlsa, yana 1 oyga uzayadi).</p>
    foot = <>{back}<Button loading={busy} onClick={() => void act(() => api.admin.manualPayments.approve(p.id), 'Chek tasdiqlandi: boʻlim ochildi')}>Ha, tasdiqlash</Button></>
  } else if (mode === 'reject') {
    title = 'Chekni rad etish'
    body = (
      <>
        <p className="sm mu">Bemorga «Toʻlov tasdiqlanmadi» xabari boradi, u yangi chek yuborishi mumkin.</p>
        <div className="rw wr g8">{REJECT_REASONS.map(t => <button key={t} type="button" className={`pill${reason === t ? ' on' : ''}`} onClick={() => { setReason(t); setErr(null) }}>{t}</button>)}</div>
        <TextArea label="Sabab" rows={3} value={reason} onChange={v => { setReason(v); setErr(null) }} maxLength={500} error={err} hint="3–500 belgi." />
      </>
    )
    foot = <>{back}<Button kind="dg" loading={busy} onClick={reject}>Rad etish</Button></>
  } else if (mode === 'refunded') {
    title = 'Pul qaytarildimi?'
    body = (
      <p className="mu">{p.patient.full_name}: <b className="tn">{som(p.amount_tiyin)}</b> bemorga qaytarilgan deb belgilanadi.
        {video && p.status === 'approved' ? ' Obuna 1 oyga qisqaradi; muddati oʻtib ketsa, boʻlim darhol yopiladi.' : ''} Pulning oʻzini bank ilovasida oʻtkazing.</p>
    )
    foot = <>{back}<Button kind={video && p.status === 'approved' ? 'dg' : 'pri'} loading={busy} onClick={() => void act(() => api.admin.manualPayments.refunded(p.id), 'Qaytarilgan deb belgilandi')}>Ha, qaytarildi</Button></>
  } else if (mode === 'not_needed') {
    title = 'Pul kelmaganmi?'
    body = <p className="mu">Klinika kartasiga bu toʻlov umuman tushmagan boʻlsa, qaytarish shart emas. Chek «Pul kelmagan» deb belgilanadi.</p>
    foot = <>{back}<Button loading={busy} onClick={() => void act(() => api.admin.manualPayments.refundNotNeeded(p.id), 'Belgilandi: pul kelmagan')}>Ha, pul kelmagan</Button></>
  } else {
    const reviewed = p.reviewed_at && byText(p.reviewed_by_type)
    body = (
      <>
        <div className="rw bt g8 wr"><span className="gr st g4" style={{ minWidth: 0 }}><b className="h3">{p.patient.full_name}</b><span className="sm mu tn">{fmtPhone(p.patient.phone)} · {what}</span></span>{chip(...STATUS[p.status])}</div>
        {p.duplicate && <Note tone="warn" icon="alert"><b>Takroriy chek.</b> Xuddi shu fayl boshqa toʻlovda ham yuborilgan. Diqqat bilan tekshiring.</Note>}
        <div className="payamt"><span className="gr st g4"><span className="xs mu">Kutilgan summa</span><b className="tn">{som(p.amount_tiyin)}</b></span><span className="xs mu2 tn">{dateTime(p.created_at)}</span></div>
        <ReceiptPreview p={p} alt={`${p.patient.full_name} toʻlov cheki`} />
        {p.status === 'pending' && video && <p className="xs mu2">Chekdagi summa, qabul qiluvchi karta va sanani solishtiring.</p>}
        {p.status === 'pending' && !video && <Note icon="info">Konsultatsiya chekini bosh shifokor tasdiqlaydi.</Note>}
        {p.status === 'refund_pending' && <Note tone="warn" icon="refresh">Bemor konsultatsiyani bekor qildi. Pulni bemorga qaytaring va shu yerda belgilang. Pul kartaga umuman kelmagan boʻlsa — «Pul kelmagan».</Note>}
        {p.reject_reason && <Note tone="bad" icon="alert"><b>Rad etish sababi:</b> {p.reject_reason}</Note>}
        {reviewed && <span className="xs mu2 tn">Koʻrib chiqdi: {reviewed} · {dateTime(p.reviewed_at!)}</span>}
      </>
    )
    const close = <Button kind="sec" onClick={onClose}>Yopish</Button>
    if (p.status === 'pending' && video) foot = <><Button kind="dgo" onClick={() => go('reject')}><Icon name="x" size="s" /> Rad etish</Button><Button onClick={() => go('approve')}><Icon name="check" size="s" /> Tasdiqlash</Button></>
    else if (p.status === 'refund_pending') foot = <><Button kind="sec" onClick={() => go('not_needed')}>Pul kelmagan</Button><Button onClick={() => go('refunded')}><Icon name="check" size="s" /> Pul qaytarildi</Button></>
    else if (p.status === 'approved' && video) foot = <>{close}<Button kind="dgo" onClick={() => go('refunded')}><Icon name="refresh" size="s" /> Pulni qaytarish</Button></>
    else foot = close
  }
  return (
    <Overlay title={title} onClose={onClose} width={560} foot={foot}>
      <div className="st g12">{body}{err && mode !== 'reject' && <Note tone="bad" icon="alert">{err}</Note>}</div>
    </Overlay>
  )
}

/* ---------- the dashboard ---------- */
export interface ManualOverview {
  /** receipts' money for the period; null while loading or when the server has no manual payment */
  sum: ManualSummary | null
  /** online mode (or a server from before manual payment) */
  off: boolean
  card: PaymentSettings | null
  /** waiting for the admin: video receipts to decide and refunds to make */
  waiting: { video: number; refund: number } | null
}
/** The manual payment figures for the dashboard's period (the last `days` days, by the day a receipt was sent). */
export function useManualOverview(days: number): ManualOverview {
  const [sum, setSum] = useState<ManualSummary | null>(null)
  const [off, setOff] = useState(false)
  const [card, setCard] = useState<PaymentSettings | null>(null)
  const [waiting, setWaiting] = useState<ManualOverview['waiting']>(null)
  const load = useCallback(() => {
    const now = Date.now()
    api.admin.manualPayments.summary(ymd(now - (days - 1) * DAY), ymd(now)).then(x => { setSum(x); setOff(false) }, e => { if (isOff(e)) { setOff(true); setSum(null) } })
    api.admin.paymentSettings.get().then(setCard, () => undefined)
    Promise.all([
      api.admin.manualPayments.list({ status: 'pending', target: 'video_section', limit: 1 }),
      api.admin.manualPayments.list({ status: 'refund_pending', limit: 1 }),
    ]).then(([v, r]) => setWaiting({ video: v.total, refund: r.total }), () => undefined)
  }, [days])
  useEffect(load, [load])
  useEffect(() => onServerEvent(e => { if (e.type === 'notification.new') load() }), [load])
  return { sum, off, card, waiting }
}
/** Above the dashboard tiles: no card yet, video receipts waiting, money to give back. */
export function ManualNotes({ o }: { o: ManualOverview }) {
  const nav = useNavigate()
  if (o.off) return null
  const line = (n: number, text: string, to: string) => (
    <button type="button" className="note warn rbanner" onClick={() => nav(to)}>
      <Icon name="card" size="s" /><span className="gr"><b className="tn">{n} ta</b> {text}</span><Icon name="chev" size="s" />
    </button>
  )
  return (
    <>
      {o.card && !o.card.card_number && (
        <Note tone="warn" icon="alert"><b>Klinika kartasi kiritilmagan:</b> bemorlar toʻlay olmaydi. <button type="button" className="lnk sm" onClick={() => nav('/admin/payments?card=1')}>Kartani kiritish</button></Note>
      )}
      {!!o.waiting?.video && line(o.waiting.video, 'video cheki tekshiruvni kutmoqda', '/admin/payments?status=pending&target=video_section')}
      {!!o.waiting?.refund && line(o.waiting.refund, 'toʻlovni bemorga qaytarish kerak', '/admin/payments?status=refund_pending')}
    </>
  )
}
