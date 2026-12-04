import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api, errorCode, errorText } from '../api'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { parseBirth, toE164 } from '../lib/format'
import { IS_APP } from '../lib/platform'
import { CLINIC_PHONE } from '../lib/status'
import { toast, useAuth } from '../stores/app'
import { Icon, Spike } from '../ui/Icon'
import { BirthPicker, Button, Checkbox, Field, IconButton, Note, Otp, PasswordField, PhoneField, Segmented } from '../ui/kit'
import { Overlay } from '../ui/Overlay'

/** The server answers "code needed" only for accounts with two-step sign-in, which this app no longer offers. */
export const TOTP_OFF = 'Bu hisobda ikki bosqichli himoya yoqilgan. Uni oʻchirish uchun klinika adminiga murojaat qiling.'

type Steps = [string, string][]
/* How the patient pays (card transfer and receipt, or Payme/Click) is known only after sign-in (GET /payment-info/),
   so the payment step says what is true in both modes. */
const PATIENT_STEPS: Steps = [['Shikoyatingizni yozasiz', '1–3 gap kifoya'], ['Bank kartasi bilan toʻlaysiz', 'Karta maʼlumotlari bizga kelmaydi'], ['Bosh shifokor yozishadi', 'Kerak boʻlsa, mutaxassis qoʻshiladi']]

/** App only: the ⋯ menu in the top-right corner of the patient login opens the doctor sign-in. The patient login stays the default. */
function RoleMenu({ wide }: { wide?: boolean }) {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <span className={`dd amenu${wide ? ' wide' : ''}`} ref={box}>
      <IconButton icon="more" label="Boshqa kirish" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} />
      {open && (
        <div className="menu r" role="menu">
          <button type="button" role="menuitem" onClick={() => { setOpen(false); nav('/staff/login') }}><Icon name="steth" size="s" />Shifokormisiz? Xodimlar kirishi</button>
        </div>
      )}
    </span>
  )
}

export function AuthWrap({ title, heroB, lead, back, children, foot, steps, menu }: { title: string; heroB: string; lead: string; back?: string; children: ReactNode; foot?: ReactNode; steps?: Steps; menu?: boolean }) {
  const dc = useDevice()
  const nav = useNavigate()
  if (dc === 'ph') {
    return (
      <Shell noTab noHdr={!back} back={back} title={title} right="">
        <div className="authB">
          <div className="ahero">
            {!back && <div className="rw bt"><span className="bB" style={{ color: 'var(--on-primary)' }}><Spike />Dr Nazirjonov</span>{menu && <RoleMenu />}</div>}
            <h1 className="d1">{heroB}</h1>
            {!back && !steps && <ol className="jmini" aria-label="Yoʻl"><li className="on"><i />Shikoyat</li><li><i />Toʻlov</li><li><i />Shifokor</li></ol>}
          </div>
          <div className="asheet st g16">
            <div className="st g4"><h2 className="h2">{title}</h2><p className="sm mu">{lead}</p></div>
            {children}
            {foot}
          </div>
        </div>
      </Shell>
    )
  }
  return (
    <div className="app row wide">
      <div className="bsplit">
        {menu && <RoleMenu wide />}
        <div className="bl">
          <span className="bB" style={{ color: 'var(--on-primary)' }}><Spike />Dr Nazirjonov</span>
          <h1 className="d1">{heroB}</h1>
          <ol className="jl jlw">{(steps ?? PATIENT_STEPS).map(([b, s], i) => <li key={b} className={i === 0 ? 'n' : 'x'}><i /><div><b>{b}</b><span>{s}</span></div></li>)}</ol>
        </div>
        <div className="br">
          <div className="awc st g20">
            {back && <Button kind="gh" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => nav(back)}><Icon name="back" size="s" /> Orqaga</Button>}
            <div className="st g8"><h2 className="h1">{title}</h2><p className="mu">{lead}</p></div>
            {children}
            {foot}
          </div>
        </div>
      </div>
    </div>
  )
}

