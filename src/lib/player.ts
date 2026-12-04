/* The video lesson player engine: one <video> element and one hls.js instance for the whole app, kept here and not in
   a component. Turning a phone sideways switches the phone layout to the tablet one and re-mounts the page; the new
   page takes the same element over, so the lesson does not restart.
   - POST /videos/{id}/playback/ gives master_url; hls.js plays it with no Authorization header (the link has its token).
   - 401/403 from the stream (the token ended): playback is asked again and the lesson goes on from the same second.
   - 409 too_many_streams, from playback or from any stream request: "Boshqa qurilmada tomosha qilinmoqda".
   - 403 subscription_required (manual payment: no paid month for this section, or it ended), from playback or from
     the master and key requests: 'locked', and the page offers the payment screen. Other 403s are a spent token.
   - Quality is automatic; the menu lists the server's renditions. Speed is a player setting (0.5x–2x).
   - Full screen: the browser's own on the web; in the Android app (its WebView has none) the player covers the screen,
     the system bars hide and the screen turns to landscape. A phone turned sideways goes full screen by itself. */
import { create } from 'zustand'
import type HlsClass from 'hls.js'
import type { ErrorData, Level } from 'hls.js'
import { api, errorCode, errorText } from '../api'
import type { Playback } from '../api/types'
import { freezeDevice } from './device'
import { drawJpeg, settle, THUMB_WIDTH, thumbLevel } from './frameGrab'
import { IS_APP } from './platform'
import { guardScreen } from './secureScreen'

export type PlayerPhase = 'idle' | 'loading' | 'ready' | 'busy' | 'offline' | 'locked' | 'error'
export interface Quality { level: number; name: string; height: number }
export interface PlayerState {
  id: string | null
  phase: PlayerPhase
  error: string | null
  playing: boolean
  /** waiting for data */
  waiting: boolean
  ended: boolean
  time: number
  duration: number
  buffered: number
  rate: number
  rates: number[]
  /** the server's renditions matched to hls.js levels, best first */
  qualities: Quality[]
  /** chosen level, -1 = automatic */
  quality: number
  /** what automatic plays now */
  autoName: string | null
  watermark: string
  /** the picture's width / height, so the watermark stays on the picture and not on the black bars */
  aspect: number
  full: boolean
}
const INITIAL: PlayerState = {
  id: null, phase: 'idle', error: null, playing: false, waiting: false, ended: false, time: 0, duration: 0, buffered: 0,
  rate: 1, rates: [1], qualities: [], quality: -1, autoName: null, watermark: '', aspect: 16 / 9, full: false,
}
export const usePlayer = create<PlayerState>(() => INITIAL)
const set = (p: Partial<PlayerState>) => usePlayer.setState(p)
const now = () => usePlayer.getState()

type HlsCtor = typeof HlsClass
let Hls: HlsCtor | null = null
const loadHls = async (): Promise<HlsCtor> => (Hls ??= (await import('hls.js/light')).default)

let video: HTMLVideoElement | null = null
let hls: HlsClass | null = null
/** the player frame (full screen target) and the place inside it that holds the <video> */
let frame: HTMLElement | null = null
let slot: HTMLElement | null = null
let dropTimer: ReturnType<typeof setTimeout> | undefined
/** the current load; an older async step stops when it changes */
let run = 0
let playback: Playback | null = null
/** the chosen quality by name, kept when the stream is opened again */
let wantQuality: string | null = null
let renewals: number[] = []
let mediaFixes = 0
let fullNative = false
let fullAuto = false
/** a stream is attached and has its manifest: the element's time is real */
let attached = false
/** Safari's own HLS plays the link (no hls.js): its stream errors arrive as a plain media error */
let native = false

const TEXT = {
  failed: 'Videoni koʻrsatib boʻlmadi. Qayta urinib koʻring.',
  network: 'Video yuklanmadi: internet aloqasini tekshiring.',
  loops: 'Video ulanishi qayta-qayta uzildi. Birozdan keyin urinib koʻring.',
  browser: 'Bu brauzer videoni koʻrsata olmaydi. Brauzerni yangilang.',
}

