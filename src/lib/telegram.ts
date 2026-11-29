/* Telegram Mini App: this site opened from one of the clinic's two bots.
     patients — @drnazirjonovbot  → https://dr-nazirjonov.vercel.app/tg/patient
     doctors  — @drnazirjonov_bot → https://dr-nazirjonov.vercel.app/tg/doctor
   The admin never signs in here. telegram-web-app.js is loaded only for such a tab, so the website and the phone
   app do not change. Order on every open (the backend's guide, docs/TELEGRAM-FRONTEND.md):
     ready() → the refresh token saved in CloudStorage → POST /auth/refresh/ (the new pair is written back at once)
     → else POST /auth/telegram/<type>/ with initData → 404 telegram_not_linked / 401 telegram_relogin_required
     → the password page: POST /auth/<type>/login/, then POST /me/telegram/ {init_data, password}
     → requestWriteAccess → PATCH /me/telegram/ {can_write: true}. */
import { create } from 'zustand'
import { api, enableTelegramReauth, errorCode, errorStatus, errorText, onSessionToken, retryAfter } from '../api'
import type { TelegramAccount } from '../api/types'
import { IS_APP } from './platform'
import { currentTheme, onThemeChange, setOutsideTheme, THEME_BG } from './theme'

export const TG_BOTS: Record<TelegramAccount, string> = { patient: 'drnazirjonovbot', doctor: 'drnazirjonov_bot' }
export const botLink = (bot: string) => `https://t.me/${bot}`

/* ---------- the part of Telegram.WebApp this site uses (core.telegram.org/bots/webapps) ---------- */
interface TgButton { show(): void; hide(): void; onClick(fn: () => void): void; offClick(fn: () => void): void }
type Done<T> = (error: string | null, value?: T) => void
interface TgCloudStorage {
  setItem(key: string, value: string, cb?: Done<boolean>): void
  getItem(key: string, cb: Done<string>): void
  removeItem(key: string, cb?: Done<boolean>): void
}
export interface TgUser { id: number; first_name?: string; last_name?: string; username?: string }
export interface TgWebApp {
  initData: string
  initDataUnsafe: { user?: TgUser }
  version: string
  platform: string
  colorScheme: 'light' | 'dark'
  isVersionAtLeast(version: string): boolean
  ready(): void
  expand(): void
  close(): void
  setHeaderColor(color: string): void
  setBackgroundColor(color: string): void
  setBottomBarColor?(color: string): void
  disableVerticalSwipes?(): void
  requestWriteAccess?(cb?: (granted: boolean) => void): void
  openTelegramLink(url: string): void
  onEvent(event: string, fn: () => void): void
  offEvent(event: string, fn: () => void): void
  BackButton: TgButton
  CloudStorage: TgCloudStorage
}
declare global { interface Window { Telegram?: { WebApp?: TgWebApp } } }

/* ---------- which Mini App this tab is ---------- */
const KIND_KEY = 'drn-tg-kind'
const SHIM_KEY = 'drn-tg-shim'
function readKind(): TelegramAccount | null {
  if (IS_APP) return null
  const m = location.pathname.match(/^\/tg\/(patient|doctor)\/?$/)
  try {
    if (m) { sessionStorage.setItem(KIND_KEY, m[1]); return m[1] as TelegramAccount }
    const k = sessionStorage.getItem(KIND_KEY)
    return k === 'patient' || k === 'doctor' ? k : null
  } catch { return m ? m[1] as TelegramAccount : null }
}
/** From /tg/patient or /tg/doctor; kept for reloads inside the Mini App (a payment page comes back to this tab). */
export const TG_KIND: TelegramAccount | null = readKind()
/** Telegram.WebApp once prepareTelegram() found the page inside Telegram; null on the website and in the phone app. */
export let TG: TgWebApp | null = null
/** The Telegram user, for showing only: nothing from initDataUnsafe is ever sent to the server. */
export const tgUser = (): TgUser | null => TG?.initDataUnsafe?.user ?? null

function loadScript(src: string, ms = 10_000): Promise<void> {
  return new Promise(resolve => {
    const s = document.createElement('script')
    const done = () => { clearTimeout(timer); resolve() }
    const timer = setTimeout(done, ms)
    s.src = src
    s.onload = done
    s.onerror = done
    document.head.appendChild(s)
  })
}

