/* Phone notifications for a new chat message.
   App (Android): the WebView has no `Notification`, so the local-notifications plugin shows them while the app is alive
   (open or in the background). A closed app gets nothing until FCM push is set up on the server.
   Web: the browser's Notification, only while the tab is open. Both show only if the user allowed it, and never the
   message text: "Yangi xabar" and who wrote (a diagnosis must not show on a lock screen). */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { IS_APP } from './platform'

export type NotifyPerm = 'granted' | 'denied' | 'default' | 'unsupported'

/* The plugin is a proxy that answers every property, `then` too: a promise must never resolve to it directly. */
const LN = () => import('@capacitor/local-notifications').then(m => ({ ln: m.LocalNotifications }))
const fromPlugin = (s: string): NotifyPerm => (s === 'granted' ? 'granted' : s === 'denied' ? 'denied' : 'default')

let known: NotifyPerm | null = null
export async function notifyPerm(): Promise<NotifyPerm> {
  if (IS_APP) { try { known = fromPlugin((await (await LN()).ln.checkPermissions()).display) } catch { known = 'unsupported' } return known }
  known = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  return known
}

/** Asks the phone (or browser) for permission; returns the answer. */
export async function askNotify(): Promise<NotifyPerm> {
  if (IS_APP) {
    try {
      const { ln } = await LN()
      known = fromPlugin((await ln.requestPermissions()).display)
      if (known === 'granted') await channel()
    } catch { known = 'unsupported' }
    return known
  }
  if (typeof Notification === 'undefined') return (known = 'unsupported')
  return (known = await Notification.requestPermission())
}

/** The current permission for a page (re-checked when the user comes back from the phone's settings). */
export function useNotifyPerm(): NotifyPerm | null {
  const [p, setP] = useState<NotifyPerm | null>(known)
  useEffect(() => {
    let alive = true
    const check = () => { void notifyPerm().then(v => { if (alive) setP(v) }) }
    check()
    document.addEventListener('visibilitychange', check)
    return () => { alive = false; document.removeEventListener('visibilitychange', check) }
  }, [])
  return p
}

let made = false
async function channel() {
  if (made) return
  made = true
  try { await (await LN()).ln.createChannel({ id: 'chat', name: 'Chat xabarlari', description: 'Shifokor yoki bemordan yangi xabar', importance: 4, visibility: 0, vibration: true }) } catch { made = false }
}

const shown = new Set<string>()
/** 31-bit id from the chat and the message number, so the same message never shows twice. */
const idOf = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) || 1 }

/** Shows "Yangi xabar" unless that chat is open in front of the user. path: the chat page the tap opens. */
export async function notifyMessage(cid: string, seq: number, from: string, path: string): Promise<void> {
  const key = `${cid}:${seq}`
  if (shown.has(key)) return
  if (document.visibilityState === 'visible' && location.pathname === path) return
  if ((await notifyPerm()) !== 'granted') return
  shown.add(key)
  const title = from || 'Dr Nazirjonov'
  try {
    if (IS_APP) {
      await channel()
      await (await LN()).ln.schedule({ notifications: [{ id: idOf(key), title, body: 'Yangi xabar', channelId: 'chat', group: cid, extra: { path }, isExactNotification: false }] })
    } else {
      const n = new Notification(title, { body: 'Yangi xabar', tag: key, icon: '/favicon.svg' })
      n.onclick = () => { window.focus(); window.dispatchEvent(new CustomEvent('drn-open', { detail: path })); n.close() }
    }
  } catch { shown.delete(key) }
}

/** Opens the chat when a notification is tapped. Renders nothing. */
export function NotifyTaps() {
  const nav = useNavigate()
  useEffect(() => {
    const go = (e: Event) => { const p = (e as CustomEvent<string>).detail; if (p) nav(p) }
    window.addEventListener('drn-open', go)
    let remove: (() => void) | undefined
    let alive = true
    if (IS_APP) {
      void LN().then(({ ln }) => ln.addListener('localNotificationActionPerformed', a => {
        const p = (a.notification.extra as { path?: string } | undefined)?.path
        if (p) nav(p)
      })).then(h => { if (alive) remove = () => void h.remove(); else void h.remove() })
    }
    return () => { alive = false; window.removeEventListener('drn-open', go); remove?.() }
  }, [nav])
  return null
}