function bufferedEnd(v: HTMLVideoElement) {
  const b = v.buffered
  for (let i = 0; i < b.length; i++) if (b.start(i) <= v.currentTime + 0.5 && b.end(i) >= v.currentTime) return b.end(i)
  return v.currentTime
}
function makeVideo(): HTMLVideoElement {
  const v = document.createElement('video')
  v.className = 'vp-video'
  v.playsInline = true
  v.setAttribute('webkit-playsinline', '')
  v.preload = 'auto'
  v.disablePictureInPicture = true
  v.setAttribute('controlsList', 'nodownload noplaybackrate noremoteplayback')
  v.addEventListener('contextmenu', e => e.preventDefault())
  /* the time only counts while a stream is attached: a closed one resets the element to 0 */
  v.addEventListener('timeupdate', () => { if (attached) set({ time: v.currentTime, buffered: bufferedEnd(v) }) })
  v.addEventListener('durationchange', () => { if (attached && Number.isFinite(v.duration)) set({ duration: v.duration }) })
  v.addEventListener('progress', () => { if (attached) set({ buffered: bufferedEnd(v) }) })
  v.addEventListener('loadedmetadata', () => { if (native) attached = true })
  v.addEventListener('resize', () => { if (v.videoWidth && v.videoHeight) set({ aspect: v.videoWidth / v.videoHeight }) })
  v.addEventListener('play', () => set({ playing: true, ended: false }))
  v.addEventListener('playing', () => set({ playing: true, waiting: false }))
  v.addEventListener('pause', () => set({ playing: false }))
  v.addEventListener('waiting', () => set({ waiting: true }))
  v.addEventListener('canplay', () => set({ waiting: false }))
  v.addEventListener('seeked', () => set({ time: v.currentTime, waiting: false }))
  v.addEventListener('ended', () => set({ playing: false, ended: true }))
  v.addEventListener('ratechange', () => set({ rate: v.playbackRate }))
  /* native HLS (Safari): a stream error cannot be read, so the link is renewed like a 401 (at most 3 times a minute) */
  v.addEventListener('error', () => { if (native && playback && v.error) renew() })
  return v
}

/** The page shows the player: `place` gets the <video>. The same video again (a re-mounted page) keeps playing. */
export function openPlayer(box: HTMLElement, place: HTMLElement, id: string) {
  clearTimeout(dropTimer)
  frame = box
  if (now().id === id && video) {
    if (video.parentElement !== place) place.appendChild(video)
    slot = place
    return
  }
  drop()
  frame = box
  video = makeVideo()
  place.appendChild(video)
  slot = place
  guardScreen(true) /* Android app: no screenshots or recordings while a lesson is open */
  set({ ...INITIAL, id, phase: 'loading' })
  void begin(id, 0, false)
}
/** The page is gone. A moment later the player stops, unless a re-mounted page took it over. */
export function closePlayer(place: HTMLElement) {
  if (slot !== place) return
  slot = null
  clearTimeout(dropTimer)
  dropTimer = setTimeout(drop, 1200)
}
function drop() {
  run++
  if (now().full) void setFull(false)
  hls?.destroy()
  hls = null
  if (video) { video.pause(); video.removeAttribute('src'); video.load(); video.remove() }
  video = null; frame = null; slot = null; playback = null; wantQuality = null; renewals = []; mediaFixes = 0; resumeAt = 0; attached = false; native = false
  guardScreen(false)
  set(INITIAL)
}

