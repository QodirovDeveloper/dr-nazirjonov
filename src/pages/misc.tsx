import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { api, errorText, IS_MOCK } from '../api'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { askNotify, useNotifyPerm } from '../lib/notify'
import { IS_APP } from '../lib/platform'
import { TG } from '../lib/telegram'
import { birthText, date, initials, longDate, parseBirth, phone as fmtPhone, som, time, weekday } from '../lib/format'
import { CHIP, CLINIC_PHONE } from '../lib/status'
import { specialtyOf } from '../lib/specialty'
import { setThemeMode, useTheme, useThemeMode, type ThemeMode } from '../lib/theme'
import { currentConsultation, toast, useAuth, useData } from '../stores/app'
import { Icon } from '../ui/Icon'
import { Avatar, BirthPicker, Button, Checkbox, Chip, Empty, ErrorBlock, Face, Field, MonthCalendar, Note, Segmented, Skeleton, Switch, DateTile } from '../ui/kit'
import { Overlay } from '../ui/Overlay'
import { notifView, useConsultations, useOnlineService } from './common'
import { TelegramSection } from './telegram'


export function PushPrompt() {
  const dc = useDevice()
  const nav = useNavigate()
  const [help, setHelp] = useState(false)
  const enable = async () => {
    const r = await askNotify()
    if (r === 'unsupported') { toast('Bu brauzer bildirishnomani qoʻllamaydi', 'bad'); return }
    if (r === 'granted') { toast('Bildirishnomalar yoqildi'); nav('/') } else toast(IS_APP ? 'Ruxsat berilmadi: telefon sozlamalaridan yoqing' : 'Ruxsat berilmadi: brauzer sozlamalaridan yoqing', 'bad')
  }
  return (
    <Shell noTab back="/" title="Bildirishnomalar">
      <div className="st g20" style={dc === 'ph' ? { padding: '8px 22px 30px' } : { maxWidth: 560, margin: '0 auto', padding: '56px 24px' }}>
        <span className="pushill"><Icon name="bell" size="xl" /></span>
        <h1 className="d1">Shifokor javobini oʻtkazib yubormang</h1>
        <p className="mu">SMS yuborilmaydi. Yangi xabar, xulosa va klinika eslatmasi faqat ilova bildirishnomasi orqali keladi.</p>
        <Note icon="lock">Bildirishnomada tashxis va shikoyat yozilmaydi — faqat “Yangi xabar” kabi umumiy matn.</Note>
        <div className="st g8"><Button size="lg" block onClick={enable}>Bildirishnomalarni yoqish</Button><Button kind="gh" block onClick={() => nav('/')}>Keyinroq</Button></div>
        <button type="button" className="li" aria-expanded={help} onClick={() => setHelp(h => !h)}>
          <span className="gr st g4"><b>Bildirishnoma kechikadimi?</b><span className="sm mu">Batareya cheklovini oʻchirish</span></span><Icon name={help ? 'chevd' : 'chev'} size="s" />
        </button>
        {help && (
          <>
            <ol className="steps">{['Sozlamalar → Ilovalar → Dr Nazirjonov', 'Batareya → “Cheklovsiz”', 'Bildirishnomalar → hammasini yoqing'].map((t, i) => <li key={t}><span className="sn">{i + 1}</span><div>{t}</div></li>)}</ol>
            <Note tone="warn" icon="alert">Google xizmatlarisiz Huawei telefonlarida bildirishnoma kelmaydi. Ilovani oʻzingiz ochib turing.</Note>
          </>
        )}
      </div>
    </Shell>
  )
}

