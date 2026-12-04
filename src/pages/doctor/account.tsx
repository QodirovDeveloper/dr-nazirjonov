/* The doctor's notifications and profile (P_notif / P_profile for the chief and the specialist). */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { api, errorText, IS_MOCK } from '../../api'
import type { AppNotification } from '../../api/types'
import { Shell } from '../../layout/Shell'
import { doctorSub } from '../../lib/doctor'
import { useDevice } from '../../lib/device'
import { initials, phone as fmtPhone, stamp } from '../../lib/format'
import { toast, useAuth, useData } from '../../stores/app'
import { findCase, useDoctor, useDoctorUi } from '../../stores/doctor'
import { Icon, type IconName } from '../../ui/Icon'
import { Avatar, Button, Empty, ErrorBlock, Note, Skeleton } from '../../ui/kit'
import { Overlay } from '../../ui/Overlay'
import { PhotoUpload } from '../../ui/PhotoUpload'
import { ThemeRow } from '../misc'
import { TelegramSection } from '../telegram'
import { TG } from '../../lib/telegram'

const NOTIF_ICON: Record<AppNotification['type'], IconName> = {
  'payment.paid': 'queue', 'message.new': 'chat', 'consultation.referred': 'refer', 'visit.reminder': 'cal', 'consultation.accepted': 'check', 'record.signed': 'doc',
  /* manual payment: a new receipt for the chief to check (the others go to patients or the admin) */
  'manual_payment.submitted': 'card', 'manual_payment.approved': 'check', 'manual_payment.rejected': 'alert', 'manual_payment.video_submitted': 'card',
  'manual_payment.refund_required': 'refresh', 'video_subscription.activated': 'video', 'video_subscription.expiring': 'clock',
}

export function DoctorNotifications() {
  const dc = useDevice()
  const nav = useNavigate()
  const items = useData(s => s.notifications)
  const err = useData(s => s.notificationsError)
  const load = useData(s => s.loadNotifications)
  const loadUnread = useData(s => s.loadUnread)
  const queue = useDoctor(s => s.queue)
  const cases = useDoctor(s => s.cases)
  useEffect(() => { load() }, [load])
  const open = async (n: AppNotification, go: string) => {
    if (!n.read_at) { await api.notifications.read(n.id).catch(() => undefined); load(); loadUnread() }
    useDoctorUi.getState().setTab('chat')
    nav(go, { state: { from: '/doctor/notifications' } })
  }
  let rows
  if (err && !items) rows = <ErrorBlock text={err} onRetry={load} />
  else if (!items) rows = <Skeleton rows={4} />
  else if (!items.length) rows = <Empty icon="bell" title="Bildirishnoma yoʻq" text="Yangi bemor, xabar va yoʻnaltirish haqidagi xabarlar shu yerda chiqadi." />
  else rows = (
    <div className="st g8">
      {items.map(n => {
        const c = findCase({ queue, cases }, n.consultation_id)
        const sub = n.type === 'message.new' && c ? c.patient.full_name : n.body
        const go = n.type === 'visit.reminder' ? '/doctor/schedule' : n.type === 'manual_payment.submitted' ? '/doctor/payments' : n.consultation_id ? `/doctor/c/${n.consultation_id}` : '/doctor'
        return (
          <button key={n.id} type="button" className={`li nrow${n.read_at ? '' : ' un'}`} onClick={() => open(n, go)}>
            <span className="lic"><Icon name={NOTIF_ICON[n.type] ?? 'bell'} /></span>
            <span className="gr st g4"><b>{n.title}</b><span className="sm mu">{sub}</span></span>
            <span className="st g6" style={{ alignItems: 'flex-end' }}><span className="xs mu2 tn">{stamp(n.created_at)}</span>{!n.read_at && <i className="udot" aria-label="Oʻqilmagan" />}</span>
          </button>
        )
      })}
    </div>
  )
  return (
    <Shell back={dc === 'ph' ? '/doctor' : undefined} title="Bildirishnomalar">
      <div className="st g16" style={dc === 'ph' ? { padding: '4px 18px 24px' } : { padding: '32px 40px', maxWidth: 820, margin: '0 auto' }}>
        {dc !== 'ph' && <h1 className="h1">Bildirishnomalar</h1>}
        {rows}
        <p className="xs mu2">Telefon ekranidagi bildirishnomada tibbiy maʼlumot koʻrsatilmaydi.</p>
      </div>
    </Shell>
  )
}

