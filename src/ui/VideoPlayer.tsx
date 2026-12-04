/* The lesson player's face: the frame, the watermark, the controls, the quality and speed menus, and the messages.
   The <video> element and the stream live in lib/player.ts; this component only lends it a place on the page. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { closePlayer, isSideways, openPlayer, retryPlayer, seekBy, seekTo, setFull, setQuality, setRate, togglePlay, usePlayer } from '../lib/player'
import { Icon, type IconName } from './Icon'

/** 0:07, 12:45, 1:02:09 */
export function clock(s: number) {
  const t = Math.max(0, Math.floor(s || 0)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}
const rateText = (r: number) => `${String(r).replace('.', ',')}x`

/** Semi-transparent text over the video; it moves to a new random place every 20–40 seconds. */
function Watermark({ text }: { text: string }) {
  const spot = () => ({ x: 3 + Math.random() * 52, y: 5 + Math.random() * 78 })
  const [pos, setPos] = useState(spot)
  const [shown, setShown] = useState(true)
  useEffect(() => {
    let a: ReturnType<typeof setTimeout> | undefined, b: ReturnType<typeof setTimeout> | undefined
    const next = () => {
      a = setTimeout(() => { setShown(false); b = setTimeout(() => { setPos(spot()); setShown(true); next() }, 700) }, 20_000 + Math.random() * 20_000)
    }
    next()
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])
  if (!text) return null
  return <span className="vp-wm" style={{ left: `${pos.x}%`, top: `${pos.y}%`, opacity: shown ? undefined : 0 }} aria-hidden="true">{text}</span>
}

function Message({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: { label: string; run: () => void; icon?: IconName } }) {
  return (
    <div className="vp-msg" role="alert">
      <span className="vp-msg-ic"><Icon name={icon} /></span>
      <b>{title}</b>
      {text && <p>{text}</p>}
      {action && <button type="button" className="vp-btn" onClick={action.run}><Icon name={action.icon ?? 'refresh'} size="s" />{action.label}</button>}
    </div>
  )
}

export function VideoPlayer({ videoId, title, poster, next, compact, onLocked }: {
  videoId: string
  title: string
  poster?: string | null
  /** the lesson after this one: offered when this one ends */
  next?: { title: string; open: () => void } | null
  /** rounded frame inside a card (wide screens, the admin preview) */
  compact?: boolean
  /** 403 subscription_required (manual payment): opens the section's payment screen */
  onLocked?: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const place = useRef<HTMLDivElement>(null)
  const s = usePlayer()
  const mine = s.id === videoId
  const [ui, setUi] = useState(true)
  const [menu, setMenu] = useState<'q' | 'r' | null>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const dragging = useRef(false)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useLayoutEffect(() => {
    const b = box.current!, p = place.current!
    openPlayer(b, p, videoId)
    return () => closePlayer(p)
  }, [videoId])

  /* opened with the phone already sideways: full screen as soon as the lesson is ready */
  const ready = mine && s.phase === 'ready'
  useEffect(() => { if (ready && isSideways() && !usePlayer.getState().full) void setFull(true, true) }, [ready])

  /* the controls hide after 3 s of playing untouched */
  const wake = () => {
    setUi(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setUi(false), 3000)
  }
  useEffect(() => () => clearTimeout(hideTimer.current), [])
  const playing = mine && s.playing
  useEffect(() => { if (playing) wake() }, [playing]) // eslint-disable-line react-hooks/exhaustive-deps
  const showUi = ui || !s.playing || !!menu || s.phase !== 'ready' || drag !== null

  /* a menu closes on Escape (and Android back), on a tap elsewhere, and when the player stops being ready */
  const phase = mine ? s.phase : 'idle'
  useEffect(() => { if (phase !== 'ready') setMenu(null) }, [phase])
  useEffect(() => {
    if (!menu) return
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setMenu(null) } }
    document.addEventListener('keydown', esc, true)
    return () => document.removeEventListener('keydown', esc, true)
  }, [menu])

  const tap = (e: RPointerEvent) => {
    if (menu) { setMenu(null); return }
    if (e.pointerType === 'mouse') { togglePlay(); wake(); return }
    if (showUi && s.playing) { clearTimeout(hideTimer.current); setUi(false) } else wake()
  }
  const key = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay(); wake() }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-5); wake() }
    else if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(5); wake() }
    else if (e.key === 'f') { e.preventDefault(); void setFull(!s.full) }
  }

  const dur = mine ? s.duration : 0
  const time = drag ?? (mine ? s.time : 0)
  const pct = (x: number) => (dur > 0 ? `${Math.min(100, (x / dur) * 100)}%` : '0%')
  const quality = s.quality === -1 ? `Avto${s.autoName ? ` · ${s.autoName}` : ''}` : s.qualities.find(q => q.level === s.quality)?.name ?? 'Avto'

  let message = null
  if (mine && s.phase === 'busy') message = <Message icon="users" title="Boshqa qurilmada tomosha qilinmoqda" text="Bir hisobdan bir vaqtda 2 ta qurilmada koʻrish mumkin. Boshqasida toʻxtatib, qayta urinib koʻring." action={{ label: 'Qayta urinish', run: retryPlayer }} />
  else if (mine && s.phase === 'locked') message = <Message icon="lock" title="Obuna faol emas" text="Bu boʻlim darslari oylik obuna bilan ochiladi. Davom etish uchun boʻlimni 1 oyga oching." action={onLocked ? { label: 'Boʻlimni ochish', icon: 'card', run: () => { void setFull(false); onLocked() } } : undefined} />
  else if (mine && s.phase === 'offline') message = <Message icon="wifi" title="Internet yoʻq" text="Ulanish tiklanganda video oʻzi davom etadi." action={{ label: 'Qayta urinish', run: retryPlayer }} />
  else if (mine && s.phase === 'error') message = <Message icon="alert" title="Video ochilmadi" text={s.error ?? undefined} action={{ label: 'Qayta urinish', run: retryPlayer }} />

  return (
    <div ref={box} className={`vp${s.full && mine ? ' vp-full' : ''}${compact ? ' vp-card' : ''}${showUi ? '' : ' vp-hide'}`} tabIndex={0} onKeyDown={key}
      onPointerMove={e => { if (e.pointerType === 'mouse') wake() }} aria-label={`Video: ${title}`} role="region">
      <div ref={place} className="vp-slot" />
      {poster && (!mine || s.phase === 'loading') && <img className="vp-poster" src={poster} alt="" />}
      {mine && s.phase === 'ready' && <div className="vp-wmbox" style={{ '--ar': s.aspect } as CSSProperties}><Watermark text={s.watermark} /></div>}
      <div className="vp-tap" onPointerUp={tap} />
      {(!mine || s.phase === 'loading' || (s.phase === 'ready' && s.waiting)) && <span className="vp-spin" aria-label="Yuklanmoqda" />}

      {mine && s.phase === 'ready' && !s.ended && (
        <div className="vp-mid">
          <button type="button" className="vp-skip" aria-label="10 soniya orqaga" onClick={() => { seekBy(-10); wake() }}><Icon name="back10" size="l" /></button>
          <button type="button" className="vp-big" aria-label={s.playing ? 'Pauza' : 'Koʻrish'} onClick={() => { togglePlay(); wake() }}><Icon name={s.playing ? 'pause' : 'play'} size="l" /></button>
          <button type="button" className="vp-skip" aria-label="10 soniya oldinga" onClick={() => { seekBy(10); wake() }}><Icon name="fwd10" size="l" /></button>
        </div>
      )}
      {s.full && mine && (
        <div className="vp-top">
          <button type="button" className="vp-ib" aria-label="Toʻliq ekrandan chiqish" onClick={() => void setFull(false)}><Icon name="back" /></button>
          <b className="ell">{title}</b>
        </div>
      )}
      {mine && s.phase === 'ready' && (
        <div className="vp-bar">
          <button type="button" className="vp-ib" aria-label={s.playing ? 'Pauza' : 'Koʻrish'} onClick={() => { togglePlay(); wake() }}><Icon name={s.playing ? 'pause' : 'play'} size="s" /></button>
          <span className="vp-time">{clock(time)}</span>
          <input className="vp-seek" type="range" min={0} max={Math.max(1, dur)} step={0.1} value={Math.min(time, Math.max(1, dur))} aria-label="Vaqt" aria-valuetext={`${clock(time)} / ${clock(dur)}`}
            style={{ '--pos': pct(time), '--buf': pct(Math.max(time, s.buffered)) } as CSSProperties}
            onPointerDown={() => { dragging.current = true }}
            onChange={e => { const v = Number(e.target.value); if (dragging.current) setDrag(v); else { seekTo(v); wake() } }}
            onPointerUp={e => { dragging.current = false; seekTo(Number((e.target as HTMLInputElement).value)); setDrag(null); wake() }}
            onPointerCancel={() => { dragging.current = false; setDrag(null) }} />
          <span className="vp-time">{clock(dur)}</span>
          {s.qualities.length > 0 && <button type="button" className="vp-chip" aria-haspopup="true" aria-expanded={menu === 'q'} aria-label={`Sifat: ${quality}`} onClick={() => setMenu(m => (m === 'q' ? null : 'q'))}><Icon name="tune" size="xs" /><span className="vp-chip-t">{s.quality === -1 ? 'Avto' : quality}</span></button>}
          <button type="button" className="vp-chip" aria-haspopup="true" aria-expanded={menu === 'r'} aria-label={`Tezlik: ${rateText(s.rate)}`} onClick={() => setMenu(m => (m === 'r' ? null : 'r'))}>{rateText(s.rate)}</button>
          <button type="button" className="vp-ib" aria-label={s.full ? 'Toʻliq ekrandan chiqish' : 'Toʻliq ekran'} onClick={() => void setFull(!s.full)}><Icon name={s.full ? 'shrink' : 'expand'} size="s" /></button>
        </div>
      )}
      {menu === 'q' && (
        <div className="vp-pop" role="radiogroup" aria-label="Sifat">
          <span className="vp-pop-h">Sifat</span>
          <button type="button" role="radio" aria-checked={s.quality === -1} onClick={() => { setQuality(-1); setMenu(null) }}>
            <span className="gr">Avto</span>{s.autoName && <small>{s.autoName}</small>}{s.quality === -1 && <Icon name="check" size="xs" />}
          </button>
          {s.qualities.map(q => (
            <button key={q.level} type="button" role="radio" aria-checked={s.quality === q.level} onClick={() => { setQuality(q.level); setMenu(null) }}>
              <span className="gr">{q.name}</span>{s.quality === q.level && <Icon name="check" size="xs" />}
            </button>
          ))}
        </div>
      )}
      {menu === 'r' && (
        <div className="vp-pop" role="radiogroup" aria-label="Tezlik">
          <span className="vp-pop-h">Tezlik</span>
          {s.rates.map(r => (
            <button key={r} type="button" role="radio" aria-checked={s.rate === r} onClick={() => { setRate(r); setMenu(null) }}>
              <span className="gr">{r === 1 ? '1x · oddiy' : rateText(r)}</span>{s.rate === r && <Icon name="check" size="xs" />}
            </button>
          ))}
        </div>
      )}
      {mine && s.phase === 'ready' && s.ended && (
        <div className="vp-msg vp-end">
          <b>Dars tugadi</b>
          <div className="rw g8 wr" style={{ justifyContent: 'center' }}>
            <button type="button" className="vp-btn ghost" onClick={() => { seekTo(0); togglePlay() }}><Icon name="refresh" size="s" />Qayta koʻrish</button>
            {next && <button type="button" className="vp-btn" onClick={next.open}><Icon name="play" size="s" />Keyingi dars</button>}
          </div>
          {next && <p className="ell" style={{ maxWidth: '90%' }}>{next.title}</p>}
        </div>
      )}
      {message}
    </div>
  )
}
