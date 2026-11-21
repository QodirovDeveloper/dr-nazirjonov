/* Video files to the server with tus (tus-js-client, loaded only when an upload starts):
   - 20 MB pieces (the server takes at most 25 MB in one PATCH), files up to 5 GB;
   - a fresh access token on every request (onBeforeRequest): a big upload outlives the 15-minute token;
   - a dropped connection retries with growing pauses and goes on from the server's offset; when the browser
     says it is offline the upload waits and continues by itself once it is back online;
   - after a reload the admin picks the same file again and it continues where it stopped (tus keeps the
     upload link in localStorage under the file's fingerprint).
   The state lives here, not in a page, so leaving the section page does not stop an upload. */
import { create } from 'zustand'
import type { DetailedError, Upload } from 'tus-js-client'
import { api } from '../api'
import { VIDEO_MAX_BYTES } from '../api/types'

export type UploadState = 'uploading' | 'paused' | 'offline' | 'error' | 'done'
export interface UploadItem {
  videoId: string
  name: string
  size: number
  sent: number
  state: UploadState
  error: string | null
  /** bytes per second, smoothed (null until the first second has passed) */
  speed: number | null
}

const CHUNK = 20 * 1024 * 1024
const RETRY_MS = [0, 1000, 3000, 5000, 10_000, 20_000, 30_000, 60_000, 60_000]
export const VIDEO_ACCEPT = 'video/*,.mp4,.mov,.m4v,.mkv,.webm,.avi,.mpeg,.mpg,.3gp'

export const useUploads = create<{ items: Record<string, UploadItem> }>(() => ({ items: {} }))
const put = (id: string, p: Partial<UploadItem>) => useUploads.setState(s => ({ items: { ...s.items, [id]: { ...s.items[id], ...p } } }))
const live = new Map<string, Upload>()
const done = new Set<(videoId: string) => void>()
/** Called when a file has fully reached the server (the video then goes to the queue). */
export function onUploaded(fn: (videoId: string) => void) { done.add(fn); return () => { done.delete(fn) } }

/** Null when the file can be sent, otherwise the reason for the admin. */
export function checkVideoFile(f: File): string | null {
  if (!f.type.startsWith('video/') && !/\.(mp4|mov|m4v|mkv|webm|avi|mpe?g|3gp)$/i.test(f.name)) return 'Video fayl tanlang: MP4, MOV, MKV va boshqalar.'
  if (f.size === 0) return 'Fayl boʻsh.'
  if (f.size > VIDEO_MAX_BYTES) return 'Fayl 5 GB dan katta.'
  return null
}
const online = () => navigator.onLine !== false

function reason(e: Error | DetailedError): string {
  const res = 'originalResponse' in e ? e.originalResponse : null
  if (res) {
    try { const b = JSON.parse(res.getBody()) as { detail?: unknown }; if (typeof b.detail === 'string' && b.detail) return b.detail } catch { /* not JSON */ }
    if (res.getStatus() === 413) return 'Fayl juda katta.'
    if (res.getStatus() === 409) return 'Video hozir yangi faylni qabul qilmaydi (tayyor yoki qayta ishlanmoqda).'
  }
  return 'Yuklash toʻxtadi. Internetni tekshirib, qayta urinib koʻring.'
}

