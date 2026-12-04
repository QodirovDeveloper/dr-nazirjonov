/* The doctor's workplace, prototype B: WORK_B (laptop: grouped table + side panel), DPH_LIST (phone cards) and DPH_WORK (phone case screen). */
import { Fragment, useEffect, useRef, type KeyboardEvent } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { useLocation, useNavigate, useParams } from 'react-router'
import type { DoctorCase } from '../../api/types'
import { Shell } from '../../layout/Shell'
import {
  inQueue, isHot, lastLine, lastStamp, referredAway, sexText, shortName, UNSEEN_HOT, useNow, visitBasis, visitState, VISIT_TEXT, waitClock, waitMin, WAIT_HOT, type LineKind,
} from '../../lib/doctor'
import { useDevice } from '../../lib/device'
import { initials, isToday, minutes, phone as fmtPhone, time } from '../../lib/format'
import { ROW_SPRING } from '../../lib/motion'
import { useStickToBottom } from '../../lib/stickBottom'
import { cap } from '../../lib/status'
import { useAuth, useData } from '../../stores/app'
import { findCase, useDoctor, useDoctorUi, type WorkTab } from '../../stores/doctor'
import { Icon } from '../../ui/Icon'
import { Avatar, Button, Empty, ErrorBlock, IconButton, Segmented, Skeleton } from '../../ui/kit'
import { AcceptButton, ChatFoot, copyText, DoctorThread, History, MiniLine, QueuePanel, RecordForm, SignButton, useVisitActions } from './parts'
import { ReviewsBanner } from './payments'

type View = 'queue' | 'active' | 'case'
interface Item { c: DoctorCase; k: 'q' | 'a' | 'r' }

export function Workplace({ view }: { view: View }) {
  const dc = useDevice()
  const { id } = useParams()
  if (dc === 'lp') return <WorkTable selId={view === 'case' ? id ?? null : null} />
  if (view === 'case' && id) return <WorkScreen id={id} />
  return <CaseList kind={view === 'active' ? 'active' : dc === 'tb' ? 'all' : 'queue'} />
}

function useQueue() {
  const queue = useDoctor(s => s.queue)
  const error = useDoctor(s => s.error)
  const load = useDoctor(s => s.load)
  useEffect(() => { load() }, [load])
  return { queue, error, load }
}
/** Keep the open case fresh while it is on screen. */
function useOpenCase(id: string | null) {
  const open = useDoctor(s => s.open)
  useEffect(() => { open(id); return () => open(null) }, [id, open])
}
/** A new case starts on "Suhbat" (a clinic visit on "Xulosa"). */
function useTabReset(id: string | null) {
  const prev = useRef(id)
  useEffect(() => { if (prev.current !== id) { prev.current = id; useDoctorUi.getState().setTab('chat') } }, [id])
}
const onKey = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() } }
const segItems = (cs: DoctorCase): [WorkTab, string][] => (cs.kind === 'clinic' ? [['rec', 'Xulosa'], ['hist', 'Tarix']] : [['chat', 'Suhbat'], ['rec', 'Xulosa'], ['hist', 'Tarix']])
const effTab = (cs: DoctorCase, tab: WorkTab): WorkTab => (cs.kind === 'clinic' && tab === 'chat' ? 'rec' : tab)

