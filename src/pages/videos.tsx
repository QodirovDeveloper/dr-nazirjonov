/* Video lessons for the patient, on the website and in the app: sections → lessons → the player.
   Manual payment mode (docs MANUAL-PAYMENT-FRONTEND.md §5): a paid section opens for a month once the admin approves
   the patient's receipt (`access`); until then its lessons list is empty and the page offers "1 oyga ochish"
   (/videos/:sid/pay, pages/videoPay.tsx). A free section is open to all. In online mode there is no `access` and
   every patient watches, as before. Section images and thumbnails are open links: a plain <img src>, no token. */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api, errorCode, errorText, onServerEvent } from '../api'
import type { VideoItem, VideoSection, VideoSectionDetail, VideoSubscription } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { longDate, som } from '../lib/format'
import { videoPayPath } from '../lib/pay'
import { usePlayer } from '../lib/player'
import { onSignOut } from '../stores/app'
import { usePayMode } from '../stores/pay'
import { Icon, type IconName } from '../ui/Icon'
import { Button, Empty, ErrorBlock, Note, Skeleton } from '../ui/kit'
import { clock, VideoPlayer } from '../ui/VideoPlayer'

/* Kept between pages, so going back is instant; each page still reloads them in the background. */
let sectionsCache: VideoSection[] | null = null
const detailCache = new Map<string, VideoSectionDetail>()
let subsCache: VideoSubscription[] | null = null
onSignOut(() => { sectionsCache = null; detailCache.clear(); subsCache = null })

/* A receipt decision or a month about to end arrives as a notification: the pages on screen read their data again. */
const reloads = new Set<() => void>()
onServerEvent(e => { if (e.type === 'notification.new') for (const f of reloads) f() })
function useReload(load: () => void) {
  useEffect(() => { reloads.add(load); return () => { reloads.delete(load) } }, [load])
}

export function useVideoSections() {
  const [list, setList] = useState(sectionsCache)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(() => { setErr(null); api.videos.sections().then(x => { sectionsCache = x; setList(x) }, e => setErr(errorText(e))) }, [])
  useEffect(load, [load])
  useReload(load)
  return { list, err, load }
}
/** One section with its lessons (in manual mode also the patient's access). `put` changes it on screen and in the cache. */
export function useSection(id: string) {
  const [data, setData] = useState<VideoSectionDetail | null>(detailCache.get(id) ?? null)
  const [err, setErr] = useState<{ text: string; missing: boolean } | null>(null)
  const load = useCallback(() => {
    setErr(null)
    api.videos.section(id).then(x => { detailCache.set(id, x); setData(x) }, e => setErr({ text: errorText(e), missing: errorCode(e) === 'not_found' }))
  }, [id])
  useEffect(() => { setData(detailCache.get(id) ?? null); load() }, [id, load])
  useReload(load)
  const put = useCallback((x: VideoSectionDetail) => { detailCache.set(id, x); setData(x) }, [id])
  return { data, err, load, put }
}
/** GET /me/video-subscriptions/ (manual mode only): the paid months, sections the admin hid included. Quiet on errors. */
function useSubscriptions(on: boolean) {
  const [subs, setSubs] = useState(subsCache)
  const load = useCallback(() => { if (on) api.videos.subscriptions().then(x => { subsCache = x; setSubs(x) }, () => undefined) }, [on])
  useEffect(load, [load])
  useReload(load)
  return on ? subs : null
}

