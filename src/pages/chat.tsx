import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { m as motion } from 'motion/react'
import { specLabel, specialtyOf } from '../lib/specialty'
import { useNavigate, useParams } from 'react-router'
import { api, errorText } from '../api'
import { AMEND_WINDOW_MS, type FileMeta, type MedicalRecord, type Message } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { bytes, date, dayLabel, duration, initials, shortDate, som, time } from '../lib/format'
import { POP_SPRING } from '../lib/motion'
import { payPath } from '../lib/pay'
import { useStickToBottom } from '../lib/stickBottom'
import { cap, chipOf, journey, stageOf } from '../lib/status'
import { isOnline, toast, useData, visitOf, type Pending } from '../stores/app'
import { usePay, usePayMode, usePayState } from '../stores/pay'
import { Icon } from '../ui/Icon'
import { Avatar, Button, Chip, Empty, ErrorBlock, IconButton, JourneyV, LiveWave, Note, Skeleton, Wave } from '../ui/kit'
import { Overlay } from '../ui/Overlay'
import { useConsultations } from './common'
import { FileBody, Ring, useObjectUrl } from './chatFiles'
import { loadFile, useFile } from '../lib/files'
import { voiceFile } from '../lib/voice'

/* Bubble, Composer, Voice and RecordCard are shared by the patient chat and the doctor panel. */

/* ---------- voice playback ---------- */
/** url: a ready link (the recording before sending); file: a sent voice note, loaded through lib/files (with retries);
 *  local: the recording while it is being sent. */
export function Voice({ url: given, file, local, seconds: known, out, seed }: { url?: string; file?: FileMeta | null; local?: File; seconds: number; out: boolean; seed: number }) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [pos, setPos] = useState(0)
  const saved = file?.id ? file : null
  /* voice notes are small: they load as soon as the bubble shows, so a tap plays at once */
  const st = useFile(saved, true)
  const localUrl = useObjectUrl(local)
  const url = given ?? localUrl ?? (st.s === 'ready' ? st.url : undefined)
  /* The server does not keep the length: read it from the file once it is here (WebM may say Infinity — then keep 0:00). */
  const [probed, setProbed] = useState(0)
  useEffect(() => {
    if (known || !url) return
    const a = new Audio(); a.preload = 'metadata'
    a.onloadedmetadata = () => { if (Number.isFinite(a.duration) && a.duration > 0) setProbed(Math.round(a.duration)) }
    a.src = url
    return () => { a.onloadedmetadata = null; a.src = '' }
  }, [known, url])
  const seconds = known || probed
  const bars = 26
  /* Browser recordings (WebM) often report duration = Infinity: the known length drives the progress instead. */
  const total = (a: HTMLAudioElement) => (Number.isFinite(a.duration) && a.duration > 0 ? a.duration : seconds || 1)
  const play = (src: string) => {
    if (!audio.current || audio.current.dataset.src !== src) {
      audio.current?.pause()
      const a = new Audio(); a.preload = 'auto'; a.src = src; a.dataset.src = src; audio.current = a
      a.ontimeupdate = () => setPos(Math.min(1, a.currentTime / total(a)))
      a.onended = () => { setPlaying(false); setPos(0) }
      a.onerror = () => { setPlaying(false); toast('Ovozni ijro etib boʻlmadi', 'bad') }
    }
    const a = audio.current
    if (a.ended) a.currentTime = 0
    a.play().then(() => setPlaying(true), () => { setPlaying(false); toast('Ovozni ijro etib boʻlmadi', 'bad') })
  }
  const toggle = () => {
    if (playing && audio.current) { audio.current.pause(); setPlaying(false); return }
    if (url) { play(url); return }
    if (!saved) { toast('Namuna xabar: ovoz fayli yoʻq', 'info'); return }
    if (st.s === 'error' && st.gone) { toast('Ovoz fayli topilmadi', 'bad'); return }
    /* not here yet (or failed): load it first, then play — like tapping a voice note in a messaging app */
    setWaiting(true)
    void loadFile(saved, { urgent: true }).then(u => {
      setWaiting(false)
      if (u) play(u)
      else toast('Ovozni yuklab boʻlmadi. Internetni tekshirib, qayta bosing.', 'bad')
    })
  }
  useEffect(() => () => audio.current?.pause(), [])
  /* only what was actually listened to is coloured; a voice note nobody has played yet is all grey (it was 10 bars of 26) */
  const played = playing || pos > 0 ? Math.round(pos * bars) : out ? bars : 0
  const busy = waiting || (!url && st.s === 'loading')
  return (
    <div className="voice">
      <button type="button" className="pl" onClick={toggle} aria-label={busy ? 'Yuklanmoqda' : playing ? 'Toʻxtatish' : st.s === 'error' && !url ? 'Qayta yuklash' : 'Tinglash'}>
        {busy ? <Ring pct={st.s === 'loading' ? st.pct : null} size={24} /> : <Icon name={playing ? 'stop' : st.s === 'error' && !url ? (st.gone ? 'alert' : 'refresh') : 'play'} />}
      </button>
      <Wave bars={bars} played={played} seed={seed} />
      <span className="xs tn">{duration(seconds)}</span>
    </div>
  )
}

