/* The clinic admin's panel (/admin/*): figures, doctors, patients, payments, services and one-time password codes.
   Only what the backend offers under /admin/ (openapi.json); no medical data is shown here. Manual payment (the card,
   receipts, refunds, its report) lives in pages/adminPay.tsx. */
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api, errorStatus, errorText, IS_MOCK } from '../api'
import type { AdminDoctor, AdminPatient, AdminPayment, AdminService, ReportSummary, ResetCode, Specialty } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { date, dateTime, initials, localDigits, num, phone as fmtPhone, som, time, toE164 } from '../lib/format'
import { SPECIALTY, specialtyOf } from '../lib/specialty'
import { toast, useAuth } from '../stores/app'
import { Icon, type IconName } from '../ui/Icon'
import { Avatar, Button, CountUp, Empty, ErrorBlock, Field, Note, PasswordField, PhoneField, Segmented, Skeleton, Switch, TextArea } from '../ui/kit'
import { Overlay } from '../ui/Overlay'
import { ManualNotes, ManualReceipts, useAdminPayMode, useManualOverview } from './adminPay'
import { ThemeRow } from './misc'

/* ---------- shared ---------- */
export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const dc = useDevice()
  return (
    <Shell title={title} right={dc === 'ph' ? undefined : ''}>
      <div className="st g16 adm" style={dc === 'lp' ? { padding: '36px 40px 48px', maxWidth: 1120, margin: '0 auto' } : dc === 'tb' ? { padding: '28px 20px 32px', maxWidth: 760, margin: '0 auto' } : { padding: '6px 16px 28px' }}>
        <div className="rw bt g12 wr">{dc !== 'ph' ? <h1 className="h1">{title}</h1> : <span />}{action}</div>
        {children}
      </div>
    </Shell>
  )
}
/** Loads a list once and on demand; keeps the last good value while reloading. */
export function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(() => { fn().then(d => { setData(d); setErr(null) }, e => setErr(errorText(e))) }, [fn])
  useEffect(() => { load() }, [load])
  return { data, err, load }
}
export function State({ err, data, load, empty }: { err: string | null; data: unknown[] | null; load: () => void; empty: ReactNode }) {
  if (err && !data) return <ErrorBlock text={err} onRetry={load} />
  if (!data) return <Skeleton rows={4} />
  if (!data.length) return <>{empty}</>
  return null
}
function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <label className="srch adm-srch"><Icon name="search" size="s" /><input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoComplete="off" /></label>
}
export function Select<K extends string>({ label, value, items, onChange }: { label: string; value: K; items: [K, string][]; onChange: (v: K) => void }) {
  return (
    <div className="fld"><label className="fl">{label}</label>
      <span className="fi"><select className="asel" value={value} onChange={e => onChange(e.target.value as K)} aria-label={label}>{items.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></span>
    </div>
  )
}
export const chip = (tone: string, text: string) => <span className={`chip s-${tone}`}>{text}</span>
/** Runs an admin action with a busy flag and an error line. */
export function useRun() {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); return true } catch (e) { setErr(errorText(e)); return false } finally { setBusy(false) } }
  return { busy, err, setErr, run }
}

/** The one-time code a patient or a doctor types on the "forgot password" page. Shown once. */
function ResetCodeDialog({ who, onClose }: { who: { type: 'patient' | 'doctor'; id: string; name: string }; onClose: () => void }) {
  const [code, setCode] = useState<ResetCode | null>(null)
  const { busy, err, run } = useRun()
  const make = () => run(async () => setCode(await api.admin.resetCode(who.type, who.id)))
  return (
    <Overlay title="Parolni tiklash kodi" onClose={onClose} foot={code ? <Button onClick={onClose}>Tayyor</Button> : <><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} onClick={make}>Kod yaratish</Button></>}>
      <div className="st g12">
        <p className="mu"><b>{who.name}</b> uchun bir martalik kod. U «Parolni unutdingizmi?» sahifasida shu kod bilan yangi parol qoʻyadi.</p>
        {code && (
          <div className="adm-code st g6">
            <b className="tn">{code.code.replace(/(\d{3})(?=\d)/g, '$1 ')}</b>
            <span className="xs mu">{time(code.expires_at)} gacha amal qiladi · faqat hozir koʻrinadi</span>
          </div>
        )}
        {code && <Note icon="phone">Kodni bemorning oʻziga telefon orqali ayting. SMS yuborilmaydi.</Note>}
        {err && <Note tone="bad" icon="alert">{err}</Note>}
      </div>
    </Overlay>
  )
}

