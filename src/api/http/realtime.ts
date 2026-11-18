/* Real time on the live server. The WebSocket only says "something changed"; the data is always re-read over REST.
   Entry (checked 2026-11-18): POST /ws/ticket/ gives a one-time 30 s ticket, then WS_BASE/ws/?ticket=…
   (the JWT never goes into a URL). Events: message.new, message.read, message.updated, message.deleted,
   consultation.status, notification.new. The socket does not guarantee delivery, so every (re)connect
   fires a 'sync' that re-reads what may have been missed, and a slow poll stays on as a safety net. */
import { WS_BASE } from '../config'
import type { ServerEvent } from '../types'
import { getTokens, post } from './client'
import type { WsTicketOut } from './schema'

type Emit = (e: ServerEvent) => void
const BACKOFF = [1000, 2000, 5000, 10_000, 30_000]

let ws: WebSocket | null = null
let wanted = false
let attempt = 0
let timer: ReturnType<typeof setTimeout> | undefined
let emit: Emit = () => {}

export const realtimeOpen = () => ws?.readyState === WebSocket.OPEN

/** The server's frame as an app event. Accepts {type, …} or {data: {type, …}}; unknown types are ignored. */
function toEvent(raw: unknown): ServerEvent | null {
  if (!raw || typeof raw !== 'object') return null
  const top = raw as Record<string, unknown>
  const e = (top.data && typeof top.data === 'object' && typeof (top.data as Record<string, unknown>).type === 'string' ? top.data : top) as Record<string, unknown>
  const type = typeof e.type === 'string' ? e.type : typeof e.event === 'string' ? e.event : ''
  const cid = typeof e.consultation_id === 'string' ? e.consultation_id : null
  const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : undefined)
  switch (type) {
    case 'message.new': return cid ? { type, consultation_id: cid, seq: num(e.seq) ?? 0 } : null
    case 'message.read': return cid ? { type, consultation_id: cid, read_seq: num(e.read_seq) ?? num(e.seq) } : null
    case 'message.updated':
    case 'message.deleted': return cid ? { type, consultation_id: cid, message_id: num(e.message_id) ?? num(e.id) } : null
    case 'consultation.status': return cid ? { type, consultation_id: cid } : null
    case 'notification.new': return { type }
    default: return null
  }
}

function later() {
  if (!wanted) return
  clearTimeout(timer)
  timer = setTimeout(connect, BACKOFF[Math.min(attempt++, BACKOFF.length - 1)])
}

async function connect() {
  if (!wanted || ws || !getTokens() || !WS_BASE) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { later(); return }
  try {
    const { ticket } = await post<WsTicketOut>('/ws/ticket/')
    if (!wanted || ws) return
    const sock = new WebSocket(`${WS_BASE}/ws/?ticket=${encodeURIComponent(ticket)}`)
    ws = sock
    sock.onopen = () => { attempt = 0; emit({ type: 'sync' }) }
    sock.onmessage = m => { try { const e = toEvent(JSON.parse(String(m.data))); if (e) emit(e) } catch { /* not JSON: ignore */ } }
    sock.onerror = () => sock.close()
    sock.onclose = () => { if (ws === sock) ws = null; later() }
  } catch { later() }
}

/** Starts (or keeps) the socket while signed in. Safe to call often. */
export function startRealtime(fn: Emit) {
  emit = fn
  if (wanted) return
  wanted = true
  attempt = 0
  void connect()
}

/** Signed out: close and stop reconnecting. */
export function stopRealtime() {
  wanted = false
  clearTimeout(timer)
  const s = ws
  ws = null
  s?.close()
}

if (typeof window !== 'undefined') {
  // Back online: try at once instead of waiting for the backoff.
  window.addEventListener('online', () => { if (wanted && !ws) { clearTimeout(timer); attempt = 0; void connect() } })
}
