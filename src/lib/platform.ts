/** True in the Android/iOS build (Capacitor, `vite build --mode mobile`). The web build leaves it false.
 *  Vite replaces the value at build time, so code behind `!IS_APP` is dropped from the app bundle. */
export const IS_APP = import.meta.env.VITE_TARGET === 'app'