/** Starts (or, for the same file, resumes) the upload of `file` for an existing video. Throws when the file is not usable. */
export async function startUpload(videoId: string, file: File) {
  const bad = checkVideoFile(file)
  if (bad) throw new Error(bad)
  await live.get(videoId)?.abort(false)
  live.delete(videoId)
  const { Upload: TusUpload } = await import('tus-js-client')
  const target = api.admin.videos.tus(videoId)
  let mark = { at: Date.now(), sent: 0 }
  put(videoId, { videoId, name: file.name, size: file.size, sent: 0, state: 'uploading', error: null, speed: null })
  const up = new TusUpload(file, {
    endpoint: target.endpoint,
    ...(target.httpStack ? { httpStack: target.httpStack } : {}),
    chunkSize: CHUNK,
    retryDelays: RETRY_MS,
    metadata: { filename: file.name, filetype: file.type || 'application/octet-stream' },
    storeFingerprintForResuming: true,
    removeFingerprintOnSuccess: true,
    /* every request, retries included: the newest access token (refreshed first when it is about to end) */
    onBeforeRequest: async req => { const t = await target.token(); if (t) req.setHeader('Authorization', `Bearer ${t}`) },
    onShouldRetry: e => {
      const st = e.originalResponse?.getStatus() ?? 0
      if (st === 401) { void target.renew(); return true } /* the token ended: refresh, then the same piece again */
      if (st === 409 || st === 423) return true /* offset mismatch or a parallel PATCH: tus asks the offset (HEAD) and goes on */
      if (st >= 400 && st < 500) return false
      if (!online()) put(videoId, { state: 'offline', speed: null })
      return true /* no answer or a server error: wait and try again */
    },
    onProgress: (sent, total) => {
      const now = Date.now(), dt = (now - mark.at) / 1000
      let speed = useUploads.getState().items[videoId]?.speed ?? null
      if (dt >= 1) { const v = Math.max(0, (sent - mark.sent) / dt); speed = speed == null ? v : speed * 0.6 + v * 0.4; mark = { at: now, sent } }
      put(videoId, { sent, size: total, state: 'uploading', error: null, speed })
    },
    onSuccess: () => {
      live.delete(videoId)
      put(videoId, { state: 'done', sent: file.size, speed: null })
      done.forEach(fn => fn(videoId))
    },
    onError: e => put(videoId, online() ? { state: 'error', error: reason(e), speed: null } : { state: 'offline', error: null, speed: null }),
  })
  live.set(videoId, up)
  const before = await up.findPreviousUploads().catch(() => [])
  if (before.length) up.resumeFromPreviousUpload(before[0])
  up.start()
}

export function pauseUpload(videoId: string) {
  const up = live.get(videoId)
  if (!up) return
  void up.abort(false)
  put(videoId, { state: 'paused', speed: null })
}
/** Goes on from the server's offset (tus asks it with HEAD first). */
export async function resumeUpload(videoId: string) {
  const up = live.get(videoId)
  if (!up) return
  put(videoId, { state: online() ? 'uploading' : 'offline', error: null })
  if (!online()) return
  await up.abort(false) /* drops a pending retry timer, so only one request chain runs */
  up.start()
}
/** Stops for good: the server drops the partial file (tus termination). */
export async function cancelUpload(videoId: string) {
  const up = live.get(videoId)
  live.delete(videoId)
  useUploads.setState(s => { const items = { ...s.items }; delete items[videoId]; return { items } })
  if (up) await up.abort(true).catch(() => undefined)
}
/** Forget a finished item (its row shows the server status from now on). */
export function clearUpload(videoId: string) {
  useUploads.setState(s => { const items = { ...s.items }; delete items[videoId]; return { items } })
}
/** Uploads still running or waiting in this tab. */
export const hasLiveUploads = () => Object.values(useUploads.getState().items).some(i => i.state === 'uploading' || i.state === 'offline' || i.state === 'paused')

/* Offline: stop sending instead of burning retries. Back online: everything that waited goes on by itself. */
window.addEventListener('offline', () => {
  for (const it of Object.values(useUploads.getState().items)) {
    if (it.state !== 'uploading') continue
    void live.get(it.videoId)?.abort(false)
    put(it.videoId, { state: 'offline', speed: null })
  }
})
window.addEventListener('online', () => {
  for (const it of Object.values(useUploads.getState().items)) {
    if (it.state === 'offline' || (it.state === 'error' && live.has(it.videoId))) void resumeUpload(it.videoId)
  }
})
/* Closing the tab would stop the upload: the browser asks first. */
window.addEventListener('beforeunload', e => { if (hasLiveUploads()) { e.preventDefault(); e.returnValue = '' } })
