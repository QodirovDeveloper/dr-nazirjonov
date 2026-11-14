import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { api, errorCode, errorText, IS_MOCK, TEST_ADMIN, TEST_LOGIN, TEST_STAFF } from '../api'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { localDigits, parseBirth, toE164 } from '../lib/format'
import { CLINIC_PHONE } from '../lib/status'
import { toast, useAuth } from '../stores/app'
import { Icon, Spike } from '../ui/Icon'
import { Button, Checkbox, Field, Note, Otp, PasswordField, PhoneField, Segmented } from '../ui/kit'
import { Overlay } from '../ui/Overlay'

/** The server answers "code needed" only for accounts with two-step sign-in, which this app no longer offers. */
const TOTP_OFF = 'Bu hisobda ikki bosqichli himoya yoqilgan. Uni oʻchirish uchun klinika adminiga murojaat qiling.'

type Steps = [string, string][]
const PATIENT_STEPS: Steps = [['Shikoyatingizni yozasiz', '1–3 gap kifoya'], ['Payme yoki Click orqali toʻlaysiz', 'Karta raqami bizga kelmaydi'], ['Bosh shifokor yozishadi', 'Kerak boʻlsa, mutaxassis qoʻshiladi']]

export function AuthWrap({ title, heroB, lead, back, children, foot, steps }: { title: string; heroB: string; lead: string; back?: string; children: ReactNode; foot?: ReactNode; steps?: Steps }) {
  const dc = useDevice()
  const nav = useNavigate()
  if (dc === 'ph') {
    return (
      <Shell noTab noHdr={!back} back={back} title={title} right="">
        <div className="authB">
          <div className="ahero">
            {!back && <span className="bB" style={{ color: 'var(--on-primary)' }}><Spike />Dr Nazirjonov</span>}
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
    <AuthWrap title="Xush kelibsiz" heroB="Shifokoringiz bir suhbat narida"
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
        {IS_MOCK && <button type="button" className="lnk sm" style={{ alignSelf: 'center' }} onClick={() => { setPhone(localDigits(TEST_LOGIN.phone)); setPw(TEST_LOGIN.password) }}>Sinov hisobini toʻldirish</button>}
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
  const fill = (a: { phone: string; password: string }) => { setPhone(localDigits(a.phone)); setPw(a.password); setErr({}) }
  return (
    <AuthWrap title="Xodimlar kirishi" heroB="Ish joyiga kirish"
      lead="Shifokor hisobingiz bilan kiring." steps={[['Navbatdagi bemorni qabul qilasiz', 'Bosh shifokor koʻradi'], ['Suhbatda yozishasiz', 'Matn, ovoz, rasm va PDF'], ['Xulosani imzolaysiz', 'Reyestrga avtomatik tushadi']]}
      foot={<div className="st g8" style={{ alignItems: 'center' }}><Button kind="gh" size="sm" onClick={() => nav('/login')}>Bemor sifatida kirish</Button><p className="xs mu2 rw g6"><Icon name="lock" size="xs" /> Maʼlumotlar Oʻzbekistondagi serverda saqlanadi</p></div>}>
      <form className="st g16" onSubmit={submit} noValidate>
        <PhoneField label="Telefon raqam" value={phone} onChange={setPhone} error={err.phone} autoFocus />
        <PasswordField label="Parol" value={pw} onChange={e => setPw(e.target.value)} error={err.pw} />
        {err.lock && <Note tone="bad" icon="lock">15 daqiqada 5 marta xato kiritildi. <b className="tn">{err.lock}</b> dan keyin qayta urinib koʻring.</Note>}
        {err.other && <Note tone="bad" icon="alert">{err.other}</Note>}
        <Button type="submit" size="lg" block loading={busy} disabled={!!err.lock}>Kirish</Button>
        <div className="rw bt wr g8"><Button kind="gh" size="sm" onClick={() => nav('/reset')}>Parolni unutdingizmi?</Button></div>
        {IS_MOCK && (
          <div className="rw g16 wr" style={{ justifyContent: 'center' }}>
            <button type="button" className="lnk sm" onClick={() => fill(TEST_STAFF.chief)}>Sinov: bosh shifokor</button>
            <button type="button" className="lnk sm" onClick={() => fill(TEST_STAFF.specialist)}>Sinov: kardiolog</button>
          </div>
        )}
      </form>
    </AuthWrap>
  )
}

export function Register() {
  const nav = useNavigate()
  const register = useAuth(s => s.register)
  const [f, setF] = useState({ name: '', phone: '', birth: '', sex: 'male' as 'male' | 'female', pw: '', who: 'self' as 'self' | 'ward', by: 'parent' as 'parent' | 'guardian' | 'representative', consent: false })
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
    if (!birth) x.birth = 'Sanani KK.OO.YYYY koʻrinishida yozing.'
    if (f.pw.length < 8) x.pw = 'Parol kamida 8 belgidan iborat boʻlsin.'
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
        <div className="cols2" style={{ gap: 12 }}>
          <Field label="Tugʻilgan sana" value={f.birth} onChange={e => set('birth', e.target.value.replace(/[^\d.]/g, '').slice(0, 10))} error={err.birth} placeholder="KK.OO.YYYY" inputMode="numeric" autoComplete="bday" />
          <div className="fld"><span className="fl">Jins</span><Segmented label="Jins" items={[['male', 'Erkak'], ['female', 'Ayol']]} value={f.sex} onChange={v => set('sex', v)} /></div>
        </div>
        <PasswordField label="Parol" value={f.pw} onChange={e => set('pw', e.target.value)} error={err.pw} hint="Kamida 8 belgi." autoComplete="new-password" />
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

export function Reset() {
  const nav = useNavigate()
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
    if (code.length !== 6) x.code = 'Klinika bergan 6 xonali kodni kiriting.'
    if (pw.length < 8) x.pw = 'Parol kamida 8 belgidan iborat boʻlsin.'
    setErr(x)
    if (Object.keys(x).length) return
    setBusy(true)
    try { await api.auth.resetPassword(toE164(phone), code, pw); setDone(true) }
    catch (ex) { setErr(errorCode(ex) === 'invalid_code' ? { code: errorText(ex) } : { other: errorText(ex) }) }
    finally { setBusy(false) }
  }
  const steps: [ReactNode, ReactNode][] = [
    ['Klinikaga qoʻngʻiroq qiling', <span className="rw g8 wr"><b className="tn">{CLINIC_PHONE}</b><Button kind="sec" size="xs" onClick={copy}><Icon name="copy" size="xs" /> Nusxa</Button></span>],
    ['Admin ism va tugʻilgan sanangizni tekshiradi', 'Keyin sizga bir martalik kod aytadi.'],
    ['Kodni va yangi parolni kiriting', 'Kod 15 daqiqa amal qiladi.'],
  ]
  return (
    <AuthWrap title="Parolni tiklash" heroB="Parolni tiklash" lead="SMS yuborilmaydi: kodni klinika admini beradi." back="/login">
      {done ? (
        <div className="empty ok"><span className="ill"><Icon name="check" size="xl" /></span><b className="h3">Parol yangilandi</b><p>Endi yangi parol bilan kirishingiz mumkin.</p><Button onClick={() => nav('/login')}>Kirish</Button></div>
      ) : (
        <form className="st g16" onSubmit={submit} noValidate>
          <ol className="steps">{steps.map(([b, s], i) => <li key={i}><span className="sn">{i + 1}</span><div className="st g4"><b>{b}</b><div className="sm mu">{s}</div></div></li>)}</ol>
          <PhoneField label="Telefon raqam" value={phone} onChange={setPhone} error={err.phone} />
          <Otp label="Bir martalik kod" value={code} onChange={setCode} error={err.code} hint="Kod 15 daqiqa amal qiladi." />
          <PasswordField label="Yangi parol" value={pw} onChange={e => setPw(e.target.value)} error={err.pw} placeholder="Kamida 8 belgi" autoComplete="new-password" />
          {err.other && <Note tone="bad" icon="alert">{err.other}</Note>}
          <Button type="submit" size="lg" block loading={busy}>Parolni yangilash</Button>
          {IS_MOCK && <button type="button" className="lnk sm" style={{ alignSelf: 'center' }} onClick={() => { setPhone(localDigits(TEST_LOGIN.phone)); setCode(TEST_LOGIN.resetCode) }}>Sinov kodini toʻldirish</button>}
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
        {IS_MOCK && <button type="button" className="lnk sm" style={{ alignSelf: 'center' }} onClick={() => { setPhone(localDigits(TEST_ADMIN.phone)); setPw(TEST_ADMIN.password); setErr({}) }}>Sinov: admin</button>}
      </form>
    </AuthWrap>
  )
}
