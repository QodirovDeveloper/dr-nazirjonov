/* Development only (prepareTelegram loads it under import.meta.env.DEV, so the production build leaves it out):
   a stand-in for Telegram.WebApp to try the Mini App in a normal browser.
     http://localhost:<port>/tg/patient?tgshim     — Telegram user 700000001
     http://localhost:<port>/tg/doctor?tgshim=42   — Telegram user 42
   CloudStorage is kept in localStorage, requestWriteAccess says yes, and BackButton is a small button in the corner.
   The mock server accepts this initData; the real server answers 401 invalid_telegram_data (it checks the bot's signature). */
import type { TelegramAccount } from '../api/types'
import type { TgUser, TgWebApp } from './telegram'

export function installTelegramShim(kind: TelegramAccount, pick: string) {
  const id = /^\d+$/.test(pick) ? Number(pick) : kind === 'patient' ? 700000001 : 700000002
  const user: TgUser = { id, first_name: 'Sinov', last_name: kind === 'patient' ? 'Bemor' : 'Shifokor', username: `sinov_${id}` }
  /* like Telegram's own string (the hash here signs nothing) */
  const initData = new URLSearchParams({ query_id: `AAshim${id}`, user: JSON.stringify(user), auth_date: String(Math.floor(Date.now() / 1000)), hash: 'shim' }).toString()
  const cloudKey = (k: string) => `drn-tgshim-cloud-${kind}-${id}-${k}`
  const handlers = new Set<() => void>()
  /* Telegram events (themeChanged); window.__tgshimScheme('light' | 'dark') plays a theme switch in Telegram */
  const events = new Map<string, Set<() => void>>()
  let back: HTMLButtonElement | null = null
  const showBack = (on: boolean) => {
    if (on && !back) {
      back = document.createElement('button')
      back.textContent = '‹ Telegram: orqaga'
      back.setAttribute('data-tgshim', 'back')
      back.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9999;padding:6px 10px;border-radius:8px;border:0;background:#2aabee;color:#fff;font:600 12px system-ui;cursor:pointer'
      back.onclick = () => handlers.forEach(fn => fn())
      document.body.appendChild(back)
    }
    if (!on && back) { back.remove(); back = null }
  }
  const webApp: TgWebApp = {
    initData,
    initDataUnsafe: { user },
    version: '8.0',
    platform: 'shim',
    colorScheme: 'dark',
    isVersionAtLeast: () => true,
    ready: () => undefined,
    expand: () => undefined,
    close: () => { document.title = 'Telegram: closed'; console.info('[tgshim] close()') },
    setHeaderColor: () => undefined,
    setBackgroundColor: () => undefined,
    setBottomBarColor: () => undefined,
    disableVerticalSwipes: () => undefined,
    requestWriteAccess: cb => { setTimeout(() => cb?.(true), 300) },
    openTelegramLink: url => { window.open(url, '_blank', 'noopener') },
    onEvent: (e, fn) => { if (!events.has(e)) events.set(e, new Set()); events.get(e)!.add(fn) },
    offEvent: (e, fn) => { events.get(e)?.delete(fn) },
    BackButton: { show: () => showBack(true), hide: () => showBack(false), onClick: fn => { handlers.add(fn) }, offClick: fn => { handlers.delete(fn) } },
    CloudStorage: {
      setItem: (k, v, cb) => { localStorage.setItem(cloudKey(k), v); cb?.(null, true) },
      getItem: (k, cb) => { cb(null, localStorage.getItem(cloudKey(k)) ?? '') },
      removeItem: (k, cb) => { localStorage.removeItem(cloudKey(k)); cb?.(null, true) },
    },
  }
  window.Telegram = { WebApp: webApp }
  ;(window as unknown as { __tgshimScheme: (s: 'light' | 'dark') => void }).__tgshimScheme = s => {
    webApp.colorScheme = s
    events.get('themeChanged')?.forEach(fn => fn())
  }
}
