/* Video lessons in the clinic admin panel (website only):
   - sections: create, edit, image, hide and show again (the server never deletes a section);
   - videos: create, upload the file with tus (lib/videoUpload: 20 MB pieces, fresh token, resume), follow the
     transcode with GET /admin/videos/{id}/ every 4 seconds, publish, preview once ready, thumbnail, move, delete;
   - thumbnail: any frame of the ready video (player + timeline → «Thumbnail sifatida saqlash»), or an image file;
     a ready video with no thumbnail gets the 3rd-second frame (the middle of a shorter one) automatically. */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { api, errorCode, errorText } from '../api'
import type { AdminVideo, AdminVideoSection, VideoStatus } from '../api/types'
import { date, minutes, som } from '../lib/format'
import { AUTO_THUMB_SECOND, autoThumbAt, grabFrame } from '../lib/frameGrab'
import { PHOTO_ACCEPT, preparePhoto } from '../lib/image'
import { captureFrame, pausePlayer, seekTo, usePlayer } from '../lib/player'
import { cancelUpload, checkVideoFile, clearUpload, onUploaded, pauseUpload, resumeUpload, startUpload, useUploads, VIDEO_ACCEPT, type UploadItem } from '../lib/videoUpload'
import { toast } from '../stores/app'
import { Icon } from '../ui/Icon'
import { Button, Empty, ErrorBlock, Field, Note, Segmented, Skeleton, Switch, TextArea } from '../ui/kit'
import { Overlay } from '../ui/Overlay'
import { clock, VideoPlayer } from '../ui/VideoPlayer'
import { chip, Page, Select, State, useLoad, useRun } from './admin'
import { Cover } from './videos'

