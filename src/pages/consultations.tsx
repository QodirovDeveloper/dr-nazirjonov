import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { Consultation } from '../api/types'
import { Shell } from '../layout/Shell'
import { useDevice } from '../lib/device'
import { date, dateTime, som, time } from '../lib/format'
import { MANUAL_TEXT, payPath, PROVIDER_NAME } from '../lib/pay'
import { chipOf, headline, journey, stageOf } from '../lib/status'
import { visitOf } from '../stores/app'
import { usePayMode, usePayState } from '../stores/pay'
import { Icon } from '../ui/Icon'
import { Button, Chip, Empty, ErrorBlock, JourneyV, Note, Pills, Skeleton } from '../ui/kit'
import { CancelDialog, useConsultations } from './common'
import { ReceiptFile } from './pay'

type Filter = 'all' | 'act' | 'fin'

export function Consultations() {
  const dc = useDevice()
  const nav = useNavigate()
  const { list, error, reload } = useConsultations()
  const [f, setF] = useState<Filter>('all')
  const items = (list ?? []).filter(c => f === 'all' || (f === 'act' ? ['pending_payment', 'paid', 'in_progress'].includes(c.status) || (c.kind === 'clinic' && c.status !== 'completed' && c.status !== 'cancelled') : ['completed', 'expired', 'cancelled'].includes(c.status)))
  const go = (c: Consultation) => nav(c.kind === 'clinic' ? `/clinic/${c.id}` : c.status === 'expired' ? `/consultations/${c.id}` : `/consultations/${c.id}`)
  let rows
  if (error && !list) rows = <ErrorBlock text={error} onRetry={reload} />
  else if (!list) rows = <Skeleton rows={4} />
  else if (!items.length) rows = <Empty icon="doc" title="Hozircha hech narsa yoʻq" text={f === 'all' ? 'Birinchi konsultatsiyangiz shu yerda koʻrinadi.' : 'Bu boʻlimda konsultatsiya yoʻq.'} action={f === 'all' ? <Button onClick={() => nav('/new')}>Konsultatsiya boshlash</Button> : undefined} />
  else rows = (
    <div className="st g10">
      {items.map(c => (
        <button key={c.id} type="button" className="li lrow" onClick={() => go(c)}>
          <span className="lic"><Icon name={c.kind === 'clinic' ? 'hosp' : 'chat'} /></span>
          <span className="gr st g4">
            <b>{c.kind === 'clinic' ? 'Klinikada qayta koʻrik' : 'Onlayn konsultatsiya'}</b>
            <span className="sm mu tn">{c.kind === 'clinic' && c.scheduled_at ? `${date(c.scheduled_at)} · ${time(c.scheduled_at)}` : date(c.created_at)} · {c.doctor?.full_name ?? '—'}</span>
          </span>
          <Chip k={chipOf(c)} />
        </button>
      ))}
    </div>
  )
  return (
    <Shell title="Konsultatsiyalarim">
      <div className="st g16" style={dc === 'ph' ? { padding: '4px 18px 24px' } : { padding: '32px 40px', maxWidth: 980, margin: '0 auto' }}>
        <div className="rw bt"><h1 className="h1">Konsultatsiyalarim</h1>{dc !== 'ph' && <Button size="sm" onClick={() => nav('/new')}><Icon name="plus" size="s" /> Yangi konsultatsiya</Button>}</div>
        <Pills label="Filtr" items={[['all', 'Hammasi'], ['act', 'Faol'], ['fin', 'Yakunlangan']]} value={f} onChange={setF} />
        {rows}
      </div>
    </Shell>
  )
}