async function begin(id: string, at: number, autoplay: boolean) {
  const my = ++run
  set({ phase: 'loading', error: null, waiting: false })
  let p: Playback
  try { p = await api.videos.playback(id) } catch (e) { if (my === run) failed(e); return }
  let H: HlsCtor | null = null
  try { H = await loadHls() } catch { /* offline before the player code arrived: native HLS or the error below */ }
  if (my !== run || !video) return
  playback = p
  set({ watermark: p.watermark, rates: speeds(p.playback_rates) })
  attach(H, p, at, autoplay)
}
function failed(e: unknown) {
  const code = errorCode(e)
  if (code === 'too_many_streams') { busy(); return }
  if (code === 'subscription_required') { locked(); return }
  if ((code === null || code === 'network') && !navigator.onLine) { set({ phase: 'offline', error: null }); return }
  set({ phase: 'error', error: code === 'network' ? TEXT.network : errorText(e) })
}
const speeds = (r: number[]) => {
  const ok = [...new Set(r.filter(x => x >= 0.5 && x <= 2))].sort((a, b) => a - b)
  return ok.length ? (ok.includes(1) ? ok : [...ok, 1].sort((a, b) => a - b)) : [0.5, 0.75, 1, 1.25, 1.5, 2]
}

function attach(H: HlsCtor | null, p: Playback, at: number, autoplay: boolean) {
  const v = video!
  attached = false
  native = false
  hls?.destroy()
  hls = null
  const start = () => { applyRate(); if (autoplay) void v.play().catch(() => set({ playing: false })) }
  if (H?.isSupported()) {
    const Loader = api.videos.streamLoader(H.DefaultConfig.loader)
    /* 30–60 s ahead, not the whole lesson: phone data is precious (hls.js would fill up to 60 MB of a low bitrate) */
    const h = new H({ startPosition: at > 0 ? at : -1, capLevelToPlayerSize: true, maxBufferLength: 30, maxMaxBufferLength: 60, backBufferLength: 60, ...(Loader ? { loader: Loader } : {}) })
    hls = h
    h.on(H.Events.MANIFEST_PARSED, (_e, d) => {
      if (h !== hls) return
      const qs = qualitiesOf(d.levels, p)
      const want = wantQuality ? qs.find(q => q.name === wantQuality) : undefined
      if (want) h.currentLevel = want.level
      attached = true
      set({ qualities: qs, quality: want ? want.level : -1, phase: 'ready' })
      start()
    })
    h.on(H.Events.LEVEL_SWITCHED, (_e, d) => { if (h === hls) set({ autoName: now().qualities.find(q => q.level === d.level)?.name ?? null }) })
    h.on(H.Events.ERROR, (_e, d) => onError(h, H, d))
    h.loadSource(p.master_url)
    h.attachMedia(v)
    return
  }
  if (v.canPlayType('application/vnd.apple.mpegurl')) {
    native = true
    v.src = p.master_url
    if (at > 0) v.addEventListener('loadedmetadata', () => { v.currentTime = at }, { once: true })
    set({ phase: 'ready', qualities: [], quality: -1 })
    start()
    return
  }
  set({ phase: 'error', error: TEXT.browser })
}
/** The menu lists the server's renditions; each is matched to the hls.js level that plays it (by its path, then height). */
function qualitiesOf(levels: Level[], p: Playback): Quality[] {
  const out: Quality[] = []
  levels.forEach((l, i) => {
    const r = p.renditions.find(x => l.url.some(u => u.includes(`/${x.name}/`))) ?? p.renditions.find(x => !!x.height && x.height === l.height)
    if (r || !p.renditions.length) out.push({ level: i, name: r?.name ?? `${l.height}p`, height: r?.height ?? l.height ?? 0 })
  })
  return out.sort((a, b) => b.height - a.height)
}

