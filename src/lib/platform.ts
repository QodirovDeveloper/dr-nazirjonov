/** True in the Android/iOS build (Capacitor, `vite build --mode mobile`). The web build leaves it false.
 *  Vite replaces the value at build time, so code behind `!IS_APP` is dropped from the app bundle. */
export const IS_APP = import.meta.env.VITE_TARGET === 'app'

/** Where the login (mock session, real token pair) is kept. In the browser: per tab, gone when the tab closes.
 *  In the app: localStorage, so closing the app does not sign the user out (the app's storage is private to it).
 *  Before the real server goes live in the app, move the refresh token to Keychain/Keystore. */
export function loginStore(): Storage { return IS_APP ? localStorage : sessionStorage }