export function DoctorProfile() {
  const dc = useDevice()
  const nav = useNavigate()
  const me = useAuth(s => s.doctor)
  const logout = useAuth(s => s.logout)
  const [dlg, setDlg] = useState<null | 'logout'>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!me) return <Shell title="Profil"><div className="padx"><Skeleton /></div></Shell>
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn() } catch (e) { setErr(errorText(e)) } finally { setBusy(false) } }
  const close = () => { setDlg(null); setErr(null) }
  const sub = doctorSub(me)
  const sec = (t: string, x: ReactNode) => <section className="card st g12"><span className="lbl">{t}</span>{x}</section>
  const info = (
    <dl className="kv">
      <div><dt>Toʻliq ism</dt><dd>{me.full_name}</dd></div>
      <div><dt>Lavozim</dt><dd>{sub}</dd></div>
      <div><dt>Telefon</dt><dd className="tn">{fmtPhone(me.phone)}</dd></div>
    </dl>
  )
  const security = (
    <>
      <div className="rw g12"><span className="gr st g4"><b>Parol</b><span className="sm mu">Parolni unutsangiz, klinika admini bir martalik kod beradi.</span></span></div>
    </>
  )
  const test = IS_MOCK && sec('Sinov rejimi · faqat soxta maʼlumot', (
    <>
      <p className="sm mu">Bemor tomonidagi qadam taqlid qilinadi: navbatga toʻlangan yangi bemor tushadi.</p>
      <div className="rw wr g8">
        {me.is_chief && <Button kind="sec" size="sm" disabled={busy} onClick={() => run(async () => { await api.doctor.simulateNewPatient(); await useDoctor.getState().load(); toast('Navbatga yangi bemor tushdi') })}>Navbatga yangi bemor</Button>}
        <Button kind="gh" size="sm" disabled={busy} onClick={() => run(async () => { await api.simulate.reset(); await useDoctor.getState().load(); toast('Namuna maʼlumot tiklandi') })}>Namunani tiklash</Button>
      </div>
      {err && !dlg && <Note tone="bad" icon="alert">{err}</Note>}
    </>
  ))
  const out = <div className="st g8"><Button kind="sec" block onClick={() => setDlg('logout')}><Icon name="out" size="s" /> Chiqish</Button></div>
  const photo = (
    <PhotoUpload name={me.full_name} image={me.image}
      onUpload={async (file, onProgress) => { useAuth.setState({ doctor: await api.doctor.uploadPhoto(file, onProgress) }) }}
      onDelete={async () => { useAuth.setState({ doctor: await api.doctor.deletePhoto() }) }} />
  )
  const head = <div className="rw g16"><Avatar ini={initials(me.full_name)} src={me.image} size="xl" /><div className="st g4"><b className="h2">{me.full_name}</b><span className="sm mu">{sub}</span></div></div>
  const sections = <>{sec('Profil rasmi', photo)}{sec('Shaxsiy maʼlumotlar', info)}{sec('Parol', security)}{sec('Koʻrinish', <ThemeRow />)}{sec('Telegram', <TelegramSection role="doctor" />)}</>
  return (
    <Shell title="Profil">
      {dc === 'lp'
        ? <div className="wrapc" style={{ ['--mw' as string]: '1000px', padding: 40 }}><div className="st g24">{head}<div className="cols2" style={{ gap: 20 }}>{sections}</div>{test}{out}</div></div>
        : <div className="st g16" style={dc === 'tb' ? { padding: '28px 18px 30px', maxWidth: 620, margin: '0 auto' } : { padding: '6px 18px 30px' }}>{head}{sections}{test}{out}</div>}
      {dlg === 'logout' && (
        <Overlay title="Chiqasizmi?" onClose={close} foot={<><Button kind="sec" onClick={close}>Qolish</Button><Button loading={busy} onClick={() => run(async () => { await logout(); nav('/staff/login', { replace: true }) })}>Chiqish</Button></>}>
          <p className="mu">{TG
            ? 'Ish joyini Telegramda qayta ochsangiz, u yana oʻzi kiradi. Butunlay toʻxtatish uchun Profil → Telegram boʻlimida “Telegramni uzish”ni bosing.'
            : 'Bu qurilmaga bildirishnoma kelmaydi. Qayta kirish uchun telefon va parol kerak boʻladi.'}</p>
        </Overlay>
      )}
    </Shell>
  )
}