function statusOf(d: ErrorData) {
  return d.response?.code ?? (d.networkDetails && 'status' in d.networkDetails ? d.networkDetails.status : 0)
}
/** The server's error code from a failed stream request (the JSON body), when the request object still has it. */
function bodyCode(d: ErrorData): string | null {
  const x = d.networkDetails as unknown as { response?: unknown; responseText?: unknown } | null
  if (!x) return null
  let text = ''
  try {
    if (typeof x.response === 'string') text = x.response
    else if (x.response instanceof ArrayBuffer) text = new TextDecoder().decode(x.response)
    else if (typeof x.responseText === 'string') text = x.responseText
  } catch { return null }
  try { const j = JSON.parse(text) as { code?: unknown }; return typeof j.code === 'string' ? j.code : null } catch { return null }
}
function onError(h: HlsClass, H: HlsCtor, d: ErrorData) {
  if (h !== hls) return
  const status = statusOf(d)
  if (status === 401 || status === 403) { if (bodyCode(d) === 'subscription_required') locked(); else renew(); return }
  if (status === 409) {
    const code = bodyCode(d)
    if (!code || code === 'too_many_streams') busy()
    else { h.stopLoad(); set({ phase: 'error', error: TEXT.failed }) }
    return
  }
  if (!d.fatal) return
  if (d.type === H.ErrorTypes.MEDIA_ERROR && mediaFixes < 2) { mediaFixes++; h.recoverMediaError(); return }
  h.stopLoad()
  if (d.type === H.ErrorTypes.NETWORK_ERROR) set(navigator.onLine ? { phase: 'error', error: TEXT.network } : { phase: 'offline', error: null })
  else set({ phase: 'error', error: TEXT.failed })
}
/** The stream token ended (401/403): ask for playback again and go on from the same second. At most 3 times a minute. */
function renew() {
  const id = now().id
  if (!id || !video) return
  const t = Date.now()
  renewals = renewals.filter(x => t - x < 60_000)
  if (renewals.length >= 3) { hls?.stopLoad(); video.pause(); set({ phase: 'error', error: TEXT.loops }); return }
  renewals.push(t)
  reopen(!video.paused && !video.ended)
}
/** Where to go on after the stream is opened again. Kept apart: a closed stream resets the element to 0, and a
 *  retry can fail (still busy) before the next one. */
let resumeAt = 0
function reopen(play: boolean) {
  const id = now().id
  if (!id || !video) return
  if (attached) resumeAt = video.currentTime
  attached = false
  hls?.destroy()
  hls = null
  void begin(id, resumeAt, play)
}
function busy() {
  hls?.stopLoad()
  video?.pause()
  set({ phase: 'busy', waiting: false })
}
/** The section's month is not paid (or ended): the stream stops; "Qayta urinish" would only fail again. */
function locked() {
  hls?.stopLoad()
  video?.pause()
  set({ phase: 'locked', waiting: false, error: null })
}
/** "Qayta urinish" after busy, offline or an error. */
export function retryPlayer() { renewals = []; mediaFixes = 0; reopen(true) }
window.addEventListener('online', () => { if (now().phase === 'offline') retryPlayer() })

/* ---------- controls ---------- */
export function togglePlay() {
  const v = video
  if (!v || now().phase !== 'ready') return
  if (v.paused || v.ended) { if (v.ended) v.currentTime = 0; void v.play().catch(() => undefined) } else v.pause()
}
export const pausePlayer = () => { video?.pause() }
export function seekTo(t: number) {
  const v = video
  if (!v || !Number.isFinite(t)) return
  const end = Number.isFinite(v.duration) ? v.duration : now().duration
  v.currentTime = Math.max(0, Math.min(end > 0 ? end - 0.25 : t, t))
  set({ time: v.currentTime, ended: false })
}
export const seekBy = (dt: number) => seekTo((video?.currentTime ?? 0) + dt)
export function setRate(r: number) {
  if (video) { video.defaultPlaybackRate = r; video.playbackRate = r }
  set({ rate: r })
}
function applyRate() { const r = now().rate; if (video) { video.defaultPlaybackRate = r; video.playbackRate = r } }
/** -1: automatic. A chosen quality switches at once and stays when the stream is opened again. */
export function setQuality(level: number) {
  const h = hls
  if (!h) return
  if (level < 0) { wantQuality = null; h.nextLevel = -1; set({ quality: -1 }); return }
  wantQuality = now().qualities.find(q => q.level === level)?.name ?? null
  h.currentLevel = level
  set({ quality: level })
}

/**
 * The frame on screen now as a JPEG, for a thumbnail (admin). The video pauses; if a small player shows a low
 * quality, the one fit for the thumbnail (720p for 1280 px) is loaded first at the same moment. The watermark is a
 * separate layer, so it is not in the picture.
 */
