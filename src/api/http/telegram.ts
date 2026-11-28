/* The Telegram Mini App on the real backend (openapi.json, tag "Telegram"): sign-in with the bot's initData,
   linking a Telegram account to a clinic account with the password, and the bot's notification settings. */
import axios from 'axios'
import type { MockApi } from '../mock/server'
import type { Session, TelegramAccount, TelegramStatus } from '../types'
import { API_BASE } from '../config'
import { ApiError, del, get, getTokens, patch, post, setTokens } from './client'
import type { TokenPairOut } from './schema'

const session = (): Session => ({ account_type: getTokens()!.account, access_token: getTokens()!.access })

export const telegramSide: MockApi['telegram'] = {
  /** Mini App opened: the saved refresh token first (POST /auth/refresh/), else the bot's initData
   *  (POST /auth/telegram/<type>/: 404 telegram_not_linked, 401 telegram_relogin_required or invalid_telegram_data). */
  signIn: async (account: TelegramAccount, initData: string, saved: string | null) => {
    if (saved) {
      try {
        const pair = (await axios.post<TokenPairOut>(`${API_BASE}/auth/refresh/`, { refresh_token: saved }, { timeout: 15_000 })).data
        if (pair.account_type === account) { setTokens(pair); return session() }
      } catch (e) {
        /* no internet: say so instead of trying the next way; a refused token falls through to initData */
        if (axios.isAxiosError(e) && !e.response) throw new ApiError(0, 'network', 'Internet aloqasini tekshiring. Maʼlumotlar yoʻqolmaydi, qayta urinib koʻring.')
      }
    }
    setTokens(await post<TokenPairOut>(`/auth/telegram/${account}/`, { init_data: initData }))
    return session()
  },
  /** The refresh token to keep in CloudStorage (it changes on every refresh). */
  token: () => getTokens()?.refresh ?? null,
  status: () => get<TelegramStatus>('/me/telegram/'),
  /** POST /me/telegram/: initData from the bot of this account type, and the password (no TOTP code). */
  link: (initData: string, password: string) => post<TelegramStatus>('/me/telegram/', { init_data: initData, password }),
  update: (p: { notify?: boolean; can_write?: boolean }) => patch<TelegramStatus>('/me/telegram/', p),
  unlink: async () => { await del('/me/telegram/'); return { ok: true as const } },
}

/** The Mini App's fallback when a refresh token stops working: the same initData sign-in, outside the axios
 *  interceptors (it runs inside a refresh). Null when Telegram does not sign the user in. */
export async function telegramReauth(account: TelegramAccount, initData: string): Promise<TokenPairOut | null> {
  try { return (await axios.post<TokenPairOut>(`${API_BASE}/auth/telegram/${account}/`, { init_data: initData }, { timeout: 15_000 })).data }
  catch { return null }
}
