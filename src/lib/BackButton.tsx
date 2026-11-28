import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { IS_APP } from './platform'
import { TG } from './telegram'

/** Start pages: Android back leaves the app from here (the app stays in memory, like other apps). */
const START = new Set(['/', '/login', '/doctor'])
/** Open layers that close on Escape: a dialog, sheet or menu, message editing, a full-screen video lesson. */
const LAYERS = '.ovl, .menu, .editbar, .viewer, .vp-full, .vp-pop'

/**
 * Android back button inside the app, and Telegram's back button inside the Mini App, in this order:
 * 1. an open dialog, sheet or menu closes, message editing stops, or a full-screen video lesson shrinks (all on Escape);
 * 2. otherwise the previous page opens;
 * 3. on a start page, or with no page to go back to: Android puts the app in the background; Telegram hides the button there.
 * Renders nothing; does nothing on the website.
 */
export function BackButton({ home }: { home: string }) {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const state = useRef({ pathname, home })
  state.current = { pathname, home }

  useEffect(() => {
    if (!IS_APP && !TG) return
    const atStart = () => { const { pathname: path, home: start } = state.current; return START.has(path) || path === start }
    /** Steps 1–2; false when nothing is left to go back to. */
    const back = (): boolean => {
      if (document.querySelector(LAYERS)) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        return true
      }
      if (atStart()) return false
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
      if (idx > 0) nav(-1)
      else nav(state.current.home, { replace: true })
      return true
    }
    const tg = TG
    if (tg) {
      const onTap = () => { back() }
      tg.BackButton.onClick(onTap)
      return () => tg.BackButton.offClick(onTap)
    }
    let remove: (() => void) | undefined
    let alive = true
    import('@capacitor/app').then(({ App }) => {
      const handle = App.addListener('backButton', () => { if (!back()) App.minimizeApp() })
      handle.then(h => { if (alive) remove = () => h.remove(); else h.remove() })
    })
    return () => { alive = false; remove?.() }
  }, [nav])

  /* Telegram: the button shows on inner pages only (on a start page Telegram's own "Close" stays) */
  useEffect(() => {
    if (!TG) return
    if (START.has(pathname) || pathname === home) TG.BackButton.hide()
    else TG.BackButton.show()
  }, [pathname, home])

  return null
}
