/* Android app: while a video lesson is open the window is marked secure (FLAG_SECURE): screenshots, screen
   recordings and casting show black, and the recent-apps preview is blank. Native side:
   android/app/src/main/java/uz/drnazirjonov/app/SecureScreenPlugin.java.
   A web page cannot forbid screen capture, and iOS has no such switch: there the moving watermark is the guard. */
import { registerPlugin } from '@capacitor/core'
import { IS_APP } from './platform'

interface SecureScreenPlugin { enable(): Promise<void>; disable(): Promise<void> }
/* never returned from an async function: a Capacitor plugin object answers .then */
const native = IS_APP ? registerPlugin<SecureScreenPlugin>('SecureScreen') : null
let guarded = false
/* the flag lives on the native window, not in this page: a reload while a lesson was open would leave it on */
void native?.disable().catch(() => undefined)

/** On while the lesson player is open, off when it closes. Does nothing outside the Android app. */
export function guardScreen(on: boolean) {
  if (!native || on === guarded) return
  guarded = on
  void (on ? native.enable() : native.disable()).catch(() => { /* a platform without it (iOS) */ })
}