export async function captureFrame(maxWidth = THUMB_WIDTH): Promise<Blob> {
  const v = video
  if (!v || !attached || now().phase !== 'ready') throw new Error('Video hali yuklanmadi.')
  v.pause()
  const at = v.currentTime
  const qs = now().qualities
  if (hls && qs.length) {
    const target = qs[thumbLevel(qs.map(q => q.height), maxWidth)]
    if (target && v.videoHeight < target.height) {
      setQuality(target.level)
      await settle(v, at, target.height)
    }
  }
  return drawJpeg(v, maxWidth)
}

/* ---------- full screen ---------- */
type FsBox = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void }
const fsElement = () => document.fullscreenElement ?? (document as FsDoc).webkitFullscreenElement ?? null
const coarse = () => matchMedia('(pointer: coarse)').matches
type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void> }

/** Full screen on and off. `auto`: the phone was turned sideways (no tap, so no browser full screen and no lock).
 *  The player covers the page at once; on the web the browser's own full screen is asked as well, without waiting
 *  for it (an embedded browser may never answer, iPhone refuses): fullscreenchange tells when it is really on. */
export async function setFull(on: boolean, auto = false) {
  if (on === now().full) return
  if (on) {
    freezeDevice(true)
    fullAuto = auto
    fullNative = false
    set({ full: true })
    if (IS_APP) { void appScreen(true, !auto); return }
    const box = frame as FsBox | null
    if (auto || !box) return
    try {
      const asked = box.requestFullscreen ? box.requestFullscreen({ navigationUI: 'hide' }) : box.webkitRequestFullscreen?.()
      void Promise.resolve(asked).catch(() => undefined)
    } catch { /* not allowed here: the covering player stays */ }
    return
  }
  const wasNative = fullNative
  fullNative = false
  fullAuto = false
  if (wasNative && fsElement()) {
    const d = document as FsDoc
    try { if (document.exitFullscreen) await document.exitFullscreen(); else await d.webkitExitFullscreen?.() } catch { /* already left */ }
  }
  set({ full: false })
  if (IS_APP) void appScreen(false, true)
  else try { screen.orientation?.unlock?.() } catch { /* not supported */ }
  freezeDevice(false)
}
/** The Android app: hide or show the status and navigation bars; lock landscape for a tapped full screen. */
async function appScreen(full: boolean, lock: boolean) {
  const [{ SystemBars }, { ScreenOrientation }] = await Promise.all([import('@capacitor/core'), import('@capacitor/screen-orientation')])
  if (full) {
    await SystemBars.hide().catch(() => undefined)
    if (lock) await ScreenOrientation.lock({ orientation: 'landscape' }).catch(() => undefined)
  } else {
    await SystemBars.show().catch(() => undefined)
    await ScreenOrientation.unlock().catch(() => undefined)
  }
}
/* The browser's own full screen came on (then a phone also turns to landscape) or went off (Escape, back gesture). */
const onFsChange = () => {
  if (fsElement()) {
    if (!now().full) return
    fullNative = true
    if (coarse()) (screen.orientation as Lockable | undefined)?.lock?.('landscape').catch(() => undefined)
  } else if (fullNative && now().full) void setFull(false)
}
document.addEventListener('fullscreenchange', onFsChange)
document.addEventListener('webkitfullscreenchange', onFsChange)
/* Escape (and Android back, see BackButton) leaves the covering full screen; the browser's own handles Escape itself. */
document.addEventListener('keydown', e => { if (e.key === 'Escape' && now().full && !fullNative) void setFull(false) })
/* A phone turned sideways while a lesson is open goes full screen; turned back, it leaves (if it went by itself). */
const sideways = matchMedia('(orientation: landscape) and (max-height: 520px) and (pointer: coarse)')
sideways.addEventListener('change', e => {
  const s = now()
  if (!s.id || !slot || s.phase === 'idle') return
  if (e.matches && !s.full) void setFull(true, true)
  else if (!e.matches && s.full && fullAuto) void setFull(false)
})
/** For a page opened while the phone is already sideways. */
export const isSideways = () => sideways.matches