export function Login() {
  const nav = useNavigate()
  const login = useAuth(s => s.login)
  const [phone, setPhone] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<{ phone?: string; pw?: string; lock?: string; other?: string }>({})
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (phone.length !== 9) { setErr({ phone: '9 ta raqam kiriting.' }); return }
    setBusy(true); setErr({})
    try {
      const r = await login(toE164(phone), pw)
      if (r === 'totp') { setErr({ other: TOTP_OFF }); return }
      nav('/', { replace: true })
    } catch (ex) {
      const c = errorCode(ex)
      if (c === 'invalid_credentials') { const left = +errorText(ex); setErr({ pw: left > 0 ? `Telefon yoki parol notoʻgʻri. Yana ${left} ta urinish qoldi.` : 'Telefon yoki parol notoʻgʻri.' }) }
      else if (c === 'too_many_attempts') setErr({ lock: errorText(ex) })
      else setErr({ other: errorText(ex) })
    } finally { setBusy(false) }
  }
  return (
    <AuthWrap title="Xush kelibsiz" heroB="Shifokoringiz bir suhbat narida" menu={IS_APP}
      lead="Telefon raqamingiz va parolingiz bilan kiring."
      foot={<div className="st g8" style={{ alignItems: 'center' }}><p className="xs mu2 rw g6"><Icon name="lock" size="xs" /> Maʼlumotlar Oʻzbekistondagi serverda saqlanadi</p></div>}>
      <form className="st g16" onSubmit={submit} noValidate>
        <PhoneField label="Telefon raqam" value={phone} onChange={setPhone} error={err.phone} autoFocus />
        <PasswordField label="Parol" value={pw} onChange={e => setPw(e.target.value)} error={err.pw} />
        {err.lock && <Note tone="bad" icon="lock">15 daqiqada 5 marta xato kiritildi. <b className="tn">{err.lock}</b> dan keyin qayta urinib koʻring.</Note>}
        {err.other && <Note tone="bad" icon="alert">{err.other}</Note>}
        <Button type="submit" size="lg" block loading={busy} disabled={!!err.lock}>Kirish</Button>
        <div className="rw bt wr g8">
          <Button kind="gh" size="sm" onClick={() => nav('/reset')}>Parolni unutdingizmi?</Button>
          <Button kind="gh" size="sm" onClick={() => nav('/register')}>Roʻyxatdan oʻtish</Button>
        </div>

      </form>
    </AuthWrap>
  )
}

/** Doctors' sign-in (the admin has his own at /admin/login). */
export function StaffLogin() {
  const nav = useNavigate()
  const staffLogin = useAuth(s => s.staffLogin)
  const [phone, setPhone] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<{ phone?: string; pw?: string; lock?: string; other?: string }>({})
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (phone.length !== 9) { setErr({ phone: '9 ta raqam kiriting.' }); return }
    setBusy(true); setErr({})
    try {
      const r = await staffLogin(toE164(phone), pw)
      if (r === 'totp') { setErr({ other: TOTP_OFF }); return }
      nav('/doctor', { replace: true })
    } catch (ex) {
      const c = errorCode(ex)
      if (c === 'invalid_credentials') { const left = +errorText(ex); setErr({ pw: left > 0 ? `Telefon yoki parol notoʻgʻri. Yana ${left} ta urinish qoldi.` : 'Telefon yoki parol notoʻgʻri.' }) }
      else if (c === 'too_many_attempts') setErr({ lock: errorText(ex) })
      else setErr({ other: errorText(ex) })
    } finally { setBusy(false) }
  }
  return (
    <AuthWrap title="Xodimlar kirishi" heroB="Ish joyiga kirish" back={IS_APP ? "/login" : undefined}
      lead="Shifokor hisobingiz bilan kiring." steps={STAFF_STEPS}
      foot={<div className="st g8" style={{ alignItems: 'center' }}><p className="xs mu2 rw g6"><Icon name="lock" size="xs" /> Maʼlumotlar Oʻzbekistondagi serverda saqlanadi</p></div>}>
      <form className="st g16" onSubmit={submit} noValidate>
        <PhoneField label="Telefon raqam" value={phone} onChange={setPhone} error={err.phone} autoFocus />
        <PasswordField label="Parol" value={pw} onChange={e => setPw(e.target.value)} error={err.pw} />
        {err.lock && <Note tone="bad" icon="lock">15 daqiqada 5 marta xato kiritildi. <b className="tn">{err.lock}</b> dan keyin qayta urinib koʻring.</Note>}
        {err.other && <Note tone="bad" icon="alert">{err.other}</Note>}
        <Button type="submit" size="lg" block loading={busy} disabled={!!err.lock}>Kirish</Button>
        <div className="rw bt wr g8"><Button kind="gh" size="sm" onClick={() => nav('/reset?as=doctor')}>Parolni unutdingizmi?</Button></div>
      </form>
    </AuthWrap>
  )
}

