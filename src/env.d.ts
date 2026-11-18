/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** "mock" (default) or "real" */
  readonly VITE_API_MODE?: string
  /** Backend origin without /api/v1, e.g. https://api.drnazirjonov.memortech.uz */
  readonly VITE_API_URL?: string
  /** WebSocket base incl. /api/v1, e.g. wss://api.drnazirjonov.memortech.uz/api/v1 (Vercel cannot proxy WebSockets) */
  readonly VITE_WS_URL?: string
  /** "app" in the Android/iOS build (vite --mode mobile): no admin pages, staff link on the login page */
  readonly VITE_TARGET?: string
}
interface ImportMeta { readonly env: ImportMetaEnv }