/** 820 KB, 14,6 MB, 1,24 GB */
export function fileSize(n: number) {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2).replace('.', ',')} GB`
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1).replace('.', ',')} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}
const STATUS: Record<VideoStatus, [string, string]> = {
  awaiting_upload: ['wait', 'Fayl kutilmoqda'], uploading: ['in', 'Yuklanmoqda'], queued: ['queue', 'Navbatda'],
  processing: ['ref', 'Tayyorlanmoqda'], ready: ['done', 'Tayyor'], failed: ['can', 'Xato'],
}
/** Polled with GET /admin/videos/{id}/ until it is ready or failed. */
const MOVING: VideoStatus[] = ['queued', 'processing']
const POLL_MS = 4000
const sumOf = (t: string) => Math.round(Number(t.replace(/\s/g, '').replace(',', '.')) * 100)

/* ---------- an image choice: section image or video thumbnail ---------- */
type ImgChoice = { file: File; url: string } | 'remove' | null
function ImageField({ label, current, value, onChange, removeLabel = 'Olib tashlash', hint, extra }: {
  label: string; current: string | null; value: ImgChoice; onChange: (v: ImgChoice) => void
  /** what removing means here (a thumbnail goes back to the automatic frame) */
  removeLabel?: string
  hint?: string
  /** another way to choose, e.g. a frame of the video */
  extra?: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const picked = value && value !== 'remove' ? value : null
  const shown = picked ? picked.url : value === 'remove' ? null : current
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url) }, [picked])
  const pick = async (f?: File) => {
    if (input.current) input.current.value = ''
    if (!f) return
    setBusy(true); setErr(null)
    try { const file = await preparePhoto(f); onChange({ file, url: URL.createObjectURL(file) }) } catch (e) { setErr(e instanceof Error ? e.message : 'Rasmni ochib boʻlmadi.') } finally { setBusy(false) }
  }
  return (
    <div className="fld">
      <span className="fl">{label}</span>
      <div className="avd-pick">
        <span className="avd-pick-img"><Cover src={shown} icon="img" /></span>
        <div className="st g8" style={{ minWidth: 0 }}>
          <span className="xs mu">{hint ?? 'JPEG, PNG yoki WEBP, 5 MB gacha. Katta rasm yuklashdan oldin kichraytiriladi.'}</span>
          <div className="rw g8 wr">
            {extra}
            <Button kind="sec" size="sm" loading={busy} onClick={() => input.current?.click()}><Icon name="img" size="s" /> {shown ? 'Rasm bilan almashtirish' : 'Rasm tanlash'}</Button>
            {shown && <Button kind="gh" size="sm" onClick={() => onChange(picked ? null : 'remove')}>{picked ? 'Bekor qilish' : removeLabel}</Button>}
          </div>
          {err && <span className="fe"><Icon name="alert" size="xs" />{err}</span>}
        </div>
      </div>
      <input ref={input} type="file" accept={PHOTO_ACCEPT} hidden onChange={e => pick(e.target.files?.[0])} />
    </div>
  )
}

/* ---------- sections ---------- */
function SectionForm({ s, nextSort, onClose, onSaved }: { s: AdminVideoSection | null; nextSort: number; onClose: () => void; onSaved: (s: AdminVideoSection) => void }) {
  const [f, setF] = useState({ title: s?.title ?? '', desc: s?.description ?? '', price: s ? String(s.price_tiyin / 100) : '0', sort: String(s?.sort_order ?? nextSort), active: s?.is_active ?? true })
  const [img, setImg] = useState<ImgChoice>(null)
  const [pct, setPct] = useState<number | null>(null)
  /* once created, a second "Saqlash" (e.g. after a failed image upload) edits it instead of making another one */
  const made = useRef<AdminVideoSection | null>(s)
  const { busy, err, setErr, run } = useRun()
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(x => ({ ...x, [k]: v }))
  const save = async () => {
    const price = sumOf(f.price || '0'), sort = Number(f.sort || '0')
    if (f.title.trim().length < 2) { setErr('Boʻlim nomini yozing (kamida 2 belgi).'); return }
    if (!Number.isInteger(price) || price < 0) { setErr('Oylik narxni soʻmda yozing, masalan 49000. Bepul boʻlsa 0.'); return }
    if (!Number.isInteger(sort)) { setErr('Tartib raqami butun son boʻlsin.'); return }
    const input = { title: f.title.trim(), description: f.desc.trim() || null, price_tiyin: price, sort_order: sort, is_active: f.active }
    const ok = await run(async () => {
      let out = made.current ? await api.admin.videos.updateSection(made.current.id, input) : await api.admin.videos.createSection(input)
      made.current = out
      if (img === 'remove' && out.image) { await api.admin.videos.deleteSectionImage(out.id); out = { ...out, image: null } }
      else if (img && img !== 'remove') { setPct(0); out = await api.admin.videos.uploadSectionImage(out.id, img.file, setPct); setImg(null) }
      made.current = out
      onSaved(out)
    })
    setPct(null)
    if (ok) { toast(s ? 'Boʻlim saqlandi' : 'Boʻlim yaratildi'); onClose() }
  }
  return (
    <Overlay title={s ? 'Boʻlimni tahrirlash' : 'Yangi boʻlim'} onClose={onClose} foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} onClick={save}>{s ? 'Saqlash' : 'Yaratish'}</Button></>}>
      <div className="st g14">
        <Field label="Nomi" value={f.title} onChange={e => set('title', e.target.value)} maxLength={150} placeholder="Masalan: Bel va boʻyin ogʻrigʻi" autoComplete="off" />
        <TextArea label="Tavsif" value={f.desc} onChange={v => set('desc', v)} rows={3} maxLength={2000} hint="Bemorlar boʻlim kartasida koʻradi." />
        <div className="cols2" style={{ gap: 12 }}>
          <Field label="Oylik narx" value={f.price} onChange={e => set('price', e.target.value.replace(/[^\d\s,.]/g, ''))} inputMode="decimal" suffix={<span className="sm mu" style={{ paddingRight: 14 }}>soʻm</span>} hint="Hozircha faqat koʻrsatiladi." />
          <Field label="Tartib" value={f.sort} onChange={e => set('sort', e.target.value.replace(/[^\d-]/g, '').slice(0, 8))} inputMode="numeric" hint="Kichigi oldinda." />
        </div>
        <div className="rw g12"><span className="gr st g4"><b>Bemorlarga koʻrinadi</b><span className="sm mu">Oʻchirilsa, boʻlim va undagi darslar yashiriladi.</span></span><Switch on={f.active} onChange={v => set('active', v)} label="Bemorlarga koʻrinadi" /></div>
        <ImageField label="Boʻlim rasmi" current={made.current?.image ?? null} value={img} onChange={setImg} />
        {pct !== null && <div className="st g4" role="progressbar" aria-label="Rasm yuklanmoqda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span className="pbar"><i style={{ width: `${pct}%` }} /></span><span className="xs mu tn">Rasm yuklanmoqda · {pct}%</span></div>}
        {err && <Note tone="bad" icon="alert">{err}</Note>}
      </div>
    </Overlay>
  )
}

export function AdminVideoSections() {
  const nav = useNavigate()
  const fn = useCallback(() => api.admin.videos.sections(), [])
  const { data, err, load } = useLoad<AdminVideoSection[]>(fn)
  const [f, setF] = useState<'all' | 'on' | 'off'>('all')
  const [form, setForm] = useState<AdminVideoSection | 'new' | null>(null)
  const [hide, setHide] = useState<AdminVideoSection | null>(null)
  const { busy, err: runErr, setErr, run } = useRun()
  const list = (data ?? []).filter(s => f === 'all' || (f === 'on' ? s.is_active : !s.is_active))
  const nextSort = Math.max(0, ...(data ?? []).map(s => s.sort_order)) + 1
  const show = async (s: AdminVideoSection) => { if (await run(async () => { await api.admin.videos.updateSection(s.id, { is_active: true }) })) { toast('Boʻlim bemorlarga koʻrinadi'); load() } else toast(runErr ?? 'Saqlanmadi', 'bad') }
  const doHide = async () => { if (hide && await run(async () => { await api.admin.videos.hideSection(hide.id) })) { toast('Boʻlim yashirildi'); setHide(null); load() } }
  return (
    <Page title="Video darslar" action={<Button size="sm" onClick={() => setForm('new')}><Icon name="plus" size="s" /> Boʻlim qoʻshish</Button>}>
      <div className="hsc"><Segmented label="Holat" items={[['all', 'Hammasi'], ['on', 'Koʻrinadi'], ['off', 'Yashirin']]} value={f} onChange={setF} /></div>
      <State err={err} data={data} load={load} empty={<Empty icon="video" title="Boʻlim yoʻq" text="Avval boʻlim yarating, keyin unga video qoʻshing." action={<Button size="sm" onClick={() => setForm('new')}><Icon name="plus" size="s" /> Boʻlim qoʻshish</Button>} />} />
      {data && data.length > 0 && (
        <div className="st g10">
          {list.length === 0 && <p className="sm mu">Bu holatda boʻlim yoʻq.</p>}
          {list.map(s => (
            <div key={s.id} className={`card adm-row${s.is_active ? '' : ' off'}`}>
              <button type="button" className="avd-img" onClick={() => nav(`/admin/videos/${s.id}`)} aria-label={`${s.title}: videolar`}><Cover src={s.image} /></button>
              <span className="gr st g4" style={{ minWidth: 0 }}>
                <b className="ell">{s.title}</b>
                <span className="sm mu"><span className="tn">{s.video_count}</span> ta video · {s.price_tiyin ? `oyiga ${som(s.price_tiyin)}` : 'bepul'} · tartib <span className="tn">{s.sort_order}</span></span>
                <span className="rw g6 wr">{s.is_active ? chip('done', 'Koʻrinadi') : chip('off', 'Yashirin')}<span className="xs mu2">yangilangan: {date(s.updated_at)}</span></span>
              </span>
              <span className="adm-act">
                <Button size="sm" onClick={() => nav(`/admin/videos/${s.id}`)}><Icon name="video" size="s" /> Videolar</Button>
                <Button kind="sec" size="sm" onClick={() => setForm(s)}><Icon name="pen" size="s" /> Tahrirlash</Button>
                <Button kind="gh" size="sm" disabled={busy} onClick={() => (s.is_active ? setHide(s) : show(s))}>{s.is_active ? 'Yashirish' : 'Koʻrsatish'}</Button>
              </span>
            </div>
          ))}
        </div>
      )}
      {form && <SectionForm s={form === 'new' ? null : form} nextSort={nextSort} onClose={() => setForm(null)} onSaved={load} />}
      {hide && (
        <Overlay title="Boʻlimni yashirasizmi?" onClose={() => { setHide(null); setErr(null) }} foot={<><Button kind="sec" onClick={() => { setHide(null); setErr(null) }}>Qolish</Button><Button kind="dg" loading={busy} onClick={doHide}>Yashirish</Button></>}>
          <div className="st g12">
            <p className="mu"><b>{hide.title}</b> va undagi darslar bemorlarga koʻrinmaydi. Videolar oʻchirilmaydi: keyin qayta koʻrsatish mumkin.</p>
            {runErr && <Note tone="bad" icon="alert">{runErr}</Note>}
          </div>
        </Overlay>
      )}
    </Page>
  )
}

/* ---------- one section and its videos ---------- */
function NewVideo({ sectionId, nextSort, onClose, onCreated }: { sectionId: string; nextSort: number; onClose: () => void; onCreated: (v: AdminVideo) => void }) {
  const [f, setF] = useState({ title: '', desc: '', sort: String(nextSort), pub: true })
  const [file, setFile] = useState<File | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const { busy, err, setErr, run } = useRun()
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(x => ({ ...x, [k]: v }))
  const pick = (x?: File) => {
    if (input.current) input.current.value = ''
    if (!x) return
    const bad = checkVideoFile(x)
    if (bad) { setErr(bad); return }
    setErr(null); setFile(x)
    if (!f.title.trim()) set('title', x.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').slice(0, 200))
  }
  const save = async () => {
    const sort = Number(f.sort || '0')
    if (f.title.trim().length < 2) { setErr('Video nomini yozing (kamida 2 belgi).'); return }
    if (!Number.isInteger(sort)) { setErr('Tartib raqami butun son boʻlsin.'); return }
    let made: AdminVideo | null = null
    const ok = await run(async () => { made = await api.admin.videos.create(sectionId, { title: f.title.trim(), description: f.desc.trim() || null, sort_order: sort, is_published: f.pub }) })
    if (!ok || !made) return
    const v: AdminVideo = made
    if (file) startUpload(v.id, file).catch(e => toast(e instanceof Error ? e.message : errorText(e), 'bad'))
    toast(file ? 'Video qoʻshildi: fayl yuklanmoqda' : 'Video qoʻshildi: faylni keyin yuklang')
    onCreated(v)
    onClose()
  }
  return (
    <Overlay title="Yangi video" onClose={onClose} foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} onClick={save}>{file ? 'Qoʻshish va yuklash' : 'Qoʻshish'}</Button></>}>
      <div className="st g14">
        <div className="fld">
          <span className="fl">Video fayl</span>
          <button type="button" className={`avd-drop${file ? ' on' : ''}`} onClick={() => input.current?.click()}>
            <Icon name={file ? 'video' : 'upload'} size="l" />
            <span className="gr st g4" style={{ minWidth: 0 }}>
              <b className="ell">{file ? file.name : 'Faylni tanlang'}</b>
              <span className="xs mu">{file ? fileSize(file.size) : 'MP4, MOV, MKV va boshqalar · 5 GB gacha'}</span>
            </span>
            <span className="sm lnk">{file ? 'Almashtirish' : 'Tanlash'}</span>
          </button>
          <span className="fh">Yuklash 20 MB boʻlaklarda boradi: internet uzilsa, qolgan joyidan davom etadi.</span>
        </div>
        <Field label="Nomi" value={f.title} onChange={e => set('title', e.target.value)} maxLength={200} autoComplete="off" />
        <TextArea label="Tavsif" value={f.desc} onChange={v => set('desc', v)} rows={3} maxLength={5000} />
        <Field label="Tartib" value={f.sort} onChange={e => set('sort', e.target.value.replace(/[^\d-]/g, '').slice(0, 8))} inputMode="numeric" hint="Boʻlimdagi oʻrni: kichigi oldinda." />
        <div className="rw g12"><span className="gr st g4"><b>Nashr qilish</b><span className="sm mu">Video tayyor boʻlgach bemorlarga koʻrinadi.</span></span><Switch on={f.pub} onChange={v => set('pub', v)} label="Nashr qilish" /></div>
        {err && <Note tone="bad" icon="alert">{err}</Note>}
      </div>
      <input ref={input} type="file" accept={VIDEO_ACCEPT} hidden onChange={e => pick(e.target.files?.[0])} />
    </Overlay>
  )
}

function EditVideo({ v, sections, onClose, onSaved, onPickFrame }: { v: AdminVideo; sections: AdminVideoSection[]; onClose: () => void; onSaved: (v: AdminVideo) => void; onPickFrame: () => void }) {
  const [f, setF] = useState({ title: v.title, desc: v.description ?? '', sort: String(v.sort_order), pub: v.is_published, section: v.section_id })
  const [img, setImg] = useState<ImgChoice>(null)
  const [pct, setPct] = useState<number | null>(null)
  const { busy, err, setErr, run } = useRun()
  const set = <K extends keyof typeof f>(k: K, x: (typeof f)[K]) => setF(s => ({ ...s, [k]: x }))
  const targets = sections.filter(s => s.is_active || s.id === v.section_id)
  const save = async () => {
    const sort = Number(f.sort || '0')
    if (f.title.trim().length < 2) { setErr('Video nomini yozing (kamida 2 belgi).'); return }
    if (!Number.isInteger(sort)) { setErr('Tartib raqami butun son boʻlsin.'); return }
    const ok = await run(async () => {
      let out = await api.admin.videos.update(v.id, { title: f.title.trim(), description: f.desc.trim() || null, sort_order: sort, is_published: f.pub, ...(f.section !== v.section_id ? { section_id: f.section } : {}) })
      if (img === 'remove' && v.thumbnail) { await api.admin.videos.deleteThumbnail(v.id); out = { ...out, thumbnail: null } }
      else if (img && img !== 'remove') { setPct(0); out = await api.admin.videos.uploadThumbnail(v.id, img.file, setPct); setImg(null) }
      onSaved(out)
    })
    setPct(null)
    if (ok) { toast(f.section !== v.section_id ? 'Video boshqa boʻlimga koʻchirildi' : 'Video saqlandi'); onClose() }
  }
  return (
    <Overlay title="Videoni tahrirlash" onClose={onClose} foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} onClick={save}>Saqlash</Button></>}>
      <div className="st g14">
        <Field label="Nomi" value={f.title} onChange={e => set('title', e.target.value)} maxLength={200} autoComplete="off" />
        <TextArea label="Tavsif" value={f.desc} onChange={x => set('desc', x)} rows={3} maxLength={5000} />
        <div className="cols2" style={{ gap: 12 }}>
          <Field label="Tartib" value={f.sort} onChange={e => set('sort', e.target.value.replace(/[^\d-]/g, '').slice(0, 8))} inputMode="numeric" />
          <Select label="Boʻlim" value={f.section} items={targets.map(s => [s.id, s.title] as [string, string])} onChange={x => set('section', x)} />
        </div>
        <div className="rw g12"><span className="gr st g4"><b>Nashr qilish</b><span className="sm mu">{v.status === 'ready' ? 'Bemorlar shu boʻlimda koʻradi.' : 'Video tayyor boʻlgach koʻrinadi.'}</span></span><Switch on={f.pub} onChange={x => set('pub', x)} label="Nashr qilish" /></div>
        <ImageField label="Thumbnail" current={v.thumbnail} value={img} onChange={setImg} removeLabel="Avtomatikka qaytarish"
          hint={`Videodan kadr tanlang yoki rasm yuklang (JPEG, PNG, WEBP; 5 MB gacha). Tanlanmasa, ${AUTO_THUMB_SECOND}-soniyadagi kadr (qisqa videoda oʻrtadagisi) avtomatik qoʻyiladi.`}
          extra={v.status === 'ready' && <Button kind="sec" size="sm" onClick={onPickFrame}><Icon name="video" size="s" /> Videodan kadr tanlash</Button>} />
        {pct !== null && <div className="st g4" role="progressbar" aria-label="Rasm yuklanmoqda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span className="pbar"><i style={{ width: `${pct}%` }} /></span><span className="xs mu tn">Rasm yuklanmoqda · {pct}%</span></div>}
        {err && <Note tone="bad" icon="alert">{err}</Note>}
      </div>
    </Overlay>
  )
}

/* ---------- thumbnail from a frame of the video ---------- */
/** One frame step: the server's renditions are 25–30 fps, so 1/25 s lands on the next frame or the one after. */
const FRAME_S = 1 / 25
/** 0:17.24 */
const fineClock = (s: number) => `${clock(s)}.${String(Math.floor(((s % 1) + 1e-6) * 100)).padStart(2, '0')}`
const pctOf = (x: number, of: number) => (of > 0 ? `${Math.min(100, Math.max(0, (x / of) * 100))}%` : '0%')

/** The ready video with its player and a timeline: the admin goes to any moment and saves that frame as the thumbnail. */
function ThumbPicker({ v, onClose, onSaved }: { v: AdminVideo; onClose: () => void; onSaved: (v: AdminVideo) => void }) {
  const s = usePlayer()
  const mine = s.id === v.id
  const ready = mine && s.phase === 'ready'
  const dur = mine && s.duration > 0 ? s.duration : v.duration_seconds ?? 0
  const time = mine ? s.time : 0
  const auto = autoThumbAt(dur || v.duration_seconds)
  const [stage, setStage] = useState<'frame' | 'upload' | null>(null)
  const [pct, setPct] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  /* it opens at the automatic moment, so the admin sees what the thumbnail would be without a choice */
  const placed = useRef(false)
  useEffect(() => { if (ready && !placed.current) { placed.current = true; pausePlayer(); seekTo(auto) } }, [ready, auto])
  const go = (t: number) => { pausePlayer(); seekTo(Math.max(0, Math.min(dur || t, t))) }
  const save = async () => {
    setErr(null); setStage('frame')
    try {
      const blob = await captureFrame()
      setStage('upload'); setPct(0)
      onSaved(await api.admin.videos.uploadThumbnail(v.id, new File([blob], 'thumbnail.jpg', { type: 'image/jpeg' }), setPct))
      toast('Thumbnail saqlandi')
      onClose()
    } catch (e) { setErr(e instanceof Error && errorCode(e) === null ? e.message : errorText(e)) } finally { setStage(null) }
  }
  return (
    <Overlay title="Thumbnail tanlash" onClose={onClose} width={920}
      foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={!!stage} disabled={!ready} onClick={save}><Icon name="img" size="s" /> Thumbnail sifatida saqlash</Button></>}>
      <VideoPlayer videoId={v.id} title={v.title} compact />
      <div className="avd-tl">
        <input className="avd-scrub" type="range" min={0} max={Math.max(0.1, dur)} step={0.01} value={Math.min(time, Math.max(0.1, dur))} disabled={!ready}
          onChange={e => go(Number(e.target.value))} aria-label="Kadr vaqti" aria-valuetext={fineClock(time)} style={{ '--pos': pctOf(time, dur) } as CSSProperties} />
        {/* the label slides along with its point, so it never leaves the timeline at either end */}
        <button type="button" className="avd-mark" style={{ left: pctOf(auto, dur), '--p': pctOf(auto, dur) } as CSSProperties} disabled={!ready} onClick={() => go(auto)} title="Avtomatik thumbnail shu kadrdan olinadi">Avto · {fineClock(auto)}</button>
      </div>
      <div className="avd-steps">
        <Button kind="sec" size="sm" disabled={!ready} onClick={() => go(time - 1)}>−1 s</Button>
        <Button kind="sec" size="sm" disabled={!ready} onClick={() => go(time - FRAME_S)} aria-label="Oldingi kadr"><Icon name="back" size="xs" /> Kadr</Button>
        <b className="avd-now tn" aria-live="polite">{fineClock(time)}</b>
        <Button kind="sec" size="sm" disabled={!ready} onClick={() => go(time + FRAME_S)} aria-label="Keyingi kadr">Kadr <Icon name="chev" size="xs" /></Button>
        <Button kind="sec" size="sm" disabled={!ready} onClick={() => go(time + 1)}>+1 s</Button>
      </div>
      <div className="avd-cur">
        <span className="avd-pick-img"><Cover src={v.thumbnail} icon="img" /></span>
        <span className="st g4" style={{ minWidth: 0 }}>
          <b className="sm">Hozirgi thumbnail</b>
          <span className="xs mu">{v.thumbnail ? 'Siz tanlagan kadr avtomatik almashtirilmaydi.' : `Hali yoʻq: tanlanmasa, ${auto === AUTO_THUMB_SECOND ? `${AUTO_THUMB_SECOND}-soniyadagi` : 'oʻrtadagi'} kadr avtomatik qoʻyiladi.`}</span>
        </span>
      </div>
      {stage === 'frame' && <Note icon="clock">Kadr olinmoqda: eng aniq sifat yuklanmoqda…</Note>}
      {stage === 'upload' && <div className="st g4" role="progressbar" aria-label="Thumbnail yuklanmoqda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span className="pbar"><i style={{ width: `${pct}%` }} /></span><span className="xs mu tn">Thumbnail yuklanmoqda · {pct}%</span></div>}
      {err && <Note tone="bad" icon="alert">{err}</Note>}
      <p className="xs mu2">Kerakli joyga oʻting (chiziq, «Kadr» tugmalari yoki pleyer bilan), keyin «Thumbnail sifatida saqlash»ni bosing. Watermark rasmga tushmaydi.</p>
    </Overlay>
  )
}

/** Upload progress of a file on its way (this tab), with pause, resume and cancel. */
function UploadLine({ u, onPick }: { u: UploadItem; onPick: () => void }) {
  const pct = u.size ? Math.min(100, Math.floor((u.sent / u.size) * 100)) : 0
  const left = u.speed && u.speed > 0 ? minutes(Math.max(1, (u.size - u.sent) / u.speed / 60)) : null
  const text = u.state === 'paused' ? 'Pauza' : u.state === 'offline' ? 'Internet yoʻq: ulanish tiklansa oʻzi davom etadi' : u.state === 'error' ? (u.error ?? 'Yuklash toʻxtadi') : u.state === 'done' ? 'Fayl yuklandi' : 'Yuklanmoqda'
  return (
    <div className="st g6 avd-prog">
      <div className="st g4" role="progressbar" aria-label="Video yuklanmoqda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span className={`pbar${u.state === 'uploading' || u.state === 'done' ? '' : ' avd-pause'}`}><i style={{ width: `${pct}%` }} /></span>
        <span className={`xs tn ${u.state === 'error' ? 'avd-bad' : 'mu'}`}>{text} · {pct}% · {fileSize(u.sent)} / {fileSize(u.size)}{u.state === 'uploading' && u.speed ? ` · ${fileSize(u.speed)}/s${left ? ` · ${left} qoldi` : ''}` : ''}</span>
      </div>
      {u.state !== 'done' && (
        <span className="rw g6 wr">
          {u.state === 'uploading' && <Button kind="gh" size="xs" onClick={() => pauseUpload(u.videoId)}><Icon name="pause" size="xs" /> Pauza</Button>}
          {(u.state === 'paused' || u.state === 'error') && <Button kind="sec" size="xs" onClick={() => void resumeUpload(u.videoId)}><Icon name="play" size="xs" /> Davom ettirish</Button>}
          {u.state === 'error' && <Button kind="gh" size="xs" onClick={onPick}>Boshqa fayl</Button>}
          <Button kind="gh" size="xs" onClick={() => void cancelUpload(u.videoId)}>Bekor qilish</Button>
        </span>
      )}
    </div>
  )
}

function VideoRow({ v, up, onEdit, onPreview, onFrame, onDelete, onPick, onReprocess, onPublish, busy, autoThumb }: {
  v: AdminVideo; up: UploadItem | undefined; busy: boolean
  onEdit: () => void; onPreview: () => void; onFrame: () => void; onDelete: () => void; onPick: () => void; onReprocess: () => void; onPublish: (on: boolean) => void
  /** the automatic thumbnail is being taken for this video right now */
  autoThumb: boolean
}) {
  const live = up && up.state !== 'done'
  /* while this tab sends the file, the row says so (the server's status is read again once it has arrived) */
  const [tone, label] = live && (v.status === 'awaiting_upload' || v.status === 'uploading' || v.status === 'failed') ? STATUS.uploading : STATUS[v.status]
  const meta = [v.duration_seconds != null ? clock(v.duration_seconds) : null, v.source_size ? fileSize(v.source_size) : null, v.renditions.length ? v.renditions.map(r => r.name).join(', ') : null, `tartib ${v.sort_order}`].filter(Boolean).join(' · ')
  return (
    <div className="card avd-row">
      <span className="avd-thumb">
        <Cover src={v.thumbnail} />
        {v.duration_seconds != null && <span className="vd-dur">{clock(v.duration_seconds)}</span>}
      </span>
      <span className="gr st g8" style={{ minWidth: 0 }}>
        <b className="avd-title">{v.title}</b>
        <span className="rw g6 wr">
          {chip(tone, v.status === 'processing' ? `${label} · ${v.progress}%` : label)}
          {v.is_published ? chip('on', 'Nashr qilingan') : chip('off', 'Qoralama')}
        </span>
        {up && <UploadLine u={up} onPick={onPick} />}
        {!up && v.status === 'uploading' && <Note icon="upload">Yuklash toʻxtagan. Shu faylni qayta tanlang: qolgan joyidan davom etadi.</Note>}
        {MOVING.includes(v.status) && (
          <div className="st g4 avd-prog" role="progressbar" aria-label="Video tayyorlanmoqda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v.progress}>
            <span className="pbar"><i style={{ width: `${v.status === 'queued' ? 0 : v.progress}%` }} /></span>
            <span className="xs mu tn">{v.status === 'queued' ? 'Navbatda: tez orada qayta ishlanadi' : `Turli sifatlarga oʻgirilmoqda · ${v.progress}%`}</span>
          </div>
        )}
        {v.status === 'failed' && <Note tone="bad" icon="alert">{v.error || 'Video qayta ishlanmadi.'}{v.attempts > 0 && <span className="tn"> · urinish: {v.attempts}</span>}</Note>}
        {autoThumb && <span className="xs mu avd-auto"><span className="avd-dot" />Thumbnail avtomatik olinmoqda: {v.duration_seconds != null && v.duration_seconds < AUTO_THUMB_SECOND ? 'oʻrtadagi kadr' : `${AUTO_THUMB_SECOND}-soniyadagi kadr`}…</span>}
        <span className="xs mu2 tn">{meta}</span>
      </span>
      <span className="adm-act">
        {v.status === 'ready' && <Button size="sm" onClick={onPreview}><Icon name="play" size="s" /> Koʻrish</Button>}
        {v.status === 'ready' && <Button kind="sec" size="sm" onClick={onFrame}><Icon name="img" size="s" /> Kadr tanlash</Button>}
        {!live && (v.status === 'awaiting_upload' || v.status === 'uploading') && <Button size="sm" onClick={onPick}><Icon name="upload" size="s" /> {v.status === 'uploading' ? 'Davom ettirish' : 'Fayl yuklash'}</Button>}
        {v.status === 'failed' && <Button size="sm" disabled={busy} onClick={onReprocess}><Icon name="refresh" size="s" /> Qayta ishlash</Button>}
        {v.status === 'failed' && !live && <Button kind="sec" size="sm" onClick={onPick}><Icon name="upload" size="s" /> Yangi fayl</Button>}
        <Button kind="sec" size="sm" onClick={onEdit}><Icon name="pen" size="s" /> Tahrirlash</Button>
        <span className="avd-pub"><span className="sm">Nashr</span><Switch on={v.is_published} onChange={onPublish} label="Nashr qilish" /></span>
        <Button kind="gh" size="sm" onClick={onDelete}><Icon name="trash" size="s" /> Oʻchirish</Button>
      </span>
    </div>
  )
}

export function AdminVideoSectionPage() {
  const { sid = '' } = useParams()
  const nav = useNavigate()
  const secFn = useCallback(() => api.admin.videos.section(sid), [sid])
  const { data: sec, err: secErr, load: loadSec } = useLoad<AdminVideoSection>(secFn)
  const allFn = useCallback(() => api.admin.videos.sections(), [])
  const { data: sections } = useLoad<AdminVideoSection[]>(allFn)
  const [videos, setVideos] = useState<AdminVideo[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const uploads = useUploads(s => s.items)
  const [dlg, setDlg] = useState<{ kind: 'new' } | { kind: 'edit' | 'preview' | 'frame' | 'delete'; v: AdminVideo } | { kind: 'section' } | null>(null)
  const { busy, err: runErr, setErr: setRunErr, run } = useRun()
  const picker = useRef<HTMLInputElement>(null)
  const pickFor = useRef<string | null>(null)
  const latest = useRef<AdminVideo[] | null>(null)
  latest.current = videos

  const load = useCallback(() => { setErr(null); api.admin.videos.list(sid).then(setVideos, e => setErr(errorText(e))) }, [sid])
  useEffect(() => { setVideos(null); load() }, [load])
  const here = useRef(sid)
  here.current = sid
  /** A fresh copy of a video: replaced in the list, added, or dropped when it moved to another section. */
  const put = (v: AdminVideo) => setVideos(list => list && (v.section_id === here.current ? (list.some(x => x.id === v.id) ? list.map(x => (x.id === v.id ? v : x)) : [...list, v]) : list.filter(x => x.id !== v.id)))
  const sorted = useMemo(() => (videos ? [...videos].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)) : null), [videos])

  /* the file reached the server: read the video at once (it moves to the queue), then the poll follows it */
  useEffect(() => onUploaded(id => {
    if (!latest.current?.some(v => v.id === id)) return
    api.admin.videos.get(id).then(v => { put(v); if (v.status !== 'uploading') clearUpload(id) }, () => undefined)
  }), []) // eslint-disable-line react-hooks/exhaustive-deps
  /* GET /admin/videos/{id}/ every 4 s for each video in the queue or transcoding, while the tab is visible */
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      for (const v of latest.current ?? []) {
        const done = useUploads.getState().items[v.id]?.state === 'done'
        if (!MOVING.includes(v.status) && !(done && v.status === 'uploading')) continue
        api.admin.videos.get(v.id).then(fresh => {
          if (fresh.status === 'ready' && v.status !== 'ready') toast(`Tayyor: ${fresh.title}`)
          if (fresh.status === 'failed' && v.status !== 'failed') toast(`Xato: ${fresh.title}`, 'bad')
          if (fresh.status !== 'uploading') clearUpload(fresh.id)
          put(fresh)
        }, () => undefined)
      }
    }, POLL_MS)
    return () => clearInterval(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /* The automatic thumbnail: a ready video with none gets its 3rd-second frame (the middle of a shorter one), taken
     here and sent through POST …/thumbnail/, because the server does not make one. One video at a time, once per
     visit, never while a dialog is open, and only over an empty thumbnail: a chosen one is never replaced. A server
     that starts making its own thumbnails simply leaves nothing for this to do. */
  const autoTried = useRef(new Set<string>())
  const autoRunning = useRef(false)
  const [autoId, setAutoId] = useState<string | null>(null)
  useEffect(() => {
    if (autoRunning.current || dlg || !videos) return
    const v = videos.find(x => x.status === 'ready' && !x.thumbnail && !autoTried.current.has(x.id))
    if (!v) return
    autoRunning.current = true
    autoTried.current.add(v.id)
    setAutoId(v.id)
    void (async () => {
      try {
        await new Promise(r => setTimeout(r, 2000))
        let fresh = await api.admin.videos.get(v.id)
        if (fresh.status !== 'ready' || fresh.thumbnail) { put(fresh); return }
        const blob = await grabFrame(v.id, autoThumbAt(fresh.duration_seconds), { auto: true })
        fresh = await api.admin.videos.get(v.id)
        if (fresh.thumbnail) { put(fresh); return } /* chosen in the meantime: it stays */
        put(await api.admin.videos.uploadThumbnail(v.id, new File([blob], 'thumbnail-auto.jpg', { type: 'image/jpeg' })))
      } catch { /* the next visit tries again */ } finally {
        autoRunning.current = false
        setAutoId(null)
      }
    })()
  }, [videos, dlg, autoId]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id: string) => { pickFor.current = id; picker.current?.click() }
  const onFile = (f?: File) => {
    if (picker.current) picker.current.value = ''
    const id = pickFor.current
    if (!f || !id) return
    startUpload(id, f).catch(e => toast(e instanceof Error ? e.message : errorText(e), 'bad'))
  }
  const publish = async (v: AdminVideo, on: boolean) => {
    const ok = await run(async () => put(await api.admin.videos.update(v.id, { is_published: on })))
    toast(ok ? (on ? 'Nashr qilindi' : 'Nashrdan olindi') : 'Saqlanmadi', ok ? 'ok' : 'bad')
  }
  const reprocess = async (v: AdminVideo) => {
    const ok = await run(async () => put(await api.admin.videos.reprocess(v.id)))
    toast(ok ? 'Qayta navbatga qoʻyildi' : 'Qayta ishlab boʻlmadi', ok ? 'ok' : 'bad')
  }
  const remove = async (v: AdminVideo) => {
    const ok = await run(async () => { if (uploads[v.id]) await cancelUpload(v.id); await api.admin.videos.remove(v.id) })
    if (ok) { setVideos(list => list && list.filter(x => x.id !== v.id)); setDlg(null); toast('Video oʻchirildi') }
  }
  const toggleSection = async () => {
    if (!sec) return
    const ok = await run(async () => { if (sec.is_active) await api.admin.videos.hideSection(sec.id); else await api.admin.videos.updateSection(sec.id, { is_active: true }) })
    if (ok) { toast(sec.is_active ? 'Boʻlim yashirildi' : 'Boʻlim bemorlarga koʻrinadi'); loadSec() }
  }
  const nextSort = Math.max(0, ...(videos ?? []).map(v => v.sort_order)) + 1
  const close = () => { setDlg(null); setRunErr(null) }

  if (secErr && !sec) return <Page title="Video darslar"><ErrorBlock text={secErr} onRetry={loadSec} /></Page>
  return (
    <Page title={sec?.title ?? 'Video darslar'} action={<Button size="sm" disabled={!sec} onClick={() => setDlg({ kind: 'new' })}><Icon name="plus" size="s" /> Video qoʻshish</Button>}>
      <Button kind="gh" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => nav('/admin/videos')}><Icon name="back" size="s" /> Barcha boʻlimlar</Button>
      {!sec ? <Skeleton rows={2} /> : (
        <section className={`card avd-sec${sec.is_active ? '' : ' off'}`}>
          <span className="avd-sec-img"><Cover src={sec.image} /></span>
          <span className="gr st g8" style={{ minWidth: 0 }}>
            <b className="h2">{sec.title}</b>
            {sec.description && <span className="sm mu">{sec.description}</span>}
            <span className="rw g6 wr">{sec.is_active ? chip('done', 'Bemorlarga koʻrinadi') : chip('off', 'Yashirin')}<span className="sm mu tn">{sec.price_tiyin ? `oyiga ${som(sec.price_tiyin)}` : 'bepul'} · tartib {sec.sort_order}</span></span>
            <span className="rw g8 wr">
              <Button kind="sec" size="sm" onClick={() => setDlg({ kind: 'section' })}><Icon name="pen" size="s" /> Tahrirlash</Button>
              <Button kind="gh" size="sm" disabled={busy} onClick={toggleSection}>{sec.is_active ? 'Yashirish' : 'Koʻrsatish'}</Button>
            </span>
          </span>
        </section>
      )}
      <span className="lbl">Videolar{sorted ? ` · ${sorted.length}` : ''}</span>
      {err && !videos && <ErrorBlock text={err} onRetry={load} />}
      {!videos && !err && <Skeleton rows={3} />}
      {sorted && sorted.length === 0 && <Empty icon="video" title="Video yoʻq" text="Video qoʻshing va faylini yuklang: tayyor boʻlgach bemorlar koʻradi." action={<Button size="sm" onClick={() => setDlg({ kind: 'new' })}><Icon name="plus" size="s" /> Video qoʻshish</Button>} />}
      {sorted && sorted.length > 0 && (
        <div className="st g10">
          {sorted.map(v => (
            <VideoRow key={v.id} v={v} up={uploads[v.id]} busy={busy}
              onEdit={() => setDlg({ kind: 'edit', v })} onPreview={() => setDlg({ kind: 'preview', v })} onFrame={() => setDlg({ kind: 'frame', v })} onDelete={() => setDlg({ kind: 'delete', v })}
              onPick={() => pick(v.id)} onReprocess={() => reprocess(v)} onPublish={on => publish(v, on)} autoThumb={autoId === v.id} />
          ))}
        </div>
      )}
      <Note icon="info">Fayl yuklangach server uni turli sifatlarga oʻgiradi; holat har 4 soniyada yangilanadi. Tayyor boʻlgach «Koʻrish» bilan tekshiring va «Kadr tanlash» bilan thumbnail tanlang (tanlanmasa, {AUTO_THUMB_SECOND}-soniyadagi kadr qoʻyiladi).</Note>
      <input ref={picker} type="file" accept={VIDEO_ACCEPT} hidden onChange={e => onFile(e.target.files?.[0])} />

      {dlg?.kind === 'new' && <NewVideo sectionId={sid} nextSort={nextSort} onClose={close} onCreated={put} />}
      {dlg?.kind === 'edit' && <EditVideo v={dlg.v} sections={sections ?? (sec ? [sec] : [])} onClose={close} onSaved={v => { if (!v.thumbnail) autoTried.current.delete(v.id); put(v); loadSec() }} onPickFrame={() => setDlg({ kind: 'frame', v: dlg.v })} />}
      {dlg?.kind === 'frame' && <ThumbPicker v={videos?.find(x => x.id === dlg.v.id) ?? dlg.v} onClose={close} onSaved={put} />}
      {dlg?.kind === 'section' && sec && <SectionForm s={sec} nextSort={sec.sort_order} onClose={close} onSaved={() => loadSec()} />}
      {dlg?.kind === 'preview' && (
        <Overlay title={dlg.v.title} onClose={close} width={900}>
          <VideoPlayer videoId={dlg.v.id} title={dlg.v.title} poster={dlg.v.thumbnail} compact />
          <p className="xs mu2">Koʻrish (preview): video {dlg.v.is_published ? 'nashr qilingan' : 'hali nashr qilinmagan'}. Watermark va tezlik bemordagi kabi.</p>
        </Overlay>
      )}
      {dlg?.kind === 'delete' && (
        <Overlay title="Videoni oʻchirasizmi?" onClose={close} foot={<><Button kind="sec" onClick={close}>Qolish</Button><Button kind="dg" loading={busy} onClick={() => remove(dlg.v)}>Butunlay oʻchirish</Button></>}>
          <div className="st g12">
            <p className="mu"><b>{dlg.v.title}</b> va uning barcha fayllari serverdan butunlay oʻchiriladi. Bu amalni qaytarib boʻlmaydi.</p>
            {!dlg.v.is_published ? null : <Note icon="info">Faqat yashirish kerak boʻlsa, «Nashr» tugmasini oʻchiring.</Note>}
            {runErr && <Note tone="bad" icon="alert">{runErr}</Note>}
          </div>
        </Overlay>
      )}
    </Page>
  )
}
