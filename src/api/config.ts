/* Where the data comes from. Set in .env.local (see .env.example); mock and real data never mix. */
export type ApiMode = 'mock' | 'real'
export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'real' ? 'real' : 'mock'
/** Empty = same origin: on Vercel /api/* is proxied to the server (vercel.json), so the HTTPS page never calls plain HTTP. */
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')
export const API_BASE = `${API_ORIGIN}/api/v1`
/** WebSocket base (…/api/v1). VITE_WS_URL wins (needed on Vercel: its /api proxy cannot carry WebSockets); else the API origin as ws(s). */
export const WS_BASE = (import.meta.env.VITE_WS_URL ?? '').replace(/\/+$/, '') || (API_ORIGIN ? `${API_ORIGIN.replace(/^http/, 'ws')}/api/v1` : '')
/** The server's `image` link as an <img src>: absolute links stay, paths get the API origin (on Vercel the /api proxy). */
export const assetUrl = (u: string | null | undefined): string | null => !u ? null : /^(https?:|data:|blob:)/.test(u) ? u : `${API_ORIGIN}${u.startsWith('/') ? '' : '/'}${u}`