/* ================= laptop: WORK_B ================= */
function WorkTable({ selId }: { selId: string | null }) {
  const nav = useNavigate()
  const me = useAuth(s => s.doctor)
  const { queue, error, load } = useQueue()
  const now = useNow(1000)
  const id = selId ?? (queue ? (queue.active[0]?.id ?? queue.queue[0]?.id ?? null) : null)
  useOpenCase(id)
  useTabReset(id)
  const cs = useDoctor(s => findCase(s, id))
  if (!me) return null
  const chief = me.is_chief
  const select = (cid: string) => nav(`/doctor/c/${cid}`)
  const qs = queue?.queue ?? [], as = queue?.active ?? []
  const hotQ = (c: DoctorCase) => waitMin(c, now) >= WAIT_HOT
  const hotA = (c: DoctorCase) => (c.patient_unseen_min ?? 0) >= UNSEEN_HOT
  const att: Item[] = [...(chief ? qs.filter(hotQ).map(c => ({ c, k: 'q' as const })) : []), ...as.filter(hotA).map(c => ({ c, k: 'a' as const }))]
  const rq: Item[] = chief ? qs.filter(c => !hotQ(c)).map(c => ({ c, k: 'q' })) : qs.map(c => ({ c, k: 'r' }))
  const ra: Item[] = as.filter(c => !hotA(c)).map(c => ({ c, k: 'a' }))
  const vis = (queue?.visits ?? []).filter(v => v.scheduled_at && isToday(v.scheduled_at))
  const grp = (t: string, arr: Item[], s?: boolean) => arr.length > 0 && (
    <Fragment key={t}>
      <div className={`bgh${s ? ' s' : ''}`}>{t} · {arr.length}</div>
      <AnimatePresence initial={false}>{arr.map(x => <BRow key={x.c.id} x={x} sel={x.c.id === id} now={now} meId={me.id} onSelect={select} />)}</AnimatePresence>
    </Fragment>
  )
  let table
  if (error && !queue) table = <ErrorBlock text={error} onRetry={load} />
  else if (!queue) table = <div className="padx"><Skeleton rows={5} /></div>
  else if (!att.length && !rq.length && !ra.length && !vis.length) table = <Empty icon="queue" title="Navbat boʻsh" text={chief ? 'Yangi bemor toʻlov qilganda shu yerda chiqadi.' : 'Bosh shifokor yoʻnaltirganda bemor shu yerda chiqadi.'} />
  else table = (
    <>
      <div className="btr hd"><span>Bemor va shikoyat</span><span>Yoʻl</span><span>Holat</span><span /></div>
      {grp('Diqqat talab qiladi', att, true)}
      {grp(chief ? 'Navbatda' : 'Yoʻnaltirilgan', rq)}
      {grp('Suhbatda', ra)}
      {vis.length > 0 && <><div className="bgh">Bugun klinikada · {vis.length}</div>{vis.map(v => <VisitRow key={v.id} v={v} />)}</>}
    </>
  )
  const legend = <span className="rw g10 xs mu2"><span className="ml"><i /></span>bajarildi <span className="ml"><i className="q" /></span>hozir <span className="ml"><i className="n" /></span>diqqat</span>
  return (
    <Shell fix>
      <div className="wkB">
        <div className="bmain">
          <div className="rw bt g16 wr" style={{ marginBottom: 14 }}><h1 className="h1">{chief ? 'Konsultatsiyalar' : 'Yoʻnaltirilgan bemorlar'}</h1>{legend}</div>
          {chief && <div style={{ marginBottom: 12 }}><ReviewsBanner /></div>}
          <m.div className="btable" layoutScroll>{table}</m.div>
        </div>
        <Panel cs={cs} />
      </div>
    </Shell>
  )
}

function BRow({ x, sel, now, meId, onSelect }: { x: Item; sel: boolean; now: number; meId: string; onSelect: (id: string) => void }) {
  const { c, k } = x
  const w = waitMin(c, now), unseen = c.patient_unseen_min ?? 0
  const away = referredAway(c, meId)
  const line: LineKind = k === 'q' ? (w >= WAIT_HOT ? 'qh' : 'q') : k === 'r' ? 's' : away ? 'r' : unseen >= UNSEEN_HOT ? 'ah' : 'a'
  const st = k === 'q' ? <span className={`bst${w >= WAIT_HOT ? ' s' : ''}`}><Icon name="clock" size="xs" />Navbatda <span className="num">{waitClock(c, now)}</span></span>
    : unseen >= UNSEEN_HOT ? <span className="bst s"><Icon name="phone" size="xs" />Bemor oʻqimadi · {minutes(unseen)}</span>
    : away && c.doctor ? <span className="bst">{cap(c.doctor.specialty)}da · {shortName(c.doctor.full_name)}</span>
    : k === 'r' ? <span className="bst">{c.new_referral ? 'Yangi yoʻnaltirildi' : 'Yoʻnaltirildi'} · {lastStamp(c)}</span>
    : <span className="bst">{c.unread ? `${c.unread} ta yangi xabar` : 'Javob kutilmoqda'}</span>
  return (
    <m.div {...rowMotion(`row-${c.id}`)} className={`btr${sel ? ' sel' : ''}`} role="button" tabIndex={0} aria-label={`${c.patient.full_name}, ${c.patient.age} yosh`} aria-current={sel || undefined} onClick={() => onSelect(c.id)} onKeyDown={onKey(() => onSelect(c.id))}>
      <span className="gr"><b>{c.patient.full_name}<small> {c.patient.age} · {sexText(c.patient.gender)}</small></b><span className="s1">{c.complaint}</span></span>
      <MiniLine kind={line} />
      {st}
      <span className="bac">
        {k === 'q' ? <AcceptButton id={c.id} size="xs" /> : <Button kind="sec" size="xs" onClick={e => { e.stopPropagation(); onSelect(c.id) }}>{sel ? 'Ochiq' : 'Ochish'}</Button>}
      </span>
    </m.div>
  )
}