/** Before the first render, in a Mini App tab only: Telegram's script, then the page set up for Telegram. */
export async function prepareTelegram(): Promise<void> {
  if (!TG_KIND) return
  if (import.meta.env.DEV) {
    /* development: ?tgshim stands in for Telegram in a normal browser (lib/tgShim.ts); ?tgshim=<number> picks the Telegram user */
    const q = new URLSearchParams(location.search)
    try { if (q.has('tgshim')) sessionStorage.setItem(SHIM_KEY, q.get('tgshim') || '1') } catch { /* ignore */ }
    let shim: string | null = null
    try { shim = sessionStorage.getItem(SHIM_KEY) } catch { /* ignore */ }
    if (shim) (await import('./tgShim')).installTelegramShim(TG_KIND, shim)
  }
  if (!window.Telegram?.WebApp) await loadScript('https://telegram.org/js/telegram-web-app.js')
  const w = window.Telegram?.WebApp
  if (!w?.initData) return /* opened outside Telegram: App shows where to open it */
  TG = w
  w.ready()
  w.expand()
  /* a swipe down in a long chat scrolls it instead of closing the Mini App */
  if (w.isVersionAtLeast('7.7')) w.disableVerticalSwipes?.()
  /* "auto" follows Telegram's own theme here (a manual choice in the profile still wins) */
  const follow = () => setOutsideTheme(w.colorScheme === 'light' ? 'light' : 'dark')
  follow()
  w.onEvent('themeChanged', follow)
  paint()
  onThemeChange(paint)
  enableTelegramReauth(TG_KIND, w.initData)
  onSessionToken(t => { if (persist) void saveToken(t) })
}
/** Telegram's header and background in the page's own colors. */
function paint() {
  const w = TG
  if (!w) return
  const c = THEME_BG[currentTheme()]
  try {
    if (w.isVersionAtLeast('6.9')) w.setHeaderColor(c)
    if (w.isVersionAtLeast('6.1')) w.setBackgroundColor(c)
    if (w.isVersionAtLeast('7.10')) w.setBottomBarColor?.(c)
  } catch { /* an older Telegram keeps its own colors */ }
}

/** Opened outside Telegram: drop the Mini App mark of this tab and open the website. */
export function leaveTelegramMode() {
  try { sessionStorage.removeItem(KIND_KEY); sessionStorage.removeItem(SHIM_KEY) } catch { /* ignore */ }
  location.replace('/')
}
/** A t.me link: inside Telegram without leaving the Mini App. */
export function openBot(bot: string) {
  if (TG) TG.openTelegramLink(botLink(bot))
  else window.open(botLink(bot), '_blank', 'noopener')
}

/* ---------- the session kept in CloudStorage ---------- */
/* One key per device: CloudStorage is shared by every Telegram app of the user (phone, desktop), and two devices
   refreshing one token would send an old one, which closes every session of the account. The device id lives in
   this WebView's localStorage; a device without it simply signs in with initData again. */
const DEVICE_KEY = 'drn-tg-device'
const LOCAL_TOKEN = 'drn-tg-session'
function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY)
    if (!id || !/^[a-f0-9]{16}$/.test(id)) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')
      localStorage.setItem(DEVICE_KEY, id)
    }
    return id
  } catch { return 'shared' }
}
const tokenKey = () => `session_${deviceId()}`
/** CloudStorage arrived in Bot API 6.9; an older Telegram keeps the token in the WebView instead. */
const cloud = () => (TG && TG.isVersionAtLeast('6.9') ? TG.CloudStorage : null)
/* Writes go one after another, in the order the tokens came. */
let queue: Promise<void> = Promise.resolve()

