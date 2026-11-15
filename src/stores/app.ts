import { create } from 'zustand'
import { api, errorText, onServerEvent, onSessionExpired } from '../api'
import type { AdminMe, AppNotification, Consultation, DoctorMe, FileMeta, Message, Patient, RegisterInput } from '../api/types'

/* ---------- session: a patient, a doctor or the clinic admin ---------- */
export type Role = 'patient' | 'doctor' | 'admin'
interface AuthState {
  status: 'unknown' | 'guest' | 'in'
  role: Role | null
  me: Patient | null
  doctor: DoctorMe | null
  admin: AdminMe | null
  boot: () => Promise<void>
  login: (phone: string, password: string, totp?: string) => Promise<'ok' | 'totp'>
  staffLogin: (phone: string, password: string, totp?: string) => Promise<'ok' | 'totp'>
  adminLogin: (phone: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  setMe: (p: Patient) => void
  setDoctor: (d: DoctorMe) => void
}
const GUEST = { status: 'guest', role: null, me: null, doctor: null, admin: null } as const
/** Stores of other roles register here to drop their data on sign-out. */
const signOutHooks: (() => void)[] = []
export function onSignOut(fn: () => void) { signOutHooks.push(fn) }

export const useAuth = create<AuthState>((set) => ({
  status: 'unknown',
  role: null,
  me: null,
  doctor: null,
  admin: null,
  boot: async () => {
    const type = api.auth.sessionType()
    try {
      if (type === 'patient') { set({ status: 'in', role: 'patient', me: await api.me.get(), doctor: null }); return }
      if (type === 'doctor') { set({ status: 'in', role: 'doctor', doctor: await api.doctor.me(), me: null }); return }
      if (type === 'admin') { set({ status: 'in', role: 'admin', admin: await api.admin.me(), me: null, doctor: null }); return }
    } catch { /* the session expired or the account was closed: sign in again */ }
    set(GUEST)
  },
  login: async (phone, password, totp) => {
    const r = await api.auth.login(phone, password, totp)
    if ('totp_required' in r) return 'totp'
    set({ status: 'in', role: 'patient', me: await api.me.get(), doctor: null })
    return 'ok'
  },
  staffLogin: async (phone, password, totp) => {
    const r = await api.auth.doctorLogin(phone, password, totp)
    if ('totp_required' in r) return 'totp'
    set({ status: 'in', role: 'doctor', doctor: await api.doctor.me(), me: null })
    return 'ok'
  },
  adminLogin: async (phone, password) => {
    await api.auth.adminLogin(phone, password)
    set({ status: 'in', role: 'admin', admin: await api.admin.me(), me: null, doctor: null })
  },
  register: async (input) => { await api.auth.register(input); set({ status: 'in', role: 'patient', me: await api.me.get(), doctor: null }) },
  logout: async () => {
    await api.auth.logout()
    useData.getState().clear()
    signOutHooks.forEach(fn => fn())
    set(GUEST)
  },
  setMe: (me) => set({ me }),
  setDoctor: (doctor) => set({ doctor }),
}))

onSessionExpired(() => { useData.getState().clear(); signOutHooks.forEach(fn => fn()); useAuth.setState(GUEST) })

/* ---------- toast ---------- */
/** ok: done (tick); bad: something failed (alert); info: a neutral note. */
export type ToastTone = 'ok' | 'bad' | 'info'
interface ToastState { text: string; tone: ToastTone; show: (t: string, tone?: ToastTone) => void }
let toastTimer: ReturnType<typeof setTimeout> | undefined
export const useToast = create<ToastState>((set) => ({
  text: '',
  tone: 'ok',
  show: (text, tone = 'ok') => { clearTimeout(toastTimer); set({ text, tone }); toastTimer = setTimeout(() => set({ text: '' }), tone === 'bad' ? 3200 : 2200) },
}))
export const toast = (t: string, tone?: ToastTone) => useToast.getState().show(t, tone)

/* ---------- data ---------- */
export interface Pending {
  client_msg_id: string
  kind: 'text' | 'voice' | 'file'
  body?: string
  file?: FileMeta
  local?: File
  state: 'sending' | 'failed'
  created_at: string
}
interface DataState {
  consultations: Consultation[] | null
  consultationsError: string | null
  notifications: AppNotification[] | null
  notificationsError: string | null
  unread: number
  messages: Record<string, Message[]>
  messagesError: Record<string, string | null>
  outbox: Record<string, Pending[]>
  loadConsultations: () => Promise<void>
  loadNotifications: () => Promise<void>
  loadUnread: () => Promise<void>
  loadMessages: (cid: string) => Promise<void>
  send: (cid: string, p: Omit<Pending, 'state' | 'created_at' | 'client_msg_id'>) => Promise<void>
  retry: (cid: string, client_msg_id: string) => Promise<void>
  clear: () => void
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2))

