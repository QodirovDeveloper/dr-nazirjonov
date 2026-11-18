/* Chat files like in messaging apps: every file loads on its own and never holds up the messages.
   - Photos and voice notes start loading as soon as their bubble shows; a PDF waits for a tap (it may be large).
   - At most MAX_PARALLEL at a time; a tap jumps the queue.
   - A failed load is retried after 1, 3 and 8 s; then the bubble offers "Qayta urinish".
   - The bytes are kept as an object URL until sign-out, so scrolling, re-renders and polls never fetch them again.
   The files are behind the Bearer token, so an <img src> cannot point at the server: we fetch and keep a blob. */
import { useEffect } from 'react'
import { create } from 'zustand'
import { api, errorCode } from '../api'
import { ApiError } from '../api/http/client'
import type { FileMeta } from '../api/types'

export type FileState =
  | { s: 'idle' }
  | { s: 'loading'; pct: number | null }
  | { s: 'ready'; url: string }
  /** gone: the server says the file is not there (or not ours) — retrying will not help. */
  | { s: 'error'; gone: boolean }

const IDLE: FileState = { s: 'idle' }
export const useFiles = create<{ files: Record<string, FileState> }>(() => ({ files: {} }))
const put = (id: string, st: FileState) => useFiles.setState(s => ({ files: { ...s.files, [id]: st } }))
const stateOf = (id: string): FileState => useFiles.getState().files[id] ?? IDLE

export const isImage = (mime: string | undefined) => !!mime && /^image\/(jpeg|png|webp|gif)/.test(mime)
export const isPdf = (mime: string | undefined) => !!mime && mime.includes('pdf')

/* ---------- queue ---------- */
const MAX_PARALLEL = 3
const RETRY_MS = [1000, 3000, 8000]
let running = 0
const waiting: (() => void)[] = []
function slot<T>(job: () => Promise<T>, urgent: boolean): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => { running++; job().then(resolve, reject).finally(() => { running--; waiting.shift()?.() }) }
    if (running < MAX_PARALLEL) run()
    else if (urgent) waiting.unshift(run)
    else waiting.push(run)
  })
}
const inflight = new Map<string, Promise<string | null>>()
let generation = 0
const pause = (ms: number) => new Promise(r => setTimeout(r, ms))
/** Worth another try: no answer (network, stall), the server busy (5xx) or rate-limited. Not: 403/404/415. */
function retryable(e: unknown) {
  if (e instanceof ApiError) return e.status === 0 || e.status >= 500 || e.status === 429 || e.status === 408
  return errorCode(e) === null
}

/** Loads the file (once; parallel callers share the promise). Resolves to the object URL, or null when it failed. */
export function loadFile(meta: FileMeta, opts: { urgent?: boolean } = {}): Promise<string | null> {
  if (meta.url) return Promise.resolve(meta.url)
  const st = stateOf(meta.id)
  if (st.s === 'ready') return Promise.resolve(st.url)
  const shared = inflight.get(meta.id)
  if (shared) return shared
  const gen = generation
  put(meta.id, { s: 'loading', pct: null })
  let last = -1
  const job = async (): Promise<string | null> => {
    for (let attempt = 0; ; attempt++) {
      try {
        const blob = await slot(() => api.files.download(meta.id, pct => {
          /* re-render only when the percentage changes */
          if (pct !== last && gen === generation) { last = pct ?? -1; put(meta.id, { s: 'loading', pct }) }
        }), !!opts.urgent)
        if (gen !== generation) return null
        /* keep the type the server detected: an <img> or <iframe> needs it */
        const typed = blob.type ? blob : new Blob([blob], { type: meta.mime })
        const url = URL.createObjectURL(typed)
        put(meta.id, { s: 'ready', url })
        return url
      } catch (e) {
        if (gen !== generation) return null
        if (attempt < RETRY_MS.length && retryable(e)) { await pause(RETRY_MS[attempt]); continue }
        const code = errorCode(e)
        put(meta.id, { s: 'error', gone: (e instanceof ApiError && (e.status === 403 || e.status === 404)) || code === 'not_found' || code === 'forbidden' })
        return null
      }
    }
  }
  const p = job().finally(() => inflight.delete(meta.id))
  inflight.set(meta.id, p)
  return p
}

/** The sender already has the bytes: show them at once and never download them again. */
export function rememberLocal(id: string, blob: Blob) {
  if (stateOf(id).s !== 'ready') put(id, { s: 'ready', url: URL.createObjectURL(blob) })
}

/* Back online: the files that failed for lack of a connection go back to "not loaded", so the bubbles on screen load them again. */
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    const files = useFiles.getState().files
    const failed = Object.entries(files).filter(([, st]) => st.s === 'error' && !st.gone)
    if (!failed.length) return
    useFiles.setState({ files: { ...files, ...Object.fromEntries(failed.map(([id]) => [id, IDLE])) } })
  })
}

/** Signed out: drop every file from memory. Loads still running are ignored when they finish. */
export function clearFiles() {
  generation++
  for (const st of Object.values(useFiles.getState().files)) if (st.s === 'ready') URL.revokeObjectURL(st.url)
  inflight.clear()
  useFiles.setState({ files: {} })
}

/** The state of one chat file for its bubble. auto: start loading as soon as the bubble shows (photos, voice). */
export function useFile(meta: FileMeta | null | undefined, auto: boolean): FileState {
  const id = meta?.id ?? ''
  const st = useFiles(s => (id ? s.files[id] : undefined))
  const local = meta?.url
  useEffect(() => {
    if (meta && id && !local && auto && (!st || st.s === 'idle')) void loadFile(meta)
  }, [id, local, auto, st]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!meta) return IDLE
  if (local) return { s: 'ready', url: local }
  return st ?? IDLE
}

/** Saves the file on the device under its own name (works for blob: links on phones and computers). */
export function saveFile(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}
