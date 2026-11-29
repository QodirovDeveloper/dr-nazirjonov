/* Light or dark theme.
   "Auto" (the default) follows the device: the phone's or the browser's night mode (prefers-color-scheme, which the
   Android app's DayNight theme passes to its WebView), and inside the Telegram Mini App Telegram's own theme. It
   switches the moment the device does. A manual choice (Kunduzgi / Tungi) is kept per device in localStorage.
   index.html applies the same rule before the first paint, so the page never flashes in the wrong colours. */
import { useSyncExternalStore } from 'react'
import { IS_APP } from './platform'

export type Theme = 'dark' | 'light'
export type ThemeMode = 'auto' | Theme
/* A new key: the old "drn-theme" stored dark or light before "auto" existed (dark was only the default then). */
const KEY = 'drn-theme-mode'
/** The page background of each theme (also the browser's theme-color and Telegram's header). */
export const THEME_BG: Record<Theme, string> = { dark: '#1b1c1f', light: '#f4f8fc' }

const listeners = new Set<() => void>()
function readMode(): ThemeMode {
  try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto' } catch { return 'auto' }
}
const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null
let mode: ThemeMode = readMode()
/** Telegram's colour scheme inside the Mini App: it replaces the device setting for "auto". */
let outside: Theme | null = null
const device = (): Theme => outside ?? (media?.matches ? 'dark' : 'light')
let current: Theme = mode === 'auto' ? device() : mode

function paint() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BG[current])
  document.documentElement.dataset.theme = current
  if (IS_APP) {
    /* the phone's status bar: light icons on the dark theme, dark icons on the light one */
    void import('@capacitor/core').then(({ SystemBars, SystemBarsStyle }) =>
      SystemBars.setStyle({ style: current === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light })).catch(() => undefined)
  }
}
function update() {
  const next = mode === 'auto' ? device() : mode
  if (next === current) return
  current = next
  paint()
  listeners.forEach(fn => fn())
}
paint()
/* the device switched (by hand or on a night-mode schedule): an "auto" page follows at once */
if (media && typeof media.addEventListener === 'function') media.addEventListener('change', update)
else media?.addListener?.(update) /* Safari before 14 */

/** "auto", or a manual choice kept on this device. */
export function setThemeMode(m: ThemeMode) {
  mode = m
  try { if (m === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m) } catch { /* private mode: this visit only */ }
  update()
  listeners.forEach(fn => fn())
}
/** Inside the Telegram Mini App: Telegram's colour scheme (and every change of it) is what "auto" follows. */
export function setOutsideTheme(t: Theme | null) { outside = t; update() }
export const currentTheme = () => current
export const themeMode = () => mode
/** Called after every theme change (the Telegram Mini App repaints Telegram's header with it). */
export function onThemeChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export function useTheme(): Theme { return useSyncExternalStore(subscribe, () => current, () => 'dark') }
export function useThemeMode(): ThemeMode { return useSyncExternalStore(subscribe, () => mode, () => 'auto') }
