import { useSyncExternalStore } from 'react'

/** ph < 768 ≤ tb < 1024 ≤ lp — the same three layouts the approved prototype draws. */
export type DeviceClass = 'ph' | 'tb' | 'lp'

const qTb = '(min-width: 768px)'
const qLp = '(min-width: 1024px)'

function read(): DeviceClass {
  if (typeof window === 'undefined') return 'ph'
  if (window.matchMedia(qLp).matches) return 'lp'
  if (window.matchMedia(qTb).matches) return 'tb'
  return 'ph'
}
function subscribe(cb: () => void) {
  const a = window.matchMedia(qTb), b = window.matchMedia(qLp)
  a.addEventListener('change', cb); b.addEventListener('change', cb)
  return () => { a.removeEventListener('change', cb); b.removeEventListener('change', cb) }
}
export function useDevice(): DeviceClass {
  return useSyncExternalStore(subscribe, read, () => 'ph')
}
