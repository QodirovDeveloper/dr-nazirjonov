/* Doctor-panel helpers: labels, queue clocks and the mini journey line of prototype B (c-doctor.js). */
import { useEffect, useState } from 'react'
import type { Doctor, DoctorCase, Gender, MessageKind } from '../api/types'
import { minutes, shortDate, stamp } from './format'
import { specialtyOf } from './specialty'

/** Thresholds of the "Diqqat talab qiladi" group: 30 minutes in the queue, 15 minutes unread by the patient. */
export const WAIT_HOT = 30
export const UNSEEN_HOT = 15

export const sexText = (g: Gender) => (g === 'male' ? 'erkak' : 'ayol')

/** "Bosh shifokor · nevropatolog" or "Kardiolog · mutaxassis". */
export function doctorSub(d: Pick<Doctor, 'is_chief' | 'specialty'>) {
  const s = specialtyOf(d.specialty).label
  return d.is_chief ? `Bosh shifokor · ${s.toLowerCase()}` : `${s} · mutaxassis`
}
/** "Rahimova D." for tables; "Dr Nazirjonov" stays as it is. */
export function shortName(full: string) {
  if (/^Dr\s/.test(full)) return full
  const [last, first] = full.split(/\s+/)
  return first ? `${last} ${first[0]}.` : last
}

/** Time in the chief's queue, counted on this device from paid_at. */
function waitMs(c: DoctorCase, now: number) {
  return c.paid_at ? Math.max(0, now - Date.parse(c.paid_at)) : (c.wait_min ?? 0) * 60_000
}
export const waitMin = (c: DoctorCase, now: number) => Math.floor(waitMs(c, now) / 60_000)
/** "34:12" (minutes:seconds) in the first hour; after that "1 soat 5 daq", "1 kun 4 soat" (not "1235:07"). */
export function waitClock(c: DoctorCase, now: number) {
  const s = Math.floor(waitMs(c, now) / 1000)
  if (s >= 3600) return minutes(Math.floor(s / 60))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Mini journey line kinds (MLN): q queue, qh queue 30+, a chat, ah unread 15+, r referred on, s referred to me, v clinic. */
export type LineKind = 'q' | 'qh' | 'a' | 'ah' | 'r' | 's' | 'v'
export const LINE: Record<LineKind, ('d' | 'q' | 'n' | 'o')[]> = {
  q: ['q', 'o', 'o', 'o'], qh: ['n', 'o', 'o', 'o'], a: ['d', 'q', 'o', 'o'], ah: ['d', 'n', 'o', 'o'],
  r: ['d', 'd', 'q', 'o'], s: ['d', 'q', 'o', 'o'], v: ['d', 'd', 'd', 'q'],
}

export const inQueue = (c: DoctorCase) => c.kind === 'online' && c.status === 'paid'
/** Referred on to another doctor: the chief still sees the chat, the specialist answers and signs. */
export const referredAway = (c: DoctorCase, meId: string) => c.referred && !!c.doctor && c.doctor.id !== meId
export const isHot = (c: DoctorCase, now: number) => (inQueue(c) && waitMin(c, now) >= WAIT_HOT) || (c.patient_unseen_min ?? 0) >= UNSEEN_HOT

/** `pay`: the server opened the visit unpaid (the clinic follow-up service has a price), so it cannot be started yet. */
export type VisitState = 'wait' | 'pay' | 'in' | 'fin' | 'noshow' | 'can'
export function visitState(c: DoctorCase): VisitState {
  if (c.status === 'pending_payment') return 'pay'
  if (c.status === 'in_progress') return 'in'
  if (c.status === 'completed') return 'fin'
  if (c.status === 'cancelled') return c.cancel_reason === 'no_show' ? 'noshow' : 'can'
  return 'wait'
}
export const VISIT_TEXT: Record<VisitState, string> = { wait: 'Kutilmoqda', pay: 'Toʻlov kutilmoqda', in: 'Koʻrikda', fin: 'Yakunlandi', noshow: 'Kelmadi', can: 'Bekor qilindi' }
/** Why an unpaid visit has no "Bemor keldi" (the server refuses to start it: 409 invalid_transition). */
export const VISIT_UNPAID = '«Klinikada qayta koʻrik» xizmati pullik qilib qoʻyilgan: bemor toʻlamaguncha koʻrikni boshlab boʻlmaydi. Bepul boʻlishi kerak boʻlsa, admin narxni 0 qiladi (Admin → Xizmatlar).'
/** "12.11 onlayn · G44.2": the online conclusion a clinic visit follows. */
export function visitBasis(c: DoctorCase) {
  if (!c.basis) return 'Qayta koʻrik'
  return `${shortDate(c.basis.date)} onlayn${c.basis.code ? ` · ${c.basis.code}` : ' xulosasi'}`
}

const KIND_TEXT: Record<MessageKind, string> = { text: '', voice: 'Ovozli xabar', file: 'Fayl', record: 'Xulosa imzolandi' }
/** The last line of a chat for the lists; "Siz: …" for my own message. */
export function lastLine(c: DoctorCase) {
  const l = c.last
  if (!l) return c.complaint
  const t = l.kind === 'text' ? l.body ?? '' : KIND_TEXT[l.kind]
  return l.mine && l.kind !== 'record' ? `Siz: ${t}` : t
}
export const lastStamp = (c: DoctorCase) => stamp(c.last?.at ?? c.paid_at ?? c.created_at)

/** Re-render on a timer (live queue clocks). */
export function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}