export const useData = create<DataState>((set, get) => ({
  consultations: null, consultationsError: null, notifications: null, notificationsError: null, unread: 0,
  messages: {}, messagesError: {}, outbox: {},
  loadConsultations: async () => {
    try { set({ consultations: await api.consultations.list(), consultationsError: null }) }
    catch (e) { set({ consultationsError: errorText(e) }) }
  },
  loadNotifications: async () => {
    try { set({ notifications: await api.notifications.list(), notificationsError: null }) }
    catch (e) { set({ notificationsError: errorText(e) }) }
  },
  loadUnread: async () => { try { set({ unread: await api.notifications.unreadCount() }) } catch { /* keep the last count */ } },
  loadMessages: async (cid) => {
    try {
      const have = get().messages[cid] ?? []
      const after = have.length ? have[have.length - 1].seq : 0
      const fresh = await api.messages.list(cid, after)
      const merged = [...(get().messages[cid] ?? [])]
      for (const m of fresh) if (!merged.some(x => x.seq === m.seq)) merged.push(m)
      merged.sort((a, b) => a.seq - b.seq)
      const outbox = (get().outbox[cid] ?? []).filter(p => !merged.some(m => m.client_msg_id === p.client_msg_id))
      set(s => ({ messages: { ...s.messages, [cid]: merged }, outbox: { ...s.outbox, [cid]: outbox }, messagesError: { ...s.messagesError, [cid]: null } }))
    } catch (e) { set(s => ({ messagesError: { ...s.messagesError, [cid]: errorText(e) } })) }
  },
  send: async (cid, p) => {
    const item: Pending = { ...p, client_msg_id: uid(), state: 'sending', created_at: new Date().toISOString() }
    set(s => ({ outbox: { ...s.outbox, [cid]: [...(s.outbox[cid] ?? []), item] } }))
    await deliver(cid, item)
  },
  retry: async (cid, id) => {
    const item = (get().outbox[cid] ?? []).find(p => p.client_msg_id === id)
    if (!item) return
    set(s => ({ outbox: { ...s.outbox, [cid]: (s.outbox[cid] ?? []).map(p => p.client_msg_id === id ? { ...p, state: 'sending' } : p) } }))
    await deliver(cid, { ...item, state: 'sending' })
  },
  clear: () => set({ consultations: null, notifications: null, unread: 0, messages: {}, outbox: {}, messagesError: {} }),
}))

/** Upload first (files and voice), then post with the same client_msg_id so a retry never duplicates. */
async function deliver(cid: string, item: Pending) {
  const st = useData.getState()
  try {
    /* a voice note arrives with a draft description (name, length) but no server id: it still has to be uploaded */
    let file = item.file?.id ? item.file : undefined
    if (!file && item.local) {
      file = await api.files.upload(item.local)
      if (item.kind === 'voice' && item.file?.duration_s) file.duration_s = item.file.duration_s
      useData.setState(s => ({ outbox: { ...s.outbox, [cid]: (s.outbox[cid] ?? []).map(p => p.client_msg_id === item.client_msg_id ? { ...p, file } : p) } }))
    }
    await api.messages.send(cid, { client_msg_id: item.client_msg_id, kind: item.kind, body: item.body, file })
    await st.loadMessages(cid)
  } catch (e) {
    useData.setState(s => ({ outbox: { ...s.outbox, [cid]: (s.outbox[cid] ?? []).map(p => p.client_msg_id === item.client_msg_id ? { ...p, state: 'failed' } : p) } }))
    toast(errorText(e), 'bad')
  }
}

/* Server events (WebSocket stand-in): data is always re-read over REST, the event only says "something changed".
   Messages, notifications and the unread count are shared by both roles; the doctor's queue reloads in stores/doctor.ts. */
onServerEvent(e => {
  const { status, role } = useAuth.getState()
  if (status !== 'in' || role === 'admin') return
  const d = useData.getState()
  const patient = role === 'patient'
  if (e.type === 'sync') { if (patient) d.loadConsultations(); d.loadUnread(); if (d.notifications) d.loadNotifications(); Object.keys(d.messages).forEach(id => d.loadMessages(id)); return }
  if (patient && (e.type === 'consultation.status' || e.type === 'payment.status' || e.type === 'message.read')) d.loadConsultations()
  if (e.type === 'message.new') { if (patient) d.loadConsultations(); if (d.messages[e.consultation_id]) d.loadMessages(e.consultation_id) }
  if (e.type === 'notification.new') { d.loadUnread(); if (d.notifications) d.loadNotifications() }
})

/* ---------- derived ---------- */
const ACTIVE = ['pending_payment', 'paid', 'in_progress']
/** The consultation Home talks about: an open one, or one that finished in the last 7 days. */
export function currentConsultation(list: Consultation[] | null): Consultation | null {
  if (!list) return null
  const online = list.filter(c => c.kind === 'online')
  const open = online.find(c => ACTIVE.includes(c.status))
  if (open) return open
  const recent = online.find(c => Date.now() - Date.parse(c.completed_at ?? c.created_at) < 7 * 864e5)
  return recent ?? null
}
export function visitOf(list: Consultation[] | null, c: Consultation | null): Consultation | null {
  if (!list || !c) return null
  return list.find(v => v.kind === 'clinic' && v.parent_id === c.id) ?? null
}
