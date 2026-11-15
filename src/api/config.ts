/* Where the data comes from. Set in .env.local (see .env.example); mock and real data never mix. */
export type ApiMode = 'mock' | 'real'
export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'real' ? 'real' : 'mock'
/** Empty = same origin: on Vercel /api/* is proxied to the server (vercel.json), so the HTTPS page never calls plain HTTP. */
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')
export const API_BASE = `${API_ORIGIN}/api/v1`
