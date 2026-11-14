/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** "mock" (default) or "real" */
  readonly VITE_API_MODE?: string
  /** Backend origin without /api/v1, e.g. http://169.58.64.85 */
  readonly VITE_API_URL?: string
}
interface ImportMeta { readonly env: ImportMetaEnv }