export function ClinicVisit() {
  const { id = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const { list, error, reload } = useConsultations()
  const v = list?.find(x => x.id === id && x.kind === 'clinic') ?? null
  if (error && !list) return <Shell back="/" title="Qayta koʻrik"><ErrorBlock text={error} onRetry={reload} /></Shell>
  if (!v || !v.scheduled_at) return <Shell back="/" title="Qayta koʻrik">{list ? <Empty icon="cal" title="Koʻrik topilmadi" text="Klinika koʻrigini shifokor xulosada belgilaydi." /> : <div className="padx"><Skeleton /></div>}</Shell>
  const parent = list?.find(x => x.id === v.parent_id) ?? null
  const st = v.status === 'in_progress' ? 'in' : v.status === 'completed' ? 'fin' : v.status === 'cancelled' ? (v.cancel_reason === 'no_show' ? 'noshow' : 'can') : 'wait'
  const remind = new Date(Date.parse(v.scheduled_at) - 864e5).toISOString()
  const head = (
    <div className="rw g16 top">
      <DateTile iso={v.scheduled_at} big withTime />
      <div className="st g6 gr"><span><Chip k={st} /></span><h1 className="h1">Klinikada qayta koʻrik</h1><p className="sm mu">{weekday(v.scheduled_at)}, {longDate(v.scheduled_at)} · {v.doctor?.full_name}</p></div>
    </div>
  )
  const rows = (
    <div className="hl"><dl>
      <div><dt>Toʻlov</dt><dd>{v.price_tiyin === 0 ? 'Ilovada toʻlov yoʻq' : CHIP.pay}</dd></div>
      <div><dt>Eslatma</dt><dd>{longDate(remind)} kuni keladi</dd></div>
      <div><dt>Asos</dt><dd>{parent?.record_id ? <button type="button" className="lnk sm" onClick={() => nav(`/records/${parent.record_id}`)}>{date(parent.completed_at ?? parent.created_at).slice(0, 5)} onlayn xulosasi</button> : '—'}</dd></div>
      <div><dt>Klinika telefoni</dt><dd className="tn">{CLINIC_PHONE}</dd></div>
    </dl></div>
  )
  const cal = <section className="card st g8"><MonthCalendar iso={v.scheduled_at} /><p className="xs mu2">Koʻrik: {date(v.scheduled_at)}, {time(v.scheduled_at)}</p></section>
  const note = st === 'noshow' ? <Note tone="bad" icon="x">Siz koʻrikka kelmadingiz. Kerak boʻlsa, yangi onlayn konsultatsiya boshlang.</Note> : <Note icon="info">Kela olmasangiz, klinikaga oldindan qoʻngʻiroq qiling.</Note>
  return (
    <Shell back="/" title="Qayta koʻrik" sub={date(v.scheduled_at)}>
      {dc === 'lp'
        ? <div className="cols" style={{ padding: '40px 48px', ['--side' as string]: '380px', maxWidth: 1100, margin: '0 auto' }}><div className="st g20">{head}{rows}{note}</div>{cal}</div>
        : <div className="st g20" style={dc === 'tb' ? { padding: '28px 20px 30px', maxWidth: 620, margin: '0 auto' } : { padding: '8px 20px 30px' }}>{head}{rows}{cal}{note}</div>}
    </Shell>
  )
}

export function Notifications() {
  const dc = useDevice()
  const nav = useNavigate()
  const { list: consultations } = useConsultations()
  const items = useData(s => s.notifications)
  const err = useData(s => s.notificationsError)
  const load = useData(s => s.loadNotifications)
  const loadUnread = useData(s => s.loadUnread)
  useEffect(() => { load() }, [load])
  const open = async (id: string, go: string, unread: boolean) => {
    if (unread) { await api.notifications.read(id).catch(() => undefined); load(); loadUnread() }
    nav(go)
  }
  const perm = useNotifyPerm()
  let rows
  if (err && !items) rows = <ErrorBlock text={err} onRetry={load} />
  else if (!items) rows = <Skeleton rows={4} />
  else if (!items.length) rows = <Empty icon="bell" title="Bildirishnoma yoʻq" text="Yangi xabar, toʻlov va xulosa haqidagi xabarlar shu yerda chiqadi." />
  else rows = (
    <div className="st g8">
      {items.map(n => {
        const v = notifView(n, consultations)
        return (
          <button key={n.id} type="button" className={`li nrow${n.read_at ? '' : ' un'}`} onClick={() => open(n.id, v.go, !n.read_at)}>
            <span className="lic"><Icon name={v.ic} /></span>
            <span className="gr st g4"><b>{v.t}</b><span className="sm mu">{v.s}</span></span>
            <span className="st g6" style={{ alignItems: 'flex-end' }}><span className="xs mu2 tn">{v.tm}</span>{!n.read_at && <i className="udot" aria-label="Oʻqilmagan" />}</span>
          </button>
        )
      })}
    </div>
  )
  return (
    <Shell back={dc === 'ph' ? '/' : undefined} title="Bildirishnomalar">
      <div className="st g16" style={dc === 'ph' ? { padding: '4px 18px 24px' } : { padding: '32px 40px', maxWidth: 820, margin: '0 auto' }}>
        {dc !== 'ph' && <h1 className="h1">Bildirishnomalar</h1>}
        {!TG && perm && perm !== 'granted' && <div className="note warn"><Icon name="bell" size="s" /><span className="gr">Bildirishnomalar oʻchirilgan. Shifokor javobini kechikib bilasiz.</span><Button kind="sec" size="xs" onClick={() => nav('/push')}>Yoqish</Button></div>}
        {rows}
        <p className="xs mu2">Telefon ekranidagi bildirishnomada tibbiy maʼlumot koʻrsatilmaydi.</p>
      </div>
    </Shell>
  )
}

/** Doctors: search by name (on this device), filter by specialty (?s=, the server's own filter), the profile at /doctors/:id. */
export function Doctors() {
  const dc = useDevice()
  const nav = useNavigate()
  const [qs, setQs] = useSearchParams()
  const spec = qs.get('s') ?? ''
  const [q, setQ] = useState('')
  const [list, setList] = useState<Awaited<ReturnType<typeof api.doctors.list>> | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = () => { setErr(null); api.doctors.list().then(setList, e => setErr(errorText(e))) }
  useEffect(load, [])
  const set = (k: 's', v: string | null) => setQs(p => { const x = new URLSearchParams(p); if (v) x.set(k, v); else x.delete(k); return x }, { replace: true })
  const fields = list ? [...new Set(list.map(d => d.specialty))] : []
  const needle = q.trim().toLowerCase()
  const shown = (list ?? []).filter(d => (!spec || d.specialty === spec) && (!needle || `${d.full_name} ${specialtyOf(d.specialty).label} ${d.bio ?? ''}`.toLowerCase().includes(needle)))
    .sort((a, b) => Number(b.is_chief) - Number(a.is_chief))
  let body
  if (err && !list) body = <ErrorBlock text={err} onRetry={load} />
  else if (!list) body = <Skeleton rows={4} />
  else if (!shown.length) body = <Empty icon="search" title="Shifokor topilmadi" text="Boshqa ism yoki mutaxassislikni sinab koʻring." action={<Button kind="sec" size="sm" onClick={() => { setQ(''); set('s', null) }}>Filtrni tozalash</Button>} />
  else body = (
    <div className={dc === 'lp' ? 'cols2' : 'st g10'}>
      {shown.map(d => (
        <button key={d.id} type="button" className="dcard" style={{ flex: 'none', width: '100%' }} onClick={() => nav(`/doctors/${d.id}`)}>
          <span className="dph"><Face src={d.image} name={d.full_name} /></span>
          <span className="gr st g4">
            <b>{d.full_name}</b>
            <span className="sm mu">{specialtyOf(d.specialty).label}</span>
            {d.is_chief && <span className="tagc"><Icon name="shield" size="xs" />Bosh shifokor</span>}
          </span>
          <Icon name="chev" size="s" />
        </button>
      ))}
    </div>
  )
  return (
    <Shell back="-1" title="Shifokorlar">
      <div className="st g16" style={dc === 'ph' ? { padding: '4px 20px 24px' } : { padding: '32px 40px', maxWidth: 980, margin: '0 auto' }}>
        {dc !== 'ph' && <h1 className="h1">Shifokorlar</h1>}
        <label className="hsearch">
          <Icon name="search" size="s" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Shifokor yoki mutaxassislik…" aria-label="Shifokorni qidirish" autoComplete="off"
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: 'transparent', fontSize: 16, color: 'var(--ink)' }} />
          {q && <button type="button" className="ib" style={{ width: 32, height: 32 }} aria-label="Tozalash" onClick={() => setQ('')}><Icon name="x" size="s" /></button>}
        </label>
        {fields.length > 1 && (
          <div className="hrow" style={dc === 'ph' ? undefined : { margin: 0, padding: '2px 0 6px' }} role="radiogroup" aria-label="Mutaxassislik">
            <button type="button" role="radio" aria-checked={!spec} className={`pill${!spec ? ' on' : ''}`} onClick={() => set('s', null)}>Hammasi</button>
            {fields.map(f => <button key={f} type="button" role="radio" aria-checked={spec === f} className={`pill${spec === f ? ' on' : ''}`} onClick={() => set('s', spec === f ? null : f)}><Icon name={specialtyOf(f).icon} size="xs" />{specialtyOf(f).label}</button>)}
          </div>
        )}
        {body}
        <Note icon="info">Shifokorni siz tanlamaysiz: avval bosh shifokor koʻradi va kerak boʻlsa mutaxassisni suhbatga qoʻshadi.</Note>
      </div>
    </Shell>
  )
}

