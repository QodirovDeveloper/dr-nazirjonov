/* Sign-in on the real backend (/auth/*): the token pair is kept by client.ts. */
import { ApiError, getTokens, post, setTokens } from './client'
import type { PasswordResetIn, RegisterIn, TokenPairOut } from './schema'

export type Account = 'patient' | 'doctor' | 'admin'
/** The spec does not name the "code needed" error; any TOTP-related code without a code sent asks for the second step. */
const needsTotp = (e: unknown, sent?: string) => e instanceof ApiError && !sent && /totp/.test(e.code)

export async function login(account: Account, phone: string, password: string, totp?: string): Promise<'ok' | 'totp'> {
  try {
    setTokens(await post<TokenPairOut>(`/auth/${account}/login/`, { phone, password, totp_code: totp ?? null }))
    return 'ok'
  } catch (e) {
    if (needsTotp(e, totp)) return 'totp'
    throw e
  }
}
export async function register(input: RegisterIn) { setTokens(await post<TokenPairOut>('/auth/patient/register/', input)) }
export async function logout() {
  try { if (getTokens()) await post('/auth/logout/') } finally { setTokens(null) }
}
export const resetPassword = (input: PasswordResetIn) => post('/auth/password/reset/', input)
export const sessionType = (): Account | null => getTokens()?.account ?? null
