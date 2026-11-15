/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** "mock" (default) or "real" */
  readonly VITE_API_MODE?: string
  /** Backend origin without /api/v1, e.g. http://169.58.64.85 */
  readonly VITE_API_URL?: string
  /** "app" in the Android/iOS build (vite --mode mobile): no admin pages, staff link on the login page */
  readonly VITE_TARGET?: string
}
interface ImportMeta { readonly env: ImportMetaEnv }