export function Profile() {
  const dc = useDevice()
  const nav = useNavigate()
  const me = useAuth(s => s.me)
  const setMe = useAuth(s => s.setMe)
  const logout = useAuth(s => s.logout)
  const { list } = useConsultations()
  const [dlg, setDlg] = useState<null | 'edit' | 'logout' | 'close'>(null)
  const [edit, setEdit] = useState({ name: '', birth: '' })
  const [editErr, setEditErr] = useState<Record<string, string>>({})
  const [closeOk, setCloseOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!me) return <Shell title="Profil"><div className="padx"><Skeleton /></div></Shell>
  const perm = useNotifyPerm()
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn() } catch (e) { setErr(errorText(e)) } finally { setBusy(false) } }
  const close = () => { setDlg(null); setErr(null) }
  const cur = currentConsultation(list)
  const sim = (fn: () => Promise<unknown>, t: string) => run(async () => { await fn(); await useData.getState().loadConsultations(); toast(t) })
  const sec = (t: string, x: ReactNode) => <section className="card st g12"><span className="lbl">{t}</span>{x}</section>
  const info = (
    <>
      <dl className="kv">
        <div><dt>Toʻliq ism</dt><dd>{me.full_name}</dd></div>
        <div><dt>Telefon</dt><dd className="tn">{fmtPhone(me.phone)}</dd></div>
        <div><dt>Tugʻilgan sana</dt><dd className="tn">{birthText(me.birth_date)} · {me.age} yosh</dd></div>
        <div><dt>Jins</dt><dd>{me.gender === 'male' ? 'Erkak' : 'Ayol'}</dd></div>
      </dl>
      <span><Button kind="sec" size="sm" onClick={() => { setEdit({ name: me.full_name, birth: birthText(me.birth_date) }); setEditErr({}); setDlg('edit') }}><Icon name="pen" size="s" /> Tahrirlash</Button></span>
    </>
  )
  const security = (
    <>
      <div className="rw g12"><span className="gr st g4"><b>Parol</b><span className="sm mu">Parolni unutsangiz, klinika admini bir martalik kod beradi.</span></span></div>
    </>
  )
  /* inside the Telegram Mini App there is no browser notification: the bot writes instead (the Telegram block) */
  const notif = TG ? <ThemeRow /> : (
    <>
      <ThemeRow />
      <div className="rw g12"><span className="gr st g4"><b>Bildirishnomalar</b><span className="sm mu">Yangi xabar, xulosa va eslatma</span></span><Switch on={perm === 'granted'} label="Bildirishnomalar" onChange={() => nav('/push')} /></div>
      <button type="button" className="li" style={{ padding: '6px 0' }} onClick={() => nav('/push')}><span className="gr sm">Bildirishnoma kechikadimi?</span><Icon name="chev" size="s" /></button>
    </>
  )
  const docs = (
    <>
      <div className="rw g12 sm"><span className="gr">Shaxsiy maʼlumotlarni qayta ishlash roziligi</span><span className="mu tn">v{me.consent_version} · {date(me.consent_accepted_at)}</span></div>
      <button type="button" className="li" style={{ padding: '6px 0' }} onClick={() => nav('/doctors')}><span className="gr sm">Klinika shifokorlari</span><Icon name="chev" size="s" /></button>
    </>
  )
  const test = IS_MOCK && sec('Sinov rejimi · faqat soxta maʼlumot', (
    <>
      <p className="sm mu">Shifokor tomonidagi qadamlar hali yoʻq. Bu tugmalar ularni joriy konsultatsiyada taqlid qiladi.</p>
      <div className="rw wr g8">
        <Button kind="sec" size="sm" disabled={busy || cur?.status !== 'in_progress' || cur.referred} onClick={() => sim(() => api.simulate.refer(cur!.id), 'Kardiologga yoʻnaltirildi')}>Mutaxassisga yoʻnaltirish</Button>
        <Button kind="sec" size="sm" disabled={busy || cur?.status !== 'in_progress'} onClick={() => sim(() => api.simulate.sign(cur!.id, false), 'Xulosa imzolandi')}>Xulosa: onlayn davolandi</Button>
        <Button kind="sec" size="sm" disabled={busy || cur?.status !== 'in_progress'} onClick={() => sim(() => api.simulate.sign(cur!.id, true), 'Xulosa va klinika koʻrigi')}>Xulosa: klinikada koʻrik</Button>
        <Button kind="gh" size="sm" disabled={busy} onClick={() => sim(() => api.simulate.reset(), 'Namuna maʼlumot tiklandi')}>Namunani tiklash</Button>
      </div>
      {cur?.status !== 'in_progress' && <p className="xs mu2">Avval suhbatdagi konsultatsiya kerak: yangisini toʻlang, bosh shifokor ~15 soniyada qabul qiladi.</p>}
    </>
  ))
  const out = (
    <div className="st g8">
      <Button kind="sec" block onClick={() => setDlg('logout')}><Icon name="out" size="s" /> Chiqish</Button>
      <Button kind="gh" block style={{ color: 'var(--danger)' }} onClick={() => { setCloseOk(false); setDlg('close') }}>Hisobni yopish</Button>
    </div>
  )
  const head = <div className="rw g16"><Avatar ini={initials(me.full_name)} size="xl" /><div className="st g4"><b className="h2">{me.full_name}</b><span className="sm mu">Bemor</span></div></div>
  const sections = <>{sec('Shaxsiy maʼlumotlar', info)}{sec('Parol', security)}{sec(TG ? 'Koʻrinish' : 'Bildirishnomalar', notif)}{sec('Telegram', <TelegramSection role="patient" />)}{sec('Hujjatlar', docs)}</>
  return (
    <Shell title="Profil">
      {dc === 'lp'
        ? <div className="wrapc" style={{ ['--mw' as string]: '1000px', padding: 40 }}><div className="st g24">{head}<div className="cols2" style={{ gap: 20 }}>{sections}</div>{test}{out}</div></div>
        : <div className="st g16" style={dc === 'tb' ? { padding: '28px 18px 30px', maxWidth: 620, margin: '0 auto' } : { padding: '6px 18px 30px' }}>{head}{sections}{test}{out}</div>}
      {dlg === 'edit' && (
        <Overlay title="Maʼlumotlarni tahrirlash" onClose={close}
          foot={<><Button kind="sec" onClick={close}>Bekor qilish</Button><Button loading={busy} onClick={() => {
            const x: Record<string, string> = {}
            if (edit.name.trim().split(/\s+/).length < 2) x.name = 'Familiya va ismni yozing.'
            const b = parseBirth(edit.birth); if (!b) x.birth = 'Kun, oy va yilni tanlang.'
            setEditErr(x); if (Object.keys(x).length) return
            run(async () => { setMe(await api.me.update({ full_name: edit.name, birth_date: b! })); close(); toast('Saqlandi') })
          }}>Saqlash</Button></>}>
          <Field label="Toʻliq ism" value={edit.name} onChange={e => setEdit(s => ({ ...s, name: e.target.value }))} error={editErr.name} />
          <BirthPicker label="Tugʻilgan sana" value={edit.birth} onChange={v => setEdit(s => ({ ...s, birth: v }))} error={editErr.birth} />
          <Note icon="info">Reyestrdagi eski yozuvlar oʻzgarmaydi: ularda toʻlov kunidagi maʼlumot qoladi.</Note>
          {err && <Note tone="bad" icon="alert">{err}</Note>}
        </Overlay>
      )}
      {dlg === 'logout' && (
        <Overlay title="Chiqasizmi?" onClose={close} foot={<><Button kind="sec" onClick={close}>Qolish</Button><Button loading={busy} onClick={() => run(async () => { await logout(); nav('/login', { replace: true }) })}>Chiqish</Button></>}>
          <p className="mu">{TG
            ? 'Ilovani Telegramda qayta ochsangiz, u yana oʻzi kiradi. Butunlay toʻxtatish uchun Profil → Telegram boʻlimida “Telegramni uzish”ni bosing.'
            : 'Bu telefonga bildirishnoma kelmaydi. Qayta kirish uchun telefon va parol kerak boʻladi.'}</p>
        </Overlay>
      )}
      {dlg === 'close' && (
        <Overlay title="Hisobni yopish" onClose={close} foot={<><Button kind="sec" onClick={close}>Bekor qilish</Button><Button kind="dg" loading={busy} disabled={!closeOk} onClick={() => run(async () => { await api.me.close(); await logout(); nav('/login', { replace: true }) })}>Hisobni yopish</Button></>}>
          <p className="mu">Maʼlumotlaringiz va tibbiy yozuvlaringiz oʻchirilmaydi, lekin ilovaga kira olmaysiz. Qayta ochish uchun klinikaga murojaat qilasiz.</p>
          <label className="rw g10 sm"><Checkbox on={closeOk} onChange={setCloseOk} label="Tasdiqlash" />Tushundim, hisobimni yopaman</label>
          {err && <Note tone="bad" icon="alert">{err}</Note>}
        </Overlay>
      )}
    </Shell>
  )
}

