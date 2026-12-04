/* Doctor dialogs (OV_D in c-doctor.js): refer, sign with the clinic date, record view and correction, no-show, visit, phone actions, export. */
import { specLabel } from '../../lib/specialty'
import { useEffect, useMemo, useState } from 'react'
import { api, errorText, IS_MOCK, VISIT_TIMES } from '../../api'
import type { DoctorCase, MedicalRecord, Outcome, RegistryEntry } from '../../api/types'
import { sexText, visitBasis, visitState, VISIT_TEXT, VISIT_UNPAID } from '../../lib/doctor'
import { date, dateTime, initials, MONTH_NAMES, phone as fmtPhone, shortDate, time } from '../../lib/format'
import { cap } from '../../lib/status'
import { toast, useAuth } from '../../stores/app'
import { findCase, useDoctor, useDoctorUi } from '../../stores/doctor'
import { Icon, type IconName } from '../../ui/Icon'
import { Avatar, Button, Chip, IconButton, Note, PickCalendar, Radio, Skeleton, TextArea, TimeSlots } from '../../ui/kit'
import { Overlay } from '../../ui/Overlay'
import { copyText, recordLines, useSignStart, useVisitActions } from './parts'

export function DoctorDialogs() {
  const dlg = useDoctorUi(s => s.dlg)
  const close = useDoctorUi(s => s.close)
  if (!dlg) return null
  switch (dlg.k) {
    case 'refer': return <ReferDialog key={dlg.id} id={dlg.id} onClose={close} />
    case 'sign': return <SignDialog key={dlg.id} id={dlg.id} onClose={close} />
    case 'record': return <RecordDialog key={dlg.recordId} recordId={dlg.recordId} onClose={close} />
    case 'correct': return <CorrectDialog key={dlg.recordId} recordId={dlg.recordId} onClose={close} />
    case 'noshow': return <NoShowDialog id={dlg.id} onClose={close} />
    case 'visit': return <VisitDialog id={dlg.id} onClose={close} />
    case 'actions': return <ActionsSheet id={dlg.id} onClose={close} />
    case 'export': return <ExportDialog rows={dlg.rows} period={dlg.period} onClose={close} />
  }
}

/* ---------- refer: the specialist joins the same chat ---------- */
function ReferDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const staff = useDoctor(s => s.staff)
  const loadStaff = useDoctor(s => s.loadStaff)
  useEffect(() => { loadStaff() }, [loadStaff])
  const [to, setTo] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const docs = (staff ?? []).filter(d => !d.is_chief && d.is_active)
  const go = async () => {
    if (!to) { setErr('Mutaxassisni tanlang.'); return }
    setBusy(true); setErr(null)
    try {
      await api.doctor.refer(id, to, note)
      const d = docs.find(x => x.id === to)
      onClose()
      toast(`${cap(d?.specialty ?? 'mutaxassis')}ga yoʻnaltirildi`)
      const st = useDoctor.getState(); void st.load(); void st.loadCase(id)
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Overlay title="Mutaxassisga yoʻnaltirish" onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} onClick={go}><Icon name="refer" size="s" /> Yoʻnaltirish</Button></>}>
      <p className="sm mu">Mutaxassis shu suhbatga qoʻshiladi va avvalgi yozishmani koʻradi. Bemor uchun suhbat uzilmaydi.</p>
      <div className="st g6" role="radiogroup" aria-label="Mutaxassis">
        {!staff ? <Skeleton rows={2} /> : docs.map(d => (
          <button key={d.id} type="button" role="radio" aria-checked={to === d.id} aria-label={`${d.full_name}, ${specLabel(d.specialty)}`} className={`opt${to === d.id ? ' on' : ''}`} onClick={() => { setTo(d.id); setErr(null) }}>
            <Radio on={to === d.id} /><Avatar ini={initials(d.full_name)} src={d.image} size="sm" />
            <span className="gr st g4"><b>{d.full_name}</b><span className="sm mu">{cap(d.specialty)}</span></span>
          </button>
        ))}
      </div>
      <TextArea label="Izoh (mutaxassis uchun)" rows={2} value={note} onChange={setNote} placeholder="Masalan: nevrologik belgilar yoʻq, kardiolog koʻrigi kerak" />
      {err && <Note tone="bad" icon="alert">{err}</Note>}
    </Overlay>
  )
}

