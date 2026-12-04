/* The doctor's side: queue, open cases, record drafts (autosaved), patient history and dialogs. */
import { create } from 'zustand'
import { api, errorCode, errorText, onServerEvent } from '../api'
import type { Doctor, DoctorCase, DoctorQueue, MedicalRecord, PaymentReview, RecordDraft, RegistryEntry } from '../api/types'
import { onSignOut, useAuth } from './app'

export type DraftData = Omit<RecordDraft, 'saved_at'>
/** `error`: the server's reason for the last failed save, shown next to "Qoralama saqlanmadi". */
export interface DraftEntry { data: DraftData; saved_at: string | null; state: 'idle' | 'dirty' | 'saving' | 'error'; error?: string | null }

interface DoctorState {
  queue: DoctorQueue | null
  error: string | null
  /** Cases opened by id, including those outside the queue (signed ones, clinic visits). */
  cases: Record<string, DoctorCase>
  caseError: Record<string, string | null>
  openId: string | null
  drafts: Record<string, DraftEntry>
  history: Record<string, MedicalRecord[]>
  historyError: Record<string, string | null>
  staff: Doctor[] | null
  /** The chief, manual payment mode: consultation receipts waiting for a decision (null until read). */
  reviews: PaymentReview[] | null
  /** The server is not in manual mode (or this doctor may not check receipts): no "Cheklar" section. */
  reviewsOff: boolean
  reviewsError: string | null
  load: () => Promise<void>
  loadReviews: () => Promise<void>
  open: (id: string | null) => void
  loadCase: (id: string) => Promise<void>
  loadDraft: (id: string) => Promise<void>
  editDraft: (id: string, patch: Partial<DraftData>) => void
  /** Save now (before signing); true when the server has the latest text. */
  flushDraft: (id: string) => Promise<boolean>
  dropDraft: (id: string) => void
  loadHistory: (patientId: string) => Promise<void>
  loadStaff: () => Promise<void>
  clear: () => void
}

const EMPTY = { queue: null, error: null, cases: {}, caseError: {}, openId: null, drafts: {}, history: {}, historyError: {}, staff: null, reviews: null, reviewsOff: false, reviewsError: null }
const isChief = () => !!useAuth.getState().doctor?.is_chief
const timers: Record<string, ReturnType<typeof setTimeout>> = {}
const inflight: Record<string, Promise<boolean> | undefined> = {}
const AUTOSAVE_MS = 900

export const useDoctor = create<DoctorState>((set, get) => ({
  ...EMPTY,
  load: async () => {
    if (isChief() && !get().reviewsOff) void get().loadReviews()
    try {
      const q = await api.doctor.queue()
      set(s => {
        const cases = { ...s.cases }
        for (const c of [...q.queue, ...q.active, ...q.visits]) if (cases[c.id]) cases[c.id] = c
        return { queue: q, error: null, cases }
      })
    } catch (e) { set({ error: errorText(e) }) }
  },
  /* GET /doctor/payment-reviews/: 409 manual_payment_disabled (online mode) or 403 hide the section; other failures keep the last list */
  loadReviews: async () => {
    try { set({ reviews: await api.doctor.paymentReviews(), reviewsOff: false, reviewsError: null }) }
    catch (e) {
      const code = errorCode(e)
      if (code === 'manual_payment_disabled' || code === 'forbidden') set({ reviews: null, reviewsOff: true, reviewsError: null })
      else set({ reviewsError: errorText(e) })
    }
  },
  open: (id) => { if (get().openId !== id) set({ openId: id }); if (id) void get().loadCase(id) },
  loadCase: async (id) => {
    try {
      const c = await api.doctor.get(id)
      set(s => ({ cases: { ...s.cases, [id]: c }, caseError: { ...s.caseError, [id]: null } }))
    } catch (e) { set(s => ({ caseError: { ...s.caseError, [id]: errorText(e) } })) }
  },
  loadDraft: async (id) => {
    if (get().drafts[id]) return
    try {
      const { saved_at, ...data } = await api.doctor.draft(id)
      if (!get().drafts[id]) set(s => ({ drafts: { ...s.drafts, [id]: { data, saved_at, state: 'idle' } } }))
    } catch { /* the panel shows the case error */ }
  },
  editDraft: (id, patch) => {
    const cur = get().drafts[id]
    if (!cur) return
    set(s => ({ drafts: { ...s.drafts, [id]: { ...cur, data: { ...cur.data, ...patch }, state: 'dirty' } } }))
    clearTimeout(timers[id])
    timers[id] = setTimeout(() => { void get().flushDraft(id) }, AUTOSAVE_MS)
  },
  flushDraft: async (id) => {
    clearTimeout(timers[id])
    if (inflight[id]) await inflight[id]
    const cur = get().drafts[id]
    if (!cur) return false
    if (cur.state === 'idle') return true
    const data = cur.data
    set(s => ({ drafts: { ...s.drafts, [id]: { ...s.drafts[id], state: 'saving' } } }))
    const run = (async () => {
      try {
        const r = await api.doctor.saveDraft(id, data)
        const now = get().drafts[id]
        if (!now) return true
        const newer = now.data !== data
        set(s => ({ drafts: { ...s.drafts, [id]: { ...now, saved_at: r.saved_at, state: newer ? 'dirty' : 'idle', error: null } } }))
        if (newer) timers[id] = setTimeout(() => { void get().flushDraft(id) }, AUTOSAVE_MS)
        return !newer
      } catch (e) {
        const now = get().drafts[id]
        if (now) set(s => ({ drafts: { ...s.drafts, [id]: { ...now, state: 'error', error: errorText(e) } } }))
        return false
      } finally { inflight[id] = undefined }
    })()
    inflight[id] = run
    return run
  },
  dropDraft: (id) => {
    clearTimeout(timers[id])
    set(s => { const drafts = { ...s.drafts }; delete drafts[id]; return { drafts } })
  },
  loadHistory: async (pid) => {
    try {
      const h = await api.doctor.history(pid)
      set(s => ({ history: { ...s.history, [pid]: h }, historyError: { ...s.historyError, [pid]: null } }))
    } catch (e) { set(s => ({ historyError: { ...s.historyError, [pid]: errorText(e) } })) }
  },
  loadStaff: async () => {
    if (get().staff) return
    try { set({ staff: await api.doctors.list() }) } catch { /* dialogs show an empty list */ }
  },
  clear: () => { Object.values(timers).forEach(clearTimeout); set({ ...EMPTY }) },
}))

