/* Video lessons for the patient, on the website and in the app: sections → lessons → the player.
   Anyone signed in watches (no subscription yet); the monthly price is only shown. Section images and thumbnails
   are open links: a plain <img src>, no token. */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api, errorCode, errorText } from '../api'
import type { VideoItem, VideoSection, VideoSectionDetail } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { som } from '../lib/format'
import { onSignOut } from '../stores/app'
import { Icon, type IconName } from '../ui/Icon'
import { Button, Empty, ErrorBlock, Note, Skeleton } from '../ui/kit'
import { clock, VideoPlayer } from '../ui/VideoPlayer'

/* Kept between pages, so going back is instant; each page still reloads them in the background. */
let sectionsCache: VideoSection[] | null = null
const detailCache = new Map<string, VideoSectionDetail>()
onSignOut(() => { sectionsCache = null; detailCache.clear() })

export function useVideoSections() {
  const [list, setList] = useState(sectionsCache)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(() => { setErr(null); api.videos.sections().then(x => { sectionsCache = x; setList(x) }, e => setErr(errorText(e))) }, [])
  useEffect(load, [load])
  return { list, err, load }
}
function useSection(id: string) {
  const [data, setData] = useState<VideoSectionDetail | null>(detailCache.get(id) ?? null)
  const [err, setErr] = useState<{ text: string; missing: boolean } | null>(null)
  const load = useCallback(() => {
    setErr(null)
    api.videos.section(id).then(x => { detailCache.set(id, x); setData(x) }, e => setErr({ text: errorText(e), missing: errorCode(e) === 'not_found' }))
  }, [id])
  useEffect(() => { setData(detailCache.get(id) ?? null); load() }, [id, load])
  return { data, err, load }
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
const lessons = (n: number) => `${n} ta dars`

function SectionCard({ s, onOpen }: { s: VideoSection; onOpen: () => void }) {
  return (
    <button type="button" className="vd-card" onClick={onOpen}>
      <Cover src={s.image} />
      <span className="vd-card-b st g6">
        <b className="h3">{s.title}</b>
        {s.description && <span className="sm mu vd-2l">{s.description}</span>}
        <span className="rw g8 wr"><span className="vd-tag"><Icon name="video" size="xs" />{lessons(s.video_count)}</span><span className="vd-price tn">{priceText(s.price_tiyin)}</span></span>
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
          <button key={s.id} type="button" className="vd-mini" onClick={() => nav(`/videos/${s.id}`)} aria-label={`${s.title}, ${lessons(s.video_count)}`}>
            <Cover src={s.image} />
            <b className="ell">{s.title}</b>
            <small>{lessons(s.video_count)}</small>
          </button>
        ))}
      </div>
    </section>
  )
}

const padOf = (dc: string) => (dc === 'lp' ? { padding: '32px 40px 44px', maxWidth: 1120, margin: '0 auto' } : dc === 'tb' ? { padding: '28px 20px 32px', maxWidth: 760, margin: '0 auto' } : { padding: '4px 18px 28px' })

export function VideoSections() {
  const dc = useDevice()
  const nav = useNavigate()
  const { list, err, load } = useVideoSections()
  let body
  if (err && !list) body = <ErrorBlock text={err} onRetry={load} />
  else if (!list) body = <Skeleton rows={3} />
  else if (!list.length) body = <Empty icon="video" title="Hozircha video dars yoʻq" text="Darslar qoʻshilganda shu yerda chiqadi." />
  else body = <div className="vd-grid">{list.map(s => <SectionCard key={s.id} s={s} onOpen={() => nav(`/videos/${s.id}`)} />)}</div>
  return (
    <Shell back="/" title="Video darslar">
      <div className="st g16" style={padOf(dc)}>
        {dc !== 'ph' && <h1 className="h1">Video darslar</h1>}
        <p className="sm mu">Shifokorlarimizning video darslari: istalgan vaqtda, telefoningizda.</p>
        {body}
        {!!list?.some(s => s.price_tiyin > 0) && <Note icon="info">Hozircha barcha darslar ochiq.</Note>}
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
                <span className="rw g8 wr"><span className="vd-tag"><Icon name="video" size="xs" />{lessons(data.videos.length)}</span><span className="vd-price tn">{priceText(data.price_tiyin)}</span></span>
              </div>
            </section>
            {data.videos.length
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
  if (data && !v) {
    return (
      <Shell back={`/videos/${sid}`} title={data.title}>
        <Empty icon="video" title="Dars topilmadi" text="U olib tashlangan yoki hali nashr qilinmagan." action={<Button kind="sec" size="sm" onClick={() => nav(`/videos/${sid}`)}>Boʻlimga qaytish</Button>} />
      </Shell>
    )
  }
  const player = <VideoPlayer key={vid} videoId={vid} title={v?.title ?? ''} poster={v?.thumbnail} compact={dc !== 'ph'} next={next ? { title: next.title, open: () => open(next.id) } : null} />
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
