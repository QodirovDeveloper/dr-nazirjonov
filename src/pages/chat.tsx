import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { m as motion } from 'motion/react'
import { specLabel, specialtyOf } from '../lib/specialty'
import { useNavigate, useParams } from 'react-router'
import { api, errorText } from '../api'
import { AMEND_WINDOW_MS, type MedicalRecord, type Message } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { bytes, date, dayLabel, duration, initials, shortDate, som, time } from '../lib/format'
import { POP_SPRING } from '../lib/motion'
import { cap, chipOf, journey, stageOf } from '../lib/status'
import { isOnline, toast, useData, visitOf, type Pending } from '../stores/app'
import { Icon } from '../ui/Icon'
import { Avatar, Button, Chip, Empty, ErrorBlock, IconButton, JourneyV, LiveWave, Note, Skeleton, TextArea, Wave } from '../ui/kit'
import { Overlay } from '../ui/Overlay'
import { useConsultations } from './common'

/* Bubble, Composer, Voice and RecordCard are shared by the patient chat and the doctor panel. */

/* ---------- voice playback ---------- */
export function Voice({ url, seconds, out, seed }: { url?: string; seconds: number; out: boolean; seed: number }) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const bars = 26
  /* Browser recordings (WebM) often report duration = Infinity: the known length drives the progress instead. */
  const total = (a: HTMLAudioElement) => (Number.isFinite(a.duration) && a.duration > 0 ? a.duration : seconds || 1)
  const toggle = () => {
    if (!url) { toast('Namuna xabar: ovoz fayli yoʻq', 'info'); return }
    if (!audio.current || audio.current.dataset.src !== url) {
      audio.current?.pause()
      const a = new Audio(); a.preload = 'auto'; a.src = url; a.dataset.src = url; audio.current = a
      a.ontimeupdate = () => setPos(Math.min(1, a.currentTime / total(a)))
      a.onended = () => { setPlaying(false); setPos(0) }
      a.onerror = () => { setPlaying(false); toast('Ovozni ijro etib boʻlmadi', 'bad') }
    }
    const a = audio.current
    if (playing) { a.pause(); setPlaying(false); return }
    if (a.ended) a.currentTime = 0
    a.play().then(() => setPlaying(true), () => { setPlaying(false); toast('Ovozni ijro etib boʻlmadi', 'bad') })
  }
  useEffect(() => () => audio.current?.pause(), [])
  const played = playing || pos > 0 ? Math.round(pos * bars) : out ? bars : 10
  return (
    <div className="voice">
      <button type="button" className="pl" onClick={toggle} aria-label={playing ? 'Toʻxtatish' : 'Tinglash'}><Icon name={playing ? 'stop' : 'play'} /></button>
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

/* ---------- edit / delete window (the patient, 1 minute) ---------- */
/** Whole seconds left in the 1-minute window; ticks once a second and stops at 0. */
export function useSecondsLeft(createdAt: string | undefined, enabled: boolean) {
  const left = () => (createdAt ? Math.max(0, Math.ceil((AMEND_WINDOW_MS - (Date.now() - Date.parse(createdAt))) / 1000)) : 0)
  const [s, setS] = useState(left)
  useEffect(() => {
    if (!enabled) return
    setS(left())
    const t = setInterval(() => { const v = left(); setS(v); if (v <= 0) clearInterval(t) }, 1000)
    return () => clearInterval(t)
  }, [createdAt, enabled]) // eslint-disable-line react-hooks/exhaustive-deps
  return enabled ? s : 0
}

/* ---------- one bubble ---------- */
/** out: my own message (right side); read: the other side has read it (double tick); who: sender label above someone else's message.
 *  onAmend: given only for the patient's own messages; while the 1-minute window is open a tap or a long press opens the edit sheet. */
export function Bubble({ m, pending, out, read, who, record, onRetry, onAmend }: {
  m?: Message; pending?: Pending; out: boolean; read?: boolean; who?: string | null; record?: ReactNode; onRetry?: () => void; onAmend?: (m: Message) => void
}) {
  const kind = pending ? pending.kind : m!.kind
  const left = useSecondsLeft(m?.created_at, !!m && !!onAmend && !m.deleted_at && kind !== 'record')
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  if (kind === 'record') return <>{record}</>
  if (m?.deleted_at) {
    return (
      <div className={`bub ${out ? 'out' : 'in'} gone`}>
        <span className="gone-t"><Icon name="x" size="xs" />Bu xabar oʻchirildi</span>
        <span className="tm">{time(m.created_at)}</span>
      </div>
    )
  }
  const amend = left > 0 && m && onAmend ? () => onAmend(m) : undefined
  const hold = amend ? {
    onPointerDown: () => { clearTimeout(press.current); press.current = setTimeout(amend, 450) },
    onPointerUp: () => clearTimeout(press.current),
    onPointerLeave: () => clearTimeout(press.current),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  } : {}
  const file = pending ? pending.file : m!.file
  const body = pending ? pending.body : m!.body
  const fail = pending?.state === 'failed'
  let inner
  if (kind === 'text') inner = <p>{body}</p>
  else if (kind === 'voice') inner = <Voice url={file?.url ?? (pending?.local ? URL.createObjectURL(pending.local) : undefined)} seconds={file?.duration_s ?? 0} out={out} seed={(m?.seq ?? 7) % 9} />
  else {
    const name = file?.name ?? pending?.local?.name ?? 'fayl'
    const tag = /pdf/.test(file?.mime ?? pending?.local?.type ?? '') ? 'PDF' : /audio/.test(file?.mime ?? pending?.local?.type ?? '') ? 'AUDIO' : 'JPG'
    inner = (
      <a className="fmsg" href={file?.url} target="_blank" rel="noopener" onClick={e => { if (!file?.url) { e.preventDefault(); toast('Namuna fayl: ochib boʻlmaydi', 'info') } }} style={{ color: 'inherit', textDecoration: 'none' }}>
        <span className="fic">{tag}</span><span className="gr"><b>{name}</b><small>{bytes(file?.size ?? pending?.local?.size ?? 0)}</small></span>
      </a>
    )
  }
  const at = pending ? pending.created_at : m!.created_at
  /* Only new messages pop in: my own while sending, and the other side's that arrived in the last 15 seconds.
     Opening a chat shows its history still. */
  const fresh = (!!pending && !fail) || (!out && Date.now() - Date.parse(at) < 15_000)
  const tick = pending ? (fail ? (pending.reason === 'offline' ? 'Internet yoʻq · yuborilmadi' : 'yuborilmadi') : <><Icon name="clock" size="xs" />yuborilmoqda</>)
    : out ? (read
      ? <span className="tk rd" title="Oʻqildi" aria-label="Oʻqildi"><Icon name="checks" /></span>
      : <span className="tk" title="Yetkazildi, hali oʻqilmagan" aria-label="Yetkazildi"><Icon name="check" /></span>) : null
  return (
    <>
      <motion.div className={`bub ${out ? 'out' : 'in'}${fail ? ' fail' : ''}${amend ? ' can' : ''}`} style={{ originX: out ? 1 : 0, originY: 1 }}
        initial={fresh ? { opacity: 0, y: 14, scale: 0.96 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={POP_SPRING}
        onClick={amend && kind === 'text' ? amend : undefined} {...hold}
        role={amend && kind === 'text' ? 'button' : undefined} tabIndex={amend && kind === 'text' ? 0 : undefined}
        onKeyDown={amend && kind === 'text' ? (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); amend() } }) : undefined}>
        {who && !out && <span className="who">{who}</span>}
        {inner}
        <span className="tm">{m?.edited_at && <span className="edt">Oʻzgartirildi ·</span>}{time(at)} {tick}</span>
        {fail && <button type="button" className="lnk xs" style={{ color: 'inherit', textDecoration: 'underline' }} onClick={onRetry}>Qayta yuborish</button>}
      </motion.div>
      {amend && (
        <button type="button" className="amend-hint" onClick={amend}>
          <Icon name="pen" size="xs" />{kind === 'text' ? 'Xabarni tahrirlash uchun bosing' : 'Oʻchirish uchun bosing'} · <span className="tn">{left} s</span>
        </button>
      )}
    </>
  )
}

