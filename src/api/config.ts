/* Where the data comes from. Set in .env.local (see .env.example); mock and real data never mix. */
export type ApiMode = 'mock' | 'real'
export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'real' ? 'real' : 'mock'
/** The API host (https://api.drnazirjonov.memortech.uz in .env.production and .env.mobile). Empty = same origin,
 *  through the /api proxy in vercel.json — kept only as a fallback: it is about 25 times slower for files. */
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')
export const API_BASE = `${API_ORIGIN}/api/v1`
/** WebSocket base (…/api/v1). VITE_WS_URL wins (needed on Vercel: its /api proxy cannot carry WebSockets); else the API origin as ws(s). */
export const WS_BASE = (import.meta.env.VITE_WS_URL ?? '').replace(/\/+$/, '') || (API_ORIGIN ? `${API_ORIGIN.replace(/^http/, 'ws')}/api/v1` : '')
/** The server's `image` link as an <img src>: absolute links stay, paths get the API origin (on Vercel the /api proxy). */
export const assetUrl = (u: string | null | undefined): string | null => !u ? null : /^(https?:|data:|blob:)/.test(u) ? u : `${API_ORIGIN}${u.startsWith('/') ? '' : '/'}${u}`