export function ConsultationDetail() {
  const { id = '' } = useParams()
  const dc = useDevice()
  const nav = useNavigate()
  const { list, error, reload } = useConsultations()
  const [cancel, setCancel] = useState(false)
  const c = list?.find(x => x.id === id) ?? null
  const mode = usePayMode()
  const pay = usePayState(c, mode)
  const pv = { mode, state: pay }
  if (error && !list) return <Shell back="/consultations" title="Konsultatsiya"><ErrorBlock text={error} onRetry={reload} /></Shell>
  if (!c) return <Shell back="/consultations" title="Konsultatsiya">{list ? <Empty icon="doc" title="Konsultatsiya topilmadi" text="Havolani tekshiring yoki roʻyxatdan oching." /> : <div className="padx"><Skeleton /></div>}</Shell>
  const visit = visitOf(list, c)
  const st = stageOf(c, visit)
  const h = headline(c, visit, pv)
  const paid = c.payment?.status === 'paid' ? c.payment : null
  const canCancel = ['pending_payment', 'paid'].includes(c.status)
  const locked = c.status === 'pending_payment' && !!c.payment?.provider_active && c.payment.status === 'pending'
  /* manual mode: the receipt of an unpaid or cancelled order, with its state */
  const receipt = pay?.payment ?? null
  const kv = (
    <dl className="kv" style={{ ['--kvc' as string]: 2 }}>
      <div><dt>Xizmat</dt><dd>{c.service_name}</dd></div>
      <div><dt>Narx</dt><dd className="tn">{som(c.price_tiyin)}</dd></div>
      <div><dt>Toʻlov usuli</dt><dd>{paid?.provider ? PROVIDER_NAME[paid.provider] : receipt ? PROVIDER_NAME.card : '—'}</dd></div>
      <div><dt>Toʻlangan</dt><dd className="tn">{paid?.paid_at ? dateTime(paid.paid_at).replace(',', '') : '—'}</dd></div>
      <div><dt>Shifokor</dt><dd>{c.doctor?.full_name ?? 'Bosh shifokor navbati'}</dd></div>
      <div><dt>Raqam</dt><dd className="num">{c.reg_number ?? '—'}</dd></div>
      {receipt && <div><dt>Chek</dt><dd>{MANUAL_TEXT[receipt.status]?.label ?? receipt.status}</dd></div>}
    </dl>
  )
  const acts = (
    <div className="st g8">
      {['queue', 'chat', 'ref'].includes(st) && <Button block onClick={() => nav(`/consultations/${c.id}/chat`)}>Suhbatni ochish</Button>}
      {['done', 'clinic'].includes(st) && c.record_id && <Button block onClick={() => nav(`/records/${c.record_id}`)}>Xulosani ochish</Button>}
      {st === 'done' || st === 'clinic' ? <Button kind="sec" block onClick={() => nav(`/consultations/${c.id}/chat`)}>Suhbatni koʻrish</Button> : null}
      {receipt && <ReceiptFile p={receipt} />}
      {st === 'pay' && <Button block onClick={() => nav(payPath(c.id))}>{receipt?.status === 'pending' ? 'Chek holati' : receipt?.status === 'rejected' ? 'Yangi chek yuborish' : `${som(c.price_tiyin)} toʻlash`}</Button>}
      {canCancel && (locked
        ? <><Note icon="lock">Payme sahifasida toʻlov boshlangan. Hozir bekor qilib boʻlmaydi.</Note><Button kind="dgo" block disabled>Bekor qilish</Button></>
        : <Button kind="dgo" block onClick={() => setCancel(true)}>Konsultatsiyani bekor qilish</Button>)}
      {['chat', 'ref'].includes(st) && <p className="xs mu2">Suhbat boshlangan: endi bekor qilib boʻlmaydi.</p>}
    </div>
  )
  const timeline = <JourneyV nodes={journey(c, visit, c.unread_count, pv)} />
  return (
    <Shell back="/consultations" title="Konsultatsiya" sub={c.reg_number ? `№ ${c.reg_number}` : 'Toʻlov kutilmoqda'}>
      <div className="st g20" style={dc === 'ph' ? { padding: '6px 20px 30px' } : { padding: '36px 44px', maxWidth: 900, margin: '0 auto' }}>
        <div className="st g8"><span><Chip k={chipOf(c)} /></span><h1 className="h1">{h.title}</h1><p className="sm mu">{h.sub}</p></div>
        {dc === 'lp' ? (
          <div className="cols2" style={{ gap: 28 }}>
            <section className="card st g16">{kv}{acts}</section>
            <section className="card st g8"><span className="lbl">Holat</span>{timeline}</section>
          </div>
        ) : (
          <>
            <section className="card st g16">{kv}</section>
            <section className="card st g8"><span className="lbl">Holat</span>{timeline}</section>
            {acts}
          </>
        )}
      </div>
      {cancel && <CancelDialog c={c} onClose={() => setCancel(false)} />}
    </Shell>
  )
}
