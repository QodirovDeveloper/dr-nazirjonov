import { useEffect, useState } from 'react'
import { specLabel } from '../lib/specialty'
import { useNavigate, useParams } from 'react-router'
import { api, errorText } from '../api'
import type { MedicalRecord } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { date, initials, isTomorrow, time, weekday } from '../lib/format'
import { Icon } from '../ui/Icon'
import { Avatar, Button, DateTile, Empty, ErrorBlock, Note, Skeleton } from '../ui/kit'
import { useConsultations } from './common'

function useRecords() {
  const [list, setList] = useState<MedicalRecord[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = () => { setErr(null); api.records.history().then(setList, e => setErr(errorText(e))) }
  useEffect(load, [])
  return { list, err, load }
}

export function Records() {
  const dc = useDevice()
  const nav = useNavigate()
  const { list, err, load } = useRecords()
  let rows
  if (err && !list) rows = <ErrorBlock text={err} onRetry={load} />
  else if (!list) rows = <Skeleton rows={3} />
  else if (!list.length) rows = <Empty icon="doc" title="Hozircha xulosa yoʻq" text="Shifokor xulosani imzolagach, u shu yerda saqlanadi." />
  else rows = (
    <div className="st g10">
      {list.map(r => {
        const v = r.versions[r.versions.length - 1]
        return (
          <button key={r.id} type="button" className="li lrow" onClick={() => nav(`/records/${r.id}`)}>
            <span className="lic"><Icon name="doc" /></span>
            <span className="gr st g4"><b>{v.diagnosis_text}</b><span className="sm mu tn">{date(r.signed_at)} · {v.author.full_name}, {specLabel(v.author.specialty)}</span></span>
            <span className="st g4" style={{ alignItems: 'flex-end' }}><span className="num xs">{v.diagnosis_code}</span><span className="xs mu2">v{r.current_version}{r.current_version > 1 ? ' · tuzatilgan' : ''}</span></span>
          </button>
        )
      })}
    </div>
  )
  return (
    <Shell title="Xulosalar">
      <div className="st g16" style={dc === 'ph' ? { padding: '4px 18px 24px' } : { padding: '32px 40px', maxWidth: 900, margin: '0 auto' }}>
        <h1 className="h1">Xulosalar</h1>
        <p className="sm mu">Imzolangan xulosalar oʻzgartirilmaydi. Tuzatish boʻlsa, yangi versiya qoʻshiladi.</p>
        {rows}
      </div>
    </Shell>
  )
}

export function RecordPage() {
  const { id = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const { list: consultations } = useConsultations()
  const [r, setR] = useState<MedicalRecord | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = () => { setErr(null); api.records.get(id).then(setR, e => setErr(errorText(e))) }
  useEffect(load, [id])
  if (err && !r) return <Shell back="/records" title="Xulosa"><ErrorBlock text={err} onRetry={load} /></Shell>
  if (!r) return <Shell back="/records" title="Xulosa"><div className="padx"><Skeleton rows={3} /></div></Shell>
  const v = r.versions[r.versions.length - 1]
  const visit = consultations?.find(c => c.kind === 'clinic' && c.parent_id === r.consultation_id) ?? null
  const fu = v.follow_up_at
  const hero = (
    <section className="card st g12" style={{ background: 'var(--grad-hero)', color: 'var(--on-primary)', padding: 24 }}>
      <span className="rw g6 xs" style={{ color: 'var(--signal-soft)', fontWeight: 700, letterSpacing: '.08em' }}><Icon name="check" size="xs" /> IMZOLANGAN · {date(r.signed_at)}</span>
      <span className="num" style={{ opacity: 0.7 }}>{v.diagnosis_code}</span>
      <h1 className="d1" style={{ color: 'var(--on-primary)', fontSize: 32 }}>{v.diagnosis_text}</h1>
      <div className="rw g10 sm" style={{ opacity: 0.85 }}><Avatar ini={initials(v.author.full_name)} src={v.author.image} size="sm" /><span>{v.author.full_name}, {specLabel(v.author.specialty)}</span></div>
    </section>
  )
  const todo = (
    <section className="st g10">
      <span className="lbl">Nima qilish kerak</span>
      {v.treatment.split('\n').filter(Boolean).map((t, i) => <div key={i} className="card rw g12" style={{ padding: '14px 16px' }}><span className="tchk"><Icon name="check" size="xs" /></span><span className="gr">{t}</span></div>)}
    </section>
  )
  const follow = fu && (
    <section className="card rw g16" style={{ padding: 18 }}>
      <DateTile iso={fu} big />
      <div className="gr st g4"><b className="h3">Klinikada qayta koʻrik</b><span className="sm mu">{isTomorrow(fu) ? 'Ertaga' : weekday(fu)} · {time(fu)}</span><span className="xs mu2">Bir kun oldin eslatma keladi</span></div>
      {visit && <Button kind="sec" size="sm" onClick={() => nav(`/clinic/${visit.id}`)}>Batafsil</Button>}
    </section>
  )
  const more = (
    <section className="card st g12">
      <span className="lbl">Shikoyat va anamnez</span>
      <p className="sm">{v.complaints}</p>
      <p className="sm mu">{v.anamnesis}</p>
      {r.current_version > 1 && v.reason && <Note tone="warn" icon="pen">v{v.version}: {v.reason}</Note>}
      <p className="xs mu2">№ {r.reg_number} · Imzolandi {date(r.signed_at)}, {time(r.signed_at)}. Oʻzgarmaydi; tuzatish — yangi versiya.</p>
    </section>
  )
  return (
    <Shell back="/records" title="Xulosa" sub={date(r.signed_at)}>
      {dc === 'lp'
        ? <div className="cols" style={{ padding: '40px 52px' }}><div className="st g16">{hero}{todo}</div><div className="st g16">{follow}{more}</div></div>
        : <div className="st g16" style={dc === 'tb' ? { padding: '28px 18px 30px', maxWidth: 640, margin: '0 auto' } : { padding: '6px 18px 30px' }}>{hero}{follow}{todo}{more}</div>}
    </Shell>
  )
}
