/* Telegram Mini App pages (lib/telegram.ts): the password sign-in that links Telegram to an account, the screens
   for an open that failed, the page for /tg/... opened outside Telegram, and the Telegram block of the profiles. */
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { api, errorCode, errorText } from '../api'
import type { TelegramAccount, TelegramStatus } from '../api/types'
import { toE164 } from '../lib/format'
import { allowBotMessages, botLink, forgetTelegramSession, leaveTelegramMode, linkTelegram, openBot, TG, TG_BOTS, TG_KIND, tgErrorText, tgUser, useTgGate } from '../lib/telegram'
import { toast, useAuth } from '../stores/app'
import { Icon } from '../ui/Icon'
import { Button, Empty, Note, PasswordField, PhoneField, Switch } from '../ui/kit'
import { Overlay } from '../ui/Overlay'
import { AuthWrap, TOTP_OFF } from './auth'

const tgName = () => { const u = tgUser(); return u ? [u.first_name, u.last_name].filter(Boolean).join(' ') + (u.username ? ` · @${u.username}` : '') : '' }

/** /login and /staff/login inside the Mini App: phone and password once, then this Telegram opens the account by itself. */
export function TgLink() {
  const nav = useNavigate()
  const tgLink = useAuth(s => s.tgLink)
  const doctor = TG_KIND === 'doctor'
  const [phone, setPhone] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<{ phone?: string; pw?: string; lock?: string; other?: string }>({})
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (phone.length !== 9) { setErr({ phone: '9 ta raqam kiriting.' }); return }
    if (!pw) { setErr({ pw: 'Parolni kiriting.' }); return }
    setBusy(true); setErr({})
    try {
      const r = await tgLink(toE164(phone), pw)
      if (r === 'totp') { setErr({ other: TOTP_OFF }); return }
      nav(doctor ? '/doctor' : '/', { replace: true })
    } catch (ex) {
      const c = errorCode(ex)
      if (c === 'invalid_credentials') { const left = +errorText(ex); setErr({ pw: left > 0 ? `Telefon yoki parol notoʻgʻri. Yana ${left} ta urinish qoldi.` : 'Telefon yoki parol notoʻgʻri.' }) }
      else if (c === 'too_many_attempts') setErr({ lock: errorText(ex) })
      else setErr({ other: tgErrorText(ex) })
    } finally { setBusy(false) }
  }
  /* doctors get 401 telegram_relogin_required both the first time and after 30 days, so one text covers both */
  const who = tgName()
  return (
    <AuthWrap
      title="Hisobingizga kiring"
      heroB={doctor ? 'Ish joyi Telegramda' : 'Shifokoringiz Telegramda'}
      lead={doctor ? 'Shifokor hisobingiz bilan kiring. Keyin ish joyi Telegramda parolsiz ochiladi; xavfsizlik uchun parol 30 kunda bir marta soʻraladi.'
        : 'Telefon raqamingiz va parolingiz bilan bir marta kiring. Keyin ilova Telegramda oʻzi ochiladi.'}
      steps={doctor ? [['Bir marta parol bilan kirasiz', 'Telegram hisobingizga ulanadi'], ['Keyin parolsiz ochiladi', 'Har 30 kunda parol bir marta soʻraladi'], ['Yangi bemor haqida xabar', 'Bot faqat umumiy matn yozadi']] : undefined}
      foot={<p className="xs mu2 rw g6" style={{ justifyContent: 'center' }}><Icon name="lock" size="xs" /> Telegram xabarida tibbiy maʼlumot koʻrsatilmaydi</p>}>
      <form className="st g16" onSubmit={submit} noValidate>
        {who && <p className="sm mu rw g6"><Icon name="user" size="s" /> Telegram: <b>{who}</b></p>}
        <PhoneField label="Telefon raqam" value={phone} onChange={setPhone} error={err.phone} />
        <PasswordField label="Parol" value={pw} onChange={e => setPw(e.target.value)} error={err.pw} />
        {err.lock && <Note tone="bad" icon="lock">15 daqiqada 5 marta xato kiritildi. <b className="tn">{err.lock}</b> dan keyin qayta urinib koʻring.</Note>}
        {err.other && <Note tone="bad" icon="alert">{err.other}</Note>}
        <Button type="submit" size="lg" block loading={busy} disabled={!!err.lock}>Kirish</Button>
        <div className="rw bt wr g8">
          <Button kind="gh" size="sm" onClick={() => nav(doctor ? '/reset?as=doctor' : '/reset')}>Parolni unutdingizmi?</Button>
          {!doctor && <Button kind="gh" size="sm" onClick={() => nav('/register')}>Roʻyxatdan oʻtish</Button>}
        </div>
        {/* the two bots have nearly the same name: a patient who opened the doctors' one goes to the right bot in one tap */}
        {doctor && <Note icon="user">Bemormisiz? Sizga <button type="button" className="lnk" onClick={() => openBot(TG_BOTS.patient)}>@{TG_BOTS.patient}</button> kerak.</Note>}
      </form>
    </AuthWrap>
  )
}

