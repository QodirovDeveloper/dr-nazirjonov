/* Reyestr, prototype D_registry branch B: filters (period, doctor, service, name, diagnosis), rows grouped by day.
   A specialist sees only own patients; the export is for the chief. */
import { specLabel } from '../../lib/specialty'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { api, errorText, onServerEvent } from '../../api'
import type { RegistryEntry, RegistryFilter } from '../../api/types'
import { Shell } from '../../layout/Shell'
import { sexText, shortName } from '../../lib/doctor'
import { useDevice } from '../../lib/device'
import { date, shortDate, weekday } from '../../lib/format'
import { toast, useAuth } from '../../stores/app'
import { useDoctor, useDoctorUi } from '../../stores/doctor'
import { Icon } from '../../ui/Icon'
import { Button, Chip, Empty, ErrorBlock, Skeleton } from '../../ui/kit'
import { Overlay } from '../../ui/Overlay'

const DAY = 864e5
/** Period presets in place of the prototype's range calendar. */
const PERIODS: [number, string][] = [[1, 'Bugun'], [7, 'Oxirgi 7 kun'], [30, 'Oxirgi 30 kun'], [0, 'Barcha vaqt']]
const START: RegistryFilter = { days: 30, doctor_id: null, service: null, q: '', diagnosis: '' }
const onKey = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() } }