/* ---------- sign: outcome, and for a clinic follow-up the day and a free slot ---------- */
const NO_CASES: DoctorCase[] = []
const DAY = 864e5
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
function SignDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const cs = useDoctor(s => findCase(s, id))
  const entry = useDoctor(s => s.drafts[id])
  const visits = useDoctor(s => s.queue?.visits ?? NO_CASES)
  const setTab = useDoctorUi(s => s.setTab)
  const min = useMemo(() => { const d = new Date(Date.now() + DAY); d.setHours(0, 0, 0, 0); return d }, [])
  const [out, setOut] = useState<Outcome>('treated_online')
  const [pick, setPick] = useState(() => { const d = new Date(Date.now() + 7 * DAY); return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), t: '10:00' } })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<{ reg: string | null; visit: string | null } | null>(null)
  /* this doctor's other visits: dots on the calendar, struck-through slots */
  const taken = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const v of visits) {
      if (!v.scheduled_at || v.status === 'cancelled') continue
      const d = new Date(v.scheduled_at), k = dayKey(d)
      m.set(k, [...(m.get(k) ?? []), time(v.scheduled_at)])
    }
    return m
  }, [visits])
  const busySlots = useMemo(() => taken.get(dayKey(new Date(pick.y, pick.m, pick.d))) ?? [], [taken, pick.y, pick.m, pick.d])
  const ev = [...taken.keys()].map(k => k.split('-').map(Number)).filter(([y, m]) => y === pick.y && m === pick.m).map(([, , day]) => day)
  useEffect(() => {
    if (busySlots.includes(pick.t)) { const free = VISIT_TIMES.find(t => !busySlots.includes(t)); if (free) setPick(p => ({ ...p, t: free })) }
  }, [busySlots, pick.t])
  const first = new Date(min.getFullYear(), min.getMonth(), 1), last = new Date(min.getFullYear(), min.getMonth() + 2, 1)
  const cur = new Date(pick.y, pick.m, 1)
  const month = (delta: number) => {
    const n = new Date(pick.y, pick.m + delta, 1)
    if (n < first || n > last) return
    const len = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate()
    let d = Math.min(pick.d, len)
    if (n.getFullYear() === min.getFullYear() && n.getMonth() === min.getMonth()) d = Math.max(d, min.getDate())
    setPick(p => ({ ...p, y: n.getFullYear(), m: n.getMonth(), d }))
  }
  if (!cs) return null
  const d = entry?.data
  const incomplete = !d || !d.diagnosis_code.trim() || !d.diagnosis_text.trim() || !d.treatment.trim()
  const clinic = out === 'clinic_follow_up'
  const visitKind = cs.kind === 'clinic'
  const picked = `${String(pick.d).padStart(2, '0')}.${String(pick.m + 1).padStart(2, '0')}.${pick.y}, ${pick.t}`
  const go = async () => {
    setBusy(true); setErr(null)
    try {
      const st = useDoctor.getState()
      if (!(await st.flushDraft(id)) && !(await st.flushDraft(id))) {
        const why = useDoctor.getState().drafts[id]?.error
        setErr(why ? `Qoralama saqlanmadi: ${why}` : 'Qoralama saqlanmadi. Internetni tekshirib, qayta urinib koʻring.')
        return
      }
      const [hh, mm] = pick.t.split(':').map(Number)
      const follow = clinic ? new Date(pick.y, pick.m, pick.d, hh, mm).toISOString() : null
      const r = await api.doctor.sign(id, out, follow)
      st.dropDraft(id); void st.load(); void st.loadCase(id); void st.loadHistory(cs.patient.id)
      setDone({ reg: r.reg_number, visit: r.visit_at })
    } catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }
  if (done) {
    return (
      <Overlay label="Xulosa imzolandi" onClose={onClose} foot={<Button onClick={onClose}>Yopish</Button>}>
        <div className="st g12 ctr" style={{ alignItems: 'center', padding: '12px 0' }}>
          <span className="pres ok"><Icon name="check" size="xl" /></span>
          <b className="h1">Xulosa imzolandi</b>
          <p className="mu">№ {done.reg ?? '—'} · v1 · bemorga “Shifokor xulosasi tayyor” bildirishnomasi bordi.</p>
          {done.visit && <div className="note ok" style={{ textAlign: 'left' }}><Icon name="cal" size="s" /><span>Klinika konsultatsiyasi ochildi: <b className="tn">{dateTime(done.visit)}</b>. Bemorga bir kun oldin eslatma boradi.</span></div>}
        </div>
      </Overlay>
    )
  }
  const opt = (k: Outcome, t: string, s: string) => (
    <button type="button" role="radio" aria-checked={out === k} aria-label={t} className={`opt${out === k ? ' on' : ''}`} onClick={() => setOut(k)}>
      <Radio on={out === k} /><span className="gr st g4"><b>{t}</b><span className="sm mu">{s}</span></span>
    </button>
  )
  return (
    <Overlay title="Xulosani imzolash" width={600} onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} disabled={incomplete} onClick={go}><Icon name="pen" size="s" /> Imzolash</Button></>}>
      <div className="card st g6" style={{ background: 'var(--surface-2)', boxShadow: 'none' }}>
        <span className="lbl">Tashxis</span>
        {!d || incomplete ? <b className="mu">Tashxis hali yozilmagan</b> : <b><span className="num">{d.diagnosis_code}</span> {d.diagnosis_text}</b>}
        <span className="sm mu">{cs.patient.full_name} · {cs.patient.age} yosh</span>
      </div>
      {incomplete && (
        <div className="note bad" role="alert"><Icon name="alert" size="s" />
          <span className="gr">Avval tashxis kodi, tashxis matni va tavsiyani yozing. <button type="button" className="lnk sm" onClick={() => { setTab('rec'); onClose() }}>Xulosani toʻldirish</button></span>
        </div>
      )}
      <div className="st g6" role="radiogroup" aria-label="Natija">
        <span className="fl">Natija</span>
        {visitKind ? opt('treated_online', 'Koʻrik yakunlandi', 'Tavsiya xulosada, konsultatsiya yopiladi') : opt('treated_online', 'Onlayn davolandi', 'Tavsiya chatda, konsultatsiya yopiladi')}
        {opt('clinic_follow_up', visitKind ? 'Yana qayta koʻrik' : 'Klinikada qayta koʻrik', 'Sana qoʻyasiz, bemorga eslatma boradi')}
      </div>
      {clinic && (
        <section className="st g10">
          <div className="calh">
            <IconButton icon="back" label="Oldingi oy" disabled={cur <= first} style={{ opacity: cur <= first ? 0.35 : 1 }} onClick={() => month(-1)} />
            <b className="ctr">{MONTH_NAMES[pick.m]} {pick.y}</b>
            <IconButton icon="chev" label="Keyingi oy" disabled={cur >= last} style={{ opacity: cur >= last ? 0.35 : 1 }} onClick={() => month(1)} />
          </div>
          <PickCalendar y={pick.y} m={pick.m} sel={pick.d} min={min} ev={ev} onPick={day => setPick(p => ({ ...p, d: day }))} />
          <span className="fl">Vaqt</span>
          <TimeSlots items={VISIT_TIMES} value={pick.t} busy={busySlots} onChange={t => setPick(p => ({ ...p, t }))} />
          <Note icon="cal">Tanlandi: <b className="tn">{picked}</b> · nuqta — shu kuni boshqa koʻriklar bor, chizilgan vaqt band.</Note>
        </section>
      )}
      <Note tone="warn" icon="lock">Imzolangandan keyin matnni oʻzgartirib boʻlmaydi. Tuzatish — sabab bilan yangi versiya.</Note>
      {err && <Note tone="bad" icon="alert">{err}</Note>}
    </Overlay>
  )
}