/* ---------- record card inside the chat ---------- */
export function RecordCard({ recordId, onOpen }: { recordId: string | null; onOpen: (id: string) => void }) {
  const [r, setR] = useState<MedicalRecord | null>(null)
  useEffect(() => { if (recordId) api.records.get(recordId).then(setR).catch(() => setR(null)) }, [recordId])
  const v = r?.versions[r.versions.length - 1]
  const fu = v?.follow_up_at
  return (
    <div className="rcard card st g10" style={{ background: 'var(--grad-hero)', color: 'var(--on-primary)' }}>
      <span className="rw g6 xs" style={{ color: 'var(--signal-soft)', fontWeight: 700, letterSpacing: '.06em' }}><Icon name="check" size="xs" /> XULOSA TAYYOR</span>
      <b className="h2" style={{ color: 'var(--on-primary)' }}>{v?.diagnosis_text ?? '…'}</b>
      {v && r && <span className="sm" style={{ opacity: 0.75 }}>{v.diagnosis_code} · {date(r.signed_at)}, {time(r.signed_at)}</span>}
      {fu && <span><span className="chip" style={{ background: 'rgba(255,255,255,.12)', color: 'var(--on-primary)' }}>{shortDate(fu)} · {time(fu)} · klinikada</span></span>}
      <span><Button kind="sig" size="sm" onClick={() => recordId && onOpen(recordId)}>Xulosani ochish</Button></span>
    </div>
  )
}

/* ---------- chat UI state shared by the thread and the composer ---------- */
interface ChatUi {
  /** The bubble whose action menu is open (message id), if any. */
  menu: number | null
  /** The patient's message being edited in the composer. */
  editing: { cid: string; id: number; body: string } | null
  openMenu: (id: number | null) => void
  startEdit: (e: ChatUi['editing']) => void
}
export const useChatUi = create<ChatUi>(set => ({
  menu: null, editing: null,
  openMenu: menu => set({ menu }),
  startEdit: editing => set({ editing, menu: null }),
}))

/** The patient may still change this message: not deleted, sent less than a minute ago (the server checks again). */
const canAmend = (m: Message) => !m.deleted_at && Date.now() - Date.parse(m.created_at) < AMEND_WINDOW_MS

/* ---------- one bubble ---------- */
/** out: my own message (right side); read: the other side has read it (double tick); who: sender label above someone else's message.
 *  amend + cid: the patient's own message in an open chat. Like popular chat apps, a tap (own text, first minute) or a long press /
 *  right click opens a small menu next to the bubble: Tahrirlash (in the composer), Nusxa olish, Oʻchirish. */
