/* One entry point for data. VITE_API_MODE picks the in-browser mock (default) or the real FastAPI server
   (src/api/http: axios + refresh token). The pages call `api` and never know which one answers.
   Status: the patient side is wired to the real server; the doctor panel follows (step 3). */
import { API_MODE } from './config'
import { ApiError, onRefreshToken, onSignedOut, setReauth } from './http/client'
import { real, subscribeReal } from './http/real'
import { telegramReauth } from './http/telegram'
import { isApiError as isMockError, mock, onMockToken, subscribe, TEST_ADMIN, TEST_LOGIN, TEST_STAFF, VISIT_TIMES } from './mock/server'
import type { TelegramAccount } from './types'

export const IS_MOCK = API_MODE === 'mock'
export const api = IS_MOCK ? mock : real
/** Mock: change events between tabs. Real: a light poll until the WebSocket is wired. */
export const onServerEvent = IS_MOCK ? subscribe : subscribeReal
/** Real server only: a refresh token that no longer works signs the user out. */
export const onSessionExpired = onSignedOut
/** Telegram Mini App: each new session token (the real refresh token changes on every refresh), to keep in CloudStorage. */
export const onSessionToken = IS_MOCK ? onMockToken : onRefreshToken
/** Telegram Mini App on the real server: when the refresh token stops working, sign in again with the bot's initData. */
export function enableTelegramReauth(account: TelegramAccount, initData: string) { if (!IS_MOCK) setReauth(() => telegramReauth(account, initData)) }
export { API_MODE, TEST_ADMIN, TEST_LOGIN, TEST_STAFF, VISIT_TIMES }

/** The user-facing text of any API failure (mock or real: both use { code, detail }). */
export function errorText(e: unknown): string {
  if (isMockError(e)) return e.body.detail
  if (e instanceof ApiError) return e.detail
  return 'Internet aloqasini tekshiring. Maʼlumotlar yoʻqolmaydi, qayta urinib koʻring.'
}
export function errorCode(e: unknown): string | null {
  if (isMockError(e)) return e.body.code
  if (e instanceof ApiError) return e.code
  return null
}
/** The HTTP status of an API failure (0: no answer). */
export function errorStatus(e: unknown): number {
  if (isMockError(e)) return e.status
  if (e instanceof ApiError) return e.status
  return 0
}
/** 429: how long to wait, in seconds, when the server said so (Retry-After). */
export function retryAfter(e: unknown): number | null { return e instanceof ApiError ? e.retryAfter : null }
