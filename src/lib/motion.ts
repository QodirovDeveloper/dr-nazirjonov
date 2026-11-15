/** Shared motion settings. Durations and easings match the CSS tokens in tokens.css. */

/** Quick, settled spring for things that slide between places (the menu pill). */
export const SPRING = { type: 'spring', stiffness: 560, damping: 42, mass: 0.8 } as const

/** Sheets and drawers: slides in fast and settles without a bounce. */
export const SHEET_SPRING = { type: 'spring', stiffness: 420, damping: 40, mass: 0.9 } as const

/** List rows: they slide to their new place when rows above them come or go. */
export const ROW_SPRING = { type: 'spring', stiffness: 500, damping: 44, mass: 0.8 } as const

/** Chat bubbles and the payment badge: a quick pop that settles at once. */
export const POP_SPRING = { type: 'spring', stiffness: 520, damping: 34, mass: 0.7 } as const

export const EASE_OUT = 'cubic-bezier(.22,1,.36,1)'
export const DUR_PAGE = 260

export function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

const depth = (path: string) => path.split('/').filter(Boolean).length

let last: { path: string; tab: number } | null = null

/**
 * Slides a page in when the route changes: sideways towards the tab the user picked,
 * from the right when going deeper, from the left when going back up.
 * Uses the browser's own Web Animations API, so it costs no bundle size.
 */
export function enterPage(node: HTMLElement | null, path: string, tab: number) {
  const prev = last
  last = { path, tab }
  if (!node || !prev || prev.path === path || reducedMotion()) return
  let dx = 0
  if (tab >= 0 && prev.tab >= 0 && tab !== prev.tab) dx = tab > prev.tab ? 1 : -1
  else { const d = depth(path) - depth(prev.path); dx = d > 0 ? 1 : d < 0 ? -1 : 0 }
  node.animate(
    [{ opacity: 0, transform: `translate3d(${dx * 18}px, ${dx ? 0 : 8}px, 0)` }, { opacity: 1, transform: 'none' }],
    { duration: DUR_PAGE, easing: EASE_OUT },
  )
}