/* ---------- the patient's edit / delete sheet (1 minute after sending) ---------- */
export function MessageSheet({ cid, m, onClose }: { cid: string; m: Message; onClose: () => void }) {
  const editMessage = useData(s => s.editMessage)
  const deleteMessage = useData(s => s.deleteMessage)
  const left = useSecondsLeft(m.created_at, true)
  const [mode, setMode] = useState<'menu' | 'edit' | 'delete'>('menu')
  const [text, setText] = useState(m.body ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const over = left <= 0
  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true); setErr(null)
    try { await fn(); toast(done); onClose() } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }
  const save = () => { const t = text.trim(); if (!t || t === m.body) { onClose(); return } void run(() => editMessage(cid, m.id, t), 'Xabar oʻzgartirildi') }
  const preview = m.kind === 'text' ? m.body : m.kind === 'voice' ? 'Ovozli xabar' : (m.file?.name ?? 'Fayl')
  const foot = over ? <Button kind="sec" onClick={onClose}>Yopish</Button>
    : mode === 'edit' ? <><Button kind="sec" disabled={busy} onClick={() => { setMode('menu'); setErr(null) }}>Bekor qilish</Button><Button loading={busy} disabled={!text.trim()} onClick={save}>Saqlash</Button></>
    : mode === 'delete' ? <><Button kind="sec" disabled={busy} onClick={() => { setMode('menu'); setErr(null) }}>Bekor qilish</Button><Button kind="dg" loading={busy} onClick={() => run(() => deleteMessage(cid, m.id), 'Xabar oʻchirildi')}>Oʻchirish</Button></>
    : undefined
  return (
    <Overlay title={mode === 'edit' ? 'Xabarni tahrirlash' : mode === 'delete' ? 'Xabar oʻchirilsinmi?' : 'Xabar'} onClose={onClose} foot={foot} width={420}>
      {over
        ? <Note tone="warn" icon="lock">1 daqiqa oʻtdi: endi bu xabar tibbiy hujjatning bir qismi va uni oʻzgartirib boʻlmaydi.</Note>
        : <p className="xs mu rw g6"><Icon name="clock" size="xs" /><span>Yana <b className="tn">{left}</b> soniya ichida oʻzgartirish mumkin.</span></p>}
      {mode === 'edit' && !over
        ? <TextArea label="Matn" value={text} onChange={setText} maxLength={4000} rows={4} />
        : <div className={`msgprev${m.kind !== 'text' ? ' file' : ''}`}>{m.kind !== 'text' && <Icon name={m.kind === 'voice' ? 'mic' : 'file'} size="s" />}<span>{preview}</span></div>}
      {mode === 'delete' && !over && <p className="sm mu">Suhbatda uning oʻrnida «Bu xabar oʻchirildi» yozuvi qoladi.</p>}
      {mode === 'menu' && !over && (
        <div className="st">
          {m.kind === 'text' && <button type="button" className="li" onClick={() => setMode('edit')}><span className="lic"><Icon name="pen" /></span><span className="gr st g4"><b>Tahrirlash</b><span className="sm mu">Matnni tuzating, yonida «Oʻzgartirildi» chiqadi</span></span></button>}
          <button type="button" className="li dgr" onClick={() => setMode('delete')}><span className="lic"><Icon name="trash" /></span><span className="gr st g4"><b>Oʻchirish</b><span className="sm mu">Shifokor ham «Bu xabar oʻchirildi» deb koʻradi</span></span></button>
        </div>
      )}
      {err && <Note tone="bad" icon="alert">{err}</Note>}
    </Overlay>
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
const VOICE_TYPES = ['audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm;codecs=opus']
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
/** amend: the patient's composer — shows once that sent messages can be changed for 1 minute. */
export function Composer({ cid, amend = false }: { cid: string; amend?: boolean }) {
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
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const fileInput = useRef<HTMLInputElement>(null)
  const secRef = useRef(0)
  const sendText = () => { const t = text.trim(); if (!t) return; setText(''); send(cid, { kind: 'text', body: t }) }
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const type = VOICE_TYPES.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t))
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
    } catch { toast('Mikrofonga ruxsat berilmadi', 'bad') }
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
    const ext = clip.blob.type.includes('ogg') ? 'ogg' : clip.blob.type.includes('mp4') ? 'm4a' : 'webm'
    const file = new File([clip.blob], `ovoz.${ext}`, { type: clip.blob.type.split(';')[0] })
    send(cid, { kind: 'voice', local: file, file: { id: '', name: file.name, mime: file.type, size: file.size, duration_s: clip.secs } })
    setClip(null); setMode('idle')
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
            {picked.type.startsWith('image') ? <img src={URL.createObjectURL(picked)} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 10 }} /> : <span className="fpimg"><Icon name={picked.type.includes('pdf') ? 'file' : 'mic'} size="xl" /></span>}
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
  const grow = (el: HTMLTextAreaElement | null) => { if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 132)}px` }
  const submit = () => { sendText(); requestAnimationFrame(() => grow(field.current)) }
  /* Enter sends on a keyboard; on touch screens Enter makes a new line and the send button sends. Shift+Enter: new line. */
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  const hasText = !!text.trim()
  return (
    <>
      {!online && <div className="offbar" role="status"><Icon name="wifi" size="xs" />Internet yoʻq — xabarlar yuborilmaydi. Ulanish tiklangach qayta yuboring.</div>}
      {online && tip && (
        <div className="vhint tip"><Icon name="pen" size="xs" /><span className="gr">Yuborgan xabaringizni <b>1 daqiqa</b> ichida tahrirlash yoki oʻchirish mumkin — xabar ustiga bosing.</span>
          <button type="button" className="tipx" aria-label="Yopish" onClick={hideTip}><Icon name="x" size="xs" /></button></div>
      )}
      {online && !tip && !text && <div className="vhint"><Icon name="mic" size="xs" /> Gapirish qulayroqmi? Mikrofonni bosing.</div>}
      <form className={`comp${hasText ? ' typing' : ''}`} onSubmit={e => { e.preventDefault(); submit() }}>
        <IconButton icon="clip" label="Fayl biriktirish" onClick={() => setAttach(true)} />
        <label className="in">
          <textarea ref={field} rows={1} value={text} placeholder="Xabar yozing…" aria-label="Xabar" maxLength={4000} enterKeyHint={coarse ? 'enter' : 'send'}
            onChange={e => { setText(e.target.value); grow(e.target) }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !coarse && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }} />
        </label>
        {!hasText && <button type="button" className="mic" aria-label="Ovozli xabar" onClick={start}><Icon name="mic" /></button>}
        <button type="submit" className="snd" aria-label="Yuborish" disabled={!hasText}><Icon name="send" /></button>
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
  const [sheet, setSheet] = useState<Message | null>(null)
  const peerRead = useData(s => s.peerRead[id] ?? 0)
  const scroller = useRef<HTMLDivElement>(null)
  const c = list?.find(x => x.id === id) ?? null
  const open = !!c && ['paid', 'in_progress', 'completed'].includes(c.status)
  useEffect(() => { if (open) loadMessages(id) }, [id, open, loadMessages])
  const last = msgs?.length ? msgs[msgs.length - 1].seq : 0
  useEffect(() => {
    if (c && last > c.patient_read_seq && document.visibilityState === 'visible') api.consultations.markRead(id, last).then(() => useData.getState().loadConsultations())
  }, [id, last, c])
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight }, [msgs?.length, outbox.length, dc])

  const visit = visitOf(list, c)
  const nodes = useMemo(() => journey(c, visit, c?.unread_count ?? 0), [c, visit])
  if (error && !list) return <Shell back="/" title="Suhbat"><ErrorBlock text={error} onRetry={reload} /></Shell>
  if (!c) return <Shell back="/" title="Suhbat" noTab>{list ? <Empty icon="chat" title="Suhbat topilmadi" text="Bu konsultatsiya sizning roʻyxatingizda yoʻq." action={<Button onClick={() => nav('/consultations')}>Konsultatsiyalarim</Button>} /> : <div className="padx"><Skeleton /></div>}</Shell>

  const stage = stageOf(c, visit)
  const d = c.doctor ?? c.doctors[0] ?? null
  const spec = c.doctors.find(x => !x.is_chief)
  const sub = stage === 'ref' && spec ? `${specialtyOf(spec.specialty).label} · Dr Nazirjonov ham suhbatda` : d ? `${d.is_chief ? 'Bosh shifokor · ' : ''}${specLabel(d.specialty)}` : 'Bosh shifokor navbati'
  const name = d?.full_name ?? 'Bosh shifokor'
  const blocked = c.status === 'pending_payment' ? <Empty icon="lock" title="Suhbat toʻlovdan keyin ochiladi" text="Toʻlov tasdiqlangach, bosh shifokorga yozishingiz mumkin." action={<Button onClick={() => nav(`/new?step=2&order=${c.id}`)}>{som(c.price_tiyin)} toʻlash</Button>} />
    : c.status === 'expired' ? <Empty icon="clock" title="Buyurtma muddati oʻtdi" text="24 soat ichida toʻlanmadi, suhbat ochilmadi." action={<Button onClick={() => nav('/new')}>Yangi konsultatsiya</Button>} />
    : c.status === 'cancelled' ? <Empty icon="x" title="Konsultatsiya bekor qilindi" text={c.cancel_reason === 'refund' ? 'Toʻlangan summa qaytariladi.' : 'Toʻlanmagan buyurtma yopildi.'} />
    : null

  /* The patient may change their own messages while the chat is open (paid or in progress). */
  const chatOpen = c.status === 'paid' || c.status === 'in_progress'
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
          onAmend={mine && chatOpen ? setSheet : undefined} />)
      })
      outbox.forEach(p => items.push(<Bubble key={p.client_msg_id} pending={p} out onRetry={() => retry(id, p.client_msg_id)} />))
      thread = (
        <div className="thread" aria-live="polite">
          {stage === 'queue' && <Note tone="info" icon="clock" className="" >Bosh shifokor hali qabul qilmadi. Tahlil va rasmlarni hozir yuborishingiz mumkin.</Note>}
          {items}
        </div>
      )
    }
  }
  const foot = blocked ? null : c.status === 'completed'
    ? <div className="rofoot"><Icon name="check" size="s" /><span>Konsultatsiya yakunlandi, suhbat faqat oʻqish uchun. Keyingi savollar — klinikadagi qayta koʻrikda.</span></div>
    : <Composer cid={c.id} amend />
  const stepText = ({ queue: '3/5 · Navbatda', chat: '3/5 · Shifokor bilan suhbat', ref: `4/5 · ${spec ? cap(spec.specialty) : 'Mutaxassis'} bilan suhbat`, done: '5/5 · Xulosa tayyor', clinic: '5/5 · Xulosa tayyor' } as Record<string, string>)[stage] ?? ''
  const sheetDialog = sheet && <MessageSheet cid={c.id} m={sheet} onClose={() => setSheet(null)} />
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
      <Shell noTab back="/" end={!blocked} endKey={(msgs?.length ?? 0) + outbox.length}
        title={<span className="rw g10"><Avatar ini={d ? initials(d.full_name) : 'DN'} src={d?.image} size="sm" /><span>{name}<small>{sub}</small></span></span>}
        right={<IconButton icon="info" label="Konsultatsiya maʼlumoti" onClick={() => setInfo(true)} />} foot={foot}>
        {strip}
        {blocked ?? thread}
        {infoDialog}
        {sheetDialog}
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
      {sheetDialog}
    </Shell>
  )
}
