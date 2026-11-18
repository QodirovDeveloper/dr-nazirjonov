import { useEffect, type RefObject } from 'react'

/**
 * Chat scrolling like messaging apps: while the reader is at (or near) the bottom, keep the newest message in view
 * when anything changes size — a message is sent or edited, the keyboard opens or closes, a banner appears.
 * Someone reading older messages higher up is left where they are.
 */
export function useStickToBottom(ref: RefObject<HTMLElement | null>, on: boolean, key?: unknown) {
  useEffect(() => {
    const el = ref.current
    if (!on || !el || typeof ResizeObserver === 'undefined') return
    let atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    const onScroll = () => { atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }
    const pin = () => { if (atBottom) el.scrollTop = el.scrollHeight }
    const ro = new ResizeObserver(pin)
    ro.observe(el)
    Array.from(el.children).forEach(c => ro.observe(c))
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => { ro.disconnect(); el.removeEventListener('scroll', onScroll) }
  }, [ref, on, key])
}