/* ---------- access (manual mode) ---------- */
const DAY = 864e5
export const daysLeft = (iso: string) => Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / DAY))
/** A paid section the patient cannot watch now (manual mode): its lessons list is empty. */
export const isLocked = (s: VideoSection) => !!s.access && !s.access.active && s.price_tiyin > 0
interface AccessView { tone: 'ok' | 'info' | 'warn' | 'bad'; icon: IconName; text: string }
/** The state of a paid section in a few words; null for a free one, a never-paid one (the lock says it) and in online mode. */
function accessView(s: VideoSection): AccessView | null {
  const a = s.access
  if (!a || s.price_tiyin <= 0) return null
  if (a.active) return { tone: 'ok', icon: 'check', text: a.active_until ? `${longDate(a.active_until)}gacha ochiq` : 'Ochiq' }
  if (a.payment_status === 'pending') return { tone: 'info', icon: 'clock', text: 'Chek tekshirilmoqda' }
  if (a.payment_status === 'rejected') return { tone: 'bad', icon: 'alert', text: 'Chek rad etildi' }
  if (a.active_until) return { tone: 'warn', icon: 'lock', text: 'Muddati tugagan' }
  return null
}
function AccessTag({ s }: { s: VideoSection }) {
  const v = accessView(s)
  return v && <span className={`vd-acc ${v.tone}`}><Icon name={v.icon} size="xs" />{v.text}</span>
}
const LockBadge = () => <span className="vd-lock" role="img" aria-label="Obuna bilan ochiladi"><Icon name="lock" size="s" /></span>

/** Instead of the lessons of a locked section: what it takes to open it, or the receipt's state. */
function Paywall({ s, onPay }: { s: VideoSectionDetail; onPay: () => void }) {
  const a = s.access
  const price = som(s.price_tiyin)
  let icon: IconName = 'lock', tone = '', title = 'Darslar obuna bilan ochiladi', cta: string | null = `1 oyga ochish — ${price}`
  let text = `${lessons(s.video_count)}. Kartaga oʻtkazib, chekni yuborasiz: admin tasdiqlagach boʻlim 1 oyga ochiladi.`
  if (a?.payment_status === 'pending') {
    icon = 'clock'; tone = 'tint-info'; title = 'Chek tekshirilmoqda'; cta = null
    text = 'Admin tasdiqlagach boʻlim 1 oyga ochiladi va xabar keladi.'
  } else if (a?.payment_status === 'rejected') {
    icon = 'alert'; tone = 'tint-bad'; title = 'Chek tasdiqlanmadi'; cta = 'Yangi chek yuborish'
    text = 'Summa va karta raqamini tekshirib, yangi chek yuboring. Savolingiz boʻlsa, klinikaga murojaat qiling.'
  } else if (a?.active_until) {
    tone = 'tint-warn'; title = 'Obuna muddati tugadi'
    text = `${longDate(a.active_until)}da tugadi. Darslarni yana koʻrish uchun boʻlimni 1 oyga oching.`
  }
  return (
    <section className="card vd-wall" aria-live="polite">
      <span className={`lic ${tone}`}><Icon name={icon} /></span>
      <b className="h3">{title}</b>
      <p className="sm mu">{text}</p>
      {cta && <Button size="lg" onClick={onPay}>{cta}</Button>}
    </section>
  )
}
/** An open paid month: a way to add one more when it ends within a week (or the last extension receipt's state). */
function Extend({ s, onPay }: { s: VideoSectionDetail; onPay: () => void }) {
  const a = s.access
  if (!a?.active || !a.active_until || s.price_tiyin <= 0) return null
  if (a.payment_status === 'pending') return <span className="rw g6 xs mu"><Icon name="clock" size="xs" />Uzaytirish cheki tekshirilmoqda</span>
  const d = daysLeft(a.active_until)
  if (d > 7 && a.payment_status !== 'rejected') return null
  return (
    <div className="rw g10 wr" style={{ alignItems: 'center', marginTop: 4 }}>
      <span className={`sm ${a.payment_status === 'rejected' ? 'vd-bad' : 'vd-warn'}`}>{a.payment_status === 'rejected' ? 'Uzaytirish cheki tasdiqlanmadi.' : `Obuna tugashiga ${d} kun qoldi.`}</span>
      <Button kind="sec" size="sm" onClick={onPay}>1 oyga uzaytirish</Button>
    </div>
  )
}

