/* The server's payment mode and, in manual mode, the receipt state of the patient's unpaid orders
   (GET /payment-info/, GET /consultations/{id}/manual-payment/). Kept fresh by server events while signed in. */
import { useEffect } from 'react'
import { create } from 'zustand'
import { api, errorText, onServerEvent } from '../api'
import type { Consultation, ConsultationPayState, PaymentInfo, PayMode } from '../api/types'
import { onSignOut, useAuth, useData } from './app'

interface PayStore {
  info: PaymentInfo | null
  infoError: string | null
  /** consultation id → the latest receipt and the messages left before approval */
  states: Record<string, ConsultationPayState>
  stateErrors: Record<string, string | null>
  /** The mode and the card; read again after 5 minutes (the admin may change the card) or when forced. */
  loadInfo: (force?: boolean) => Promise<PaymentInfo | null>
  loadState: (cid: string) => Promise<ConsultationPayState | null>
  put: (cid: string, s: ConsultationPayState) => void
}
const INFO_TTL = 5 * 60_000
let infoAt = 0
let infoLoad: Promise<PaymentInfo | null> | null = null
const stateLoads = new Map<string, Promise<ConsultationPayState | null>>()

export const usePay = create<PayStore>((set, get) => ({
  info: null, infoError: null, states: {}, stateErrors: {},
  loadInfo: (force = false) => {
    if (!force && get().info && Date.now() - infoAt < INFO_TTL) return Promise.resolve(get().info)
    infoLoad ??= (async () => {
      try { const info = await api.payments.info(); infoAt = Date.now(); set({ info, infoError: null }); return info }
      catch (e) { set({ infoError: errorText(e) }); return null }
      finally { infoLoad = null }
    })()
    return infoLoad
  },
  /* one read per order at a time: an event, the screen's own poll and a send landing together make one request */
  loadState: cid => {
    const busy = stateLoads.get(cid)
    if (busy) return busy
    const run = (async () => {
      try {
        const s = await api.payments.manual(cid)
        set(st => ({ states: { ...st.states, [cid]: s }, stateErrors: { ...st.stateErrors, [cid]: null } }))
        return s
      } catch (e) { set(st => ({ stateErrors: { ...st.stateErrors, [cid]: errorText(e) } })); return null }
      finally { stateLoads.delete(cid) }
    })()
    stateLoads.set(cid, run)
    return run
  },
  put: (cid, s) => set(st => ({ states: { ...st.states, [cid]: s }, stateErrors: { ...st.stateErrors, [cid]: null } })),
}))

onSignOut(() => { infoAt = 0; usePay.setState({ info: null, infoError: null, states: {}, stateErrors: {} }) })

/* A receipt decision arrives as consultation.status (approved: the order is paid) and as a notification; another tab of the
   mock and the real server's poll come as sync. Only unpaid orders already on screen are read again. */
onServerEvent(e => {
  const { status, role } = useAuth.getState()
  if (status !== 'in' || role !== 'patient') return
  if (e.type !== 'consultation.status' && e.type !== 'notification.new' && e.type !== 'sync') return
  const { states, loadState } = usePay.getState()
  const unpaid = new Set((useData.getState().consultations ?? []).filter(c => c.status === 'pending_payment').map(c => c.id))
  const ids = e.type === 'consultation.status' ? [e.consultation_id] : Object.keys(states)
  for (const id of ids) if (id in states && (unpaid.has(id) || e.type === 'consultation.status')) void loadState(id)
})

/** The server's payment mode for the screens: null until it is known. */
export function usePayMode(): PayMode | null {
  const mode = usePay(s => s.info?.mode ?? null)
  const load = usePay(s => s.loadInfo)
  const signedIn = useAuth(s => s.status === 'in')
  useEffect(() => { if (signedIn) void load() }, [signedIn, load])
  return mode
}

/** Manual mode: the receipt state of an unpaid (or cancelled) consultation, read when shown. Null otherwise or until read. */
export function usePayState(c: Consultation | null, mode: PayMode | null): ConsultationPayState | null {
  const id = c && mode === 'manual' && c.kind === 'online' && (c.status === 'pending_payment' || c.status === 'cancelled') ? c.id : null
  const s = usePay(st => (id ? st.states[id] ?? null : null))
  const load = usePay(st => st.loadState)
  const status = c?.status
  useEffect(() => { if (id) void load(id) }, [id, status, load])
  return s
}
