import { useSyncExternalStore } from 'react'

/** ph < 768 ≤ tb < 1024 ≤ lp — the same three layouts the approved prototype draws. */
export type DeviceClass = 'ph' | 'tb' | 'lp'

const qTb = '(min-width: 768px)'
const qLp = '(min-width: 1024px)'

function measure(): DeviceClass {
  if (typeof window === 'undefined') return 'ph'
  if (window.matchMedia(qLp).matches) return 'lp'
  if (window.matchMedia(qTb).matches) return 'tb'
  return 'ph'
}
/** While a video is full screen the layout stays as it was: turning the phone sideways would otherwise switch the
 *  phone layout to the tablet one, re-mount the page and drop the browser's full screen. */
let frozen: DeviceClass | null = null
const listeners = new Set<() => void>()
export function freezeDevice(on: boolean) {
  frozen = on ? (frozen ?? measure()) : null
  if (!on) listeners.forEach(fn => fn())
}
function read(): DeviceClass { return frozen ?? measure() }
function subscribe(cb: () => void) {
  const a = window.matchMedia(qTb), b = window.matchMedia(qLp)
  a.addEventListener('change', cb); b.addEventListener('change', cb); listeners.add(cb)
  return () => { a.removeEventListener('change', cb); b.removeEventListener('change', cb); listeners.delete(cb) }
}
export function useDevice(): DeviceClass {
  return useSyncExternalStore(subscribe, read, () => 'ph')
}