export function Bubble({ m, pending, out, read, who, record, onRetry, amend, cid }: {
  m?: Message; pending?: Pending; out: boolean; read?: boolean; who?: string | null; record?: ReactNode; onRetry?: () => void; amend?: boolean; cid?: string
}) {
  const kind = pending ? pending.kind : m!.kind
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const held = useRef(false)
  const menu = useChatUi(s => (m ? s.menu === m.id : false))
  const editing = useChatUi(s => (m ? s.editing?.id === m.id : false))
  const openMenu = useChatUi(s => s.openMenu)
  if (kind === 'record') return <>{record}</>
  if (m?.deleted_at) {
    return (
      <div className={`bub ${out ? 'out' : 'in'} gone`}>
        <span className="gone-t"><Icon name="x" size="xs" />Bu xabar oʻchirildi</span>
        <span className="tm">{time(m.created_at)}</span>
      </div>
    )
  }
  const own = !!m && !!amend && !!cid
  const textMsg = kind === 'text' && !!m?.body
  const hasMenu = !!m && (textMsg || (own && canAmend(m)))
  const open = () => { if (m) openMenu(m.id) }
  const hold = hasMenu ? {
    onPointerDown: () => { held.current = false; clearTimeout(press.current); press.current = setTimeout(() => { held.current = true; open() }, 450) },
    onPointerUp: () => clearTimeout(press.current),
    onPointerLeave: () => clearTimeout(press.current),
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); open() },
    /* A plain tap opens the menu only on the patient's own text in its first minute (it can be changed then). */
    onClick: () => { if (held.current) { held.current = false; return } if (own && textMsg && m && canAmend(m)) open() },
  } : {}
  const file = pending ? pending.file : m!.file
  const body = pending ? pending.body : m!.body
  const fail = pending?.state === 'failed'
  const sending = !!pending && !fail
  let inner
  if (kind === 'text') inner = <p>{body}</p>
  else if (kind === 'voice') inner = <Voice file={file} local={pending?.local} seconds={file?.duration_s ?? 0} out={out} seed={(m?.seq ?? 7) % 9} />
  else inner = <FileBody file={file} local={pending?.local} sending={sending} progress={pending?.progress} />
  /* a photo fills its bubble edge to edge, like messaging apps */
  const media = kind === 'file' && /^image\//.test(file?.mime || pending?.local?.type || '')
  const at = pending ? pending.created_at : m!.created_at
  /* Only new messages pop in: my own while sending, and the other side's that arrived in the last 15 seconds.
     Opening a chat shows its history still. */
  const fresh = (!!pending && !fail) || (!out && Date.now() - Date.parse(at) < 15_000)
  const upload = pending?.progress != null && pending.progress < 100 ? ` ${pending.progress}%` : ''
  const tick = pending ? (fail ? (pending.reason === 'offline' ? 'Internet yoʻq · yuborilmadi' : 'yuborilmadi') : <><Icon name="clock" size="xs" />yuborilmoqda{upload}</>)
    : out ? (read
      ? <span className="tk seen" title="Oʻqildi" aria-label="Oʻqildi"><Icon name="checks" /></span>
      : <span className="tk" title="Yetkazildi, hali oʻqilmagan" aria-label="Yetkazildi"><Icon name="check" /></span>) : null
  return (
    <div className={`bubw ${out ? 'out' : 'in'}`}>
      <motion.div className={`bub ${out ? 'out' : 'in'}${media ? ' media' : ''}${fail ? ' fail' : ''}${hasMenu ? ' can' : ''}${menu || editing ? ' sel' : ''}`} style={{ originX: out ? 1 : 0, originY: 1 }}
        initial={fresh ? { opacity: 0, y: 14, scale: 0.96 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={POP_SPRING}
        {...hold} aria-haspopup={hasMenu ? 'menu' : undefined}
        tabIndex={hasMenu ? 0 : undefined} onKeyDown={hasMenu ? (e => { if (e.key === 'Enter' || e.key === 'ContextMenu') { e.preventDefault(); open() } }) : undefined}>
        {who && !out && <span className="who">{who}</span>}
        {inner}
        <span className="tm">{m?.edited_at && <span className="edt">oʻzgartirildi</span>}{time(at)} {tick}</span>
        {fail && <button type="button" className="lnk xs" style={{ color: 'inherit', textDecoration: 'underline' }} onClick={onRetry}>Qayta yuborish</button>}
      </motion.div>
      {menu && m && <MessageMenu m={m} cid={cid} own={own} />}
    </div>
  )
}

/* ---------- the small action menu next to a bubble (no modal) ---------- */
function MessageMenu({ m, cid, own }: { m: Message; cid?: string; own: boolean }) {
  const openMenu = useChatUi(s => s.openMenu)
  const startEdit = useChatUi(s => s.startEdit)
  const deleteMessage = useData(s => s.deleteMessage)
  const box = useRef<HTMLDivElement>(null)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [up, setUp] = useState(true)
  const close = () => openMenu(null)
  useLayoutEffect(() => {
    /* Open above the bubble, or below it when there is no room above (the first messages on screen). */
    const el = box.current
    const scroller = el?.closest('.main, .gr, .thread')?.getBoundingClientRect()
    const bub = el?.parentElement?.getBoundingClientRect()
    if (bub && scroller) setUp(bub.top - scroller.top > 190)
  }, [])
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.parentElement?.contains(e.target as Node)) close() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const live = own && !!cid && canAmend(m)
  const copy = () => {
    const t = m.body ?? ''
    try { navigator.clipboard.writeText(t).then(() => toast('Nusxalandi'), () => toast('Nusxalab boʻlmadi', 'bad')) } catch { toast('Nusxalab boʻlmadi', 'bad') }
    close()
  }
  const remove = async () => {
    if (!cid) return
    setBusy(true)
    try { await deleteMessage(cid, m.id); close() }
    catch (e) { toast(errorText(e), 'bad'); close() }
    finally { setBusy(false) }
  }
  return (
    <div ref={box} className={`menu bmenu ${up ? 'up' : 'down'}`} role="menu" aria-label="Xabar amallari">
      {live && m.kind === 'text' && (
        <button type="button" role="menuitem" onClick={() => startEdit({ cid: cid!, id: m.id, body: m.body ?? '' })}><Icon name="pen" size="s" />Tahrirlash</button>
      )}
      {m.kind === 'text' && m.body && <button type="button" role="menuitem" onClick={copy}><Icon name="copy" size="s" />Nusxa olish</button>}
      {live && (sure
        ? <button type="button" role="menuitem" className="dgr" disabled={busy} onClick={remove}><Icon name="trash" size="s" />{busy ? 'Oʻchirilmoqda…' : 'Ha, oʻchirilsin'}</button>
        : <button type="button" role="menuitem" className="dgr" onClick={() => setSure(true)}><Icon name="trash" size="s" />Oʻchirish</button>)}
      {live && <span className="bmenu-note">1 daqiqa ichida oʻzgartirish mumkin</span>}
    </div>
  )
}