/* ---------- a signed record (reading is written to the audit log) ---------- */
function useRecord(recordId: string) {
  const rev = useDoctorUi(s => s.rev)
  const [r, setR] = useState<MedicalRecord | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { api.records.get(recordId).then(x => { setR(x); setErr(null) }, e => setErr(errorText(e))) }, [recordId, rev])
  return { r, err }
}
function RecordDialog({ recordId, onClose }: { recordId: string; onClose: () => void }) {
  const show = useDoctorUi(s => s.show)
  const { r, err } = useRecord(recordId)
  const v = r?.versions[r.versions.length - 1]
  return (
    <Overlay title={r ? `Xulosa · ${date(r.signed_at)}` : 'Xulosa'} onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Yopish</Button>{r && <Button onClick={() => show({ k: 'correct', recordId })}><Icon name="pen" size="s" /> Tuzatish kiritish</Button>}</>}>
      {err && !r ? <Note tone="bad" icon="alert">{err}</Note> : !r || !v ? <Skeleton rows={3} /> : (
        <>
          <Note icon="info">Bu oʻqish audit jurnaliga yoziladi.</Note>
          <dl className="kv">
            <div><dt>Shifokor</dt><dd>{v.author.full_name}, {specLabel(v.author.specialty)}</dd></div>
            <div><dt>Versiya</dt><dd>v{r.current_version}{r.current_version > 1 ? ' · tuzatilgan' : ''}</dd></div>
          </dl>
          <div className="st g8">
            <span className="lbl">Tashxis</span>
            <b><span className="num">{v.diagnosis_code}</span> {v.diagnosis_text}</b>
            <span className="lbl">Tavsiya</span>
            <p className="sm">{recordLines(v.treatment).join('; ')}.</p>
            {v.follow_up_at && <><span className="lbl">Qayta koʻrik</span><p className="sm tn">{dateTime(v.follow_up_at)} · klinikada</p></>}
            {v.reason && <><span className="lbl">Tuzatish sababi</span><p className="sm mu">{v.reason}</p></>}
          </div>
          <p className="xs mu2">№ {r.reg_number} · Imzolandi {dateTime(r.signed_at)}. Oʻzgarmaydi; tuzatish — yangi versiya.</p>
        </>
      )}
    </Overlay>
  )
}
function CorrectDialog({ recordId, onClose }: { recordId: string; onClose: () => void }) {
  const { r, err: loadErr } = useRecord(recordId)
  const [reason, setReason] = useState('')
  const [tx, setTx] = useState<string | null>(null)
  const [errs, setErrs] = useState<{ reason?: string; tx?: string; other?: string }>({})
  const [busy, setBusy] = useState(false)
  const v = r?.versions[r.versions.length - 1]
  const text = tx ?? v?.treatment ?? ''
  const next = (r?.current_version ?? 0) + 1
  const save = async () => {
    const x: typeof errs = {}
    if (reason.trim().length < 3) x.reason = 'Sababni yozing: u versiya bilan saqlanadi.'
    if (!text.trim()) x.tx = 'Tavsiya boʻsh boʻlmasin.'
    setErrs(x)
    if (Object.keys(x).length) return
    setBusy(true)
    try {
      await api.doctor.correct(recordId, { reason, treatment: text })
      onClose()
      toast(`Tuzatish v${next} sifatida saqlandi`)
      useDoctorUi.getState().bump()
      const st = useDoctor.getState(), c = findCase(st, st.openId)
      if (c) void st.loadHistory(c.patient.id)
    } catch (e) { setErrs({ other: errorText(e) }) } finally { setBusy(false) }
  }
  return (
    <Overlay title="Tuzatish (yangi versiya)" onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button loading={busy} disabled={!r} onClick={save}>v{next} sifatida saqlash</Button></>}>
      <Note icon="info">Imzolangan matn oʻzgarmaydi. Tuzatish v{next} sifatida qoʻshiladi, eski versiyalar arxivda qoladi.</Note>
      {loadErr && !r && <Note tone="bad" icon="alert">{loadErr}</Note>}
      <TextArea label="Tuzatish sababi" rows={2} value={reason} onChange={v2 => { setReason(v2); setErrs(e => ({ ...e, reason: undefined })) }} placeholder="Masalan: tavsiyadagi xato" error={errs.reason} />
      <TextArea label="Tavsiya (yangi matn)" rows={3} value={text} onChange={v2 => { setTx(v2); setErrs(e => ({ ...e, tx: undefined })) }} error={errs.tx} />
      {errs.other && <Note tone="bad" icon="alert">{errs.other}</Note>}
    </Overlay>
  )
}

