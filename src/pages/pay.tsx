/* Manual payment, the patient's side (docs MANUAL-PAYMENT-FRONTEND.md): the clinic card with the sum, the receipt and its state.
   /consultations/:id/pay — an unpaid consultation (in online mode it goes on to the Payme/Click step of the wizard).
   The pieces (card, receipt picker, receipt file) are shared with the video section payment and the reviewers' screens. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { api, errorCode, errorText } from '../api'
import type { ManualPayment, PaymentInfo } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { isImage, isPdf, saveFile } from '../lib/files'
import { bytes, countdown, dateTime, som, time } from '../lib/format'
import { openWithApp } from '../lib/openWith'
import { cardText, expiryOf, MANUAL_TEXT, prepareReceipt, RECEIPT_ACCEPT } from '../lib/pay'
import { IS_APP } from '../lib/platform'
import { TG } from '../lib/telegram'
import { toast } from '../stores/app'
import { usePay, usePayMode, usePayState } from '../stores/pay'
import { Icon, type IconName } from '../ui/Icon'
import { Button, Empty, ErrorBlock, Note, Skeleton } from '../ui/kit'
import { FileViewer, Ring, useObjectUrl } from './chatFiles'
import { CancelDialog, useConsultations } from './common'
import { PaidBadge } from './newConsultation'

const copy = (text: string, done = 'Nusxalandi') => {
  try { navigator.clipboard.writeText(text).then(() => toast(done), () => toast(text, 'info')) } catch { toast(text, 'info') }
}
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
const extOf = (mime: string) => (isPdf(mime) ? 'pdf' : mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg')

/* ---------- the clinic card ---------- */
/** The card to transfer to, the sum, and copy buttons for both (bank apps take the digits). */
export function CardBox({ info, amount }: { info: PaymentInfo; amount: number }) {
  if (!info.card_number) return <Note tone="bad" icon="alert">Toʻlov vaqtincha mavjud emas: klinika kartasi hali kiritilmagan. Klinikaga murojaat qiling.</Note>
  const digits = info.card_number.replace(/\D/g, '')
  return (
    <div className="st g10">
      <section className="paycard" aria-label="Klinika kartasi">
        <div className="rw bt"><span className="pc-l">Klinika kartasi</span><Icon name="card" /></div>
        <b className="pc-num">{cardText(digits)}</b>
        <div className="rw bt g8">
          <span className="pc-h">{info.card_holder}</span>
          <button type="button" className="pc-copy" onClick={() => copy(digits, 'Karta raqami nusxalandi')}><Icon name="copy" size="s" /> Nusxa olish</button>
        </div>
      </section>
      <div className="payamt">
        <span className="gr st g4"><span className="xs mu">Oʻtkaziladigan summa</span><b className="tn">{som(amount)}</b></span>
        <Button kind="sec" size="xs" onClick={() => copy(String(Math.round(amount / 100)), 'Summa nusxalandi')}><Icon name="copy" size="xs" /> Nusxa</Button>
      </div>
    </div>
  )
}

export function PaySteps({ amount, after }: { amount: number; after: string }) {
  return (
    <ol className="steps">
      <li><span className="sn">1</span><span className="sm">Istalgan toʻlov ilovasida <b className="tn">{som(amount)}</b>ni shu kartaga oʻtkazing.</span></li>
      <li><span className="sn">2</span><span className="sm">Toʻlov chekini saqlang: skrinshot yoki PDF.</span></li>
      <li><span className="sn">3</span><span className="sm">Chekni shu yerga yuboring. {after}</span></li>
    </ol>
  )
}

