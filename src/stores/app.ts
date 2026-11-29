import { create } from 'zustand'
import { api, errorCode, errorText, onServerEvent, onSessionExpired } from '../api'
import type { AdminMe, AppNotification, Consultation, DoctorMe, FileMeta, Message, Patient, RegisterInput } from '../api/types'
import { clearFiles, rememberLocal } from '../lib/files'
import { notifyMessage } from '../lib/notify'
import { linkTelegram, TG, TG_KIND, telegramSignIn, tgErrorText } from '../lib/telegram'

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
  /** Telegram Mini App: sign in with the password as the Mini App's account type, then link this Telegram (POST /me/telegram/). */
  tgLink: (phone: string, password: string, totp?: string) => Promise<'ok' | 'totp'>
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
    /* Telegram Mini App: the saved session or the bot's initData signs in first (lib/telegram.ts) */
    if (TG) await telegramSignIn()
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
  tgLink: async (phone, password, totp) => {
    const doctor = TG_KIND === 'doctor'
    const r = doctor ? await api.auth.doctorLogin(phone, password, totp) : await api.auth.login(phone, password, totp)
    if ('totp_required' in r) return 'totp'
    /* not linked, not signed in: the next open would ask again anyway */
    try { await linkTelegram(password) } catch (e) { await api.auth.logout().catch(() => undefined); throw e }
    if (doctor) set({ status: 'in', role: 'doctor', doctor: await api.doctor.me(), me: null })
    else set({ status: 'in', role: 'patient', me: await api.me.get(), doctor: null })
    return 'ok'
  },
  register: async (input) => {
    await api.auth.register(input)
    /* registered inside the Mini App: link this Telegram with the new password; if that fails, the profile offers it again */
    if (TG) { try { await linkTelegram(input.password) } catch (e) { toast(tgErrorText(e), 'bad') } }
    set({ status: 'in', role: 'patient', me: await api.me.get(), doctor: null })
  },
  logout: async () => {
    await api.auth.logout()
    useData.getState().clear()
    clearFiles()
    signOutHooks.forEach(fn => fn())
    set(GUEST)
  },
  setMe: (me) => set({ me }),
  setDoctor: (doctor) => set({ doctor }),
}))

onSessionExpired(() => { useData.getState().clear(); clearFiles(); signOutHooks.forEach(fn => fn()); useAuth.setState(GUEST) })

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
  /** Upload progress of a file or voice note, 0–100 (null: the size is not known yet). */
  progress?: number | null
  /** Why it failed: no internet (never sent; the user retries when online) or the server said no. */
  reason?: 'offline' | 'error'
  created_at: string
}

/** The browser's own idea of being online; the chat refuses to send while it is false. */
export const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false

/* The other side's last read seq per consultation, from message.read events (the REST list does not carry it).
   Kept in localStorage so the double tick survives a reload. */
const PEER_KEY = 'drn-peer-read'
function loadPeer(): Record<string, number> { try { return JSON.parse(localStorage.getItem(PEER_KEY) ?? '{}') } catch { return {} } }
interface DataState {
  consultations: Consultation[] | null
  consultationsError: string | null
  notifications: AppNotification[] | null
  notificationsError: string | null
  unread: number
  messages: Record<string, Message[]>
  messagesError: Record<string, string | null>
  outbox: Record<string, Pending[]>
  peerRead: Record<string, number>
  loadConsultations: () => Promise<void>
  loadNotifications: () => Promise<void>
  loadUnread: () => Promise<void>
  loadMessages: (cid: string) => Promise<void>
  send: (cid: string, p: Omit<Pending, 'state' | 'created_at' | 'client_msg_id'>) => Promise<void>
  retry: (cid: string, client_msg_id: string) => Promise<void>
  /** The patient's own text, within 1 minute (server rule). Throws with the server's message. */
  editMessage: (cid: string, mid: number, body: string) => Promise<void>
  /** The patient's own message of any kind, within 1 minute. Throws with the server's message. */
  deleteMessage: (cid: string, mid: number) => Promise<void>
  notePeerRead: (cid: string, seq: number) => void
  clear: () => void
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2))