/** The Mini App could not sign in: initData too old (reopen), or a failure with a retry. */
export function TgGateScreen() {
  const gate = useTgGate(s => s.gate)
  const error = useTgGate(s => s.error)
  const [busy, setBusy] = useState(false)
  const retry = async () => { setBusy(true); try { await useAuth.getState().boot() } finally { setBusy(false) } }
  return (
    <div className="tg-gate">
      {gate === 'reopen'
        ? <Empty icon="refresh" title="Ilovani qayta oching" text="Telegram maʼlumoti eskirgan: u bir soat amal qiladi. Ilovani yoping va bot menyusidan qayta oching."
          action={<Button onClick={() => TG?.close()}>Yopish</Button>} />
        : <Empty tone="err" icon="wifi" title="Kirib boʻlmadi" text={error ?? 'Internet aloqasini tekshiring va qayta urinib koʻring.'}
          action={<Button kind="sec" loading={busy} onClick={retry}><Icon name="refresh" size="s" /> Qayta urinish</Button>} />}
    </div>
  )
}

/** /tg/patient or /tg/doctor opened in a normal browser: the Mini App lives in the bot. */
export function TgOutside() {
  const bot = TG_BOTS[TG_KIND ?? 'patient']
  return (
    <div className="tg-gate">
      <Empty icon="chat" title="Bu sahifa Telegramda ochiladi" text={`@${bot} botini oching va pastdagi tugma orqali ilovaga kiring.`}
        action={<div className="st g8" style={{ alignItems: 'center' }}>
          <a className="btn pri" href={botLink(bot)}>Telegramda ochish</a>
          <Button kind="gh" size="sm" onClick={leaveTelegramMode}>Saytda davom etish</Button>
        </div>} />
    </div>
  )
}