/** DELETE /admin/telegram-links/{type}/{id}/: Telegram unlinked and the account signed out on every device.
 *  The lists do not say who is linked, so the server's 404 is shown as a plain note. */
function TelegramUnlinkDialog({ who, onClose }: { who: { type: 'patient' | 'doctor'; id: string; name: string }; onClose: () => void }) {
  const [none, setNone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const go = async () => {
    setBusy(true); setErr(null)
    try { await api.admin.telegramUnlink(who.type, who.id); toast('Telegram uzildi'); onClose() }
    catch (e) { if (errorStatus(e) === 404) setNone(true); else setErr(errorText(e)) }
    finally { setBusy(false) }
  }
  return (
    <Overlay title={none ? 'Telegram ulanmagan' : 'Telegramni uzasizmi?'} onClose={onClose}
      foot={none ? <Button onClick={onClose}>Tushunarli</Button> : <><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button kind="dg" loading={busy} onClick={go}>Uzish</Button></>}>
      <div className="st g12">
        {none
          ? <Note icon="info"><b>{who.name}</b> hisobi Telegramga ulanmagan.</Note>
          : <>
            <p className="mu"><b>{who.name}</b> hisobining Telegram bogʻlanishi uziladi.</p>
            <Note tone="warn" icon="alert">U <b>barcha qurilmalardan chiqariladi</b>: sayt, telefon ilovasi va Telegram. Keyin telefon va parol bilan qayta kirib, Telegramni yana ulashi mumkin.</Note>
          </>}
        {err && <Note tone="bad" icon="alert">{err}</Note>}
      </div>
    </Overlay>
  )
}

/* ---------- dashboard ---------- */
const STATUS_LABEL: Record<string, string> = { pending_payment: 'Toʻlov kutilmoqda', paid: 'Navbatda', in_progress: 'Suhbat davom etmoqda', completed: 'Yakunlangan', expired: 'Muddati oʻtgan', cancelled: 'Bekor qilingan' }
export function AdminDashboard() {
  const nav = useNavigate()
  const [days, setDays] = useState<'7' | '30' | '90'>('30')
  const fn = useCallback(() => api.admin.summary(+days), [days])
  const { data: s, err, load } = useLoad<ReportSummary>(fn)
  const svcFn = useCallback(() => api.admin.services.list(), [])
  const { data: services } = useLoad(svcFn)
  const manual = useManualOverview(+days)
  const ms = manual.sum
  /* IKPU and package codes matter for Payme/Click only: online mode */
  const noIkpu = (manual.off ? services?.filter(x => x.is_active && x.price_tiyin > 0 && (!x.ikpu_code || !x.package_code)) : null) ?? []
  let n = 0
  const tile = (ic: IconName, label: string, value: number, fmt: (v: number) => string, sub?: ReactNode, to?: string) => (
    <button type="button" className="card adm-tile" style={{ '--i': n++ } as CSSProperties} onClick={to ? () => nav(to) : undefined} disabled={!to} aria-label={`${label}: ${fmt(value)}`}>
      <span className="lic"><Icon name={ic} size="s" /></span>
      <span className="st g4" style={{ minWidth: 0 }}><span className="xs mu">{label}</span><b className="adm-big tn"><CountUp value={value} format={fmt} /></b>{sub && <span className="xs mu2">{sub}</span>}</span>
    </button>
  )
  let body: ReactNode
  if (err && !s) body = <ErrorBlock text={err} onRetry={load} />
  else if (!s) body = <Skeleton rows={5} />
  else {
    const by = Object.entries(s.consultations.by_status).sort((a, b) => b[1] - a[1])
    body = (
      <>
        {noIkpu.length > 0 && (
          <Note tone="warn" icon="alert">
            {noIkpu.map(x => x.name).join(', ')}: IKPU yoki qadoq kodi kiritilmagan, toʻlov ishlamaydi. <button type="button" className="lnk sm" onClick={() => nav('/admin/services')}>Xizmatlarni ochish</button>
          </Note>
        )}
        <ManualNotes o={manual} />
        <div className="adm-tiles">
          {ms && tile('card', 'Daromad (cheklar)', ms.approved.total.amount_tiyin, som, `${ms.approved.total.count} ta · konsultatsiya ${ms.approved.consultation.count} · video ${ms.approved.video_section.count}`, '/admin/payments?status=approved')}
          {(!ms || s.payments.paid.count > 0) && tile('card', ms ? 'Payme / Click' : 'Daromad', s.payments.paid.amount_tiyin, som, `${s.payments.paid.count} ta toʻlov`, '/admin/payments?v=online')}
          {tile('chat', 'Konsultatsiyalar', s.consultations.total, num, `onlayn ${s.consultations.by_kind.online ?? 0} · klinika ${s.consultations.by_kind.clinic ?? 0}`)}
          {tile('user', 'Yangi bemorlar', s.new_patients, num, undefined, '/admin/patients')}
          {tile('users', 'Faol shifokorlar', s.active_doctors, num, undefined, '/admin/doctors')}
          {ms
            ? tile('refresh', 'Qaytarilgan', ms.refunded.total.amount_tiyin, som, `${ms.refunded.total.count} ta · kutilmoqda ${ms.refund_pending.total.count}`, '/admin/payments?status=refund_pending')
            : tile('refresh', 'Qaytarilgan', s.payments.refunded.amount_tiyin, som, `${s.payments.refunded.count} ta · kutilmoqda ${s.payments.refund_pending_count}`, '/admin/payments?v=online')}
          {tile('clock', 'Javob kutayotgan', s.unanswered_messages, num, 'oxirgi xabar bemordan')}
        </div>
        <section className="card st g12">
          <span className="lbl">Konsultatsiyalar holati</span>
          {by.length ? (
            <div className="st">
              {by.map(([k, n]) => <div key={k} className="li"><span className="gr sm">{STATUS_LABEL[k] ?? k}</span><b className="tn">{n}</b></div>)}
            </div>
          ) : <p className="sm mu">Bu davrda konsultatsiya yoʻq.</p>}
        </section>
        <p className="xs mu2">{date(s.date_from)} – {date(s.date_to)} · tibbiy maʼlumotsiz hisobot</p>
      </>
    )
  }
  return (
    <Page title="Boshqaruv paneli" action={<Segmented label="Davr" items={[['7', '7 kun'], ['30', '30 kun'], ['90', '90 kun']]} value={days} onChange={setDays} />}>
      {body}
    </Page>
  )
}

/* ---------- doctors ---------- */
const SPECIALTY_ITEMS = (Object.keys(SPECIALTY) as Specialty[]).map(k => [k, SPECIALTY[k].label] as [Specialty, string])
function DoctorForm({ d, onClose, onSaved }: { d: AdminDoctor | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: d?.full_name ?? '', phone: d ? localDigits(d.phone) : '', specialty: (d?.specialty ?? 'terapevt') as Specialty, bio: d?.bio ?? '', chief: d?.is_chief ?? false, pw: '' })
  const { busy, err, setErr, run } = useRun()
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(s => ({ ...s, [k]: v }))
  const save = async () => {
    if (f.name.trim().split(/\s+/).length < 2) { setErr('Familiya va ismni yozing.'); return }
    if (f.phone.length !== 9) { setErr('Telefon raqami toʻliq emas: 9 ta raqam.'); return }
    if (!d && f.pw.length < 8) { setErr('Parol kamida 8 belgidan iborat boʻlsin.'); return }
    if (d && f.pw && f.pw.length < 8) { setErr('Yangi parol kamida 8 belgidan iborat boʻlsin.'); return }
    const input = { full_name: f.name.trim(), phone: toE164(f.phone), specialty: f.specialty, bio: f.bio.trim() || null, is_chief: f.chief }
    const ok = await run(async () => {
      if (d) await api.admin.doctors.update(d.id, { ...input, ...(f.pw ? { password: f.pw } : {}) })
      else await api.admin.doctors.create({ ...input, password: f.pw })
    })
    if (ok) { toast(d ? 'Saqlandi' : 'Shifokor qoʻshildi'); onSaved(); onClose() }
  }
  return (
    <Overlay title={d ? 'Shifokorni tahrirlash' : 'Yangi shifokor'} onClose={onClose} foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} onClick={save}>{d ? 'Saqlash' : 'Qoʻshish'}</Button></>}>
      <div className="st g14">
        <Field label="Toʻliq ism" value={f.name} onChange={e => set('name', e.target.value)} placeholder="Familiya Ism" autoComplete="off" />
        <PhoneField label="Telefon (kirish uchun)" value={f.phone} onChange={v => set('phone', v)} />
        <Select label="Mutaxassislik" value={f.specialty} items={SPECIALTY_ITEMS} onChange={v => set('specialty', v)} />
        <TextArea label="Qisqacha maʼlumot" value={f.bio} onChange={v => set('bio', v)} rows={3} maxLength={2000} hint="Bemorlar shifokor sahifasida koʻradi." />
        <div className="rw g12"><span className="gr st g4"><b>Bosh shifokor</b><span className="sm mu">Yangi murojaatlarni birinchi koʻradi. Faqat bitta boʻladi.</span></span><Switch on={f.chief} onChange={v => set('chief', v)} label="Bosh shifokor" /></div>
        <PasswordField label={d ? 'Yangi parol (ixtiyoriy)' : 'Parol'} value={f.pw} onChange={e => set('pw', e.target.value)} autoComplete="new-password" hint="Kamida 8 belgi. Shifokorga oʻzingiz ayting." />
        {err && <Note tone="bad" icon="alert">{err}</Note>}
      </div>
    </Overlay>
  )
}
export function AdminDoctors() {
  const fn = useCallback(() => api.admin.doctors.list(), [])
  const { data, err, load } = useLoad<AdminDoctor[]>(fn)
  const [q, setQ] = useState('')
  const [form, setForm] = useState<AdminDoctor | 'new' | null>(null)
  const [code, setCode] = useState<AdminDoctor | null>(null)
  const [tg, setTg] = useState<AdminDoctor | null>(null)
  const [off, setOff] = useState<AdminDoctor | null>(null)
  const { busy, err: offErr, setErr, run } = useRun()
  const list = useMemo(() => {
    const k = q.trim().toLowerCase()
    return (data ?? []).filter(d => !k || d.full_name.toLowerCase().includes(k) || specialtyOf(d.specialty).label.toLowerCase().includes(k))
      .sort((a, b) => Number(b.is_active) - Number(a.is_active) || Number(b.is_chief) - Number(a.is_chief) || a.full_name.localeCompare(b.full_name))
  }, [data, q])
  const toggle = async (d: AdminDoctor) => {
    if (await run(async () => { await api.admin.doctors.update(d.id, { is_active: !d.is_active }) })) { toast(d.is_active ? 'Hisob oʻchirildi' : 'Hisob faollashtirildi'); setOff(null); load() }
  }
  return (
    <Page title="Shifokorlar" action={<Button size="sm" onClick={() => setForm('new')}><Icon name="plus" size="s" /> Shifokor qoʻshish</Button>}>
      <Search value={q} onChange={setQ} placeholder="Ism yoki mutaxassislik" />
      <State err={err} data={data} load={load} empty={<Empty icon="users" title="Shifokor yoʻq" text="Birinchi shifokorni qoʻshing: u telefon va parol bilan kiradi." />} />
      {data && list.length > 0 && (
        <div className="st g10">
          {list.map(d => (
            <div key={d.id} className={`card adm-row${d.is_active ? '' : ' off'}`}>
              <Avatar ini={initials(d.full_name)} src={d.image} />
              <span className="gr st g4" style={{ minWidth: 0 }}>
                <b className="ell">{d.full_name}</b>
                <span className="sm mu">{specialtyOf(d.specialty).label} · <span className="tn">{fmtPhone(d.phone)}</span></span>
                <span className="rw g6 wr">{d.is_chief && chip('in', 'Bosh shifokor')}{d.is_active ? chip('done', 'Faol') : chip('off', 'Oʻchirilgan')}</span>
              </span>
              <span className="adm-act">
                <Button kind="sec" size="sm" onClick={() => setForm(d)}><Icon name="pen" size="s" /> Tahrirlash</Button>
                <Button kind="gh" size="sm" onClick={() => setCode(d)}><Icon name="key" size="s" /> Parol kodi</Button>
                <Button kind="gh" size="sm" onClick={() => setTg(d)}><Icon name="out" size="s" /> Telegramni uzish</Button>
                <Button kind="gh" size="sm" onClick={() => (d.is_active ? setOff(d) : toggle(d))}>{d.is_active ? 'Oʻchirish' : 'Faollashtirish'}</Button>
              </span>
            </div>
          ))}
        </div>
      )}
      {form && <DoctorForm d={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={load} />}
      {code && <ResetCodeDialog who={{ type: 'doctor', id: code.id, name: code.full_name }} onClose={() => setCode(null)} />}
      {tg && <TelegramUnlinkDialog who={{ type: 'doctor', id: tg.id, name: tg.full_name }} onClose={() => setTg(null)} />}
      {off && (
        <Overlay title="Hisobni oʻchirasizmi?" onClose={() => { setOff(null); setErr(null) }} foot={<><Button kind="sec" onClick={() => { setOff(null); setErr(null) }}>Qolish</Button><Button kind="dg" loading={busy} onClick={() => toggle(off)}>Oʻchirish</Button></>}>
          <div className="st g12">
            <p className="mu"><b>{off.full_name}</b> endi tizimga kira olmaydi, ochiq sessiyalari yopiladi. Yozgan xulosalari va reyestrdagi yozuvlari saqlanadi. Keyin qayta faollashtirish mumkin.</p>
            {offErr && <Note tone="bad" icon="alert">{offErr}</Note>}
          </div>
        </Overlay>
      )}
    </Page>
  )
}

/* ---------- patients ---------- */
export function AdminPatients() {
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => { const t = setTimeout(() => setTerm(q), 300); return () => clearTimeout(t) }, [q])
  const fn = useCallback(() => api.admin.patients.list(term), [term])
  const { data, err, load } = useLoad<AdminPatient[]>(fn)
  const [code, setCode] = useState<AdminPatient | null>(null)
  const [tg, setTg] = useState<AdminPatient | null>(null)
  const [edit, setEdit] = useState<AdminPatient | null>(null)
  const [ph, setPh] = useState('')
  const { busy, err: runErr, setErr, run } = useRun()
  const close = () => { setEdit(null); setErr(null) }
  const savePhone = async () => {
    if (!edit) return
    if (ph.length !== 9) { setErr('Raqam toʻliq emas: 9 ta raqam kiriting.'); return }
    if (await run(async () => { await api.admin.patients.update(edit.id, { phone: toE164(ph) }) })) { toast('Raqam oʻzgartirildi'); close(); load() }
  }
  const toggle = async (p: AdminPatient) => {
    if (await run(async () => { await api.admin.patients.update(p.id, { is_active: !p.is_active }) })) { toast(p.is_active ? 'Hisob yopildi' : 'Hisob qayta ochildi'); load() }
    else toast(runErr ?? 'Saqlanmadi', 'bad')
  }
  return (
    <Page title="Bemorlar">
      <Search value={q} onChange={setQ} placeholder="Ism yoki telefon" />
      <State err={err} data={data} load={load} empty={<Empty icon="user" title={term ? 'Topilmadi' : 'Bemor yoʻq'} text={term ? 'Boshqa ism yoki raqam bilan qidiring.' : 'Bemorlar ilovada oʻzi roʻyxatdan oʻtadi.'} />} />
      {data && data.length > 0 && (
        <>
          <span className="xs mu2 tn">{data.length} ta bemor</span>
          <div className="st g10">
            {data.map(p => (
              <div key={p.id} className={`card adm-row${p.is_active ? '' : ' off'}`}>
                <Avatar ini={initials(p.full_name)} />
                <span className="gr st g4" style={{ minWidth: 0 }}>
                  <b className="ell">{p.full_name}</b>
                  <span className="sm mu"><span className="tn">{fmtPhone(p.phone)}</span> · {p.age} yosh · {p.gender === 'female' ? 'ayol' : 'erkak'}</span>
                  <span className="rw g6 wr">{p.is_active ? chip('done', 'Faol') : chip('off', 'Yopilgan')}<span className="xs mu2">roʻyxatdan: {date(p.created_at)}</span></span>
                </span>
                <span className="adm-act">
                  <Button kind="sec" size="sm" onClick={() => setCode(p)}><Icon name="key" size="s" /> Parol kodi</Button>
                  <Button kind="gh" size="sm" onClick={() => { setEdit(p); setPh(localDigits(p.phone)) }}><Icon name="phone" size="s" /> Raqam</Button>
                  <Button kind="gh" size="sm" onClick={() => setTg(p)}><Icon name="out" size="s" /> Telegramni uzish</Button>
                  <Button kind="gh" size="sm" disabled={busy} onClick={() => toggle(p)}>{p.is_active ? 'Yopish' : 'Qayta ochish'}</Button>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      {code && <ResetCodeDialog who={{ type: 'patient', id: code.id, name: code.full_name }} onClose={() => setCode(null)} />}
      {tg && <TelegramUnlinkDialog who={{ type: 'patient', id: tg.id, name: tg.full_name }} onClose={() => setTg(null)} />}
      {edit && (
        <Overlay title="Telefon raqamini oʻzgartirish" onClose={close} foot={<><Button kind="sec" onClick={close}>Bekor qilish</Button><Button loading={busy} onClick={savePhone}>Saqlash</Button></>}>
          <div className="st g12">
            <p className="mu"><b>{edit.full_name}</b> keyingi safar yangi raqam bilan kiradi. Raqam tasdiqlanmaydi — diqqat bilan kiriting.</p>
            <PhoneField label="Yangi raqam" value={ph} onChange={setPh} autoFocus />
            {runErr && <Note tone="bad" icon="alert">{runErr}</Note>}
          </div>
        </Overlay>
      )}
    </Page>
  )
}

/* ---------- payments ---------- */
const PAY_CHIP: Record<AdminPayment['status'], [string, string]> = {
  paid: ['done', 'Toʻlangan'], pending: ['pay', 'Kutilmoqda'], cancelled: ['off', 'Bekor qilingan'], refund_pending: ['wait', 'Qaytarilmoqda'], refunded: ['can', 'Qaytarilgan'],
}
/** /admin/payments: receipts (manual mode) and the Payme/Click payments. The link picks the tab (?v=online) and a
 *  receipt filter (?status=&target=); ?card=1 opens the card settings. */
export function AdminPayments() {
  const [params, setParams] = useSearchParams()
  const mode = useAdminPayMode()
  const view = params.get('v') === 'online' ? 'online' : 'receipts'
  if (mode !== 'manual') return <Page title="Toʻlovlar">{mode ? <OnlinePayments /> : <Skeleton rows={4} />}</Page>
  return (
    <Page title="Toʻlovlar">
      <Segmented label="Toʻlov turi" items={[['receipts', 'Cheklar'], ['online', 'Payme / Click']]} value={view} onChange={v => setParams(v === 'online' ? { v } : {}, { replace: true })} />
      {view === 'online' ? <OnlinePayments /> : <ManualReceipts key={params.toString()} status={params.get('status')} target={params.get('target')} card={params.get('card') === '1'} />}
    </Page>
  )
}
function OnlinePayments() {
  const fn = useCallback(() => api.admin.payments.list(), [])
  const { data, err, load } = useLoad<AdminPayment[]>(fn)
  const [f, setF] = useState<'all' | 'paid' | 'refunded' | 'other'>('all')
  const [refund, setRefund] = useState<AdminPayment | null>(null)
  const { busy, err: runErr, setErr, run } = useRun()
  const list = (data ?? []).filter(x => f === 'all' || (f === 'paid' ? x.status === 'paid' : f === 'refunded' ? x.status === 'refunded' || x.status === 'refund_pending' : x.status === 'pending' || x.status === 'cancelled'))
  const total = list.filter(x => x.status === 'paid').reduce((s, x) => s + x.amount_tiyin, 0)
  const close = () => { setRefund(null); setErr(null) }
  const doRefund = async () => {
    if (refund && await run(async () => { await api.admin.payments.refund(refund.id) })) { toast('Toʻlov qaytarildi'); close(); load() }
  }
  return (
    <>
      <div className="hsc"><Segmented label="Holat" items={[['all', 'Hammasi'], ['paid', 'Toʻlangan'], ['refunded', 'Qaytarilgan'], ['other', 'Bekor / kutilmoqda']]} value={f} onChange={setF} /></div>
      <State err={err} data={data} load={load} empty={<Empty icon="card" title="Toʻlov yoʻq" text="Bemor toʻlov qilganda shu yerda chiqadi." />} />
      {data && (
        <>
          <span className="xs mu2 tn">{list.length} ta · toʻlangan jami {som(total)}</span>
          {list.length === 0 && data.length > 0 && <p className="sm mu">Bu holatda toʻlov yoʻq.</p>}
          <div className="st g10">
            {list.map(x => (
              <div key={x.id} className="card adm-row">
                <span className="lic"><Icon name="card" size="s" /></span>
                <span className="gr st g4" style={{ minWidth: 0 }}>
                  <b className="tn">{som(x.amount_tiyin)}</b>
                  <span className="sm mu">{x.provider === 'payme' ? 'Payme' : 'Click'} · <span className="num">{x.order_no}</span></span>
                  <span className="rw g6 wr">{chip(PAY_CHIP[x.status][0], PAY_CHIP[x.status][1])}<span className="xs mu2 tn">{dateTime(x.paid_at ?? x.created_at)}</span></span>
                </span>
                {x.status === 'paid' && <span className="adm-act"><Button kind="gh" size="sm" onClick={() => setRefund(x)}><Icon name="refresh" size="s" /> Qaytarish</Button></span>}
              </div>
            ))}
          </div>
        </>
      )}
      {refund && (
        <Overlay title="Pulni qaytarasizmi?" onClose={close} foot={<><Button kind="sec" onClick={close}>Bekor qilish</Button><Button kind="dg" loading={busy} onClick={doRefund}>{som(refund.amount_tiyin)} qaytarish</Button></>}>
          <div className="st g12">
            <p className="mu">{refund.provider === 'payme' ? 'Payme' : 'Click'} orqali toʻlangan <b className="tn">{som(refund.amount_tiyin)}</b> qaytarilgan deb belgilanadi. Konsultatsiya hali yakunlanmagan boʻlsa, bekor qilinadi.</p>
            {!IS_MOCK && <Note icon="info">Pulning oʻzi toʻlov tizimining kabinetida qaytariladi.</Note>}
            {runErr && <Note tone="bad" icon="alert">{runErr}</Note>}
          </div>
        </Overlay>
      )}
    </>
  )
}

/* ---------- services ---------- */
function ServiceForm({ s, onClose, onSaved }: { s: AdminService; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: s.name, price: String(s.price_tiyin / 100), ikpu: s.ikpu_code ?? '', pkg: s.package_code ?? '', vat: String(s.vat_percent) })
  const { busy, err, setErr, run } = useRun()
  const set = (k: keyof typeof f, v: string) => setF(x => ({ ...x, [k]: v }))
  const save = async () => {
    const price = Math.round(Number(f.price.replace(/\s/g, '').replace(',', '.')) * 100), vat = Number(f.vat)
    if (!f.name.trim()) { setErr('Xizmat nomini yozing.'); return }
    if (!Number.isFinite(price) || price < 0) { setErr('Narxni soʻmda yozing, masalan 120000.'); return }
    if (f.ikpu && !/^\d{17}$/.test(f.ikpu)) { setErr('IKPU kodi 17 ta raqamdan iborat boʻladi.'); return }
    if (!Number.isInteger(vat) || vat < 0 || vat > 100) { setErr('QQS 0 dan 100 gacha butun son.'); return }
    if (await run(async () => { await api.admin.services.update(s.id, { name: f.name.trim(), price_tiyin: price, ikpu_code: f.ikpu || null, package_code: f.pkg.trim() || null, vat_percent: vat }) })) {
      toast('Xizmat saqlandi'); onSaved(); onClose()
    }
  }
  return (
    <Overlay title="Xizmatni tahrirlash" onClose={onClose} foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} onClick={save}>Saqlash</Button></>}>
      <div className="st g14">
        <Field label="Nomi" value={f.name} onChange={e => set('name', e.target.value)} />
        <Field label="Narxi" value={f.price} onChange={e => set('price', e.target.value.replace(/[^\d\s,.]/g, ''))} inputMode="decimal" suffix={<span className="sm mu" style={{ paddingRight: 14 }}>soʻm</span>} hint="Yangi narx yangi buyurtmalarga qoʻllanadi." />
        <Field label="IKPU kodi" value={f.ikpu} onChange={e => set('ikpu', e.target.value.replace(/\D/g, '').slice(0, 17))} inputMode="numeric" placeholder="17 ta raqam" hint="tasnif.soliq.uz dagi tibbiy xizmat kodi. Usiz toʻlov ishlamaydi." />
        <div className="cols2" style={{ gap: 12 }}>
          <Field label="Qadoq kodi" value={f.pkg} onChange={e => set('pkg', e.target.value.slice(0, 20))} placeholder="masalan 1501455" />
          <Field label="QQS, %" value={f.vat} onChange={e => set('vat', e.target.value.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" />
        </div>
        {err && <Note tone="bad" icon="alert">{err}</Note>}
      </div>
    </Overlay>
  )
}
export function AdminServices() {
  const fn = useCallback(() => api.admin.services.list(), [])
  const { data, err, load } = useLoad<AdminService[]>(fn)
  const [edit, setEdit] = useState<AdminService | null>(null)
  const { busy, run } = useRun()
  const toggle = async (s: AdminService) => {
    if (await run(async () => { await api.admin.services.update(s.id, { is_active: !s.is_active }) })) { toast(s.is_active ? 'Xizmat oʻchirildi' : 'Xizmat yoqildi'); load() }
  }
  return (
    <Page title="Xizmatlar">
      <State err={err} data={data} load={load} empty={<Empty icon="tag" title="Xizmat yoʻq" text="Xizmatlar serverda yaratiladi." />} />
      {data && data.length > 0 && (
        <div className="adm-svc">
          {data.map(s => {
            const fiscal = !!s.ikpu_code && !!s.package_code
            return (
              <section key={s.id} className={`card st g14${s.is_active ? '' : ' off'}`}>
                <div className="rw bt top g12">
                  <span className="st g4"><b className="h3">{s.name}</b><span className="sm mu">{s.kind === 'online' ? 'Onlayn' : 'Klinikada'} · <span className="num">{s.code}</span></span></span>
                  <Switch on={s.is_active} onChange={() => !busy && toggle(s)} label={`${s.name}: faol`} />
                </div>
                <b className="adm-big tn">{s.price_tiyin ? som(s.price_tiyin) : 'Bepul'}</b>
                <dl className="kv">
                  <div><dt>IKPU</dt><dd className="num">{s.ikpu_code ?? '—'}</dd></div>
                  <div><dt>Qadoq kodi</dt><dd className="num">{s.package_code ?? '—'}</dd></div>
                  <div><dt>QQS</dt><dd>{s.vat_percent}%</dd></div>
                  <div><dt>Yangilangan</dt><dd className="tn">{date(s.updated_at)}</dd></div>
                </dl>
                {s.price_tiyin > 0 && !fiscal && <Note tone="warn" icon="alert">IKPU va qadoq kodisiz bu xizmatga toʻlov qabul qilinmaydi.</Note>}
                <Button kind="sec" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => setEdit(s)}><Icon name="pen" size="s" /> Tahrirlash</Button>
              </section>
            )
          })}
        </div>
      )}
      {edit && <ServiceForm s={edit} onClose={() => setEdit(null)} onSaved={load} />}
    </Page>
  )
}

/* ---------- profile ---------- */
export function AdminProfile() {
  const nav = useNavigate()
  const me = useAuth(s => s.admin)
  const logout = useAuth(s => s.logout)
  const [ask, setAsk] = useState(false)
  if (!me) return null
  return (
    <Page title="Profil">
      <div className="rw g16"><Avatar ini={initials(me.full_name)} size="xl" /><div className="st g4"><b className="h2">{me.full_name}</b><span className="sm mu">Administrator · <span className="tn">{fmtPhone(me.phone)}</span></span></div></div>
      <section className="card st g12"><span className="lbl">Koʻrinish</span><ThemeRow /></section>
      <section className="card st g12"><span className="lbl">Xavfsizlik</span><p className="sm mu">Bu panelda tibbiy maʼlumot (shikoyat, tashxis, xabarlar) koʻrinmaydi. Har bir amal server jurnaliga yoziladi.</p></section>
      <Button kind="sec" block onClick={() => setAsk(true)}><Icon name="out" size="s" /> Chiqish</Button>
      {ask && (
        <Overlay title="Chiqasizmi?" onClose={() => setAsk(false)} foot={<><Button kind="sec" onClick={() => setAsk(false)}>Qolish</Button><Button onClick={async () => { await logout(); nav('/admin/login', { replace: true }) }}>Chiqish</Button></>}>
          <p className="mu">Qayta kirish uchun telefon va parol kerak boʻladi.</p>
        </Overlay>
      )}
    </Page>
  )
}