function savedToken(): Promise<string | null> {
  const c = cloud()
  if (!c) { try { return Promise.resolve(localStorage.getItem(LOCAL_TOKEN)) } catch { return Promise.resolve(null) } }
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), 6000)
    try { c.getItem(tokenKey(), (err, v) => { clearTimeout(timer); resolve(err ? null : v || null) }) } catch { clearTimeout(timer); resolve(null) }
  })
}
function saveToken(v: string | null): Promise<void> {
  queue = queue.then(() => new Promise<void>(resolve => {
    const c = cloud()
    if (!c) {
      try { if (v) localStorage.setItem(LOCAL_TOKEN, v); else localStorage.removeItem(LOCAL_TOKEN) } catch { /* ignore */ }
      resolve(); return
    }
    const timer = setTimeout(resolve, 6000)
    const done = () => { clearTimeout(timer); resolve() }
    try { if (v) c.setItem(tokenKey(), v, done); else c.removeItem(tokenKey(), done) } catch { done() }
  }))
  return queue
}
/* CloudStorage keeps a session only once Telegram is linked to it; a password session that could not be linked stays in this tab. */
let persist = false

/* ---------- open, link, unlink ---------- */
/** How the Mini App opened: signed in, the password page (link: first time; relogin: a doctor's 30-day check),
 *  initData too old (reopen), or a failure to show with a retry. */
export type TgGate = 'ok' | 'link' | 'relogin' | 'reopen' | 'error'
export const useTgGate = create<{ gate: TgGate | null; error: string | null }>(() => ({ gate: null, error: null }))

const waitText = (s: number | null) => s ? `Juda koʻp urinish. ${s} soniyadan keyin qayta urinib koʻring.` : 'Juda koʻp urinish. Birozdan keyin qayta urinib koʻring.'
/** A failure as the user reads it (429 with the wait from Retry-After when the browser may read it). */
export function tgErrorText(e: unknown): string {
  const c = errorCode(e)
  if (c === 'invalid_telegram_data') return 'Telegram maʼlumoti eskirgan. Mini Appni yopib, qayta oching.'
  if (c === 'telegram_already_linked') return 'Bu Telegram boshqa hisobga ulangan. Oʻsha hisobning profilida Telegramni uzing yoki klinika adminiga murojaat qiling.'
  if (errorStatus(e) === 429) return waitText(retryAfter(e))
  return errorText(e)
}

/** Called by the auth store's boot: the saved session first, then initData. Leaves a session, or the gate to show. */
export async function telegramSignIn(): Promise<void> {
  if (!TG || !TG_KIND) return
  /* a reload inside the Mini App still has this tab's own pair, which is never older than the saved one */
  const saved = api.telegram.token() ?? await savedToken()
  persist = true /* every new pair (refresh or initData sign-in) is written the moment it arrives */
  try {
    await api.telegram.signIn(TG_KIND, TG.initData, saved)
    useTgGate.setState({ gate: 'ok', error: null })
  } catch (e) {
    persist = false
    const c = errorCode(e)
    const known = c === 'telegram_not_linked' || c === 'telegram_relogin_required' || c === 'invalid_telegram_data'
    if (known && saved) await saveToken(null) /* the saved token did not work: do not send it again */
    if (c === 'telegram_not_linked') useTgGate.setState({ gate: 'link', error: null })
    else if (c === 'telegram_relogin_required') useTgGate.setState({ gate: 'relogin', error: null })
    else if (c === 'invalid_telegram_data') useTgGate.setState({ gate: 'reopen', error: null })
    else useTgGate.setState({ gate: 'error', error: tgErrorText(e) })
  }
}

/** After a password sign-in (or registration) inside the Mini App: tie this Telegram to the account, keep the
 *  session in CloudStorage, and ask Telegram to let the bot write. Throws like POST /me/telegram/. */
export async function linkTelegram(password: string): Promise<void> {
  if (!TG) return
  await api.telegram.link(TG.initData, password)
  persist = true
  await saveToken(api.telegram.token())
  useTgGate.setState({ gate: 'ok', error: null })
  void allowBotMessages()
}

/** requestWriteAccess; when granted, PATCH /me/telegram/ {can_write: true}. True when the bot may write. */
export async function allowBotMessages(): Promise<boolean> {
  const w = TG
  if (!w?.requestWriteAccess || !w.isVersionAtLeast('6.9')) return false
  const granted = await new Promise<boolean>(resolve => { try { w.requestWriteAccess!(g => resolve(!!g)) } catch { resolve(false) } })
  if (!granted) return false
  try { await api.telegram.update({ can_write: true }); return true } catch { return false }
}

/** Unlinked from inside the Mini App: the saved session goes (sign-out clears it too, through the token listener). */
export async function forgetTelegramSession(): Promise<void> {
  persist = false
  await saveToken(null)
}
