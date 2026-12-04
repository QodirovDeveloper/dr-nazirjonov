/* Files inside a chat bubble, like messaging apps: a photo shows as a picture, a PDF as a card that says what it is doing
   (yuklanmoqda 40% · tayyor · qayta urinish). A tap opens it inside the app (FileViewer), never in a new tab:
   blob: links opened in a new tab fail on phones, in Telegram's browser and in the app.
   In Telegram a Mini App can neither save a blob: file nor show a PDF in an <iframe> on a phone, so there pdf.js draws
   the PDF inside the viewer (ui/PdfPages.tsx, its own chunk; the phone app goes without it). */
import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { FileMeta } from '../api/types'
import { bytes } from '../lib/format'
import { isImage, isPdf, loadFile, saveFile, useFile } from '../lib/files'
import { openWithApp } from '../lib/openWith'
import { IS_APP } from '../lib/platform'
import { TG } from '../lib/telegram'
import { toast } from '../stores/app'
import { Icon } from '../ui/Icon'

/* Written out, not IS_APP: with the condition in this file the bundler drops pdf.js and its worker from the app build
   (behind the imported IS_APP the code goes, but the files were still written into the APK). */
const PdfPages = import.meta.env.VITE_TARGET === 'app' ? null : lazy(() => import('../ui/PdfPages'))
const ZOOMS = [1, 1.5, 2, 3]

/** An object URL for a file the user picked (preview while it uploads); revoked when it is no longer shown. */
export function useObjectUrl(f: Blob | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!f) { setUrl(undefined); return }
    const u = URL.createObjectURL(f)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [f])
  return url
}