/**
 * A case row or card moves to its new place when others come or go, and flies from
 * "Navbatda" to "Suhbatda" when accepted (same layoutId in both groups). New ones fade in.
 */
const rowMotion = (layoutId: string) => ({
  layoutId, layout: 'position' as const, transition: ROW_SPRING,
  initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 },
})

function VisitRow({ v }: { v: DoctorCase }) {
  const show = useDoctorUi(s => s.show)
  const { start, work } = useVisitActions()
  const st = visitState(v)
  return (
    <div className="btr">
      <span className="gr"><b>{v.patient.full_name}<small> {v.patient.age}</small></b><span className="s1">Qayta koʻrik · {visitBasis(v)}</span></span>
      <MiniLine kind="v" />
      <span className="bst"><span className="num">{v.scheduled_at ? time(v.scheduled_at) : ''}</span> · {VISIT_TEXT[st]}</span>
      <span className="bac">
        {st === 'wait' && <><Button kind="sec" size="xs" onClick={() => start(v.id)}>Keldi</Button><Button kind="gh" size="xs" onClick={() => show({ k: 'noshow', id: v.id })}>Kelmadi</Button></>}
        {st === 'in' && <Button kind="sec" size="xs" onClick={() => work(v.id)}>Ochish</Button>}
      </span>
    </div>
  )
}

/** .bpanel: QPANEL for the queue, otherwise Suhbat / Xulosa / Tarix with "Yoʻnaltirish" and "Imzolash". */
function Panel({ cs }: { cs: DoctorCase | null }) {
  const tab = useDoctorUi(s => s.tab)
  const setTab = useDoctorUi(s => s.setTab)
  const scroller = useRef<HTMLDivElement>(null)
  const count = useData(s => (cs ? (s.messages[cs.id]?.length ?? 0) + (s.outbox[cs.id]?.length ?? 0) : 0))
  const t = cs ? effTab(cs, tab) : tab
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight }, [count, cs?.id, t])
  useStickToBottom(scroller, t === 'chat', `${cs?.id}:${count}`)
  if (!cs) return <aside className="bpanel"><Empty icon="queue" title="Bemor tanlanmagan" text="Roʻyxatdan bemorni tanlang: suhbat, xulosa va tarix shu yerda ochiladi." /></aside>
  const q = inQueue(cs)
  const body = q ? <div className="gr" style={{ overflow: 'auto' }}><QueuePanel cs={cs} /></div>
    : t === 'chat' ? <><div className="gr" style={{ overflow: 'auto' }} ref={scroller}><DoctorThread cs={cs} /></div><ChatFoot cs={cs} /></>
    : <div className="gr" style={{ overflow: 'auto', padding: '14px 16px' }}>{t === 'rec' ? <RecordForm cs={cs} /> : <History cs={cs} />}</div>
  return (
    <aside className="bpanel" aria-label="Bemor">
      <div className="rw g12" style={{ padding: '16px 16px 10px' }}>
        <Avatar ini={initials(cs.patient.full_name)} />
        <div className="gr"><b className="h3">{cs.patient.full_name}</b><div className="sm mu">{cs.patient.age} yosh · {sexText(cs.patient.gender)} · <span className="num">{cs.reg_number}</span></div></div>
      </div>
      {!q && <div style={{ padding: '0 16px 8px' }}><Segmented label="Boʻlim" items={segItems(cs)} value={t} onChange={setTab} /></div>}
      {body}
      {!q && <PanelFoot cs={cs} />}
    </aside>
  )
}
function PanelFoot({ cs }: { cs: DoctorCase }) {
  const me = useAuth(s => s.doctor)
  const show = useDoctorUi(s => s.show)
  if (cs.status !== 'in_progress' || !me) return null
  return (
    <div className="bpf">
      {me.is_chief && cs.kind === 'online' && <Button kind="sec" onClick={() => show({ k: 'refer', id: cs.id })}><Icon name="refer" size="s" /> Yoʻnaltirish</Button>}
      <SignButton cs={cs} />
    </div>
  )
}

