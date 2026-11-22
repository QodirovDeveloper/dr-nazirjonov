/* Video frames as thumbnails (admin panel). The chosen frame goes to the server through the existing
   POST /admin/videos/{id}/thumbnail/ (JPEG, at most 5 MB).
   The automatic thumbnail: the frame at the 3rd second, or the middle of a shorter video. The server does not make
   one itself (checked 2026-11-22: a ready video keeps thumbnail = null), so the admin panel takes it here, from the
   same stream the player uses, on a hidden <video> — and only for a video that has no thumbnail at all, so a frame
   the admin chose is never replaced. */
import type HlsClass from 'hls.js'
import type { Level } from 'hls.js'
import { api } from '../api'

export const AUTO_THUMB_SECOND = 3
/** When the automatic thumbnail is taken: the 3rd second, or the middle of a video shorter than that. */
export const autoThumbAt = (duration: number | null | undefined) =>
  duration != null && duration > 0 && duration < AUTO_THUMB_SECOND ? duration / 2 : AUTO_THUMB_SECOND
/** Thumbnails are stored at most this wide: sharp in the biggest place they show (the player poster). */
export const THUMB_WIDTH = 1280

const failed = (text: string) => new Error(text)

/** The frame the element shows now, as a JPEG at most `maxWidth` wide. */
export async function drawJpeg(v: HTMLVideoElement, maxWidth = THUMB_WIDTH): Promise<Blob> {
  if (!v.videoWidth || !v.videoHeight) throw failed('Kadr hali yuklanmadi. Bir soniya kutib, qayta urinib koʻring.')
  const scale = Math.min(1, maxWidth / v.videoWidth)
  const c = document.createElement('canvas')
  c.width = Math.round(v.videoWidth * scale)
  c.height = Math.round(v.videoHeight * scale)
  const g = c.getContext('2d')
  if (!g) throw failed('Kadrni olib boʻlmadi.')
  g.drawImage(v, 0, 0, c.width, c.height)
  let blob: Blob | null = null
  /* a canvas tainted by a cross-origin picture (Safari's own HLS) refuses to export */
  try { blob = await new Promise<Blob | null>(done => c.toBlob(done, 'image/jpeg', 0.88)) } catch { throw failed('Bu brauzerda kadrni olib boʻlmaydi. Chrome yoki Edge’da oching.') }
  if (!blob) throw failed('Kadrni olib boʻlmadi.')
  return blob
}

/** Resolves once the element shows the frame at `at` (and, if asked, at least `minHeight` tall). */
export function settle(v: HTMLVideoElement, at: number, minHeight = 0, ms = 15_000): Promise<void> {
  return new Promise((ok, no) => {
    const t0 = Date.now()
    let nudged = false
    const tick = () => {
      if (v.readyState >= 2 && !v.seeking && v.videoHeight >= minHeight && v.videoWidth > 0 && Math.abs(v.currentTime - at) < 0.35) { ok(); return }
      /* the stream reloaded at another moment (a quality switch): go back to the chosen one once */
      if (!nudged && v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - at) >= 0.35 && Date.now() - t0 > 1500) { nudged = true; v.currentTime = at }
      if (Date.now() - t0 > ms) { no(failed('Kadr yuklanmadi: internetni tekshirib, qayta urinib koʻring.')); return }
      setTimeout(tick, 120)
    }
    tick()
  })
}

/** For a sharp thumbnail: the smallest quality at least as tall as the thumbnail (720p for 1280 px), else the best. */
export function thumbLevel(heights: number[], maxWidth = THUMB_WIDTH): number {
  const want = Math.round((maxWidth * 9) / 16)
  let pick = -1
  heights.forEach((h, i) => { if (h >= want && (pick < 0 || h < heights[pick])) pick = i })
  if (pick >= 0) return pick
  return heights.reduce((best, h, i) => (h > heights[best] ? i : best), 0)
}

/**
 * One frame of a ready video at `at` seconds, without showing anything. `auto`: the automatic rule — if the video
 * turns out shorter than `at`, its middle frame is taken instead.
 */
export async function grabFrame(videoId: string, at: number, opts: { auto?: boolean; maxWidth?: number } = {}): Promise<Blob> {
  const maxWidth = opts.maxWidth ?? THUMB_WIDTH
  const p = await api.videos.playback(videoId)
  const H: typeof HlsClass = (await import('hls.js/light')).default
  if (!H.isSupported()) throw failed('Bu brauzerda kadr olib boʻlmaydi.')
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  const Loader = api.videos.streamLoader(H.DefaultConfig.loader)
  const h = new H({ autoStartLoad: false, capLevelToPlayerSize: false, maxBufferLength: 6, maxMaxBufferLength: 10, ...(Loader ? { loader: Loader } : {}) })
  try {
    const levels = await new Promise<Level[]>((ok, no) => {
      h.on(H.Events.MANIFEST_PARSED, (_e, d) => ok(d.levels))
      h.on(H.Events.ERROR, (_e, d) => { if (d.fatal) no(failed('Video oqimi ochilmadi.')) })
      h.loadSource(p.master_url)
      h.attachMedia(v)
    })
    const level = thumbLevel(levels.map(l => l.height || 0), maxWidth)
    /* the stream's picture starts a few hundredths after 0 (audio priming): one frame later lands on the moment itself,
       like FFmpeg's -ss on the original (checked 2026-11-22: 3.00 s showed the frame stamped 2.92) */
    let time = opts.auto ? at + 0.08 : at
    h.startLevel = level
    h.startLoad(time)
    if (opts.auto) {
      /* the playlist says how long the video really is: shorter than the 3rd second → its middle */
      await new Promise<void>(ok => { const t0 = Date.now(); const tick = () => (Number.isFinite(v.duration) && v.duration > 0) || Date.now() - t0 > 8000 ? ok() : setTimeout(tick, 100); tick() })
      /* the server's duration is whole seconds; the stream's own length decides "shorter than 3 s" and its middle */
      if (Number.isFinite(v.duration) && v.duration > 0 && (v.duration < AUTO_THUMB_SECOND || time >= v.duration - 0.05)) { time = v.duration / 2 + 0.08; v.currentTime = time }
    }
    await settle(v, time, 1)
    return await drawJpeg(v, maxWidth)
  } finally {
    h.destroy()
    v.removeAttribute('src')
    v.load()
  }
}
