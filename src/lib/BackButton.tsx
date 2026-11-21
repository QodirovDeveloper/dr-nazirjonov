import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { IS_APP } from './platform'

/** Start pages: Android back leaves the app from here (the app stays in memory, like other apps). */
const START = new Set(['/', '/login', '/doctor'])

/**
 * Android back button inside the app, in this order:
 * 1. an open dialog, sheet or menu closes, message editing stops, or a full-screen video lesson shrinks (all on Escape);
 * 2. otherwise the previous page opens;
 * 3. on a start page, or with no page to go back to, the app goes to the background.
 * Renders nothing; does nothing on the web.
 */
export function BackButton({ home }: { home: string }) {
  const nav = useNavigate()
  const { pathname } = useLocation()
  const state = useRef({ pathname, home })
  state.current = { pathname, home }

  useEffect(() => {
    if (!IS_APP) return
    let remove: (() => void) | undefined
    let alive = true
    import('@capacitor/app').then(({ App }) => {
      const handle = App.addListener('backButton', () => {
        if (document.querySelector('.ovl, .menu, .editbar, .viewer, .vp-full, .vp-pop')) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
          return
        }
        const { pathname: path, home: start } = state.current
        if (START.has(path) || path === start) { App.minimizeApp(); return }
        const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
        if (idx > 0) nav(-1)
        else nav(start, { replace: true })
      })
      handle.then(h => { if (alive) remove = () => h.remove(); else h.remove() })
    })
    return () => { alive = false; remove?.() }
  }, [nav])

  return null
}