/* ---------- camera: live view, one shot as JPEG ---------- */
function CameraDialog({ onClose, onShot, onFallback }: { onClose: () => void; onShot: (f: File) => void; onFallback: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [state, setState] = useState<'wait' | 'on' | 'denied'>('wait')
  useEffect(() => {
    let alive = true
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1600 } }, audio: false }).then(s => {
      if (!alive) { s.getTracks().forEach(t => t.stop()); return }
      stream.current = s
      if (video.current) { video.current.srcObject = s; video.current.play().catch(() => undefined) }
      setState('on')
    }, () => { if (alive) setState('denied') })
    return () => { alive = false; stream.current?.getTracks().forEach(t => t.stop()); stream.current = null }
  }, [facing])
  const shoot = () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    c.toBlob(b => { if (b) onShot(new File([b], `surat-${Date.now()}.jpg`, { type: 'image/jpeg' })) }, 'image/jpeg', 0.88)
  }
  return (
    <Overlay title="Kamera" onClose={onClose}
      foot={state === 'denied'
        ? <><Button kind="sec" onClick={onClose}>Yopish</Button><Button onClick={onFallback}>Telefon kamerasi</Button></>
        : <><Button kind="sec" onClick={() => setFacing(f => (f === 'environment' ? 'user' : 'environment'))}><Icon name="refresh" size="s" /> Almashtirish</Button><Button disabled={state !== 'on'} onClick={shoot}><Icon name="camera" size="s" /> Suratga olish</Button></>}>
      {state === 'denied'
        ? <Note tone="bad" icon="alert">Kameraga ruxsat berilmadi. Brauzer sozlamalarida kamerani yoqing yoki telefon kamerasidan foydalaning.</Note>
        : <video ref={video} playsInline muted style={{ width: '100%', aspectRatio: '3 / 4', maxHeight: '60vh', objectFit: 'cover', borderRadius: 18, background: '#000' }} />}
      {state === 'wait' && <p className="sm mu ctr">Kamera yoqilmoqda…</p>}
    </Overlay>
  )
}

/* ---------- composer: text, file, voice ---------- */
/* The server takes AAC/M4A and Ogg/Opus only (it checks the bytes): MP4/AAC first (Chrome, Safari), then Ogg (Firefox).
   WebM is the last resort and the server refuses it. */
const VOICE_TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/aac', 'audio/webm;codecs=opus']
/** Follows the browser's online / offline state. */
export function useOnline() {
  const [on, setOn] = useState(isOnline)
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false)
    window.addEventListener('online', up); window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  return on
}

const TIP_KEY = 'drn-tip-amend'
/** amend: the patient's composer — shows once that sent messages can be changed for 1 minute.
 *  limit: manual payment mode, before the receipt is approved — how many messages the patient may still send (shown above). */
