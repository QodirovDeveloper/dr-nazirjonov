/* Klinika jadvali, prototype SCH_B: week lanes and a side card on laptops; day pills and a timeline on phones and tablets. */
import { useEffect, useState, type KeyboardEvent } from 'react'
import type { DoctorCase } from '../../api/types'
import { Shell } from '../../layout/Shell'
import { useNow, visitBasis, visitState, VISIT_TEXT, VISIT_UNPAID } from '../../lib/doctor'
import { useDevice } from '../../lib/device'
import { DW, initials, longDate, shortDate, time } from '../../lib/format'
import { useDoctor, useDoctorUi } from '../../stores/doctor'
import { Icon } from '../../ui/Icon'
import { Avatar, Button, Chip, Empty, ErrorBlock, IconButton, Note, Skeleton } from '../../ui/kit'
import { useVisitActions } from './parts'

const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17]
const NO_CASES: DoctorCase[] = []
/** The visits list covers a week back and three weeks ahead. */
const WEEK_MIN = -1, WEEK_MAX = 3
function weekDays(offset: number) {
  const d = new Date(); d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7)
  return Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return x })
}
const sameDay = (iso: string, d: Date) => new Date(iso).toDateString() === d.toDateString()
/** Minutes from 09:00, the top of a block in the 60 px-per-hour lane. */
const fromNine = (t: Date) => (t.getHours() - 9) * 60 + t.getMinutes()
const onKey = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() } }