/* ================= phone and tablet: DPH_LIST (branch B) ================= */
function CaseList({ kind }: { kind: 'queue' | 'active' | 'all' }) {
  const dc = useDevice()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const me = useAuth(s => s.doctor)
  const { queue, error, load } = useQueue()
  const now = useNow(30_000)
  if (!me) return null
  const chief = me.is_chief
  const qTitle = chief ? 'Navbat' : 'Yoʻnaltirilgan'
  const title = kind === 'all' ? (chief ? 'Konsultatsiyalar' : 'Yoʻnaltirilgan bemorlar') : kind === 'queue' ? qTitle : 'Suhbatlar'
  const open = (id: string) => { useDoctorUi.getState().setTab('chat'); nav(`/doctor/c/${id}`, { state: { from: pathname } }) }
  const qs: Item[] = (queue?.queue ?? []).map(c => ({ c, k: chief ? 'q' : 'r' }))
  const as: Item[] = (queue?.active ?? []).map(c => ({ c, k: 'a' }))
  const hot = (x: Item) => isHot(x.c, now)
  const arr = kind === 'all' ? [...qs, ...as] : kind === 'queue' ? qs : as
  const groups: [string, Item[], boolean][] = kind === 'all'
    ? [['Diqqat talab qiladi', arr.filter(hot), true], [chief ? 'Navbatda' : 'Yoʻnaltirilgan', qs.filter(x => !hot(x)), false], ['Suhbatda', as.filter(x => !hot(x)), false]]
    : [['Diqqat talab qiladi', arr.filter(hot), true], [title, arr.filter(x => !hot(x)), false]]
  let rows
  if (error && !queue) rows = <ErrorBlock text={error} onRetry={load} />
  else if (!queue) rows = <Skeleton rows={4} />
  else if (!arr.length) rows = kind === 'active'
    ? <Empty icon="chat" title="Faol suhbat yoʻq" text="Qabul qilingan bemorlar shu yerda chiqadi." />
    : <Empty icon="queue" title={chief ? 'Navbat boʻsh' : 'Yoʻnaltirilgan bemor yoʻq'} text={chief ? 'Yangi bemor toʻlov qilganda shu yerda chiqadi.' : 'Bosh shifokor yoʻnaltirganda bemor shu yerda chiqadi.'} />
  else rows = groups.map(([t, xs, s]) => xs.length > 0 && (
    <Fragment key={t}>
      <div className={`bgh${s ? ' s' : ''}`}>{t} · {xs.length}</div>
      <AnimatePresence initial={false}>{xs.map(x => <Card key={x.c.id} x={x} now={now} onOpen={open} />)}</AnimatePresence>
    </Fragment>
  ))
  return (
    <Shell title={title}>
      <div className="st g12" style={dc === 'tb' ? { padding: '28px 20px 24px', maxWidth: 680, margin: '0 auto' } : { padding: '6px 20px 24px' }}>
        <div className="rw bt"><h1 className="h1">{title}</h1><span className="tn mu">{arr.length} ta</span></div>
        {chief && kind !== 'active' && <ReviewsBanner />}
        <div className="st g10">{rows}</div>
      </div>
    </Shell>
  )
}
function Card({ x, now, onOpen }: { x: Item; now: number; onOpen: (id: string) => void }) {
  const { c, k } = x
  const w = waitMin(c, now), unseen = c.patient_unseen_min ?? 0
  const hot = isHot(c, now)
  const line: LineKind = k === 'q' ? (w >= WAIT_HOT ? 'qh' : 'q') : k === 'r' ? 's' : unseen >= UNSEEN_HOT ? 'ah' : 'a'
  return (
    <m.div {...rowMotion(`card-${c.id}`)} className={`bcard${hot ? ' s' : ''}`} role="button" tabIndex={0} aria-label={`${c.patient.full_name}, ${c.patient.age} yosh`} onClick={() => onOpen(c.id)} onKeyDown={onKey(() => onOpen(c.id))}>
      <div className="rw g10">
        <Avatar ini={initials(c.patient.full_name)} size="sm" />
        <span className="gr"><b>{c.patient.full_name}</b><span className="xs mu2" style={{ display: 'block' }}>{c.patient.age} · {sexText(c.patient.gender)}</span></span>
        <MiniLine kind={line} />
      </div>
      <p className="sm mu ell">{k === 'a' ? lastLine(c) : c.complaint}</p>
      <div className="rw bt">
        {k === 'q' ? <><span className={`bst${w >= WAIT_HOT ? ' s' : ''}`}><Icon name="clock" size="xs" />{minutes(w)} navbatda</span><AcceptButton id={c.id} size="xs" /></>
          /* two pieces that wrap whole: the icon stays with its words, the number goes to the next line when it does not fit.
             The real server gives doctors no patient phone (PatientBrief), so there the number is left out, not shown as «+998». */
          : unseen >= UNSEEN_HOT ? <span className="bst s"><span className="rw g6"><Icon name="phone" size="xs" />{minutes(unseen)} oʻqimadi{c.patient.phone && ' ·'}</span>{c.patient.phone && <span className="tn">{fmtPhone(c.patient.phone)}</span>}</span>
          : <span className="bst">{c.unread ? `${c.unread} ta yangi` : lastStamp(c)}</span>}
      </div>
    </m.div>
  )
}