/* ---------- clinic visits ---------- */
function NoShowDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const v = useDoctor(s => findCase(s, id))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const go = async () => {
    setBusy(true); setErr(null)
    try { await api.doctor.noShow(id); onClose(); toast('Kelmadi deb belgilandi'); void useDoctor.getState().load() }
    catch (e) { setErr(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Overlay title="Bemor kelmadimi?" onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Ortga</Button><Button kind="dg" loading={busy} onClick={go}>Kelmadi deb belgilash</Button></>}>
      <p className="mu">{v?.scheduled_at ? `${v.patient.full_name} · ${shortDate(v.scheduled_at)} · ${time(v.scheduled_at)}. ` : ''}Konsultatsiya bekor qilinadi, sabab: <b>kelmadi</b>.</p>
      {err && <Note tone="bad" icon="alert">{err}</Note>}
    </Overlay>
  )
}
function VisitDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const v = useDoctor(s => findCase(s, id))
  const show = useDoctorUi(s => s.show)
  const { start, work } = useVisitActions()
  const [busy, setBusy] = useState(false)
  if (!v || !v.scheduled_at) return null
  const st = visitState(v)
  const foot = st === 'wait'
    ? <><Button kind="sec" onClick={() => show({ k: 'noshow', id })}>Kelmadi</Button><Button loading={busy} onClick={async () => { setBusy(true); await start(id); setBusy(false); onClose() }}><Icon name="check" size="s" /> Bemor keldi</Button></>
    : st === 'in' ? <><Button kind="sec" onClick={onClose}>Yopish</Button><Button onClick={() => { onClose(); work(id) }}>Ish maydoniga</Button></>
    : <Button kind="sec" onClick={onClose}>Yopish</Button>
  return (
    <Overlay title={v.patient.full_name} onClose={onClose} foot={foot}>
      <dl className="kv">
        <div><dt>Vaqt</dt><dd className="tn">{date(v.scheduled_at)} · {time(v.scheduled_at)}</dd></div>
        <div><dt>Holat</dt><dd><Chip k={st}>{VISIT_TEXT[st]}</Chip></dd></div>
        <div><dt>Bemor</dt><dd>{v.patient.age} yosh · {sexText(v.patient.gender)}</dd></div>
        <div><dt>Raqam</dt><dd className="num">{v.reg_number ?? '—'}</dd></div>
        <div style={{ gridColumn: '1/-1' }}><dt>Asos</dt><dd>{visitBasis(v)}</dd></div>
      </dl>
      {st === 'pay' && <Note tone="warn" icon="card">{VISIT_UNPAID}</Note>}
    </Overlay>
  )
}