export const useData = create<DataState>((set, get) => ({
  consultations: null, consultationsError: null, notifications: null, notificationsError: null, unread: 0,
  messages: {}, messagesError: {}, outbox: {}, peerRead: loadPeer(),
  loadConsultations: async () => {
    try { set({ consultations: await api.consultations.list(), consultationsError: null }) }
    catch (e) { set({ consultationsError: errorText(e) }) }
  },
  loadNotifications: async () => {
    try { set({ notifications: await api.notifications.list(), notificationsError: null }) }
    catch (e) { set({ notificationsError: errorText(e) }) }
  },
  loadUnread: async () => { try { set({ unread: await api.notifications.unreadCount() }) } catch { /* keep the last count */ } },
  /* One read per chat at a time: a WebSocket event, the poll and a send landing together make one extra read, not three. */
  loadMessages: async (cid) => {
    const busy = msgLoads.get(cid)
    if (busy) { busy.again = true; return busy.done }
    const slot = { again: false, done: Promise.resolve() }
    msgLoads.set(cid, slot)
    slot.done = (async () => { try { do { slot.again = false; await readMessages(cid) } while (slot.again) } finally { msgLoads.delete(cid) } })()
    return slot.done
  },
  send: async (cid, p) => {
    const offline = !isOnline()
    const item: Pending = { ...p, client_msg_id: uid(), state: offline ? 'failed' : 'sending', reason: offline ? 'offline' : undefined, created_at: new Date().toISOString() }
    set(s => ({ outbox: { ...s.outbox, [cid]: [...(s.outbox[cid] ?? []), item] } }))
    if (!offline) await deliver(cid, item)
  },
  retry: async (cid, id) => {
    const item = (get().outbox[cid] ?? []).find(p => p.client_msg_id === id)
    if (!item) return
    if (!isOnline()) { toast('Internet yoʻq: ulanish tiklangach qayta yuboring', 'bad'); return }
    set(s => ({ outbox: { ...s.outbox, [cid]: (s.outbox[cid] ?? []).map(p => p.client_msg_id === id ? { ...p, state: 'sending' } : p) } }))
    await deliver(cid, { ...item, state: 'sending' })
  },
  editMessage: async (cid, mid, body) => {
    const m = await api.messages.edit(cid, mid, body)
    set(s => ({ messages: { ...s.messages, [cid]: (s.messages[cid] ?? []).map(x => (x.id === mid ? { ...x, ...m, sender_name: x.sender_name } : x)) } }))
  },
  deleteMessage: async (cid, mid) => {
    await api.messages.remove(cid, mid)
    const at = new Date().toISOString()
    set(s => ({ messages: { ...s.messages, [cid]: (s.messages[cid] ?? []).map(x => (x.id === mid ? { ...x, body: null, file: null, deleted_at: at } : x)) } }))
  },
  notePeerRead: (cid, seq) => {
    if ((get().peerRead[cid] ?? 0) >= seq) return
    const peerRead = { ...get().peerRead, [cid]: seq }
    set({ peerRead })
    try { localStorage.setItem(PEER_KEY, JSON.stringify(peerRead)) } catch { /* private mode */ }
  },
  clear: () => set({ consultations: null, notifications: null, unread: 0, messages: {}, outbox: {}, messagesError: {} }),
}))

const msgLoads = new Map<string, { again: boolean; done: Promise<void> }>()
async function readMessages(cid: string) {
  const get = useData.getState, set = useData.setState
  try {
    const have = get().messages[cid] ?? []
    /* Re-read the last few as well: an edit or delete (allowed for 1 minute) changes a message without a new seq. */
    const after = have.length ? Math.max(0, have[have.length - 1].seq - 20) : 0
    const fresh = await api.messages.list(cid, after)
    const bySeq = new Map((get().messages[cid] ?? []).map(m => [m.seq, m]))
    for (const m of fresh) {
      /* the server does not keep a voice note's length: use the one this device recorded */
      const secs = m.file && !m.file.duration_s ? voiceLength(m.file.id) : undefined
      bySeq.set(m.seq, secs && m.file ? { ...m, file: { ...m.file, duration_s: secs } } : m)
    }
    const merged = [...bySeq.values()].sort((a, b) => a.seq - b.seq)
    /* new messages from the other side found by a re-read (a missed event, a reconnect): a phone notification for the newest */
    const top = have.length ? have[have.length - 1].seq : 0
    const { role } = useAuth.getState()
    const peer = have.length && (role === 'patient' || role === 'doctor') ? merged.filter(m => m.seq > top && m.sender_type !== role && !m.deleted_at).pop() : undefined
    if (peer) void notifyMessage(cid, peer.seq, peer.sender_name, role === 'patient' ? `/consultations/${cid}/chat` : `/doctor/c/${cid}`)
    /* nothing changed: keep the same array, so the thread does not re-render on every poll */
    const same = merged.length === have.length && merged.every((m, i) => sameMessage(m, have[i]))
    const outbox = (get().outbox[cid] ?? []).filter(p => !merged.some(m => m.client_msg_id === p.client_msg_id))
    const outboxSame = outbox.length === (get().outbox[cid] ?? []).length
    if (same && outboxSame && get().messagesError[cid] == null) return
    set(s => ({ messages: same ? s.messages : { ...s.messages, [cid]: merged }, outbox: outboxSame ? s.outbox : { ...s.outbox, [cid]: outbox }, messagesError: { ...s.messagesError, [cid]: null } }))
  } catch (e) { set(s => ({ messagesError: { ...s.messagesError, [cid]: errorText(e) } })) }
}
const sameMessage = (a: Message, b: Message | undefined) => !!b && a.id === b.id && a.seq === b.seq && a.body === b.body && a.edited_at === b.edited_at
  && a.deleted_at === b.deleted_at && (a.file?.id ?? null) === (b.file?.id ?? null) && a.file?.duration_s === b.file?.duration_s && a.sender_name === b.sender_name