/* ---------- the receipt picker ---------- */
/** Pick a receipt (photo, screenshot or PDF; drop or paste on a computer), check it, look at it, send it with progress. */
export function ReceiptPicker({ send, again }: { send: (f: File, onProgress: (pct: number | null) => void) => Promise<void>; again?: boolean }) {
  const [file, setFile] = useState<File | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pct, setPct] = useState<number | null>(null)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const url = useObjectUrl(file && isImage(file.type) ? file : null)
  const choose = () => { const el = input.current; if (el) { el.value = ''; el.click() } }
  const take = useCallback(async (f: File | null | undefined) => {
    if (!f) return
    setErr(null)
    try { setFile(await prepareReceipt(f)) } catch (e) { setFile(null); setErr(e instanceof Error ? e.message : String(e)) }
  }, [])
  /* a screenshot pasted with Ctrl+V on a computer */
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (busy) return
      const f = [...(e.clipboardData?.files ?? [])][0]
      if (f) { e.preventDefault(); void take(f) }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [busy, take])
  const go = async () => {
    if (!file || busy) return
    setBusy(true); setErr(null); setPct(0)
    try { await send(file, p => setPct(p)); setFile(null) }
    catch (e) { setErr(errorText(e)) }
    finally { setBusy(false); setPct(null) }
  }
  return (
    <div className="st g10">
      <input ref={input} type="file" accept={RECEIPT_ACCEPT} hidden onChange={e => void take(e.target.files?.[0])} />
      {!file ? (
        <button type="button" className={`rdrop${over ? ' on' : ''}`} onClick={choose}
          onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
          onDrop={e => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files?.[0]) }}>
          <Icon name="upload" />
          <span className="gr st g4"><b>{again ? 'Yangi chekni tanlang' : 'Chekni tanlang'}</b><span className="sm mu">Skrinshot, rasm yoki PDF · 10 MB gacha</span></span>
          <Icon name="chev" size="s" />
        </button>
      ) : (
        <div className="fprev">
          {url ? <img src={url} alt="Tanlangan chek" className="rthumb" /> : <span className="fpimg"><Icon name="file" size="xl" /></span>}
          <div className="gr st g4" style={{ minWidth: 0 }}>
            <b className="ell">{file.name}</b>
            <span className="sm mu tn">{busy ? `Yuborilmoqda${pct != null ? ` · ${pct}%` : '…'}` : bytes(file.size)}</span>
            {!busy && <span><Button kind="gh" size="xs" onClick={choose}>Boshqasini tanlash</Button></span>}
          </div>
          {busy && <Ring pct={pct} />}
        </div>
      )}
      {err && <Note tone="bad" icon="alert">{err}</Note>}
      {file && <Button size="lg" block loading={busy} onClick={go}><Icon name="send" size="s" /> Chekni yuborish</Button>}
    </div>
  )
}

/* ---------- a receipt file (behind the token) ---------- */
type ReceiptState = { s: 'idle' } | { s: 'loading' } | { s: 'ready'; url: string } | { s: 'error'; text: string }
/** A receipt as an object URL: memory only (the server says no-store), dropped when the screen closes. auto: load at once. */
export function useReceipt(id: string | null, auto = false) {
  const [st, setSt] = useState<ReceiptState>({ s: 'idle' })
  const gen = useRef(0)
  const url = st.s === 'ready' ? st.url : null
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const load = useCallback(async (): Promise<string | null> => {
    if (!id) return null
    const g = gen.current
    setSt({ s: 'loading' })
    try {
      const blob = await api.payments.receipt(id)
      if (g !== gen.current) return null
      const u = URL.createObjectURL(blob)
      setSt({ s: 'ready', url: u })
      return u
    } catch (e) {
      if (g === gen.current) setSt({ s: 'error', text: errorCode(e) === 'http_404' || errorCode(e) === 'not_found' ? 'Chek fayli topilmadi.' : errorText(e) })
      return null
    }
  }, [id])
  useEffect(() => {
    gen.current++
    if (id && auto) void load()
    return () => { gen.current++ }
  }, [id, auto, load])
  return { st, load }
}

/** Opens a loaded receipt: a photo (and a PDF on a computer or in Telegram) in the viewer, a PDF on a phone in the phone's
 *  own viewer. In Telegram the viewer draws the PDF itself: a Mini App cannot save the file for the phone's viewer. */
export function useReceiptViewer(mime: string, id: string) {
  const [view, setView] = useState<string | null>(null)
  const name = `chek.${extOf(mime)}`
  const show = (u: string) => {
    if (!isImage(mime) && IS_APP) { void openWithApp(u, name, mime, `chek-${id}`); return }
    if (!isImage(mime) && coarse() && !TG) { saveFile(u, name); return }
    setView(u)
  }
  const viewer = view && <FileViewer url={view} name={name} mime={mime} onClose={() => setView(null)} />
  return { show, viewer }
}