/* ---------- phone: the "more" sheet of the case screen ---------- */
function ActionsSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const cs = useDoctor(s => findCase(s, id))
  const me = useAuth(s => s.doctor)
  const setTab = useDoctorUi(s => s.setTab)
  const show = useDoctorUi(s => s.show)
  const sign = useSignStart()
  if (!cs || !me) return null
  const open = cs.status === 'in_progress'
  const items: [IconName, string, () => void][] = []
  if (open) items.push(['pen', 'Xulosa yozish', () => { setTab('rec'); onClose() }])
  if (open && cs.doctor?.id === me.id) items.push(['shield', 'Imzolash', () => { void sign(id) }])
  if (open && me.is_chief && cs.kind === 'online') items.push(['refer', 'Mutaxassisga yoʻnaltirish', () => show({ k: 'refer', id })])
  /* the real server gives doctors no patient phone: then there is nothing to copy */
  if (cs.patient.phone) items.push(['copy', `Bemor raqamini nusxalash · ${fmtPhone(cs.patient.phone)}`, () => { copyText(cs.patient.phone); onClose() }])
  return (
    <Overlay title="Amallar" onClose={onClose}>
      <div className="st">
        {items.map(([ic, t, fn]) => <button key={t} type="button" className="li" onClick={fn}><span className="lic"><Icon name={ic} /></span><span className="gr">{t}</span></button>)}
        {open && cs.kind === 'online' && (
          <div className="li" style={{ opacity: 0.5 }} aria-disabled="true">
            <span className="lic"><Icon name="x" /></span>
            <span className="gr st g4"><span>Bekor qilish</span><span className="xs mu">Suhbat boshlangan — bekor qilib boʻlmaydi</span></span>
          </div>
        )}
      </div>
    </Overlay>
  )
}

/* ---------- registry export (chief): Excel on the server, a CSV file in the mock ---------- */
function downloadCsv(rows: RegistryEntry[]) {
  const head = ['№', 'Sana', 'Bemor', 'Yosh', 'Jins', 'Xizmat', 'Shifokor', 'Tashxis kodi', 'Tashxis']
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const lines = [head, ...rows.map(r => [r.reg_number, date(r.registered_at), r.patient_name, r.patient_age, sexText(r.patient_gender), r.service_kind === 'online' ? 'Onlayn' : 'Klinika', r.doctor?.full_name ?? '', r.diagnosis_code ?? '', r.diagnosis_text ?? 'imzolanmagan'])]
  const blob = new Blob(['﻿' + lines.map(l => l.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `reyestr-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function ExportDialog({ rows, period, onClose }: { rows: RegistryEntry[]; period: string; onClose: () => void }) {
  return (
    <Overlay title="Excelga eksport" onClose={onClose}
      foot={<><Button kind="sec" onClick={onClose}>Bekor qilish</Button><Button disabled={!rows.length} onClick={() => { downloadCsv(rows); onClose(); toast('Reyestr fayli tayyorlandi') }}><Icon name="down" size="s" /> Yuklab olish</Button></>}>
      <dl className="kv">
        <div><dt>Davr</dt><dd className="tn">{period}</dd></div>
        <div><dt>Yozuvlar</dt><dd className="tn">{rows.length} ta</dd></div>
        <div style={{ gridColumn: '1/-1' }}><dt>Ustunlar</dt><dd>hammasi, tashxis bilan</dd></div>
      </dl>
      <Note tone="warn" icon="log">Eksport audit jurnaliga yoziladi: kim, qachon, IP.</Note>
      {IS_MOCK && <p className="xs mu2">Sinov rejimida CSV fayl yuklanadi: uni Excel ochadi.</p>}
    </Overlay>
  )
}
