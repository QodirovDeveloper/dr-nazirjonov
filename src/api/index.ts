/* One entry point for data. VITE_API_MODE picks the in-browser mock (default) or the real FastAPI server
   (src/api/http: axios + refresh token). The pages call `api` and never know which one answers.
   Status: the patient side is wired to the real server; the doctor panel follows (step 3). */
import { API_MODE } from './config'
import { ApiError, onSignedOut } from './http/client'
import { real, subscribeReal } from './http/real'
import { isApiError as isMockError, mock, subscribe, TEST_ADMIN, TEST_LOGIN, TEST_STAFF, VISIT_TIMES } from './mock/server'

export const IS_MOCK = API_MODE === 'mock'
export const api = IS_MOCK ? mock : real
/** Mock: change events between tabs. Real: a light poll until the WebSocket is wired. */
export const onServerEvent = IS_MOCK ? subscribe : subscribeReal
/** Real server only: a refresh token that no longer works signs the user out. */
export const onSessionExpired = onSignedOut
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