/** One receipt as a file card: a tap loads it and opens it. */
export function ReceiptFile({ p, label = 'Yuborilgan chek' }: { p: Pick<ManualPayment, 'id' | 'receipt_mime' | 'receipt_size' | 'created_at'>; label?: string }) {
  const { st, load } = useReceipt(p.id)
  const { show, viewer } = useReceiptViewer(p.receipt_mime, p.id)
  const tap = async () => { const u = st.s === 'ready' ? st.url : await load(); if (u) show(u) }
  return (
    <>
      <button type="button" className={`fmsg rfile${st.s === 'error' ? ' bad' : ''}`} onClick={tap} aria-label={`${label}: ochish`}>
        <span className="fic">{st.s === 'loading' ? <Ring pct={null} size={28} /> : <Icon name={isImage(p.receipt_mime) ? 'img' : 'file'} />}</span>
        <span className="gr"><b>{label}</b><small>{st.s === 'error' ? st.text : [isPdf(p.receipt_mime) ? 'PDF' : 'Rasm', p.receipt_size ? bytes(p.receipt_size) : '', dateTime(p.created_at)].filter(Boolean).join(' · ')}</small></span>
        <Icon name="eye" size="s" />
      </button>
      {viewer}
    </>
  )
}

/** A receipt to check (the chief, the admin): a photo loads at once and a tap enlarges it; a PDF is a file card. */
export function ReceiptPreview({ p, alt }: { p: Pick<ManualPayment, 'id' | 'receipt_mime' | 'receipt_size' | 'created_at'>; alt: string }) {
  const image = isImage(p.receipt_mime)
  const { st, load } = useReceipt(p.id, image)
  const { show, viewer } = useReceiptViewer(p.receipt_mime, p.id)
  if (!image) return <ReceiptFile p={p} label="Chek (PDF) — ochish" />
  return (
    <>
      <button type="button" className={`rview${st.s === 'ready' ? '' : ' wait'}`} onClick={() => { if (st.s === 'ready') show(st.url); else if (st.s === 'error') void load() }}
        aria-label={st.s === 'error' ? 'Chekni qayta yuklash' : 'Chekni kattalashtirish'}>
        {st.s === 'ready' ? <img src={st.url} alt={alt} />
          : st.s === 'error' ? <span className="fov err"><Icon name="refresh" /><small>{st.text} Qayta urinish</small></span>
          : <span className="fov"><Ring pct={null} /></span>}
      </button>
      {viewer}
    </>
  )
}

/* ---------- result screens ---------- */
export function PayResult({ icon, tone, title, text, children }: { icon?: 'ok' | IconName; tone?: 'bad'; title: string; text: ReactNode; children?: ReactNode }) {
  const dc = useDevice()
  return (
    <div className="st g16 ctr" style={{ alignItems: 'center', padding: dc === 'ph' ? '48px 24px 30px' : '88px 24px', maxWidth: 460, margin: '0 auto' }} aria-live="polite">
      {icon === 'ok' ? <PaidBadge /> : icon ? <span className={`pres${tone === 'bad' ? ' bad' : ''}`}><Icon name={icon} size="xl" /></span> : null}
      <h1 className="d1" style={{ fontSize: 30 }}>{title}</h1>
      <p className="mu">{text}</p>
      {children && <div className="st g8" style={{ width: '100%', marginTop: 8 }}>{children}</div>}
    </div>
  )
}