/** Doctor details (reference "Doctor Details"): photo area with initials, name, specialty, about and one action.
   Ratings, patient counts, experience and booking slots are not in the backend, so they are not shown. */
export function DoctorPage() {
  const { id = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const svc = useOnlineService()
  const [list, setList] = useState<Awaited<ReturnType<typeof api.doctors.list>> | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = () => { setErr(null); api.doctors.list().then(setList, e => setErr(errorText(e))) }
  useEffect(load, [])
  const d = list?.find(x => x.id === id) ?? null
  const right = <button type="button" className="cib" style={{ width: 44, height: 44, flex: '0 0 44px' }} onClick={() => nav('/notifications')} aria-label="Bildirishnomalar"><Icon name="bell" size="s" /></button>
  if (err && !list) return <Shell back="-1" title="Shifokor" noTab><ErrorBlock text={err} onRetry={load} /></Shell>
  if (!d) return <Shell back="-1" title="Shifokor" noTab>{list ? <Empty icon="user" title="Shifokor topilmadi" text="Roʻyxatdan qayta tanlang." action={<Button onClick={() => nav('/doctors')}>Shifokorlar</Button>} /> : <div className="padx"><Skeleton /></div>}</Shell>
  const sp = specialtyOf(d.specialty)
  const tel = `tel:${CLINIC_PHONE.replace(/\s/g, '')}`
  const ph = dc === 'ph'
  const steps: [string, string][] = [['1', 'Toʻlov'], ['2', 'Suhbat'], ['3', 'Xulosa']]
  const top = (
    <div className="dd2-top">
      {ph && (
        <div className="dd2-bar">
          <button type="button" className="cib" onClick={() => nav(-1)} aria-label="Orqaga"><Icon name="back" /></button>
          <b>Shifokor</b>
          <button type="button" className="cib" onClick={() => nav('/notifications')} aria-label="Bildirishnomalar"><Icon name="bell" /></button>
        </div>
      )}
      <div className="dd2-hero">
        <div className="st g10" style={{ minWidth: 0 }}>
          <span className="dd2-chip"><Icon name={sp.icon} size="xs" />{sp.label}</span>
          <h1 className="dd2-name">{d.full_name}</h1>
          {svc && <span className="dd2-price"><b className="tn">{som(svc.price_tiyin)}</b> / konsultatsiya</span>}
        </div>
        <span className="dd2-ph" aria-hidden="true"><Face src={d.image} name={d.full_name} /></span>
      </div>
      <div className="dd2-stats">
        <span><b>{d.is_chief ? 'Bosh' : 'Mutaxassis'}</b><small>{d.is_chief ? 'shifokor' : 'Lavozim'}</small></span>
        <span><b>Onlayn</b><small>Format</small></span>
        <span><b>Chat</b><small>Matn, ovoz, fayl</small></span>
      </div>
    </div>
  )
  const sheet = (
    <div className="dd2-sheet st g20">
      <div className="rw bt top g12">
        <div className="st g4"><h2 className="dd2-h">Qabul tartibi</h2><span className="xs mu">Kun va vaqt tanlash shart emas</span></div>
        <span className="dd2-tag"><Icon name="clock" size="xs" />Navbat boʻyicha</span>
      </div>
      <div className="st g10">
        <span className="dd2-l">Bosqichlar</span>
        <div className="dd2-days">
          {steps.map(([n, t], i) => <span key={n} className={i === 0 ? 'on' : undefined}><small>{n}-qadam</small><b>{t}</b></span>)}
        </div>
      </div>
      <div className="st g10">
        <span className="dd2-l">Xizmat</span>
        <div className="dd2-slots">
          <span className="on" aria-current="true"><b>{svc?.name ?? 'Onlayn konsultatsiya'}</b><small className="tn">{svc ? som(svc.price_tiyin) : '…'}</small></span>
          <span className="off"><b>Klinikada koʻrik</b><small>Shifokor belgilaydi</small></span>
        </div>
      </div>
      <div className="st g8">
        <span className="dd2-l">Shifokor haqida</span>
        <p className="sm mu" style={{ lineHeight: 1.55 }}>{d.bio || 'Maʼlumot hali qoʻshilmagan.'}</p>
        {!d.is_chief && <p className="xs mu2">Bu mutaxassisni bosh shifokor kerak boʻlganda suhbatga qoʻshadi.</p>}
      </div>
      <div className="dd2-clin">
        <span className="dd2-logo" aria-hidden="true"><Icon name="hosp" size="s" /></span>
        <span className="gr st g4" style={{ minWidth: 0 }}><b className="sm">Dr Nazirjonov klinikasi</b><span className="xs mu tn">{CLINIC_PHONE}</span></span>
      </div>
    </div>
  )
  const cta = (
    <div className="dd-cta">
      <Button size="lg" block onClick={() => nav('/new')}>Konsultatsiya boshlash</Button>
      <a className="dd-call" href={tel} aria-label="Klinikaga qoʻngʻiroq qilish"><Icon name="phone" /></a>
    </div>
  )
  if (ph) return <Shell back="-1" title="Shifokor" noTab noHdr right={right} foot={<div className="ftr dd2-ftr">{cta}</div>}><div className="dd2">{top}{sheet}</div></Shell>
  return (
    <Shell back="-1" title="Shifokor">
      <div className="st g16" style={{ padding: '32px 24px 40px', maxWidth: 600, margin: '0 auto' }}>
        <Button kind="gh" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => nav(-1)}><Icon name="back" size="s" /> Orqaga</Button>
        <div className="dd2 wide">{top}{sheet}</div>
        {cta}
      </div>
    </Shell>
  )
}

/** "Tungi rejim" switch for both profiles. */
/** Light, dark, or "auto": the phone's (browser's, Telegram's) night mode, switching with it. */
export function ThemeRow() {
  const theme = useTheme()
  const mode = useThemeMode()
  const now = theme === 'dark' ? 'hozir tungi' : 'hozir kunduzgi'
  return (
    <div className="st g8">
      <span className="st g4"><b>Mavzu</b><span className="sm mu">{mode === 'auto'
        ? `${TG ? 'Telegram' : IS_APP ? 'Telefon' : 'Qurilma'} sozlamasiga qarab · ${now}`
        : mode === 'dark' ? 'Doim qorongʻi fon' : 'Doim yorugʻ fon'}</span></span>
      <Segmented<ThemeMode> label="Mavzu" items={[['auto', 'Avto'], ['light', 'Kunduzgi'], ['dark', 'Tungi']]} value={mode} onChange={setThemeMode} />
    </div>
  )
}