/** A filter pill: a dropdown menu on wide screens, a bottom sheet on the phone (the filter row scrolls sideways there). */
function Drop<K extends string | number>({ label, title, active, icon, items, value, onPick, open, setOpen }: {
  label: ReactNode; title: string; active?: boolean; icon?: ReactNode; items: [K, string][]; value: K; onPick: (k: K) => void; open: boolean; setOpen: (o: boolean) => void
}) {
  const dc = useDevice()
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open || dc === 'ph') return
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc) }
  }, [open, dc, setOpen])
  const pick = (k: K) => { onPick(k); setOpen(false) }
  return (
    <span className="dd" ref={box}>
      <button type="button" className={`pill${active ? ' on' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{icon}{label}<Icon name="chevd" size="xs" /></button>
      {open && dc !== 'ph' && (
        <div className="menu" role="menu">
          {items.map(([k, l]) => <button key={String(k)} type="button" role="menuitemradio" aria-checked={k === value} className={k === value ? 'on' : ''} onClick={() => pick(k)}>{l}</button>)}
        </div>
      )}
      {open && dc === 'ph' && (
        <Overlay title={title} onClose={() => setOpen(false)}>
          <div className="st">{items.map(([k, l]) => <button key={String(k)} type="button" className="li" aria-pressed={k === value} onClick={() => pick(k)}><span className="gr">{l}</span>{k === value && <Icon name="check" size="s" />}</button>)}</div>
        </Overlay>
      )}
    </span>
  )
}

export function Registry() {
  const dc = useDevice()
  const me = useAuth(s => s.doctor)
  const staff = useDoctor(s => s.staff)
  const loadStaff = useDoctor(s => s.loadStaff)
  const show = useDoctorUi(s => s.show)
  const [f, setF] = useState<RegistryFilter>(START)
  const [qText, setQText] = useState('')
  const [dxText, setDxText] = useState('')
  const [drop, setDrop] = useState<null | 'rng' | 'doc' | 'svc'>(null)
  const [rows, setRows] = useState<RegistryEntry[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { loadStaff() }, [loadStaff])
  useEffect(() => { const t = setTimeout(() => setF(s => (s.q === qText && s.diagnosis === dxText ? s : { ...s, q: qText, diagnosis: dxText })), 280); return () => clearTimeout(t) }, [qText, dxText])
  const load = useCallback(() => { api.doctor.registry(f).then(r => { setRows(r); setErr(null) }, e => setErr(errorText(e))) }, [f])
  useEffect(() => { load() }, [load])
  /* a payment or a signature anywhere changes the registry */
  useEffect(() => onServerEvent(e => { if (e.type === 'sync' || e.type === 'consultation.status') load() }), [load])
  if (!me) return null
  const chief = me.is_chief
  const docs = (staff ?? []).filter(d => d.is_active)
  const now = Date.now()
  const period = f.days ? (f.days === 1 ? 'Bugun' : `${shortDate(new Date(now - f.days * DAY).toISOString())} – ${shortDate(new Date(now).toISOString())}`) : 'Barcha vaqt'
  const periodLong = f.days ? `${date(new Date(now - f.days * DAY).toISOString())} – ${date(new Date(now).toISOString())}` : 'Barcha vaqt'
  const docName = f.doctor_id ? shortName(docs.find(d => d.id === f.doctor_id)?.full_name ?? '') : 'Hammasi'
  const reset = () => { setF(START); setQText(''); setDxText('') }
  const openRow = (r: RegistryEntry) => (r.record_id ? show({ k: 'record', recordId: r.record_id }) : toast('Hali imzolanmagan', 'info'))
  const svc = (r: RegistryEntry) => (r.service_kind === 'online' ? 'Onlayn' : 'Klinika')
  const dx = (r: RegistryEntry) => (r.diagnosis_code ? <span><b className="num">{r.diagnosis_code}</b> {r.diagnosis_text}</span> : <Chip k="uns" />)
  const exp = chief && <Button size="sm" disabled={!rows?.length} onClick={() => rows && show({ k: 'export', rows, period: periodLong })}><Icon name="down" size="s" /> Excel</Button>
  const note = !chief && <span className="chip s-off">Faqat sizning bemorlaringiz</span>
  const pills = (
    <>
      <Drop title="Davr" icon={<Icon name="cal" size="xs" />} label={<span className="tn">{period}</span>} items={PERIODS} value={f.days ?? 0}
        onPick={k => setF(s => ({ ...s, days: k || null }))} open={drop === 'rng'} setOpen={o => setDrop(o ? 'rng' : null)} />
      {chief && (
        <Drop title="Shifokor" label={`Shifokor: ${docName}`} active={!!f.doctor_id} items={[['', 'Hammasi'], ...docs.map(d => [d.id, `${d.full_name} · ${specLabel(d.specialty)}`] as [string, string])]}
          value={f.doctor_id ?? ''} onPick={k => setF(s => ({ ...s, doctor_id: k || null }))} open={drop === 'doc'} setOpen={o => setDrop(o ? 'doc' : null)} />
      )}
      <Drop title="Xizmat" label={`Xizmat: ${f.service === 'online' ? 'Onlayn' : f.service === 'clinic' ? 'Klinika' : 'Hammasi'}`} active={!!f.service}
        items={[['', 'Hammasi'], ['online', 'Onlayn'], ['clinic', 'Klinika']]} value={f.service ?? ''}
        onPick={k => setF(s => ({ ...s, service: k === 'online' || k === 'clinic' ? k : null }))} open={drop === 'svc'} setOpen={o => setDrop(o ? 'svc' : null)} />
    </>
  )
  const search = (
    <>
      <label className="srch"><Icon name="search" size="s" /><input type="search" value={qText} onChange={e => setQText(e.target.value)} placeholder="Bemor ismi" aria-label="Bemor ismi" autoComplete="off" enterKeyHint="search" /></label>
      <label className="srch"><Icon name="doc" size="s" /><input type="search" value={dxText} onChange={e => setDxText(e.target.value)} placeholder="Tashxis yoki kod" aria-label="Tashxis yoki kod" autoComplete="off" enterKeyHint="search" /></label>
    </>
  )
  /** Laptop: one row of pills and both search fields. Phone and tablet: the search fields full width, the pills scroll below. */
  const filters = <div className="rw g8 wr">{pills}{search}</div>
  const days = rows ? [...new Set(rows.map(r => date(r.registered_at)))] : []
  const state = err && !rows ? <ErrorBlock text={err} onRetry={load} />
    : !rows ? <Skeleton rows={4} />
    : !rows.length ? <Empty icon="grid" title="Hozircha hech narsa yoʻq" text="Tanlangan filtrlar boʻyicha yozuv topilmadi. Sana oraligʻini kengaytirib koʻring." action={<Button kind="sec" size="sm" onClick={reset}>Filtrlarni tozalash</Button>} />
    : null

  if (dc === 'lp') {
    const row = (r: RegistryEntry) => (
      <div key={r.reg_number} className="regB" role="button" tabIndex={0} onClick={() => openRow(r)} onKeyDown={onKey(() => openRow(r))}>
        <span className="num xs mu2">{r.reg_number}</span>
        <span className="gr"><b>{r.patient_name}</b><span className="xs mu2"> {r.patient_age} · {sexText(r.patient_gender)}</span></span>
        <span className="xs chip">{svc(r)}</span>
        <span className="sm" style={{ width: 150 }}>{r.doctor ? shortName(r.doctor.full_name) : '—'}</span>
        <span className="sm" style={{ width: 280 }}>{dx(r)}</span>
      </div>
    )
    return (
      <Shell>
        <div style={{ padding: '36px 40px' }} className="st g20">
          <div className="rw bt"><h1 className="d1" style={{ fontSize: 34 }}>Reyestr</h1><div className="rw g10">{note}{exp}</div></div>
          <div className="fbar2">{filters}</div>
          {state ?? days.map(g => {
            const day = rows!.filter(r => date(r.registered_at) === g)
            return <div key={g} className="st g8"><span className="dpill">{g} · {weekday(day[0].registered_at).toLowerCase()}</span>{day.map(row)}</div>
          })}
        </div>
      </Shell>
    )
  }
  const card = (r: RegistryEntry) => (
    <div key={r.reg_number} className="card rcd st g6" role="button" tabIndex={0} onClick={() => openRow(r)} onKeyDown={onKey(() => openRow(r))}>
      <div className="rw bt"><span className="num xs mu2">{r.reg_number}</span><span className="xs mu2 tn">{date(r.registered_at)}</span></div>
      <b>{r.patient_name} <span className="xs mu2" style={{ fontWeight: 400 }}>{r.patient_age} · {sexText(r.patient_gender)}</span></b>
      <span className="sm mu">{svc(r)} · {r.doctor ? shortName(r.doctor.full_name) : '—'}</span>
      <span className="sm">{dx(r)}</span>
    </div>
  )
  return (
    <Shell title="Reyestr">
      <div className="st g12" style={dc === 'tb' ? { padding: '28px 18px 24px', maxWidth: 720, margin: '0 auto' } : { padding: '6px 18px 24px' }}>
        <div className="rw bt"><h1 className="h1">Reyestr</h1>{exp}</div>
        {note && <span>{note}</span>}
        <div className="regsrch">{search}</div>
        <div className="hsc"><div className="rw g8">{pills}</div></div>
        {rows && <span className="xs mu2 tn">{rows.length} ta yozuv</span>}
        <div className="st g16">
          {state ?? days.map(g => <div key={g} className="st g8"><span className="dpill">{g}</span>{rows!.filter(r => date(r.registered_at) === g).map(card)}</div>)}
        </div>
      </div>
    </Shell>
  )
}
