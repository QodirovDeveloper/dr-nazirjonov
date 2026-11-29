/* Pieces of the doctor's workplace (prototype B, c-doctor.js): QPANEL, the thread, RECFORM, HIST and shared actions. */
import { specLabel } from '../../lib/specialty'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { api, errorText } from '../../api'
import type { DoctorCase, MedicalRecord, Message } from '../../api/types'
import { LINE, shortName, useNow, waitMin, WAIT_HOT, type LineKind } from '../../lib/doctor'
import { date, dateTime, dayLabel, minutes, time } from '../../lib/format'
import { toast, useAuth, useData, type Pending } from '../../stores/app'
import { useDoctor, useDoctorUi, type DraftEntry } from '../../stores/doctor'
import { Icon } from '../../ui/Icon'
import { Button, Empty, ErrorBlock, Note, Skeleton, TextArea } from '../../ui/kit'
import { Bubble, Composer, RecordCard } from '../chat'

export function copyText(t: string) {
  try { navigator.clipboard.writeText(t).then(() => toast('Nusxalandi'), () => toast(t)) } catch { toast(t) }
}
export const recordLines = (treatment: string) => treatment.split('\n').map(s => s.trim()).filter(Boolean)

/** The mini journey line of a row: done → now → next. */
export function MiniLine({ kind }: { kind: LineKind }) {
  return <span className="ml" aria-hidden="true">{LINE[kind].map((x, i) => <i key={i} className={x === 'd' ? undefined : x} />)}</span>
}

/* ---------- actions ---------- */
/** Accept a paid consultation from the queue (chief only) and open its chat. */
export function useAccept() {
  const nav = useNavigate()
  const { pathname } = useLocation()
  return async (id: string) => {
    try {
      await api.doctor.accept(id)
      toast('Bemor qabul qilindi')
      useDoctorUi.getState().setTab('chat')
      const st = useDoctor.getState()
      await st.load()
      st.open(id)
      nav(`/doctor/c/${id}`, { replace: pathname === `/doctor/c/${id}`, state: { from: '/doctor/active' } })
    } catch (e) { toast(errorText(e), 'bad') }
  }
}
export function AcceptButton({ id, size, block }: { id: string; size?: 'xs' | 'lg'; block?: boolean }) {
  const accept = useAccept()
  const [busy, setBusy] = useState(false)
  return (
    <Button size={size} block={block} loading={busy} onClick={async e => { e.stopPropagation(); setBusy(true); try { await accept(id) } finally { setBusy(false) } }}>
      {size === 'lg' && <Icon name="check" size="s" />} Qabul qilish
    </Button>
  )
}
/** Save the draft first (the server signs only a saved draft), then open the sign dialog. */
export function useSignStart() {
  const show = useDoctorUi(s => s.show)
  return async (id: string) => {
    const st = useDoctor.getState()
    if (!st.drafts[id]) await st.loadDraft(id)
    await st.flushDraft(id)
    show({ k: 'sign', id })
  }
}
export function useVisitActions() {
  const nav = useNavigate()
  /** A visit in progress: write its conclusion in the workplace. */
  const work = (id: string) => { useDoctorUi.getState().setTab('rec'); nav(`/doctor/c/${id}`, { state: { from: '/doctor/schedule' } }) }
  return {
    /* "Bemor keldi": the visit starts and its conclusion opens at once (on the real server a started visit
       leaves the schedule list and moves to the consultations) */
    start: async (id: string) => {
      try { await api.doctor.start(id); toast('Koʻrik boshlandi'); await useDoctor.getState().load(); work(id) }
      catch (e) { toast(errorText(e), 'bad') }
    },
    work,
  }
}

