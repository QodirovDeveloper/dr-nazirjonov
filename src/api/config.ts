/* Where the data comes from. Set in .env.local (see .env.example); mock and real data never mix. */
export type ApiMode = 'mock' | 'real'
export const API_MODE: ApiMode = import.meta.env.VITE_API_MODE === 'real' ? 'real' : 'mock'
export const API_ORIGIN = (import.meta.env.VITE_API_URL ?? 'http://169.58.64.85').replace(/\/+$/, '')
export const API_BASE = `${API_ORIGIN}/api/v1`