export function Register() {
  const nav = useNavigate()
  const register = useAuth(s => s.register)
  const [f, setF] = useState({ name: '', phone: '', birth: '', sex: 'male' as 'male' | 'female', pw: '', pw2: '', who: 'self' as 'self' | 'ward', by: 'parent' as 'parent' | 'guardian' | 'representative', consent: false })
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [consentText, setConsentText] = useState(false)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(s => ({ ...s, [k]: v }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const x: Record<string, string> = {}
    if (f.name.trim().split(/\s+/).length < 2) x.name = 'Familiya va ismni yozing.'
    if (f.phone.length !== 9) x.phone = 'Raqam toʻliq emas: 9 ta raqam kiriting.'
    const birth = parseBirth(f.birth)
    if (!birth) x.birth = 'Kun, oy va yilni tanlang.'
    if (f.pw.length < 8) x.pw = 'Parol kamida 8 belgidan iborat boʻlsin.'
    /* the server takes one password: the second one only guards against a typo the user cannot see */
    if (!f.pw2) x.pw2 = 'Parolni qayta kiriting.'
    else if (f.pw2 !== f.pw) x.pw2 = 'Parollar mos kelmadi.'
    if (!f.consent) x.consent = 'Davom etish uchun rozilikni belgilang.'
    setErr(x)
    if (Object.keys(x).length) return
    setBusy(true)
    try {
      await register({ full_name: f.name, phone: toE164(f.phone), birth_date: birth!, gender: f.sex, password: f.pw, consent: true, consent_given_by: f.who === 'self' ? 'self' : f.by })
      nav('/', { replace: true })
    } catch (ex) {
      const c = errorCode(ex)
      setErr(c === 'phone_taken' || c === 'phone_invalid' ? { phone: errorText(ex) } : c === 'password_short' ? { pw: errorText(ex) } : { other: errorText(ex) })
    } finally { setBusy(false) }
  }
  return (
    <AuthWrap title="Roʻyxatdan oʻtish" heroB="Bir daqiqada roʻyxatdan oʻting" lead="Raqam tasdiqlanmaydi: uni diqqat bilan kiriting." back="/login">
      <form className="st g16" onSubmit={submit} noValidate>
        <Field label="Toʻliq ism" value={f.name} onChange={e => set('name', e.target.value)} error={err.name} autoComplete="name" placeholder="Familiya va ism" />
        <PhoneField label="Telefon raqam" value={f.phone} onChange={v => set('phone', v)} error={err.phone} hint="Tasdiqlash kodi yuborilmaydi. Raqam xato boʻlsa, uni faqat klinika tuzatadi." />
        <BirthPicker label="Tugʻilgan sana" value={f.birth} onChange={v => set('birth', v)} error={err.birth} />
        <div className="fld"><span className="fl">Jins</span><Segmented label="Jins" items={[['male', 'Erkak'], ['female', 'Ayol']]} value={f.sex} onChange={v => set('sex', v)} /></div>
        <PasswordField label="Parol" value={f.pw} onChange={e => set('pw', e.target.value)} error={err.pw} hint="Kamida 8 belgi." autoComplete="new-password" />
        <PasswordField label="Parolni tasdiqlang" value={f.pw2} onChange={e => set('pw2', e.target.value)} error={err.pw2} hint="Parolni qayta kiriting." autoComplete="new-password" />
        <div className="fld"><span className="fl">Kim uchun?</span><Segmented label="Kim uchun" items={[['self', 'Oʻzim uchun'], ['ward', 'Vasiyligimdagi shaxs']]} value={f.who} onChange={v => set('who', v)} /></div>
        {f.who === 'ward' && (
          <>
            <Note tone="info" icon="info">Bola yoki muomalaga layoqatsiz shaxs uchun rozilikni ota-ona, vasiy yoki qonuniy vakil beradi. Har bir bemorga alohida telefon raqami kerak.</Note>
            <div className="fld"><span className="fl">Rozilik beruvchi</span><Segmented label="Rozilik beruvchi" items={[['parent', 'Ota-ona'], ['guardian', 'Vasiy'], ['representative', 'Vakil']]} value={f.by} onChange={v => set('by', v)} /></div>
          </>
        )}
        <div className="rw top g10">
          <Checkbox on={f.consent} onChange={v => set('consent', v)} label="Rozilik" />
          <span className="sm">Shaxsga doir maʼlumotlarim, jumladan sogʻliq maʼlumoti, tibbiy xizmat uchun qayta ishlanishiga roziman. <button type="button" className="lnk sm" onClick={() => setConsentText(true)}>Matnni oʻqish</button></span>
        </div>
        {err.consent && <span className="fe"><Icon name="alert" size="xs" />{err.consent}</span>}
        {err.other && <Note tone="bad" icon="alert">{err.other}</Note>}
        <Button type="submit" size="lg" block loading={busy}>Roʻyxatdan oʻtish</Button>
      </form>
      {consentText && (
        <Overlay title="Rozilik matni" onClose={() => setConsentText(false)} foot={<Button onClick={() => setConsentText(false)}>Tushunarli</Button>}>
          <p className="sm mu">Yurist tasdiqlagan matn shu yerga qoʻyiladi (rozilik turi va versiyasi saqlanadi).</p>
          <Note icon="doc">Versiya 1 · Shaxsga doir maʼlumotlarni, jumladan sogʻliq maʼlumotini tibbiy xizmat koʻrsatish uchun qayta ishlash.</Note>
        </Overlay>
      )}
    </AuthWrap>
  )
}

const STAFF_STEPS: Steps = [['Navbatdagi bemorni qabul qilasiz', 'Bosh shifokor koʻradi'], ['Suhbatda yozishasiz', 'Matn, ovoz, rasm va PDF'], ['Xulosani imzolaysiz', 'Reyestrga avtomatik tushadi']]

/** The admin's one-time reset code: 8 digits on the server. */
const CODE_LEN = 8

export function Reset() {
  const nav = useNavigate()
  const doctor = useSearchParams()[0].get('as') === 'doctor'
  const login = doctor ? '/staff/login' : '/login'
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const copy = () => { try { navigator.clipboard.writeText(CLINIC_PHONE).then(() => toast('Nusxalandi'), () => toast(CLINIC_PHONE)) } catch { toast(CLINIC_PHONE) } }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const x: Record<string, string> = {}
    if (phone.length !== 9) x.phone = '9 ta raqam kiriting.'
    if (code.length !== CODE_LEN) x.code = `Klinika bergan ${CODE_LEN} xonali kodni kiriting.`
    if (pw.length < 8) x.pw = 'Parol kamida 8 belgidan iborat boʻlsin.'
    setErr(x)
    if (Object.keys(x).length) return
    setBusy(true)
    try { await api.auth.resetPassword(toE164(phone), code, pw, doctor ? 'doctor' : 'patient'); setDone(true) }
    catch (ex) { setErr(errorCode(ex) === 'invalid_code' ? { code: errorText(ex) } : { other: errorText(ex) }) }
    finally { setBusy(false) }
  }
  const steps: [ReactNode, ReactNode][] = [
    ['Klinikaga qoʻngʻiroq qiling', <span className="rw g8 wr"><b className="tn">{CLINIC_PHONE}</b><Button kind="sec" size="xs" onClick={copy}><Icon name="copy" size="xs" /> Nusxa</Button></span>],
    ['Admin ism va tugʻilgan sanangizni tekshiradi', 'Keyin sizga bir martalik kod aytadi.'],
    ['Kodni va yangi parolni kiriting', 'Kod 15 daqiqa amal qiladi.'],
  ]
  return (
    <AuthWrap title="Parolni tiklash" heroB="Parolni tiklash" lead="SMS yuborilmaydi: kodni klinika admini beradi." back={login} steps={doctor ? STAFF_STEPS : undefined}>
      {done ? (
        <div className="empty ok"><span className="ill"><Icon name="check" size="xl" /></span><b className="h3">Parol yangilandi</b><p>Endi yangi parol bilan kirishingiz mumkin.</p><Button onClick={() => nav(login)}>Kirish</Button></div>
      ) : (
        <form className="st g16" onSubmit={submit} noValidate>
          <ol className="steps">{steps.map(([b, s], i) => <li key={i}><span className="sn">{i + 1}</span><div className="st g4"><b>{b}</b><div className="sm mu">{s}</div></div></li>)}</ol>
          <PhoneField label="Telefon raqam" value={phone} onChange={setPhone} error={err.phone} />
          <Otp label="Bir martalik kod" length={CODE_LEN} value={code} onChange={setCode} error={err.code} hint="Kod 15 daqiqa amal qiladi." />
          <PasswordField label="Yangi parol" value={pw} onChange={e => setPw(e.target.value)} error={err.pw} placeholder="Kamida 8 belgi" autoComplete="new-password" />
          {err.other && <Note tone="bad" icon="alert">{err.other}</Note>}
          <Button type="submit" size="lg" block loading={busy}>Parolni yangilash</Button>
        </form>
      )}
    </AuthWrap>
  )
}

