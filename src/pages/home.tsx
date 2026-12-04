/* Patient home, dark reference (2026-11-14): greeting with the bell, search, specialty pills, a doctor carousel,
   the chief's card with the price, the current consultation and the next clinic visit.
   Data: consultations, GET /doctors/, services, unread count — nothing the backend does not have (no ratings, no photos). */
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api'
import type { Consultation, ConsultationPayState, Doctor } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { firstName, initials, isTomorrow, longDate, som, time, weekday } from '../lib/format'
import { payPath } from '../lib/pay'
import { specialtyOf } from '../lib/specialty'
import { headline, journey, stageOf, type Stage } from '../lib/status'
import { currentConsultation, useAuth, useData, visitOf } from '../stores/app'
import { usePayMode, usePayState } from '../stores/pay'
import { Icon } from '../ui/Icon'
import { Button, Count, DateTile, ErrorBlock, Face, JourneyV, Skeleton } from '../ui/kit'
import { CancelDialog, useConsultations, useOnlineService } from './common'
import { HomeLessons } from './videos'

interface Cta { label: ReactNode; to: string }
function actions(c: Consultation, stage: Stage, visit: Consultation | null, pay: ConsultationPayState | null): { cta: Cta; sec?: Cta | 'cancel' } {
  const chat = `/consultations/${c.id}/chat`, rec = c.record_id ? `/records/${c.record_id}` : `/consultations/${c.id}`
  switch (stage) {
    /* the payment screen: the card and the receipt in manual mode, the Payme/Click step otherwise */
    case 'pay': return { cta: { label: pay?.payment?.status === 'pending' ? 'Chek holati' : pay?.payment?.status === 'rejected' ? 'Yangi chek yuborish' : `${som(c.price_tiyin)} toʻlash`, to: payPath(c.id) }, sec: 'cancel' }
    case 'queue': return { cta: { label: 'Suhbatni ochish', to: chat } }
    case 'chat': case 'ref': return { cta: { label: <>Suhbatga oʻtish <Count n={c.unread_count} /></>, to: chat } }
    case 'done': return { cta: { label: 'Xulosani ochish', to: rec } }
    case 'clinic': return { cta: { label: 'Batafsil', to: `/clinic/${visit?.id ?? c.id}` }, sec: { label: 'Xulosani ochish', to: rec } }
    case 'exp': case 'can': return { cta: { label: 'Yangi konsultatsiya', to: '/new' } }
  }
}

let doctorsCache: Doctor[] | null = null
export function useDoctors() {
  const [list, setList] = useState<Doctor[] | null>(doctorsCache)
  useEffect(() => { if (!doctorsCache) api.doctors.list().then(x => { doctorsCache = x; setList(x) }, () => setList([])) }, [])
  return list
}
/** Morning from 5 to 11, day until 18, evening after that and through the night. */
const greeting = () => { const h = new Date().getHours(); return h >= 5 && h < 11 ? 'Xayrli tong' : h >= 11 && h < 18 ? 'Xayrli kun' : 'Xayrli kech' }

