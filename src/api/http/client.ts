/* One axios client for the real backend: Bearer access token (15 min), refresh token rotation on 401,
   and every failure turned into ApiError { status, code, detail } — the server's own error shape. */
import axios, { AxiosError, type AxiosProgressEvent, type AxiosRequestConfig } from 'axios'
import { API_BASE } from '../config'
import { loginStore } from '../../lib/platform'
import type { ErrorOut, TokenPairOut } from './schema'

export class ApiError extends Error {
  status: number
  code: string
  detail: string
  /** 429: seconds from the Retry-After header, when the browser may read it. */
  retryAfter: number | null
  constructor(status: number, code: string, detail: string, retryAfter: number | null = null) { super(detail); this.status = status; this.code = code; this.detail = detail; this.retryAfter = retryAfter }
}

/* ---------- tokens: the access token lives in memory, the pair is kept per tab (like the mock session) ---------- */
const KEY = 'drn-tokens'
export interface Tokens { access: string; refresh: string; account: TokenPairOut['account_type']; id: string }
let tokens: Tokens | null = read()
function read(): Tokens | null { try { const raw = loginStore().getItem(KEY); return raw ? JSON.parse(raw) as Tokens : null } catch { return null } }
export function getTokens() { return tokens }
/* The refresh token changes on every refresh. The Telegram Mini App keeps it in Telegram's CloudStorage, so it
   listens here and writes each new one at once (sending an old one again closes every session of the account). */
const tokenListeners = new Set<(refresh: string | null) => void>()
export function onRefreshToken(fn: (refresh: string | null) => void) { tokenListeners.add(fn); return () => { tokenListeners.delete(fn) } }
export function setTokens(p: TokenPairOut | null) {
  tokens = p ? { access: p.access_token, refresh: p.refresh_token, account: p.account_type, id: p.account_id } : null
  try { if (tokens) loginStore().setItem(KEY, JSON.stringify(tokens)); else loginStore().removeItem(KEY) } catch { /* private mode: memory only */ }
  tokenListeners.forEach(fn => { try { fn(tokens?.refresh ?? null) } catch { /* a listener's failure is its own */ } })
}

export const http = axios.create({ baseURL: API_BASE, timeout: 20_000, headers: { 'Content-Type': 'application/json' } })

http.interceptors.request.use(cfg => {
  if (tokens && !cfg.headers.has('Authorization')) cfg.headers.set('Authorization', `Bearer ${tokens.access}`)
  return cfg
})

/* One refresh at a time: parallel 401s wait for the same promise. */
let refreshing: Promise<boolean> | null = null
async function refresh(): Promise<boolean> {
  if (!tokens) return false
  refreshing ??= axios.post<TokenPairOut>(`${API_BASE}/auth/refresh/`, { refresh_token: tokens.refresh }, { timeout: 15_000 })
    .then(r => { setTokens(r.data); return true }, async () => {
      /* Inside the Telegram Mini App the bot's initData can sign the user in again without a password. */
      const pair = await reauth().catch(() => null)
      if (pair) { setTokens(pair); return true }
      setTokens(null); onSessionLost(); return false
    })
    .finally(() => { refreshing = null })
  return refreshing
}

let onSessionLost = () => {}
/** The auth store registers here: a failed refresh means "sign in again". */
export function onSignedOut(fn: () => void) { onSessionLost = fn }
let reauth: () => Promise<TokenPairOut | null> = async () => null
/** The Telegram Mini App registers a fallback sign-in (POST /auth/telegram/<type>/) for a refresh token that stopped working. */
export function setReauth(fn: () => Promise<TokenPairOut | null>) { reauth = fn }

/** Seconds left on a JWT access token (null when it cannot be read). */
function secondsLeft(jwt: string): number | null {
  try {
    const p = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown }
    return typeof p.exp === 'number' ? p.exp - Date.now() / 1000 : null
  } catch { return null }
}
/** The access token for a request made outside axios (tus video uploads). It is refreshed first when it ends
 *  within a minute: a big upload outlives the 15-minute token. Null when signed out. */
export async function freshAccess(): Promise<string | null> {
  if (refreshing) await refreshing
  if (!tokens) return null
  const left = secondsLeft(tokens.access)
  if (left !== null && left < 60) await refresh()
  return tokens?.access ?? null
}
/** After a 401 outside axios: get a new token pair (one refresh at a time, like the interceptor). */
export const renewAccess = () => refresh()

http.interceptors.response.use(r => r, async (e: AxiosError<ErrorOut>) => {
  const cfg = e.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined
  const status = e.response?.status ?? 0
  const code = e.response?.data?.code
  if (status === 401 && cfg && !cfg._retried && tokens && (code === 'invalid_token' || code === 'not_authenticated') && !cfg.url?.includes('/auth/')) {
    cfg._retried = true
    if (await refresh()) { cfg.headers = { ...cfg.headers, Authorization: `Bearer ${tokens!.access}` }; return http(cfg) }
  }
  throw toApiError(e)
})

function toApiError(e: AxiosError<ErrorOut>): ApiError {
  const r = e.response
  if (!r) return new ApiError(0, 'network', 'Internet aloqasini tekshiring. Maʼlumotlar yoʻqolmaydi, qayta urinib koʻring.')
  const body = r.data
  const wait = Number(r.headers?.['retry-after'])
  const retryAfter = r.status === 429 && Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : null
  if (body && typeof body.code === 'string') return new ApiError(r.status, body.code, body.detail, retryAfter)
  return new ApiError(r.status, `http_${r.status}`, 'Server javob bermadi. Birozdan keyin qayta urinib koʻring.', retryAfter)
}

/* File transfers (chat photos, PDFs, voice) have no fixed time limit: a big PDF on a slow mobile line can take minutes.
   Instead the request is dropped when no bytes have moved for STALL_MS (the caller then retries), and the progress is reported. */
const STALL_MS = 30_000
/** Upload or download with progress (0–100, or null while the size is unknown). Fails like `http` (ApiError) on a stall. */
export async function transfer<T>(cfg: AxiosRequestConfig, onProgress?: (pct: number | null) => void): Promise<T> {
  const ctl = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), STALL_MS) }
  const tick = (e: AxiosProgressEvent) => { arm(); onProgress?.(e.total ? Math.min(100, Math.round((e.loaded / e.total) * 100)) : null) }
  arm()
  try {
    const r = await http.request<T>({ ...cfg, timeout: 0, signal: ctl.signal, onUploadProgress: cfg.data ? tick : undefined, onDownloadProgress: tick })
    return r.data
  } finally { clearTimeout(timer) }
}

/** GET/POST helpers that return the body. */
export const get = <T>(url: string, params?: object) => http.get<T>(url, { params }).then(r => r.data)
export const post = <T>(url: string, body?: unknown) => http.post<T>(url, body).then(r => r.data)
export const put = <T>(url: string, body?: unknown) => http.put<T>(url, body).then(r => r.data)
export const patch = <T>(url: string, body?: unknown) => http.patch<T>(url, body).then(r => r.data)
export const del = <T>(url: string) => http.delete<T>(url).then(r => r.data)