/** Progress circle: pct 0–100, or null for "working, size unknown". */
/* "pring", not "ring": Tailwind has its own .ring utility (a 1px box-shadow), which drew a square around the circle. */
export function Ring({ pct, size = 40 }: { pct: number | null; size?: number }) {
  const r = 15.5, len = 2 * Math.PI * r
  return (
    <span className={`pring${pct == null ? ' spin' : ''}`} style={{ width: size, height: size }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r={r} className="rt" />
        <circle cx="18" cy="18" r={r} className="rv" strokeDasharray={len} strokeDashoffset={pct == null ? len * 0.7 : len * (1 - Math.max(4, pct) / 100)} />
      </svg>
      {pct != null && size >= 40 && <b>{pct}</b>}
    </span>
  )
}

/* The picture's shape, once known, so a bubble does not jump when it is shown again. */
const ratios = new Map<string, number>()
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
/** A long press opens the message menu; the click that follows it must not open the file too. */
function usePress() {
  const at = useRef(0)
  return { down: (e: PointerEvent) => { if (e.button === 0) at.current = Date.now() }, long: () => Date.now() - at.current > 450 }
}

/** The file part of a bubble. local: the picked file while it is still being sent; progress: its upload, 0–100. */
export function FileBody({ file, local, sending, progress }: { file?: FileMeta | null; local?: File; sending?: boolean; progress?: number | null }) {
  const mime = file?.mime || local?.type || ''
  const name = file?.name ?? local?.name ?? 'fayl'
  const size = file?.size ?? local?.size ?? 0
  const image = isImage(mime)
  const saved = file?.id ? file : null
  /* photos load by themselves (like messaging apps); a PDF waits for a tap */
  const st = useFile(saved, image)
  const localUrl = useObjectUrl(local)
  const url = localUrl ?? (st.s === 'ready' ? st.url : undefined)
  const [view, setView] = useState<string | null>(null)
  const [ratio, setRatio] = useState(() => (saved && ratios.get(saved.id)) || 4 / 3)
  const press = usePress()
  const show = (u: string) => {
    /* In the Android app a PDF or document goes to another app ("Open with": PDF viewer, Drive, WPS…) */
    if (!image && IS_APP) { void openWithApp(u, name, mime, saved?.id); return }
    /* Telegram: the viewer draws a PDF itself; any other file could only be saved, which a Mini App cannot do */
    if (!image && TG) { if (isPdf(mime)) setView(u); else toast('Bu turdagi fayl Telegramda ochilmaydi: uni saytda oching.', 'info'); return }
    /* phones have no PDF viewer inside a page: they save it and open it with the phone's own viewer */
    if (!image && (coarse() || !isPdf(mime))) saveFile(u, name)
    else setView(u)
  }
  const tap = () => {
    if (press.long()) return
    if (url) { show(url); return }
    if (!saved || sending) return
    if (st.s === 'error' && st.gone) return
    void loadFile(saved, { urgent: true }).then(u => { if (u) show(u) })
  }
  const viewer = view && <FileViewer url={view} name={name} mime={mime} onClose={() => setView(null)} />

  if (image) {
    return (
      <>
        <button type="button" className={`fimg${url ? '' : ' wait'}`} style={{ aspectRatio: String(ratio) }} onPointerDown={press.down} onClick={tap}
          aria-label={`Rasm: ${name}${st.s === 'error' ? ', yuklanmadi' : ''}`}>
          {url && <img src={url} alt="" draggable={false} decoding="async" onLoad={e => {
            const im = e.currentTarget
            if (!im.naturalWidth || !im.naturalHeight) return
            const r = Math.min(1.9, Math.max(0.6, im.naturalWidth / im.naturalHeight))
            if (saved) ratios.set(saved.id, r)
            setRatio(r)
          }} />}
          {sending
            ? <span className="fov"><Ring pct={progress ?? null} /></span>
            : st.s === 'loading' ? <span className="fov"><Ring pct={st.pct} /></span>
            : st.s === 'error' ? <span className="fov err">{st.gone ? <><Icon name="alert" /><small>Fayl topilmadi</small></> : <><Icon name="refresh" /><small>Qayta urinish</small></>}</span>
            : !url ? <span className="fov"><Icon name="img" /></span> : null}
        </button>
        {viewer}
      </>
    )
  }

  const tag = isPdf(mime) ? 'PDF' : /audio/.test(mime) ? 'AUDIO' : (name.split('.').pop() ?? 'FAYL').slice(0, 4).toUpperCase()
  const badge = sending ? <Ring pct={progress ?? null} />
    : st.s === 'loading' ? <Ring pct={st.pct} />
    : st.s === 'error' ? <Icon name={st.gone ? 'alert' : 'refresh'} />
    : url ? tag : <Icon name="down" />
  const sub = sending ? `Yuborilmoqda${progress != null && progress < 100 ? ` · ${progress}%` : '…'}`
    : st.s === 'loading' ? `Yuklanmoqda${st.pct != null ? ` · ${st.pct}%` : '…'} · ${bytes(size)}`
    : st.s === 'error' ? (st.gone ? 'Fayl topilmadi' : 'Yuklanmadi · qayta urinish uchun bosing')
    : `${bytes(size)} · ${tag}`
  return (
    <>
      <button type="button" className={`fmsg${st.s === 'error' ? ' bad' : ''}`} onPointerDown={press.down} onClick={tap} aria-label={`${name}, ${sub}`}>
        <span className="fic">{badge}</span>
        <span className="gr"><b>{name}</b><small>{sub}</small></span>
      </button>
      {viewer}
    </>
  )
}

/** Full-screen view of a photo or a PDF, with "save" and "close". Escape, the ✕ and a tap beside the picture close it.
 *  In Telegram a PDF is drawn by pdf.js with − / + to zoom, and there is no "save" (a Mini App cannot save a blob: file). */
export function FileViewer({ url, name, mime, onClose }: { url: string; name: string; mime: string; onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null)
  const drawn = !!TG && !!PdfPages && isPdf(mime)
  const [zoom, setZoom] = useState(0)
  const [pages, setPages] = useState(0)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    closeBtn.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('keydown', key, true); prev?.focus?.() }
  }, [onClose])
  const away = (e: React.MouseEvent) => { if (e.target === e.currentTarget) onClose() }
  const host = document.querySelector('.viewport') ?? document.body
  return createPortal(
    <div className="viewer" role="dialog" aria-modal="true" aria-label={name} onClick={away}>
      <div className="vbar">
        <span className="vname">{name}{drawn && pages > 0 && <small> · {pages} bet</small>}</span>
        {drawn && <>
          <button type="button" className="vbtn" onClick={() => setZoom(z => Math.max(0, z - 1))} disabled={zoom === 0} aria-label="Kichiklashtirish" title="Kichiklashtirish"><span className="vminus" aria-hidden="true" /></button>
          <button type="button" className="vbtn" onClick={() => setZoom(z => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="Kattalashtirish" title="Kattalashtirish"><Icon name="plus" /></button>
        </>}
        {/* In the app a blob download does nothing: "Boshqa ilovada ochish" hands the file to the gallery, an editor… */}
        {!TG && <button type="button" className="vbtn" onClick={() => (IS_APP ? void openWithApp(url, name, mime) : saveFile(url, name))}
          aria-label={IS_APP ? 'Boshqa ilovada ochish' : 'Yuklab olish'} title={IS_APP ? 'Boshqa ilovada ochish' : 'Yuklab olish'}><Icon name={IS_APP ? 'out' : 'down'} /></button>}
        <button type="button" className="vbtn" ref={closeBtn} onClick={onClose} aria-label="Yopish" title="Yopish"><Icon name="x" /></button>
      </div>
      <div className={`vbody${drawn ? ' pdf' : ''}`} onClick={away}>
        {isImage(mime) ? <img src={url} alt={name} />
          : drawn && PdfPages ? <Suspense fallback={<span className="vpdf-st"><Ring pct={null} /></span>}><PdfPages url={url} zoom={ZOOMS[zoom]} onPages={setPages} /></Suspense>
          : <iframe src={url} title={name} />}
      </div>
    </div>,
    host,
  )
}