/* ---------- /consultations/:id/pay ---------- */
export function ConsultationPay() {
  const { id = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const { list, error, reload } = useConsultations()
  const c = list?.find(x => x.id === id) ?? null
  const mode = usePayMode()
  const info = usePay(s => s.info)
  const infoError = usePay(s => s.infoError)
  const loadInfo = usePay(s => s.loadInfo)
  const state = usePayState(c, mode)
  const stateError = usePay(s => s.stateErrors[id] ?? null)
  const loadState = usePay(s => s.loadState)
  const put = usePay(s => s.put)
  const [cancel, setCancel] = useState(false)
  const [, tick] = useState(0)
  /* the card as it is now (the admin may have changed it) */
  useEffect(() => { void loadInfo(true) }, [loadInfo])
  /* the receipt state every 20 s while the order waits and the screen is in front (events also refresh it) */
  const waiting = c?.status === 'pending_payment' && mode === 'manual'
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') void loadState(id); tick(x => x + 1) }, 20_000)
    return () => clearInterval(t)
  }, [waiting, id, loadState])
  /* approved: the consultation is paid now, read the list again */
  const approved = state?.payment?.status === 'approved'
  useEffect(() => { if (approved && c?.status === 'pending_payment') void reload() }, [approved, c?.status, reload])

  if (mode === 'online') return <Navigate to={`/new?step=2&order=${id}`} replace />
  const shell = (body: ReactNode, sub?: string) => <Shell noTab back={c ? `/consultations/${c.id}` : '/'} title="Toʻlov" sub={sub}>{body}</Shell>
  if (error && !list) return shell(<ErrorBlock text={error} onRetry={reload} />)
  if (!c) return shell(list ? <Empty icon="doc" title="Buyurtma topilmadi" text="Bu buyurtma sizning roʻyxatingizda yoʻq." action={<Button onClick={() => nav('/consultations')}>Konsultatsiyalarim</Button>} /> : <div className="padx"><Skeleton /></div>)
  if (!info) return shell(infoError ? <ErrorBlock text={infoError} onRetry={() => void loadInfo(true)} /> : <div className="padx"><Skeleton /></div>)

  const chat = `/consultations/${c.id}/chat`
  const home = <Button kind="gh" block onClick={() => nav('/')}>Asosiyga qaytish</Button>
  if (['paid', 'in_progress', 'completed'].includes(c.status)) {
    return shell(
      <PayResult icon="ok" title="Toʻlov tasdiqlandi" text={c.status === 'paid' ? 'Siz bosh shifokor navbatidasiz. Tahlil va rasmlarni hozir suhbatda yuborishingiz mumkin.' : 'Suhbat ochiq.'}>
        <Button size="lg" block onClick={() => nav(chat)}>Suhbatni ochish</Button>
        {!TG && c.status === 'paid' && <Button kind="gh" block onClick={() => nav('/push')}>Bildirishnomalarni yoqish</Button>}
      </PayResult>,
    )
  }
  if (c.status === 'cancelled' || c.status === 'expired') {
    const p = state?.payment
    const refund = p && ['refund_pending', 'refunded', 'refund_not_needed'].includes(p.status) ? p.status : null
    const text = refund === 'refund_pending' ? 'Toʻlovingiz qaytariladi: pulni klinika admini kartangizga qaytaradi.'
      : refund === 'refunded' ? 'Toʻlovingiz qaytarildi.'
      : refund === 'refund_not_needed' ? 'Klinika toʻlovni topmadi, qaytariladigan summa yoʻq. Savolingiz boʻlsa, klinikaga murojaat qiling.'
      : c.status === 'expired' ? '24 soat ichida chek yuborilmadi, buyurtma yopildi.' : 'Toʻlanmagan buyurtma yopildi.'
    return shell(
      <PayResult icon={c.status === 'expired' ? 'clock' : 'x'} tone="bad" title={c.status === 'expired' ? 'Buyurtma muddati oʻtdi' : 'Buyurtma bekor qilindi'} text={text}>
        <Button size="lg" block onClick={() => nav('/new')}>Yangi konsultatsiya</Button>{home}
      </PayResult>,
    )
  }

  /* pending_payment */
  if (!state) return shell(stateError ? <ErrorBlock text={stateError} onRetry={() => void loadState(id)} /> : <div className="padx"><Skeleton /></div>)
  const p = state.payment
  const left = state.messages_left
  const until = expiryOf(c, state)
  const leftText = until ? countdown(until - Date.now()) : ''
  const send = async (f: File, onProgress: (pct: number | null) => void) => {
    try {
      const r = await api.payments.submitReceipt(c.id, f, onProgress)
      put(c.id, { payment: r, messages_left: state.messages_left })
      toast('Chek yuborildi')
      void loadState(c.id)
    } catch (e) {
      /* a receipt sent from another device, or the order changed: show the state as it is */
      if (['receipt_pending', 'payment_not_required', 'invalid_transition'].includes(errorCode(e) ?? '')) { void loadState(c.id); void reload() }
      throw e
    }
  }
  const chatRow = left !== 0 && (
    <button type="button" className="li lrow" onClick={() => nav(chat)}>
      <span className="lic"><Icon name="chat" /></span>
      <span className="gr st g4"><b>Shifokorga yozish</b><span className="sm mu">{left == null ? 'Shikoyatingizni batafsil yozing yoki tahlil yuboring' : `Tasdiqgacha yana ${left} ta xabar yuborishingiz mumkin`}</span></span>
      <Icon name="chev" size="s" />
    </button>
  )
  const cancelBtn = <Button kind="dgo" block onClick={() => setCancel(true)}>Buyurtmani bekor qilish</Button>
  const dialog = cancel && <CancelDialog c={c} onClose={() => setCancel(false)} />

  let head: ReactNode, main: ReactNode, side: ReactNode
  if (p?.status === 'pending') {
    head = <PayHead title="Chek tekshirilmoqda" sub="Bosh shifokor chekni koʻrib chiqadi. Tasdiqlangach xabar keladi va suhbat ochiladi." />
    main = (
      <section className="card st g16" aria-live="polite">
        <div className="rw g12">
          <span className="lic tint-info"><Icon name="clock" /></span>
          <div className="gr st g4"><b>{MANUAL_TEXT.pending.label}</b><span className="sm mu tn">{time(p.created_at)} da yuborildi · {som(p.amount_tiyin)}</span></div>
        </div>
        <ReceiptFile p={p} />
        <Note icon="info">Chek tekshirilguncha buyurtma yopilmaydi. Odatda bu tez boʻladi.</Note>
      </section>
    )
    side = <div className="st g10">{chatRow}{cancelBtn}<p className="xs mu2">Bekor qilsangiz, toʻlovingiz qaytariladi.</p></div>
  } else {
    const rejected = p?.status === 'rejected' ? p : null
    head = <PayHead title={rejected ? 'Yangi chek yuboring' : 'Kartaga oʻtkazing'} sub={`${c.service_name} · ${som(c.price_tiyin)}${leftText ? ` · ${leftText} qoldi` : ''}`} />
    main = (
      <div className="st g16">
        {rejected && <Note tone="bad" icon="alert"><b>Chek tasdiqlanmadi.</b>{rejected.reject_reason ? <> Sabab: {rejected.reject_reason}</> : null}{leftText ? <> Yangi chekni {leftText} ichida yuboring, aks holda buyurtma yopiladi.</> : null}</Note>}
        <CardBox info={info} amount={c.price_tiyin} />
        {info.card_number && <section className="card st g16"><span className="lbl">Qanday toʻlanadi</span><PaySteps amount={c.price_tiyin} after="Bosh shifokor tekshiradi, tasdiqlangach suhbat ochiladi." /></section>}
      </div>
    )
    side = (
      <div className="st g12">
        {info.card_number && <section className="card st g12"><span className="lbl">Toʻlov cheki</span><ReceiptPicker send={send} again={!!rejected} /></section>}
        {chatRow}
        {cancelBtn}
        {!rejected && <p className="xs mu2">Buyurtma 24 soat ichida chek yuborilmasa, avtomatik yopiladi.</p>}
      </div>
    )
  }
  if (dc === 'lp') {
    return (
      <Shell>
        <div className="wrapc st g20" style={{ ['--mw' as string]: '1040px', padding: '40px 48px' }}>
          {head}
          <div className="cols2" style={{ gap: 28, alignItems: 'start' }}>{main}{side}</div>
        </div>
        {dialog}
      </Shell>
    )
  }
  return (
    <Shell noTab back={`/consultations/${c.id}`} title="Toʻlov" sub={som(c.price_tiyin)}>
      <div className="st g16" style={dc === 'ph' ? { padding: '6px 18px 32px' } : { padding: 32, maxWidth: 600, margin: '0 auto' }}>
        {head}{main}{side}
      </div>
      {dialog}
    </Shell>
  )
}

export function PayHead({ title, sub }: { title: string; sub: string }) {
  return <div className="st g6"><h1 className="h1">{title}</h1><p className="sm mu">{sub}</p></div>
}