/* Voice note lengths this device recorded (file id → seconds); the server does not store them. */
const VOICE_KEY = 'drn-voice-len'
let voiceLens: Record<string, number> | null = null
function voiceLength(id: string): number | undefined {
  try { voiceLens ??= JSON.parse(localStorage.getItem(VOICE_KEY) ?? '{}') } catch { voiceLens = {} }
  return voiceLens?.[id]
}
function rememberVoiceLength(id: string, secs: number) {
  voiceLength(id)
  voiceLens = { ...voiceLens, [id]: secs }
  /* keep the newest 300 */
  const keys = Object.keys(voiceLens)
  if (keys.length > 300) for (const k of keys.slice(0, keys.length - 300)) delete voiceLens[k]
  try { localStorage.setItem(VOICE_KEY, JSON.stringify(voiceLens)) } catch { /* private mode */ }
}

/** Upload first (files and voice), then post with the same client_msg_id so a retry never duplicates. */
async function deliver(cid: string, item: Pending) {
  const st = useData.getState()
  const patch = (fn: (p: Pending) => Pending) => useData.setState(s => ({ outbox: { ...s.outbox, [cid]: (s.outbox[cid] ?? []).map(p => p.client_msg_id === item.client_msg_id ? fn(p) : p) } }))
  try {
    /* a voice note arrives with a draft description (name, length) but no server id: it still has to be uploaded */
    let file = item.file?.id ? item.file : undefined
    if (!file && item.local) {
      const local = item.local
      patch(p => ({ ...p, progress: 0 }))
      let last = 0
      file = await api.files.upload(local, cid, pct => { if (pct != null && pct !== last) { last = pct; patch(p => ({ ...p, progress: pct })) } })
      if (item.kind === 'voice' && item.file?.duration_s) { file.duration_s = item.file.duration_s; rememberVoiceLength(file.id, item.file.duration_s) }
      /* the sender has the bytes already: the bubble shows them at once and never downloads them back */
      if (!file.url) rememberLocal(file.id, local)
      const uploaded = file
      patch(p => ({ ...p, file: uploaded, progress: 100 }))
    }
    await api.messages.send(cid, { client_msg_id: item.client_msg_id, kind: item.kind, body: item.body, file })
    await st.loadMessages(cid)
  } catch (e) {
    /* No answer at all (or the browser says offline): the message was not sent. It stays here, marked, until the user retries.
       The server's refusal shows its own reason; a failure inside this page (not the network) says what broke. */
    const code = errorCode(e)
    const reason = !isOnline() || code === 'network' ? 'offline' : 'error'
    useData.setState(s => ({ outbox: { ...s.outbox, [cid]: (s.outbox[cid] ?? []).map(p => p.client_msg_id === item.client_msg_id ? { ...p, state: 'failed', reason } : p) } }))
    toast(reason === 'offline' ? 'Internet yoʻq: xabar yuborilmadi'
      : code === null ? `Xabar yuborilmadi (${e instanceof Error ? e.message || e.name : 'nomaʼlum xato'}).` : errorText(e), 'bad')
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
  if (e.type === 'message.new') void notifyNew(e.consultation_id, e.seq, patient ? 'patient' : 'doctor')
  if ((e.type === 'message.updated' || e.type === 'message.deleted') && d.messages[e.consultation_id]) d.loadMessages(e.consultation_id)
  if (e.type === 'message.read' && e.read_seq != null && e.by !== role) d.notePeerRead(e.consultation_id, e.read_seq)
  if (e.type === 'notification.new') { d.loadUnread(); if (d.notifications) d.loadNotifications() }
})

/* A phone notification for the other side's new message (lib/notify.ts decides whether it may show). The event has
   only the number, so the message itself is read for its sender: one's own message from another device stays quiet. */
async function notifyNew(cid: string, seq: number, me: 'patient' | 'doctor') {
  try {
    /* an event without a number: the newest message after the ones already on screen */
    const have = useData.getState().messages[cid]
    const fresh = await api.messages.list(cid, seq ? seq - 1 : have?.length ? have[have.length - 1].seq : 0)
    const m = seq ? fresh.find(x => x.seq === seq) : fresh[fresh.length - 1]
    if (!m || m.sender_type === me || m.deleted_at) return
    void notifyMessage(cid, m.seq, m.sender_name, me === 'patient' ? `/consultations/${cid}/chat` : `/doctor/c/${cid}`)
  } catch { /* no notification this time */ }
}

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