/** A section image or a lesson thumbnail; a calm gradient with an icon when there is none or it fails to load. */
export function Cover({ src, icon = 'video' }: { src: string | null | undefined; icon?: IconName }) {
  const [broken, setBroken] = useState<string | null>(null)
  return (
    <span className="vd-cover" aria-hidden="true">
      {src && broken !== src ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(src)} /> : <Icon name={icon} size="xl" />}
    </span>
  )
}
const priceText = (t: number) => (t > 0 ? `oyiga ${som(t)}` : 'bepul')
export const lessons = (n: number) => `${n} ta dars`

function SectionCard({ s, onOpen }: { s: VideoSection; onOpen: () => void }) {
  return (
    <button type="button" className="vd-card" onClick={onOpen}>
      <Cover src={s.image} />
      {isLocked(s) && <LockBadge />}
      <span className="vd-card-b st g6">
        <b className="h3">{s.title}</b>
        {s.description && <span className="sm mu vd-2l">{s.description}</span>}
        <span className="rw g8 wr"><span className="vd-tag"><Icon name="video" size="xs" />{lessons(s.video_count)}</span><AccessTag s={s} /><span className="vd-price tn">{priceText(s.price_tiyin)}</span></span>
      </span>
    </button>
  )
}
/** "Video darslar" on the home page: a row of sections; nothing at all when there are none (or they fail to load). */
export function HomeLessons() {
  const nav = useNavigate()
  const { list } = useVideoSections()
  if (!list?.length) return null
  return (
    <section className="st g12">
      <div className="sect"><h2>Video darslar</h2><button type="button" className="sm mu" onClick={() => nav('/videos')}>Barchasi</button></div>
      <div className="hrow">
        {list.map(s => (
          <button key={s.id} type="button" className="vd-mini" onClick={() => nav(`/videos/${s.id}`)} aria-label={`${s.title}, ${lessons(s.video_count)}${isLocked(s) ? ', obuna bilan' : ''}`}>
            <Cover src={s.image} />
            {isLocked(s) && <LockBadge />}
            <b className="ell">{s.title}</b>
            <small>{lessons(s.video_count)}</small>
          </button>
        ))}
      </div>
    </section>
  )
}

const padOf = (dc: string) => (dc === 'lp' ? { padding: '32px 40px 44px', maxWidth: 1120, margin: '0 auto' } : dc === 'tb' ? { padding: '28px 20px 32px', maxWidth: 760, margin: '0 auto' } : { padding: '4px 18px 28px' })

/** "Obunalarim": the paid months, and the only way into a section the admin hid while its month runs (an ended month
 *  of a hidden section would not open, so it is left out). */