/* ================= phone and tablet: DPH_WORK ================= */
function WorkScreen({ id }: { id: string }) {
  const dc = useDevice()
  const nav = useNavigate()
  const loc = useLocation()
  useOpenCase(id)
  useTabReset(id)
  const cs = useDoctor(s => findCase(s, id))
  const err = useDoctor(s => s.caseError[id])
  const tab = useDoctorUi(s => s.tab)
  const setTab = useDoctorUi(s => s.setTab)
  const show = useDoctorUi(s => s.show)
  const count = useData(s => (s.messages[id]?.length ?? 0) + (s.outbox[id]?.length ?? 0))
  const scroller = useRef<HTMLDivElement>(null)
  const t = cs ? effTab(cs, tab) : tab
  useEffect(() => { const el = scroller.current; if (el && t === 'chat') el.scrollTop = el.scrollHeight }, [count, t, cs?.id])
  useStickToBottom(scroller, t === 'chat', `${cs?.id}:${count}`)
  const from = (loc.state as { from?: string } | null)?.from
  const back = from ?? (cs && (inQueue(cs) || cs.new_referral) ? '/doctor' : '/doctor/active')
  if (!cs) {
    const missing = err ? <Empty icon="lock" title="Ochib boʻlmadi" text={err} action={<Button onClick={() => nav('/doctor')}>Navbatga qaytish</Button>} /> : <div className="padx"><Skeleton /></div>
    return dc === 'ph' ? <Shell noTab back={back} title="Bemor">{missing}</Shell> : <Shell>{missing}</Shell>
  }
  const q = inQueue(cs)
  const unseen = cs.patient_unseen_min ?? 0
  const seg = !q && <div style={{ padding: '8px 12px 0' }}><Segmented label="Boʻlim" items={segItems(cs)} value={t} onChange={setTab} /></div>
  const flag = !q && unseen >= UNSEEN_HOT && (
    <div className="note warn" style={{ margin: '10px 12px 0' }}>
      <Icon name="phone" size="s" />
      <span className="gr">Bemor oʻqimaganiga {minutes(unseen)} boʻldi{cs.patient.phone && <> · <b className="tn">{fmtPhone(cs.patient.phone)}</b></>}</span>
      {cs.patient.phone && <Button kind="sec" size="xs" aria-label="Raqamni nusxalash" onClick={() => copyText(cs.patient.phone)}><Icon name="copy" size="xs" /></Button>}
    </div>
  )
  let body, foot = null
  if (q) body = <QueuePanel cs={cs} />
  else if (t === 'chat') { body = <DoctorThread cs={cs} />; foot = <ChatFoot cs={cs} /> }
  else if (t === 'rec') { body = <div className="pad"><RecordForm cs={cs} /></div>; foot = cs.status === 'in_progress' ? <div className="ftr"><SignButton cs={cs} block /></div> : null }
  else body = <div className="pad"><History cs={cs} /></div>
  const more = q ? '' : <IconButton icon="more" label="Amallar" onClick={() => show({ k: 'actions', id: cs.id })} />
  const sub = `${cs.patient.age} yosh · ${sexText(cs.patient.gender)}`
  if (dc === 'ph') {
    return (
      <Shell noTab back={back} end={t === 'chat' && !q} endKey={count} right={more} foot={foot}
        title={<span className="rw g10"><Avatar ini={initials(cs.patient.full_name)} size="sm" /><span>{cs.patient.full_name}<small>{sub}</small></span></span>}>
        {seg}{flag}{body}
      </Shell>
    )
  }
  return (
    <Shell fix>
      <div className="wkh rw g12">
        <IconButton icon="back" label="Orqaga" onClick={() => nav(back)} />
        <Avatar ini={initials(cs.patient.full_name)} />
        <div className="gr"><b className="h3">{cs.patient.full_name}</b><div className="sm mu">{sub}{cs.reg_number ? <> · № <span className="tn">{cs.reg_number}</span></> : null}</div></div>
        {more}
      </div>
      {seg}{flag}
      <div className="gr" style={{ overflow: 'auto' }} ref={scroller}>{body}</div>
      {foot}
    </Shell>
  )
}