export function Composer({ cid, amend = false, limit = null }: { cid: string; amend?: boolean; limit?: number | null }) {
  const send = useData(s => s.send)
  const online = useOnline()
  const field = useRef<HTMLTextAreaElement>(null)
  const [tip, setTip] = useState(() => { try { return amend && localStorage.getItem(TIP_KEY) !== '1' } catch { return amend } })
  const hideTip = () => { setTip(false); try { localStorage.setItem(TIP_KEY, '1') } catch { /* private mode */ } }
  const [text, setText] = useState('')
  const [mode, setMode] = useState<'idle' | 'rec' | 'pre'>('idle')
  const [secs, setSecs] = useState(0)
  const [clip, setClip] = useState<{ blob: Blob; url: string; secs: number } | null>(null)
  const [live, setLive] = useState<MediaStream | null>(null)
  const [attach, setAttach] = useState(false)
  const [picked, setPicked] = useState<File | null>(null)
  const pickedUrl = useObjectUrl(picked?.type.startsWith('image') ? picked : null)
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const fileInput = useRef<HTMLInputElement>(null)
  const secRef = useRef(0)
  const sendText = () => { const t = text.trim(); if (!t) return; setText(''); send(cid, { kind: 'text', body: t }) }
  /* Editing a sent message happens right here, like in popular chat apps: the text moves into the field,
     a bar above shows what is being edited, the send button saves. The draft typed before comes back afterwards. */
  const editing = useChatUi(s => (s.editing?.cid === cid ? s.editing : null))
  const startEdit = useChatUi(s => s.startEdit)
  const editMessage = useData(s => s.editMessage)
  const draft = useRef('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!editing) return
    draft.current = text
    setText(editing.body)
    requestAnimationFrame(() => { const el = field.current; if (el) { grow(el); el.focus(); el.setSelectionRange(el.value.length, el.value.length) } })
  }, [editing?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const stopEdit = (keep?: string) => { startEdit(null); setText(keep ?? draft.current); draft.current = ''; requestAnimationFrame(() => grow(field.current)) }
  useEffect(() => {
    if (!editing) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') stopEdit() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [editing?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const saveEdit = async () => {
    if (!editing) return
    const t = text.trim()
    if (!t || t === editing.body.trim()) { stopEdit(); return }
    if (!isOnline()) { toast('Internet yoʻq: oʻzgarish saqlanmadi', 'bad'); return }
    setSaving(true)
    try { await editMessage(cid, editing.id, t); stopEdit() }
    catch (e) { toast(errorText(e), 'bad'); stopEdit(t) }
    finally { setSaving(false) }
  }
  /* Each failure says what went wrong (a WebView without a microphone, a refused permission, a recorder that will
     not start), so a report from a phone (Telegram on iPhone) tells the cause instead of a generic "no permission". */
  const start = async () => {
    if (typeof navigator.mediaDevices?.getUserMedia !== 'function' || typeof window.MediaRecorder !== 'function') {
      toast('Bu ilovada ovoz yozib boʻlmaydi: mikrofon qoʻllab-quvvatlanmaydi. Ilovani yangilang yoki saytni brauzerda oching.', 'bad')
      return
    }
    let stream: MediaStream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) }
    catch (e) {
      const n = e instanceof Error ? e.name : ''
      toast(n === 'NotAllowedError' || n === 'SecurityError' ? 'Mikrofonga ruxsat berilmadi. Telefon sozlamalarida bu ilovaga (Telegram yoki brauzer) mikrofonni yoqing.'
        : n === 'NotFoundError' ? 'Mikrofon topilmadi.' : `Mikrofon ishlamadi (${n || 'nomaʼlum xato'}).`, 'bad')
      return
    }
    try {
      const type = VOICE_TYPES.find(t => MediaRecorder.isTypeSupported(t))
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
      chunks.current = []
      r.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data) }
      r.onstop = () => {
        stream.getTracks().forEach(t => t.stop())
        setLive(null)
        const blob = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' })
        setClip({ blob, url: URL.createObjectURL(blob), secs: Math.max(1, secRef.current) })
        setMode('pre')
      }
      rec.current = r; r.start(); setSecs(0); secRef.current = 0; setLive(stream); setMode('rec')
      timer.current = setInterval(() => { secRef.current += 1; setSecs(s => s + 1) }, 1000)
    } catch (e) {
      stream.getTracks().forEach(t => t.stop())
      toast(`Ovoz yozib boʻlmadi (${e instanceof Error ? e.name || e.message : 'nomaʼlum xato'}).`, 'bad')
    }
  }
  const stop = (keep: boolean) => {
    clearInterval(timer.current)
    if (!keep && rec.current) { rec.current.onstop = () => rec.current?.stream.getTracks().forEach(t => t.stop()); }
    rec.current?.state === 'recording' && rec.current.stop()
    if (!keep) { setLive(null); setMode('idle') }
  }
  useEffect(() => () => { clearInterval(timer.current); if (rec.current?.state === 'recording') rec.current.stop() }, [])
  const sendVoice = () => {
    if (!clip) return
    const { blob, secs } = clip
    const ext = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : blob.type.includes('aac') ? 'aac' : 'webm'
    setClip(null); setMode('idle')
    /* an iPhone recording gets the label the server accepts (lib/voice.ts) */
    void voiceFile(blob, `ovoz.${ext}`, blob.type.split(';')[0]).then(file =>
      send(cid, { kind: 'voice', local: file, file: { id: '', name: file.name, mime: file.type, size: file.size, duration_s: secs } }))
  }
  const [camera, setCamera] = useState(false)
  /* camera: our own live view (getUserMedia); without camera access, the phone's capture picker */
  const pick = (accept: string, cam = false) => {
    setAttach(false)
    if (cam && typeof navigator.mediaDevices?.getUserMedia === 'function') { setCamera(true); return }
    const el = fileInput.current
    if (el) { el.accept = accept; if (cam) el.setAttribute('capture', 'environment'); else el.removeAttribute('capture'); el.value = ''; el.click() }
  }
  const picker = <input ref={fileInput} type="file" hidden onChange={e => { const f = e.target.files?.[0]; if (f) setPicked(f) }} />
  const dialogs = (
    <>
      {attach && (
        <Overlay title="Fayl yuborish" onClose={() => setAttach(false)}>
          {([['camera', 'Kamera', 'Hozir suratga olish', 'image/*', true], ['img', 'Rasm yoki skrinshot', 'JPEG, PNG, WEBP', 'image/jpeg,image/png,image/webp', false], ['file', 'PDF hujjat', 'Tahlil, MRT xulosasi', 'application/pdf', false]] as const).map(([ic, t, s, acc, cam]) => (
            <button key={t} type="button" className="li" onClick={() => pick(acc, cam)}><span className="lic"><Icon name={ic} /></span><span className="gr st g4"><b>{t}</b><span className="sm mu">{s}</span></span><Icon name="chev" size="s" /></button>
          ))}
          <p className="xs mu2">Bitta fayl 25 MB gacha.</p>
        </Overlay>
      )}
      {camera && <CameraDialog onClose={() => setCamera(false)} onShot={f => { setCamera(false); setPicked(f) }} onFallback={() => { setCamera(false); const el = fileInput.current; if (el) { el.accept = 'image/*'; el.setAttribute('capture', 'environment'); el.value = ''; el.click() } }} />}
      {picked && (
        <Overlay title="Yuborishdan oldin tekshiring" onClose={() => setPicked(null)}
          foot={<><Button kind="sec" onClick={() => setPicked(null)}>Bekor qilish</Button><Button onClick={() => { send(cid, { kind: picked.type.startsWith('audio') ? 'voice' : 'file', local: picked }); setPicked(null) }}>Yuborish</Button></>}>
          <div className="fprev">
            {picked.type.startsWith('image') ? <img src={pickedUrl} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 10, background: 'var(--surface-2)' }} /> : <span className="fpimg"><Icon name={picked.type.includes('pdf') ? 'file' : 'mic'} size="xl" /></span>}
            <div className="st g4"><b style={{ wordBreak: 'break-all' }}>{picked.name}</b><span className="sm mu tn">{bytes(picked.size)}</span></div>
          </div>
          {picked.size > 25 * 1024 * 1024 && <Note tone="bad" icon="alert">Fayl 25 MB dan katta. Kichikroq fayl tanlang.</Note>}
          <Note tone="warn" icon="alert">{amend ? 'Yuborilgan faylni faqat 1 daqiqa ichida oʻchirish mumkin, keyin u tibbiy hujjatning bir qismi boʻladi.' : 'Yuborilgan faylni oʻchirib boʻlmaydi: u tibbiy hujjatning bir qismi boʻladi.'}</Note>
        </Overlay>
      )}
    </>
  )
  if (mode === 'rec') return (
    <div className="comp">
      <div className="recbar" role="status"><span className="rdot" /><span className="tn">{duration(secs)}</span><LiveWave stream={live} /><span className="xs">yozilmoqda</span></div>
      <IconButton icon="x" label="Bekor qilish" onClick={() => stop(false)} />
      <button type="button" className="mic" aria-label="Toʻxtatish" onClick={() => stop(true)}><Icon name="stop" /></button>
    </div>
  )
  if (mode === 'pre' && clip) return (
    <div className="st g6" style={{ padding: '10px 12px' }}>
      <div className="comp" style={{ padding: 0 }}>
        <div className="in" style={{ gap: 10 }}><Voice url={clip.url} seconds={clip.secs} out={false} seed={6} /></div>
        <IconButton icon="trash" label="Oʻchirish" onClick={() => { setClip(null); setMode('idle') }} />
        <button type="button" className="mic" aria-label="Yuborish" onClick={sendVoice}><Icon name="send" /></button>
      </div>
      <p className="xs mu2 ctr">{amend ? 'Yuborgach 1 daqiqa ichida oʻchirish mumkin, keyin u tibbiy hujjatga aylanadi.' : 'Yuborilgan ovozli xabarni oʻchirib boʻlmaydi.'}</p>
    </div>
  )
  /* The field grows with the text up to about five lines, then scrolls. */
  const grow = (el: HTMLTextAreaElement | null) => {
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`
    /* Scrolling only once the text is taller than the field; otherwise no scrollbar can show up. */
    el.style.overflowY = el.scrollHeight > 132 ? 'auto' : 'hidden'
  }
  const submit = () => { if (editing) { void saveEdit(); return } sendText(); requestAnimationFrame(() => grow(field.current)) }
  /* Enter sends on a keyboard; on touch screens Enter makes a new line and the send button sends. Shift+Enter: new line. */
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  const hasText = !!text.trim()
  return (
    <>
      {!online && <div className="offbar" role="status"><Icon name="wifi" size="xs" />Internet yoʻq — xabarlar yuborilmaydi. Ulanish tiklangach qayta yuboring.</div>}
      {editing && (
        <div className="editbar" role="status">
          <Icon name="pen" size="s" />
          <div className="gr"><b>Xabarni tahrirlash</b><span className="ell">{editing.body}</span></div>
          <button type="button" className="tipx" aria-label="Tahrirlashni bekor qilish" onClick={() => stopEdit()}><Icon name="x" size="s" /></button>
        </div>
      )}
      {!editing && online && limit != null && <div className="vhint"><Icon name="chat" size="xs" /><span className="gr">Toʻlov tasdiqlanguncha yana <b className="tn">{limit}</b> ta xabar yuborishingiz mumkin.</span></div>}
      {!editing && online && limit == null && tip && (
        <div className="vhint tip"><Icon name="pen" size="xs" /><span className="gr">Yuborgan xabaringizni <b>1 daqiqa</b> ichida tahrirlash yoki oʻchirish mumkin — xabar ustiga bosing.</span>
          <button type="button" className="tipx" aria-label="Yopish" onClick={hideTip}><Icon name="x" size="xs" /></button></div>
      )}
      {!editing && online && limit == null && !tip && !text && <div className="vhint"><Icon name="mic" size="xs" /> Gapirish qulayroqmi? Mikrofonni bosing.</div>}
      <form className={`comp${hasText ? ' typing' : ''}${editing ? ' editing' : ''}`} onSubmit={e => { e.preventDefault(); submit() }}>
        {!editing && <IconButton icon="clip" label="Fayl biriktirish" onClick={() => setAttach(true)} />}
        <label className="in">
          <textarea ref={field} rows={1} value={text} placeholder={editing ? 'Yangi matn…' : 'Xabar yozing…'} aria-label={editing ? 'Tahrirlanayotgan xabar' : 'Xabar'} maxLength={4000} enterKeyHint={coarse ? 'enter' : 'send'}
            onChange={e => { setText(e.target.value); grow(e.target) }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !coarse && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }} />
        </label>
        {!hasText && !editing && <button type="button" className="mic" aria-label="Ovozli xabar" onClick={start}><Icon name="mic" /></button>}
        <button type="submit" className="snd" aria-label={editing ? 'Saqlash' : 'Yuborish'} disabled={!hasText || saving}><Icon name={editing ? 'check' : 'send'} /></button>
      </form>
      {picker}
      {dialogs}
    </>
  )
}

/* ---------- page ---------- */
const NO_PENDING: Pending[] = []
export function Chat() {
  const { id = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const { list, error, reload } = useConsultations()
  const msgs = useData(s => s.messages[id])
  const msgErr = useData(s => s.messagesError[id])
  const outbox = useData(s => s.outbox[id] ?? NO_PENDING)
  const loadMessages = useData(s => s.loadMessages)
  const retry = useData(s => s.retry)
  const [info, setInfo] = useState(false)
  const peerRead = useData(s => s.peerRead[id] ?? 0)
  const scroller = useRef<HTMLDivElement>(null)
  const c = list?.find(x => x.id === id) ?? null
  /* manual payment mode: before the receipt is approved the patient may already write a few messages (the chief reads them) */
  const mode = usePayMode()
  const pay = usePayState(c, mode)
  const preApproval = c?.status === 'pending_payment' && mode === 'manual'
  const open = !!c && (['paid', 'in_progress', 'completed'].includes(c.status) || preApproval)
  useEffect(() => { if (open) loadMessages(id) }, [id, open, loadMessages])
  /* each message sent before approval counts: read the number left again when the patient's own messages change */
  const mineCount = msgs?.filter(m => m.sender_type === 'patient').length ?? 0
  useEffect(() => { if (preApproval) void usePay.getState().loadState(id) }, [preApproval, id, mineCount])
  const last = msgs?.length ? msgs[msgs.length - 1].seq : 0
  useEffect(() => {
    if (c && last > c.patient_read_seq && document.visibilityState === 'visible') api.consultations.markRead(id, last).then(() => useData.getState().loadConsultations(), () => undefined)
  }, [id, last, c])
  /* Changes whenever the bottom of the thread changes: a message sent, delivered, edited or deleted. */
  const lastMsg = msgs?.length ? msgs[msgs.length - 1] : null
  const endKey = `${msgs?.length ?? 0}:${outbox.length}:${lastMsg?.seq ?? 0}:${lastMsg?.edited_at ?? ''}:${lastMsg?.deleted_at ?? ''}`
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight }, [endKey, dc])
  useStickToBottom(scroller, dc !== 'ph', endKey)

  const visit = visitOf(list, c)
  const nodes = useMemo(() => journey(c, visit, c?.unread_count ?? 0, { mode, state: pay }), [c, visit, mode, pay])
  if (error && !list) return <Shell back="/" title="Suhbat"><ErrorBlock text={error} onRetry={reload} /></Shell>
  if (!c) return <Shell back="/" title="Suhbat" noTab>{list ? <Empty icon="chat" title="Suhbat topilmadi" text="Bu konsultatsiya sizning roʻyxatingizda yoʻq." action={<Button onClick={() => nav('/consultations')}>Konsultatsiyalarim</Button>} /> : <div className="padx"><Skeleton /></div>}</Shell>

  const stage = stageOf(c, visit)
  const d = c.doctor ?? c.doctors[0] ?? null
  const spec = c.doctors.find(x => !x.is_chief)
  const sub = stage === 'ref' && spec ? `${specialtyOf(spec.specialty).label} · Dr Nazirjonov ham suhbatda` : d ? `${d.is_chief ? 'Bosh shifokor · ' : ''}${specLabel(d.specialty)}` : 'Bosh shifokor navbati'
  const name = d?.full_name ?? 'Bosh shifokor'
  const blocked = c.status === 'pending_payment' && !mode ? <div className="padx"><Skeleton rows={3} /></div>
    : c.status === 'pending_payment' && !preApproval ? <Empty icon="lock" title="Suhbat toʻlovdan keyin ochiladi" text="Toʻlov tasdiqlangach, bosh shifokorga yozishingiz mumkin." action={<Button onClick={() => nav(payPath(c.id))}>{som(c.price_tiyin)} toʻlash</Button>} />
    : c.status === 'expired' ? <Empty icon="clock" title="Buyurtma muddati oʻtdi" text="24 soat ichida toʻlanmadi, suhbat ochilmadi." action={<Button onClick={() => nav('/new')}>Yangi konsultatsiya</Button>} />
    : c.status === 'cancelled' ? <Empty icon="x" title="Konsultatsiya bekor qilindi" text={c.cancel_reason === 'refund' ? 'Toʻlangan summa qaytariladi.' : 'Toʻlanmagan buyurtma yopildi.'} />
    : null

  /* The patient may change their own messages while the chat is open (paid or in progress, or before approval in manual mode). */
  const chatOpen = c.status === 'paid' || c.status === 'in_progress' || preApproval
  /* before approval: what the receipt says, and how many messages are left (the ones being sent count already) */
  const receipt = preApproval ? pay?.payment ?? null : null
  const sending = outbox.filter(p => p.state === 'sending').length
  const limit = preApproval && pay && pay.messages_left != null ? Math.max(0, pay.messages_left - sending) : null
  const payNote = preApproval && (
    receipt?.status === 'pending' ? <Note tone="info" icon="clock">Chek tekshirilmoqda. Tasdiqlangach shifokor javob beradi.</Note>
      : <div className="note warn"><Icon name={receipt?.status === 'rejected' ? 'alert' : 'card'} size="s" /><span className="gr">{receipt?.status === 'rejected' ? 'Chek tasdiqlanmadi: yangi chek yuboring.' : 'Suhbat toʻlov tasdiqlangach toʻliq ochiladi.'}</span><Button kind="sec" size="xs" onClick={() => nav(payPath(c.id))}>{receipt?.status === 'rejected' ? 'Chek yuborish' : 'Toʻlash'}</Button></div>
  )
  let thread = null
  if (!blocked) {
    if (msgErr && !msgs) thread = <ErrorBlock text={msgErr} onRetry={() => loadMessages(id)} />
    else if (!msgs) thread = <div className="padx"><Skeleton rows={3} /></div>
    else {
      const items: ReactNode[] = []
      let day = ''
      const who = (m: Message) => {
        if (m.sender_type === 'patient') return null
        const doc = c.doctors.find(d => d.id === m.sender_id)
        return doc && !doc.is_chief ? `${m.sender_name} · ${specLabel(doc.specialty)}` : m.sender_name
      }
      const record = <RecordCard recordId={c.record_id} onOpen={rid => nav(`/records/${rid}`)} />
      msgs.forEach(m => {
        const dl = dayLabel(m.created_at)
        if (dl !== day) { day = dl; items.push(<span key={'d' + m.seq} className="dayc">{dl}</span>) }
        const mine = m.sender_type === 'patient'
        items.push(<Bubble key={m.seq} m={m} out={mine} read={m.seq <= Math.max(c.peer_read_seq, peerRead)} who={who(m)} record={record}
          amend={mine && chatOpen} cid={c.id} />)
      })
      outbox.forEach(p => items.push(<Bubble key={p.client_msg_id} pending={p} out onRetry={() => retry(id, p.client_msg_id)} />))
      thread = (
        <div className="thread" aria-live="polite">
          {stage === 'queue' && <Note tone="info" icon="clock" className="" >Bosh shifokor hali qabul qilmadi. Tahlil va rasmlarni hozir yuborishingiz mumkin.</Note>}
          {payNote}
          {items}
        </div>
      )
    }
  }
  const foot = blocked ? null : c.status === 'completed'
    ? <div className="rofoot"><Icon name="check" size="s" /><span>Konsultatsiya yakunlandi, suhbat faqat oʻqish uchun. Keyingi savollar — klinikadagi qayta koʻrikda.</span></div>
    : preApproval && !pay ? null
    : limit === 0 ? <div className="rofoot"><Icon name="lock" size="s" /><span className="gr">Toʻlov tasdiqlangach yozishingiz mumkin.</span>{receipt?.status !== 'pending' && <Button kind="sec" size="xs" onClick={() => nav(payPath(c.id))}>Toʻlash</Button>}</div>
    : <Composer cid={c.id} amend limit={limit} />
  const stepText = ({ pay: receipt?.status === 'pending' ? '2/5 · Chek tekshirilmoqda' : '2/5 · Toʻlov kutilmoqda', queue: '3/5 · Navbatda', chat: '3/5 · Shifokor bilan suhbat', ref: `4/5 · ${spec ? cap(spec.specialty) : 'Mutaxassis'} bilan suhbat`, done: '5/5 · Xulosa tayyor', clinic: '5/5 · Xulosa tayyor' } as Record<string, string>)[stage] ?? ''
  const infoDialog = info && (
    <Overlay title="Konsultatsiya" onClose={() => setInfo(false)}>
      <div className="rw g12"><Avatar ini={d ? initials(d.full_name) : 'DN'} src={d?.image} size="lg" /><div><b className="h3">{name}</b><div className="sm mu">{d && specLabel(d.specialty)}</div></div></div>
      <dl className="kv"><div><dt>Raqam</dt><dd className="num">{c.reg_number ?? '—'}</dd></div><div><dt>Holat</dt><dd><Chip k={chipOf(c)} /></dd></div><div><dt>Toʻlov</dt><dd className="tn">{som(c.price_tiyin)}</dd></div><div><dt>Fayllar</dt><dd>{(msgs ?? []).filter(m => m.kind === 'file').length} ta</dd></div></dl>
      <Button kind="sec" block onClick={() => nav(`/consultations/${c.id}`)}>Tafsilotlar</Button>
    </Overlay>
  )

  if (dc === 'ph') {
    const strip = !blocked && (
      <button type="button" className="sstrip" onClick={() => nav(`/consultations/${c.id}`)} aria-label="Konsultatsiya yoʻli">
        <span className="ml">{nodes.slice(0, 5).map((n, i) => <i key={i} className={n.c === 'd' ? '' : n.c === 'n' ? 'n' : 'o'} />)}</span>
        <span className="sm"><b>{stepText}</b></span><Icon name="chevd" size="s" />
      </button>
    )
    return (
      <Shell noTab back="/" end={!blocked} endKey={endKey}
        title={<span className="rw g10"><Avatar ini={d ? initials(d.full_name) : 'DN'} src={d?.image} size="sm" /><span>{name}<small>{sub}</small></span></span>}
        right={<IconButton icon="info" label="Konsultatsiya maʼlumoti" onClick={() => setInfo(true)} />} foot={foot}>
        {strip}
        {blocked ?? thread}
        {infoDialog}
      </Shell>
    )
  }
  return (
    <Shell fix>
      <div className="chB">
        {blocked ? <div className="gr">{blocked}</div> : (
          <div className="chcol">
            <div className="chh rw g12"><Avatar ini={d ? initials(d.full_name) : 'DN'} src={d?.image} /><div className="gr"><b className="h3">{name}</b><div className="sm mu">{sub}</div></div><Chip k={chipOf(c)} /></div>
            <div className="gr" ref={scroller} style={{ overflow: 'auto' }}>{thread}</div>
            {foot}
          </div>
        )}
        <aside className="chside st g16"><span className="lbl">Yoʻl</span><JourneyV nodes={nodes} /></aside>
      </div>
      {infoDialog}
    </Shell>
  )
}
