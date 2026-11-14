/* Light or dark theme: a per-device choice kept in localStorage (default: dark). */
import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'drn-theme'
const listeners = new Set<() => void>()
function read(): Theme { try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' } }
let current: Theme = read()
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', current === 'dark' ? '#1b1c1f' : '#f4f8fc')
export function setTheme(t: Theme) {
  current = t
  try { localStorage.setItem(KEY, t) } catch { /* private mode: this visit only */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#1b1c1f' : '#f4f8fc')
  listeners.forEach(fn => fn())
}
export const toggleTheme = () => setTheme(current === 'dark' ? 'light' : 'dark')
export function useTheme(): Theme {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => current, () => 'dark')
}