/** The Telegram block of the patient and doctor profiles: link state, bot messages on or off, write access, unlink. */
export function TelegramSection({ role }: { role: TelegramAccount }) {
  const nav = useNavigate()
  const logout = useAuth(s => s.logout)
  const [s, setS] = useState<TelegramStatus | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [dlg, setDlg] = useState<null | 'unlink' | 'link'>(null)
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    api.telegram.status().then(v => { if (alive) setS(v) }, e => { if (alive) setLoadErr(errorText(e)) })
    return () => { alive = false }
  }, [])
  const bot = s?.bot_username ?? TG_BOTS[role]
  const close = () => { setDlg(null); setErr(null); setPw('') }
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); return true } catch (e) { setErr(tgErrorText(e)); return false } finally { setBusy(false) } }
  const setNotify = (on: boolean) => { void run(async () => setS(await api.telegram.update({ notify: on }))).then(ok => { if (!ok) toast('Saqlanmadi', 'bad') }) }
  const allow = () => { void allowBotMessages().then(async ok => { if (ok) { setS(await api.telegram.status()); toast('Bot endi sizga yoza oladi') } else toast('Ruxsat berilmadi', 'info') }) }
  const unlink = () => run(async () => {
    await api.telegram.unlink()
    if (TG) {
      /* unlinked from inside Telegram: this Mini App signs out too and asks for the password next time */
      await forgetTelegramSession()
      await logout()
      nav('/login', { replace: true })
      return
    }
    setS(await api.telegram.status())
    toast('Telegram uzildi')
    close()
  })
  const link = () => {
    if (!pw) { setErr('Parolni kiriting.'); return }
    void run(async () => { await linkTelegram(pw); setS(await api.telegram.status()); toast('Telegram ulandi'); close() })
  }

  if (!s) return loadErr ? <p className="sm mu">{loadErr}</p> : <p className="sm mu">Yuklanmoqda…</p>
  return (
    <>
      {s.linked ? (
        <>
          <div className="rw g12"><span className="gr st g4"><b>Telegram ulangan</b><span className="sm mu">@{bot} · xabarda faqat umumiy matn, tafsilot ilova ichida</span></span><Icon name="check" size="s" /></div>
          <div className="rw g12"><span className="gr st g4"><b>Telegramdan xabarnoma</b><span className="sm mu">{role === 'doctor' ? 'Yangi bemor va yangi xabar' : 'Yangi xabar, xulosa va eslatma'}</span></span><Switch on={s.notify} label="Telegramdan xabarnoma" onChange={setNotify} /></div>
          {s.notify && !s.can_write && (TG
            ? <Note tone="warn" icon="bell">Bot hali sizga yoza olmaydi. <button type="button" className="lnk" onClick={allow}>Ruxsat berish</button></Note>
            : <Note tone="warn" icon="bell">Bot hali sizga yoza olmaydi: Telegramda @{bot} ilovasini bir marta oching va ruxsat bering.</Note>)}
          <span><Button kind="gh" size="sm" style={{ color: 'var(--danger)' }} onClick={() => setDlg('unlink')}>Telegramni uzish</Button></span>
        </>
      ) : (
        <>
          <div className="rw g12"><span className="gr st g4"><b>Telegram ulanmagan</b><span className="sm mu">{TG
            ? 'Ulasangiz, ilova bu Telegramda parolsiz ochiladi va xabarnomalar shu yerga keladi.'
            : `@${bot} botida ilovani oching va bir marta kiring: keyin u parolsiz ochiladi, xabarnomalar Telegramga keladi.`}</span></span></div>
          <span>{TG
            ? <Button kind="sec" size="sm" onClick={() => setDlg('link')}>Telegramni ulash</Button>
            : <Button kind="sec" size="sm" onClick={() => openBot(bot)}>@{bot} ni ochish</Button>}</span>
        </>
      )}
      {dlg === 'unlink' && (
        <Overlay title="Telegramni uzasizmi?" onClose={close}
          foot={<><Button kind="sec" onClick={close}>Bekor qilish</Button><Button kind="dg" loading={busy} onClick={() => void unlink()}>Uzish</Button></>}>
          <div className="st g12">
            <p className="mu">{TG
              ? 'Bu Telegramdan hisobingizga parolsiz kirish oʻchadi va siz shu yerdan chiqasiz. Qayta ulash uchun telefon va parol kerak boʻladi.'
              : 'Telegramdagi ilova hisobingizga parolsiz kira olmaydi va Telegramga xabarnoma kelmaydi. Qayta ulash uchun ilovani Telegramda ochib, parol bilan kirasiz.'}</p>
            {err && <Note tone="bad" icon="alert">{err}</Note>}
          </div>
        </Overlay>
      )}
      {dlg === 'link' && (
        <Overlay title="Telegramni ulash" onClose={close}
          foot={<><Button kind="sec" onClick={close}>Bekor qilish</Button><Button loading={busy} onClick={link}>Ulash</Button></>}>
          <div className="st g12">
            <p className="mu">Hisobingiz parolini kiriting. Keyin ilova bu Telegramda parolsiz ochiladi.</p>
            <PasswordField label="Parol" value={pw} onChange={e => setPw(e.target.value)} autoFocus />
            {err && <Note tone="bad" icon="alert">{err}</Note>}
          </div>
        </Overlay>
      )}
    </>
  )
}