export function Home() {
  const dc = useDevice()
  const nav = useNavigate()
  const me = useAuth(s => s.me)
  const svc = useOnlineService()
  const doctors = useDoctors()
  const { list, error, reload } = useConsultations()
  const unread = useData(s => s.unread)
  const [cancel, setCancel] = useState<Consultation | null>(null)
  const mode = usePayMode()
  const cur = list ? currentConsultation(list) : null
  const pay = usePayState(cur, mode)
  const pv = { mode, state: pay }
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30_000); return () => clearInterval(t) }, [])

  if (error && !list) return <Shell title="Asosiy"><ErrorBlock text={error} onRetry={reload} /></Shell>
  if (!list) return <Shell title="Asosiy"><div className="padx"><Skeleton rows={5} /></div></Shell>

  const c = currentConsultation(list)
  const visit = visitOf(list, c)
  const stage = c ? stageOf(c, visit) : null
  const open = !!c && !!stage && stage !== 'exp' && stage !== 'can'
  const price = svc ? som(svc.price_tiyin) : ''
  const lp = dc === 'lp'
  const upcoming = list.filter(v => v.kind === 'clinic' && v.status === 'paid' && v.scheduled_at && Date.parse(v.scheduled_at) > Date.now())
    .sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!))[0] ?? null
  const sorted = doctors ? [...doctors].sort((a, b) => Number(b.is_chief) - Number(a.is_chief)) : []
  const chief = sorted.find(d => d.is_chief) ?? null

  const top = (
    <div className="htop">
      <button type="button" className="av" onClick={() => nav('/profile')} aria-label="Profil">{me ? initials(me.full_name) : ''}</button>
      <div className="gr"><b>{me ? firstName(me.full_name) : ''}</b><span className="sm mu">{greeting()}</span></div>
      <button type="button" className="cib" onClick={() => nav('/notifications')} aria-label="Bildirishnomalar"><Icon name="bell" />{unread > 0 && <i className="dot" />}</button>
    </div>
  )
  const search = (
    <button type="button" className="hsearch" onClick={() => nav('/doctors')} aria-label="Shifokor yoki mutaxassislikni qidirish">
      <span className="gr">Shifokor yoki mutaxassislik</span><span className="cib" style={{ width: 44, height: 44, flex: '0 0 44px', boxShadow: 'none', background: 'transparent' }}><Icon name="search" /></span>
    </button>
  )

  /* the current consultation (or a short start card) */
  let now
  if (open && c && stage) {
    const h = headline(c, visit, pv), act = actions(c, stage, visit, pay)
    now = (
      <section className="hero st g12">
        <span className="kick"><Icon name="pulse" size="xs" /> HOZIRGI KONSULTATSIYA</span>
        <h1 style={{ fontSize: lp ? 30 : 24 }}>{h.title}</h1>
        <p>{h.sub}</p>
        <div className="rw g8 wr">
          <Button kind="sec" style={{ background: '#fff', color: '#1d55b3', boxShadow: 'none' }} onClick={() => nav(act.cta.to)}>{act.cta.label}</Button>
          {act.sec && (act.sec === 'cancel'
            ? <Button kind="gh" style={{ color: '#fff' }} onClick={() => setCancel(c)}>Bekor qilish</Button>
            : <Button kind="gh" style={{ color: '#fff' }} onClick={() => nav((act.sec as Cta).to)}>{(act.sec as Cta).label}</Button>)}
        </div>
      </section>
    )
  } else {
    now = (
      <section className="hero rw g16">
        <div className="gr st g8">
          <h1 style={{ fontSize: lp ? 32 : 24 }}>Sogʻligʻingiz uchun shaxsiy eʼtibor</h1>
          <p>Shikoyatingizni yozing — bosh shifokor koʻradi.</p>
          <span><Button kind="sec" style={{ background: '#fff', color: '#1d55b3', boxShadow: 'none' }} onClick={() => nav('/new')}>Konsultatsiya boshlash</Button></span>
        </div>
        <span className="rb" style={{ width: 64, height: 64, flex: '0 0 64px', background: '#111', color: '#fff' }} aria-hidden="true"><Icon name="chev" /></span>
      </section>
    )
  }

  const fields = doctors ? [...new Set(doctors.map(d => d.specialty))] : []
  const specialties = fields.length > 0 && (
    <section className="st g12">
      <div className="sect"><h2>Mutaxassisliklar</h2><button type="button" className="sm mu" onClick={() => nav('/doctors')}>Barchasi</button></div>
      <div className="hrow">
        {fields.map(f => { const s = specialtyOf(f); return (
          <button key={f} type="button" className="spill" onClick={() => nav(`/doctors?s=${f}`)}><span className="si"><Icon name={s.icon} /></span>{s.label}</button>
        ) })}
      </div>
    </section>
  )

  const carousel = sorted.length > 0 && (
    <section className="st g12">
      <div className="sect"><h2>Shifokorlar</h2><button type="button" className="sm mu" onClick={() => nav('/doctors')}>Barchasi</button></div>
      <div className="hrow">
        {sorted.map(d => (
          <button key={d.id} type="button" className="dbig" onClick={() => nav(`/doctors/${d.id}`)} aria-label={`${d.full_name}, ${specialtyOf(d.specialty).label}`}>
            {d.is_chief && <span className="tag"><Icon name="shield" size="xs" /> Bosh shifokor</span>}
            <span className="ini"><Face src={d.image} name={d.full_name} /></span>
            <span className="bar"><span className="gr" style={{ minWidth: 0 }}><b className="ell">{d.full_name}</b><small>{specialtyOf(d.specialty).label}</small></span><span className="rb"><Icon name="chat" size="s" /></span></span>
          </button>
        ))}
      </div>
    </section>
  )

  const featured = chief && (
    <button type="button" className="dwide" onClick={() => nav(`/doctors/${chief.id}`)}>
      <span className="ph"><Face src={chief.image} name={chief.full_name} /></span>
      <span className="gr st g6" style={{ justifyContent: 'center' }}>
        <b className="h3">{chief.full_name}</b>
        <span className="sm mu">{specialtyOf(chief.specialty).label} · bosh shifokor</span>
        {price && <span><span className="price tn">{price}</span> <span className="xs mu">bir konsultatsiya</span></span>}
      </span>
    </button>
  )

  const upcomingCard = upcoming?.scheduled_at && (
    <button type="button" className="dwide" style={{ alignItems: 'center' }} onClick={() => nav(`/clinic/${upcoming.id}`)}>
      <DateTile iso={upcoming.scheduled_at} />
      <span className="gr st g4"><b>Klinikada qayta koʻrik</b><span className="sm mu">{isTomorrow(upcoming.scheduled_at) ? 'Ertaga' : weekday(upcoming.scheduled_at)}, {longDate(upcoming.scheduled_at)} · {time(upcoming.scheduled_at)}</span></span>
      <Icon name="chev" size="s" />
    </button>
  )
  const path = open && c && <section className="card st g10"><span className="lbl">Yoʻl</span><JourneyV nodes={journey(c, visit, c.unread_count, pv)} /></section>
  const dialog = cancel && <CancelDialog c={cancel} onClose={() => setCancel(null)} />

  if (!lp) {
    return (
      <Shell title="Asosiy" noHdr>
        <div className="st g24" style={dc === 'tb' ? { padding: '32px 20px 24px', maxWidth: 640, margin: '0 auto' } : { padding: '18px 20px 24px' }}>
          {top}{search}{now}{upcomingCard}<HomeLessons />{specialties}{carousel}{featured}
        </div>
        {dialog}
      </Shell>
    )
  }
  return (
    <Shell title="Asosiy">
      <div className="wrapc" style={{ ['--mw' as string]: '1180px', padding: '36px 44px' }}>
        <div className="homeg">
          <div className="st" style={{ ['--g' as string]: '28px' }}>{top}{search}{now}<HomeLessons />{specialties}{carousel}</div>
          <div className="st g24">{featured}{upcomingCard}{path}</div>
        </div>
      </div>
      {dialog}
    </Shell>
  )
}