export function Schedule() {
  const dc = useDevice()
  const queue = useDoctor(s => s.queue)
  const error = useDoctor(s => s.error)
  const load = useDoctor(s => s.load)
  const show = useDoctorUi(s => s.show)
  const { start, work } = useVisitActions()
  useEffect(() => { load() }, [load])
  const now = useNow(60_000)
  const [week, setWeek] = useState(0)
  const todayIdx = (new Date(now).getDay() + 6) % 7
  const [dayIdx, setDayIdx] = useState(todayIdx)
  const [selId, setSelId] = useState<string | null>(null)
  const visits = (queue?.visits ?? NO_CASES).filter(v => v.scheduled_at)
  const days = weekDays(week)
  const range = days[0].getMonth() === days[6].getMonth() ? `${days[0].getDate()}–${longDate(days[6].toISOString())}` : `${longDate(days[0].toISOString())} – ${longDate(days[6].toISOString())}`
  const goWeek = (w: number) => { const n = Math.max(WEEK_MIN, Math.min(WEEK_MAX, w)); setWeek(n); setDayIdx(n === 0 ? todayIdx : 0); setSelId(null) }
  const today = new Date(now).toDateString()
  const loading = error && !queue ? <ErrorBlock text={error} onRetry={load} /> : !queue ? <Skeleton rows={4} /> : null

  if (dc === 'lp') {
    const weekVis = visits.filter(v => days.some(d => sameDay(v.scheduled_at!, d)))
    const sel = weekVis.find(v => v.id === selId) ?? weekVis.find(v => new Date(v.scheduled_at!).toDateString() === today) ?? weekVis[0] ?? null
    const nowTop = fromNine(new Date(now))
    const lanes = days.map((d, i) => {
      const td = d.toDateString() === today
      return (
        <div key={i} className={`lane${td ? ' td' : ''}`}>
          <div className="lh"><span>{DW[i]}</span><b>{d.getDate()}</b></div>
          <div className="lb">
            {td && nowTop >= 0 && nowTop <= 500 && <span className="nowl" style={{ top: nowTop }} />}
            {weekVis.filter(v => sameDay(v.scheduled_at!, d)).map(v => {
              const st = visitState(v), on = sel?.id === v.id
              return (
                <div key={v.id} className={`evb ${st}${on ? ' sel' : ''}`} style={{ top: Math.max(0, Math.min(452, fromNine(new Date(v.scheduled_at!)))) }}
                  role="button" tabIndex={0} aria-pressed={on} onClick={() => setSelId(v.id)} onKeyDown={onKey(() => setSelId(v.id))}>
                  <b className="tn">{time(v.scheduled_at!)}</b><span>{v.patient.full_name}</span>
                </div>
              )
            })}
          </div>
        </div>
      )
    })
    const st = sel ? visitState(sel) : 'wait'
    const side = sel ? (
      <aside className="card st g12" style={{ alignSelf: 'start' }}>
        <span className="lbl">Tanlangan koʻrik</span>
        <div className="rw g12"><Avatar ini={initials(sel.patient.full_name)} size="lg" /><div><b className="h3">{sel.patient.full_name}</b><div className="sm mu">{sel.patient.age} yosh</div></div></div>
        <dl className="kv" style={{ ['--kvc' as string]: 2 }}>
          <div><dt>Sana</dt><dd className="tn">{shortDate(sel.scheduled_at!)} · {time(sel.scheduled_at!)}</dd></div>
          <div><dt>Holat</dt><dd><Chip k={st}>{VISIT_TEXT[st]}</Chip></dd></div>
          <div style={{ gridColumn: '1/-1' }}><dt>Asos</dt><dd>{visitBasis(sel)}</dd></div>
        </dl>
        {st === 'wait' && <div className="st g8"><Button block onClick={() => start(sel.id)}><Icon name="check" size="s" /> Bemor keldi</Button><Button kind="sec" block onClick={() => show({ k: 'noshow', id: sel.id })}>Kelmadi</Button></div>}
        {st === 'pay' && <Note tone="warn" icon="card">{VISIT_UNPAID}</Note>}
        {st === 'in' && <Button kind="sec" block onClick={() => work(sel.id)}>Ish maydoniga</Button>}
      </aside>
    ) : <aside className="card" style={{ alignSelf: 'start' }}><Empty icon="cal" title="Bu haftada koʻrik yoʻq" text="Qayta koʻrik sanasini xulosani imzolashda qoʻyasiz." /></aside>
    return (
      <Shell>
        <div style={{ padding: '36px 40px' }} className="st g20">
          <div className="rw bt">
            <div><span className="xs mu2">{range}</span><h1 className="d1" style={{ fontSize: 34 }}>Klinika jadvali</h1></div>
            <div className="rw g8">
              <Button kind="sec" size="sm" aria-label="Oldingi hafta" disabled={week <= WEEK_MIN} onClick={() => goWeek(week - 1)}><Icon name="back" size="s" /></Button>
              <Button kind="sec" size="sm" onClick={() => goWeek(0)}>Bu hafta</Button>
              <Button kind="sec" size="sm" aria-label="Keyingi hafta" disabled={week >= WEEK_MAX} onClick={() => goWeek(week + 1)}><Icon name="chev" size="s" /></Button>
            </div>
          </div>
          {loading ?? (
            <div className="cols" style={{ ['--side' as string]: '300px', gap: 24 }}>
              <div className="card week" style={{ padding: '16px 16px 16px 58px' }}>
                <div className="axis">{HOURS.map(h => <span key={h} style={{ top: (h - 9) * 60 }}>{String(h).padStart(2, '0')}:00</span>)}</div>
                <div className="lanes">{lanes}</div>
              </div>
              {side}
            </div>
          )}
        </div>
      </Shell>
    )
  }

  const day = days[dayIdx]
  const dv = visits.filter(v => sameDay(v.scheduled_at!, day))
  const n = new Date(now)
  const isTodaySel = day.toDateString() === today
  const pills = (
    <div className="wpills" role="tablist" aria-label="Hafta kunlari">
      {days.map((d, i) => (
        <button key={i} type="button" role="tab" aria-selected={i === dayIdx} className={i === dayIdx ? 'on' : ''} onClick={() => setDayIdx(i)}>
          <span>{DW[i]}</span><b>{d.getDate()}</b>{visits.some(v => sameDay(v.scheduled_at!, d)) && <i />}
        </button>
      ))}
    </div>
  )
  const timeline = (
    <div className="tline">
      {HOURS.map(h => {
        const hh = String(h).padStart(2, '0')
        return (
          <div key={h} className="th">
            <span className="tt tn">{hh}:00</span>
            <div className="tc">
              {isTodaySel && n.getHours() === h && <span className="now"><b className="tn">{time(n.toISOString())}</b></span>}
              {dv.filter(v => new Date(v.scheduled_at!).getHours() === h).map(v => {
                const st = visitState(v)
                return (
                  <div key={v.id} className={`tv ${st}`} role="button" tabIndex={0} onClick={() => show({ k: 'visit', id: v.id })} onKeyDown={onKey(() => show({ k: 'visit', id: v.id }))}>
                    <span className="tn b">{time(v.scheduled_at!)}</span><b>{v.patient.full_name}</b><span className="xs">{VISIT_TEXT[st]}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
  return (
    <Shell title="Klinika jadvali">
      <div className="st g16" style={dc === 'tb' ? { padding: '28px 18px 24px', maxWidth: 680, margin: '0 auto' } : { padding: '6px 18px 24px' }}>
        <div className="rw bt">
          <div className="st g4"><h1 className="h1">Klinika jadvali</h1><span className="xs mu2">{range}</span></div>
          <div className="rw g4">
            <IconButton icon="back" label="Oldingi hafta" disabled={week <= WEEK_MIN} style={{ opacity: week <= WEEK_MIN ? 0.35 : 1 }} onClick={() => goWeek(week - 1)} />
            <IconButton icon="chev" label="Keyingi hafta" disabled={week >= WEEK_MAX} style={{ opacity: week >= WEEK_MAX ? 0.35 : 1 }} onClick={() => goWeek(week + 1)} />
          </div>
        </div>
        {pills}
        {loading ?? (
          <>
            {!dv.length && <p className="sm mu">Bu kunga koʻrik yoʻq. Qayta koʻrik sanasini xulosani imzolashda qoʻyasiz.</p>}
            {timeline}
          </>
        )}
      </div>
    </Shell>
  )
}