/** The clinic admin's sign-in: accounts, services, payments and figures. */
export function AdminLogin() {
  const nav = useNavigate()
  const adminLogin = useAuth(s => s.adminLogin)
  const [phone, setPhone] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<{ phone?: string; pw?: string; lock?: string; other?: string }>({})
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (phone.length !== 9) { setErr({ phone: '9 ta raqam kiriting.' }); return }
    setBusy(true); setErr({})
    try {
      await adminLogin(toE164(phone), pw)
      nav('/admin', { replace: true })
    } catch (ex) {
      const c = errorCode(ex)
      if (c === 'invalid_credentials') { const left = +errorText(ex); setErr({ pw: left > 0 ? `Telefon yoki parol notoʻgʻri. Yana ${left} ta urinish qoldi.` : 'Telefon yoki parol notoʻgʻri.' }) }
      else if (c === 'too_many_attempts') setErr({ lock: errorText(ex) })
      else setErr({ other: errorText(ex) })
    } finally { setBusy(false) }
  }
  return (
    <AuthWrap title="Admin paneli" heroB="Klinikani boshqarish" lead="Administrator hisobingiz bilan kiring."
      steps={[['Shifokorlar va xizmatlar', 'Qoʻshish, narx, IKPU'], ['Bemorlar va toʻlovlar', 'Hisob, qaytarish, parol kodi'], ['Hisobot', 'Daromad va konsultatsiyalar']]}
      foot={<p className="xs mu2 rw g6" style={{ justifyContent: 'center' }}><Icon name="lock" size="xs" /> Tibbiy maʼlumot bu panelda koʻrinmaydi</p>}>
      <form className="st g16" onSubmit={submit} noValidate>
        <PhoneField label="Telefon raqam" value={phone} onChange={setPhone} error={err.phone} autoFocus />
        <PasswordField label="Parol" value={pw} onChange={e => setPw(e.target.value)} error={err.pw} />
        {err.lock && <Note tone="bad" icon="lock">15 daqiqada 5 marta xato kiritildi. <b className="tn">{err.lock}</b> dan keyin qayta urinib koʻring.</Note>}
        {err.other && <Note tone="bad" icon="alert">{err.other}</Note>}
        <Button type="submit" size="lg" block loading={busy} disabled={!!err.lock}>Kirish</Button>
      </form>
    </AuthWrap>
  )
}