/* ---------- QPANEL: a paid consultation waiting in the chief's queue ---------- */
export function QueuePanel({ cs }: { cs: DoctorCase }) {
  const now = useNow(30_000)
  const w = waitMin(cs, now)
  return (
    <div className="st g16" style={{ padding: 18, maxWidth: 560 }}>
      <div className="card st g12">
        <span className="lbl">Shikoyat</span>
        <p>{cs.complaint}</p>
        <div className="rw g16 wr sm mu">
          <span className="rw g6"><Icon name="clock" size="xs" /> Navbatda <b className={`tn${w >= WAIT_HOT ? ' warnc' : ''}`}>{minutes(w)}</b></span>
          <span className="rw g6"><Icon name="card" size="xs" /> Toʻlangan</span>
          <span className="rw g6 num">№ {cs.reg_number}</span>
        </div>
      </div>
      <Note icon="info">Qabul qilsangiz, bemorga “Shifokor suhbatni boshladi” bildirishnomasi boradi. Bemor navbatda yuborgan fayllar suhbatda koʻrinadi.</Note>
      <AcceptButton id={cs.id} size="lg" block />
    </div>
  )
}

/* ---------- the thread: "mine" = this doctor's messages, ticks by patient_read_seq ---------- */
const NO_PENDING: Pending[] = []
export function DoctorThread({ cs }: { cs: DoctorCase }) {
  const me = useAuth(s => s.doctor)
  const show = useDoctorUi(s => s.show)
  const msgs = useData(s => s.messages[cs.id])
  const err = useData(s => s.messagesError[cs.id])
  const outbox = useData(s => s.outbox[cs.id] ?? NO_PENDING)
  const loadMessages = useData(s => s.loadMessages)
  const retry = useData(s => s.retry)
  const peerRead = useData(s => s.peerRead[cs.id] ?? 0)
  useEffect(() => { loadMessages(cs.id) }, [cs.id, loadMessages])
  const last = msgs?.length ? msgs[msgs.length - 1].seq : 0
  /* mark read only while the doctor can see the chat; a hidden tab catches up when it is shown again */
  useEffect(() => {
    const mark = () => { if (last > cs.my_read_seq && document.visibilityState === 'visible') api.consultations.markRead(cs.id, last).catch(() => undefined) }
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [cs.id, last, cs.my_read_seq])
  if (err && !msgs) return <ErrorBlock text={err} onRetry={() => loadMessages(cs.id)} />
  if (!msgs) return <div className="padx"><Skeleton rows={3} /></div>
  const who = (m: Message) => {
    if (m.sender_type === 'patient' || m.sender_id === me?.id) return null
    const d = cs.doctors.find(x => x.id === m.sender_id)
    return `${m.sender_name} · ${d?.is_chief ? 'bosh shifokor' : d?.specialty ?? 'shifokor'}`
  }
  const record = <RecordCard recordId={cs.record_id} onOpen={rid => show({ k: 'record', recordId: rid })} />
  const items: ReactNode[] = []
  let day = ''
  msgs.forEach(m => {
    const dl = dayLabel(m.created_at)
    if (dl !== day) { day = dl; items.push(<span key={'d' + m.seq} className="dayc">{dl}</span>) }
    const mine = m.sender_type === 'doctor' && m.sender_id === me?.id
    items.push(<Bubble key={m.seq} m={m} out={mine} read={m.seq <= Math.max(cs.patient_read_seq, peerRead)} who={who(m)} record={record} />)
  })
  outbox.forEach(p => items.push(<Bubble key={p.client_msg_id} pending={p} out onRetry={() => retry(cs.id, p.client_msg_id)} />))
  return (
    <div className="thread" aria-live="polite">
      <div className="note info" style={{ alignSelf: 'stretch' }}><Icon name="doc" size="s" /><span className="gr"><b>Shikoyat:</b> {cs.complaint}</span></div>
      {cs.refer_note && cs.doctor?.id === me?.id && <div className="note" style={{ alignSelf: 'stretch' }}><Icon name="refer" size="s" /><span className="gr"><b>Bosh shifokor izohi:</b> {cs.refer_note}</span></div>}
      {items}
    </div>
  )
}
/** Composer while the chat is open; read-only line after signing. */
export function ChatFoot({ cs }: { cs: DoctorCase }) {
  const me = useAuth(s => s.doctor)
  if (cs.status === 'completed') return <div className="rofoot"><Icon name="check" size="s" /><span>Konsultatsiya yakunlandi, suhbat faqat oʻqish uchun.</span></div>
  if (cs.status !== 'in_progress' || !me || !cs.doctors.some(d => d.id === me.id)) return null
  return <Composer cid={cs.id} />
}

/* ---------- RECFORM: the draft (autosaved) or the signed record ---------- */
export function RecordForm({ cs }: { cs: DoctorCase }) {
  if (cs.record_id) return <SignedRecord recordId={cs.record_id} />
  if (cs.status !== 'in_progress') return <Note icon="info">Xulosa bemorni qabul qilgandan keyin yoziladi.</Note>
  return <DraftForm cs={cs} />
}
function DraftForm({ cs }: { cs: DoctorCase }) {
  const entry = useDoctor(s => s.drafts[cs.id])
  const loadDraft = useDoctor(s => s.loadDraft)
  const edit = useDoctor(s => s.editDraft)
  useEffect(() => { loadDraft(cs.id) }, [cs.id, loadDraft])
  if (!entry) return <Skeleton rows={3} />
  const d = entry.data
  const set = (patch: Partial<typeof d>) => edit(cs.id, patch)
  return (
    <div className="st g12 recf">
      <TextArea label="Shikoyatlar" rows={2} value={d.complaints} onChange={v => set({ complaints: v })} />
      <TextArea label="Anamnez" rows={2} value={d.anamnesis} onChange={v => set({ anamnesis: v })} placeholder="Kasallik tarixi, oʻlchovlar" />
      <div className="fld">
        <span className="fl">Tashxis</span>
        <div className="rw g8">
          <span className="fi" style={{ width: 96, flex: '0 0 96px' }}><input value={d.diagnosis_code} onChange={e => set({ diagnosis_code: e.target.value.toUpperCase().slice(0, 8) })} placeholder="Kod" aria-label="Tashxis kodi" autoComplete="off" /></span>
          <span className="fi gr"><input value={d.diagnosis_text} onChange={e => set({ diagnosis_text: e.target.value })} placeholder="Tashxis matni" aria-label="Tashxis matni" autoComplete="off" /></span>
        </div>
        <span className="fh">Kod hozircha qoʻlda yoziladi; ICD-10 lugʻati keyingi bosqichda.</span>
      </div>
      <TextArea label="Tavsiya" rows={3} value={d.treatment} onChange={v => set({ treatment: v })} placeholder="Davolash va tavsiyalar" hint="Har bir tavsiya alohida qatorda: bemor ularni roʻyxat qilib koʻradi." />
      <DraftStatus id={cs.id} e={entry} />
    </div>
  )
}
function DraftStatus({ id, e }: { id: string; e: DraftEntry }) {
  const flush = useDoctor(s => s.flushDraft)
  if (e.state === 'error') return <div className="rw g6 xs badc wr" role="alert"><Icon name="alert" size="xs" /> Qoralama saqlanmadi{e.error ? <span>: {e.error}</span> : null} · <button type="button" className="lnk xs" onClick={() => flush(id)}>Qayta urinish</button></div>
  if (e.state !== 'idle') return <div className="rw g6 xs mu2" aria-live="polite"><Icon name="clock" size="xs" /> Saqlanmoqda…</div>
  return (
    <div className="rw g6 xs mu2 wr" aria-live="polite">
      <Icon name={e.saved_at ? 'check' : 'lock'} size="xs" />
      {e.saved_at ? <span>Qoralama saqlandi · <span className="tn">{time(e.saved_at)}</span> · bemor qoralamani koʻrmaydi</span> : <span>Bemor qoralamani koʻrmaydi</span>}
    </div>
  )
}
export function SignedRecord({ recordId }: { recordId: string }) {
  const show = useDoctorUi(s => s.show)
  const rev = useDoctorUi(s => s.rev)
  const [r, setR] = useState<MedicalRecord | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(() => { setErr(null); api.records.get(recordId).then(setR, e => setErr(errorText(e))) }, [recordId])
  useEffect(() => { load() }, [load, rev])
  if (err && !r) return <ErrorBlock text={err} onRetry={load} />
  if (!r) return <Skeleton rows={3} />
  const v = r.versions[r.versions.length - 1]
  return (
    <div className="st g12">
      <Note tone="ok" icon="check">Imzolangan · {dateTime(r.signed_at)} · v{r.current_version}{r.current_version > 1 ? ' · tuzatilgan' : ''}</Note>
      <div className="st g8">
        <span className="lbl">Tashxis</span>
        <b><span className="num">{v.diagnosis_code}</span> {v.diagnosis_text}</b>
        <span className="lbl">Tavsiya</span>
        <ul className="st g4 sm">{recordLines(v.treatment).map((t, i) => <li key={i} className="rw top g8"><span className="tchk"><Icon name="check" size="xs" /></span><span className="gr">{t}</span></li>)}</ul>
        {v.follow_up_at && <><span className="lbl">Qayta koʻrik</span><span className="sm tn">{dateTime(v.follow_up_at)} · klinikada</span></>}
        <span className="xs mu2">{v.author.full_name}, {specLabel(v.author.specialty)} · № {r.reg_number}</span>
      </div>
      <span><Button kind="sec" size="sm" onClick={() => show({ k: 'correct', recordId })}><Icon name="pen" size="s" /> Tuzatish kiritish</Button></span>
    </div>
  )
}

/* ---------- HIST: the patient's signed conclusions ---------- */
export function History({ cs }: { cs: DoctorCase }) {
  const list = useDoctor(s => s.history[cs.patient.id])
  const err = useDoctor(s => s.historyError[cs.patient.id])
  const load = useDoctor(s => s.loadHistory)
  const show = useDoctorUi(s => s.show)
  useEffect(() => { load(cs.patient.id) }, [cs.patient.id, load])
  if (err && !list) return <ErrorBlock text={err} onRetry={() => load(cs.patient.id)} />
  if (!list) return <Skeleton rows={2} />
  if (!list.length) return <Empty icon="doc" title="Avvalgi xulosa yoʻq" text="Bemorning imzolangan xulosalari shu yerda chiqadi." />
  return (
    <div className="st g10">
      {list.map(r => {
        const v = r.versions[r.versions.length - 1]
        return (
          <button key={r.id} type="button" className="card st g6" style={{ textAlign: 'left', width: '100%', alignItems: 'stretch' }} onClick={() => show({ k: 'record', recordId: r.id })}>
            <span className="rw bt"><b className="num">{v.diagnosis_code}</b><span className="xs mu2 tn">{date(r.signed_at)} · v{r.current_version}</span></span>
            <span>{v.diagnosis_text}</span>
            <span className="sm mu">{v.author.full_name}, {specLabel(v.author.specialty)}</span>
          </button>
        )
      })}
      <p className="xs mu2">Oʻqish audit jurnaliga yoziladi.</p>
    </div>
  )
}

/** "Imzolash" — only the responsible doctor signs; others see who will. */
export function SignButton({ cs, block }: { cs: DoctorCase; block?: boolean }) {
  const me = useAuth(s => s.doctor)
  const sign = useSignStart()
  const [busy, setBusy] = useState(false)
  if (cs.doctor && me && cs.doctor.id !== me.id) return <span className="xs mu2" style={{ alignSelf: 'center', flex: 1, textAlign: 'center' }}>Xulosani {shortName(cs.doctor.full_name)} imzolaydi</span>
  return <Button block={block} loading={busy} onClick={async () => { setBusy(true); try { await sign(cs.id) } finally { setBusy(false) } }}><Icon name="pen" size="s" /> Imzolash</Button>
}