/** A case by id: from the queue lists or opened on its own. */
export function findCase(s: Pick<DoctorState, 'queue' | 'cases'>, id: string | null | undefined): DoctorCase | null {
  if (!id) return null
  if (s.cases[id]) return s.cases[id]
  const q = s.queue
  return q ? (q.queue.find(c => c.id === id) ?? q.active.find(c => c.id === id) ?? q.visits.find(c => c.id === id) ?? null) : null
}

/* Server events: re-read the queue and the open case (several events of one action are merged). */
let reloadTimer: ReturnType<typeof setTimeout> | undefined
function scheduleReload() {
  clearTimeout(reloadTimer)
  reloadTimer = setTimeout(() => {
    const st = useDoctor.getState()
    void st.load()
    if (st.openId) {
      void st.loadCase(st.openId)
      const c = st.cases[st.openId]
      if (c && st.history[c.patient.id]) void st.loadHistory(c.patient.id)
    }
  }, 60)
}
const isDoctor = () => { const a = useAuth.getState(); return a.status === 'in' && a.role === 'doctor' }
onServerEvent(e => {
  if (!isDoctor()) return
  /* "Yangi toʻlov cheki" comes as a notification: the chief's receipt list is read again */
  if (e.type === 'notification.new') { if (isChief() && !useDoctor.getState().reviewsOff) void useDoctor.getState().loadReviews(); return }
  if (e.type === 'payment.status') return
  scheduleReload()
})
/* Queue clocks and "patient has not read" minutes come from the server: refresh every 30 s while the tab is visible. */
setInterval(() => { if (isDoctor() && document.visibilityState === 'visible') scheduleReload() }, 30_000)
onSignOut(() => useDoctor.getState().clear())

/* ---------- dialogs and the work tab (Suhbat / Xulosa / Tarix) ---------- */
export type WorkTab = 'chat' | 'rec' | 'hist'
export type Dialog =
  | { k: 'refer'; id: string }
  | { k: 'sign'; id: string }
  | { k: 'record'; recordId: string }
  | { k: 'correct'; recordId: string }
  | { k: 'noshow'; id: string }
  | { k: 'visit'; id: string }
  | { k: 'actions'; id: string }
  | { k: 'export'; rows: RegistryEntry[]; period: string }
interface UiState {
  tab: WorkTab
  dlg: Dialog | null
  /** Bumped after a correction so open record views re-read the record. */
  rev: number
  setTab: (t: WorkTab) => void
  show: (d: Dialog) => void
  close: () => void
  bump: () => void
}
export const useDoctorUi = create<UiState>(set => ({
  tab: 'chat',
  dlg: null,
  rev: 0,
  setTab: tab => set({ tab }),
  show: dlg => set({ dlg }),
  close: () => set({ dlg: null }),
  bump: () => set(s => ({ rev: s.rev + 1 })),
}))
onSignOut(() => useDoctorUi.setState({ tab: 'chat', dlg: null }))