function MySubs({ subs, list }: { subs: VideoSubscription[]; list: VideoSection[] }) {
  const nav = useNavigate()
  const listed = new Set(list.map(s => s.id))
  const shown = subs.filter(s => s.is_active || listed.has(s.section.id))
  if (!shown.length) return null
  return (
    <section className="st g10" aria-label="Obunalarim">
      <span className="lbl">Obunalarim</span>
      <div className="vd-subs">
        {shown.map(s => {
          const d = daysLeft(s.active_until)
          const text = !s.is_active ? `Muddati tugagan · ${longDate(s.active_until)}` : `${longDate(s.active_until)}gacha ochiq${d <= 7 ? ` · ${d} kun qoldi` : ''}`
          return (
            <button key={s.section.id} type="button" className="li lrow" onClick={() => nav(`/videos/${s.section.id}`)}>
              <span className="vd-sthumb"><Cover src={s.section.image} /></span>
              <span className="gr st g4" style={{ minWidth: 0 }}>
                <b className="ell">{s.section.title}</b>
                <span className={`xs ${!s.is_active || d <= 3 ? 'vd-warn' : 'mu'}`}>{text}</span>
              </span>
              <Icon name="chev" size="s" />
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function VideoSections() {
  const dc = useDevice()
  const nav = useNavigate()
  const mode = usePayMode()
  const { list, err, load } = useVideoSections()
  const subs = useSubscriptions(mode === 'manual')
  let body
  if (err && !list) body = <ErrorBlock text={err} onRetry={load} />
  else if (!list) body = <Skeleton rows={3} />
  else if (!list.length) body = <Empty icon="video" title="Hozircha video dars yoʻq" text="Darslar qoʻshilganda shu yerda chiqadi." />
  else body = <div className="vd-grid">{list.map(s => <SectionCard key={s.id} s={s} onOpen={() => nav(`/videos/${s.id}`)} />)}</div>
  return (
    <Shell title="Video darslar">
      <div className="st g16" style={padOf(dc)}>
        <h1 className="h1">Video darslar</h1>
        <p className="sm mu">Shifokorlarimizning video darslari: istalgan vaqtda, telefoningizda.</p>
        {subs && list && <MySubs subs={subs} list={list} />}
        {body}
        {!!list?.some(isLocked) && <Note icon="info">Pullik boʻlim 1 oyga ochiladi: kartaga oʻtkazib, toʻlov chekini yuborasiz.</Note>}
        {mode === 'online' && !!list?.some(s => s.price_tiyin > 0) && <Note icon="info">Hozircha barcha darslar ochiq.</Note>}
      </div>
    </Shell>
  )
}

function LessonRow({ v, n, on, onOpen }: { v: VideoItem; n: number; on?: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={`vd-row${on ? ' on' : ''}`} onClick={onOpen} aria-current={on ? 'true' : undefined}>
      <span className="vd-thumb"><Cover src={v.thumbnail} />{v.duration_seconds != null && <span className="vd-dur">{clock(v.duration_seconds)}</span>}</span>
      <span className="gr st g4" style={{ minWidth: 0 }}>
        <b className="vd-2l">{n}. {v.title}</b>
        {on ? <span className="vd-now"><Icon name="play" size="xs" />Hozir</span> : v.description && <span className="xs mu vd-2l">{v.description}</span>}
      </span>
    </button>
  )
}

export function VideoSectionPage() {
  const { sid = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const { data, err, load } = useSection(sid)
  const pay = () => nav(videoPayPath(sid))
  if (err && !data) {
    return (
      <Shell back="/videos" title="Video darslar">
        {err.missing
          ? <Empty icon="video" title="Boʻlim topilmadi" text="U yashirilgan yoki oʻchirilgan boʻlishi mumkin." action={<Button kind="sec" size="sm" onClick={() => nav('/videos')}>Barcha darslar</Button>} />
          : <ErrorBlock text={err.text} onRetry={load} />}
      </Shell>
    )
  }
  return (
    <Shell back="/videos" title={data?.title ?? 'Video darslar'}>
      <div className="st g16" style={padOf(dc)}>
        {dc !== 'ph' && <Button kind="gh" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => nav('/videos')}><Icon name="back" size="s" /> Video darslar</Button>}
        {!data ? <Skeleton rows={4} /> : (
          <>
            <section className="vd-hero">
              <Cover src={data.image} />
              <div className="st g8" style={{ padding: dc === 'ph' ? '14px 16px 16px' : '18px 22px 22px' }}>
                <h1 className={dc === 'ph' ? 'h2' : 'h1'}>{data.title}</h1>
                {data.description && <p className="sm mu">{data.description}</p>}
                <span className="rw g8 wr"><span className="vd-tag"><Icon name="video" size="xs" />{lessons(isLocked(data) ? data.video_count : data.videos.length)}</span><AccessTag s={data} /><span className="vd-price tn">{priceText(data.price_tiyin)}</span></span>
                <Extend s={data} onPay={pay} />
              </div>
            </section>
            {isLocked(data) ? <Paywall s={data} onPay={pay} /> : data.videos.length
              ? <div className={dc === 'lp' ? 'cols2' : 'st g10'}>{data.videos.map((v, i) => <LessonRow key={v.id} v={v} n={i + 1} onOpen={() => nav(`/videos/${sid}/${v.id}`)} />)}</div>
              : <Empty icon="video" title="Bu boʻlimda hali dars yoʻq" text="Darslar tayyor boʻlganda shu yerda chiqadi." />}
          </>
        )}
      </div>
    </Shell>
  )
}

export function VideoWatch() {
  const { sid = '', vid = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const { data, err, load } = useSection(sid)
  const i = data ? data.videos.findIndex(x => x.id === vid) : -1
  const v = i >= 0 ? data!.videos[i] : null
  const next = data && i >= 0 && i < data.videos.length - 1 ? data.videos[i + 1] : null
  const open = (id: string) => nav(`/videos/${sid}/${id}`)
  const pay = useCallback(() => nav(videoPayPath(sid)), [nav, sid])
  /* the month ended while watching (403 subscription_required): read the section again, it shows the paywall */
  const locked = usePlayer(s => s.id === vid && s.phase === 'locked')
  useEffect(() => { if (locked) load() }, [locked, load])
  if (data && isLocked(data)) {
    return (
      <Shell back={`/videos/${sid}`} title={data.title}>
        <div className="st g16" style={padOf(dc)}>
          <Paywall s={data} onPay={pay} />
          <Button kind="gh" style={{ alignSelf: 'center' }} onClick={() => nav(`/videos/${sid}`)}>Boʻlimga qaytish</Button>
        </div>
      </Shell>
    )
  }
  if (data && !v) {
    return (
      <Shell back={`/videos/${sid}`} title={data.title}>
        <Empty icon="video" title="Dars topilmadi" text="U olib tashlangan yoki hali nashr qilinmagan." action={<Button kind="sec" size="sm" onClick={() => nav(`/videos/${sid}`)}>Boʻlimga qaytish</Button>} />
      </Shell>
    )
  }
  const player = <VideoPlayer key={vid} videoId={vid} title={v?.title ?? ''} poster={v?.thumbnail} compact={dc !== 'ph'} next={next ? { title: next.title, open: () => open(next.id) } : null} onLocked={pay} />
  const about = (
    <div className="st g8">
      {v ? <h1 className={dc === 'ph' ? 'h2' : 'h1'}>{v.title}</h1> : <span className="skel" style={{ height: 24, width: '70%' }} />}
      {data && <span className="sm mu">{data.title}{v?.duration_seconds != null && <> · <span className="tn">{clock(v.duration_seconds)}</span></>}</span>}
      {v?.description && <p className="sm mu" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>{v.description}</p>}
    </div>
  )
  const list = data && data.videos.length > 1 && (
    <section className="st g10">
      <span className="lbl">Boʻlimdagi darslar</span>
      {data.videos.map((x, n) => <LessonRow key={x.id} v={x} n={n + 1} on={x.id === vid} onOpen={() => { if (x.id !== vid) open(x.id) }} />)}
    </section>
  )
  const failed = err && !data && <ErrorBlock text={err.text} onRetry={load} />
  if (dc === 'lp') {
    return (
      <Shell back={`/videos/${sid}`} title={data?.title ?? 'Video dars'}>
        <div className="vd-watch-lp">
          <div className="st g16">
            <Button kind="gh" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => nav(`/videos/${sid}`)}><Icon name="back" size="s" /> {data?.title ?? 'Orqaga'}</Button>
            {player}{about}{failed}
          </div>
          <div className="st g10">{list}</div>
        </div>
      </Shell>
    )
  }
  return (
    <Shell back={`/videos/${sid}`} title={data?.title ?? 'Video dars'} noTab>
      <div className={dc === 'ph' ? 'vd-watch' : 'vd-watch tb'}>
        {dc !== 'ph' && <Button kind="gh" size="sm" style={{ marginBottom: 12 }} onClick={() => nav(`/videos/${sid}`)}><Icon name="back" size="s" /> {data?.title ?? 'Orqaga'}</Button>}
        {player}
        <div className="st g20" style={{ padding: dc === 'ph' ? '14px 18px 28px' : '18px 0 32px' }}>{about}{failed}{list}</div>
      </div>
    </Shell>
  )
}
