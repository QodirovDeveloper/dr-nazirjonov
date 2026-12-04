/* Design System components (markup and class names match the approved prototype). */
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { CHIP, type ChipKey, type JourneyNode } from '../lib/status'
import { DW, initials, MONTH_NAMES, parseBirth } from '../lib/format'
import { m } from 'motion/react'
import { reducedMotion, SPRING } from '../lib/motion'
import { Icon, type IconName } from './Icon'

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

/* ---------- Button ---------- */
type Kind = 'pri' | 'sec' | 'gh' | 'sig' | 'dg' | 'dgo'
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: Kind; size?: 'lg' | 'sm' | 'xs'; block?: boolean; square?: boolean; loading?: boolean
}
export function Button({ kind = 'pri', size, block, square, loading, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={cx('btn', kind, size, block && 'blk', square && 'ic', loading && 'is-l', className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {children}
    </button>
  )
}

export function IconButton({ icon, label, dot, className, ...rest }: { icon: IconName; label: string; dot?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cx('ib', className)} aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
      {dot && <i className="dot" />}
    </button>
  )
}

/* ---------- Status ---------- */
export function Chip({ k, children }: { k: ChipKey | 'neutral'; children?: ReactNode }) {
  return <span className={k === 'neutral' ? 'chip' : `chip s-${k}`}>{children ?? (k === 'neutral' ? '' : CHIP[k])}</span>
}
export function Count({ n }: { n: number }) { return n > 0 ? <span className="cnt">{n}</span> : null }
/** A person's photo, or their initials when there is none or it fails to load. It fills its parent, which sets size and shape. */
export function Face({ src, name }: { src?: string | null; name: string }) {
  const [broken, setBroken] = useState<string | null>(null)
  if (src && broken !== src) return <img className="face" src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(src)} />
  return <>{initials(name)}</>
}

/** Round avatar: the photo when `src` is given (initials stay as the fallback), otherwise the initials. */
export function Avatar({ ini, size, src }: { ini: string; size?: 'sm' | 'lg' | 'xl'; src?: string | null }) {
  const [broken, setBroken] = useState<string | null>(null)
  const photo = !!src && broken !== src
  return <span className={cx('av', size)} aria-hidden="true">{photo ? <img className="face" src={src!} alt="" loading="lazy" decoding="async" onError={() => setBroken(src!)} /> : ini}</span>
}

export function Note({ tone, icon, children, className }: { tone?: 'info' | 'ok' | 'warn' | 'bad'; icon: IconName; children: ReactNode; className?: string }) {
  return <div className={cx('note', tone, className)} role={tone === 'bad' ? 'alert' : undefined}><Icon name={icon} size="s" /><span className="gr">{children}</span></div>
}

/* ---------- Form controls ---------- */
interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label: string; error?: string | null; hint?: ReactNode; prefix?: string; suffix?: ReactNode
}
export function Field({ label, error, hint, prefix, suffix, id, disabled, className, ...rest }: FieldProps) {
  const auto = useId(), fid = id ?? auto, desc = `${fid}-d`
  return (
    <div className={cx('fld', error && 'is-e', disabled && 'is-d', className)}>
      <label className="fl" htmlFor={fid}>{label}</label>
      <span className="fi">
        {prefix && <span className="pre">{prefix}</span>}
        <input id={fid} disabled={disabled} aria-invalid={!!error || undefined} aria-describedby={error || hint ? desc : undefined} {...rest} />
        {suffix}
      </span>
      {error ? <span className="fe" id={desc}><Icon name="alert" size="xs" />{error}</span> : hint ? <span className="fh" id={desc}>{hint}</span> : null}
    </div>
  )
}
export function TextArea({ label, error, hint, id, rows = 4, value, onChange, placeholder, maxLength }: {
  label: string; error?: string | null; hint?: ReactNode; id?: string; rows?: number; value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number
}) {
  const auto = useId(), fid = id ?? auto
  return (
    <div className={cx('fld', error && 'is-e')}>
      <label className="fl" htmlFor={fid}>{label}</label>
      <span className="fi"><textarea id={fid} rows={rows} value={value} placeholder={placeholder} maxLength={maxLength} onChange={e => onChange(e.target.value)} aria-invalid={!!error || undefined} /></span>
      {error ? <span className="fe"><Icon name="alert" size="xs" />{error}</span> : hint ? <span className="fh">{hint}</span> : null}
    </div>
  )
}
export function PasswordField(props: Omit<FieldProps, 'type' | 'suffix'>) {
  const [show, setShow] = useState(false)
  return <Field {...props} type={show ? 'text' : 'password'} autoComplete={props.autoComplete ?? 'current-password'}
    suffix={<button type="button" className="ib" style={{ width: 36, height: 36 }} onClick={() => setShow(s => !s)} aria-label={show ? 'Parolni yashirish' : 'Parolni koʻrsatish'} aria-pressed={show}><Icon name="eye" size="s" /></button>} />
}
/** +998 and 9 digits, shown as "90 000 45 67". */
export function PhoneField({ value, onChange, ...rest }: Omit<FieldProps, 'value' | 'onChange' | 'prefix'> & { value: string; onChange: (digits: string) => void }) {
  const shown = [value.slice(0, 2), value.slice(2, 5), value.slice(5, 7), value.slice(7, 9)].filter(Boolean).join(' ')
  return <Field {...rest} prefix="+998" type="tel" inputMode="tel" autoComplete="tel-national" value={shown} onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 9))} placeholder="90 000 00 00" />
}

/** Six cells drawn over one real input, so paste and autofill (one-time-code) work. */
export function Otp({ label, value, onChange, hint, error, length = 6 }: { label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; error?: string | null; length?: number }) {
  const id = useId(), ref = useRef<HTMLInputElement>(null)
  const [focus, setFocus] = useState(false)
  return (
    <div className={cx('fld', error && 'is-e')}>
      <label className="fl" htmlFor={id}>{label}</label>
      <div className="otp" style={{ position: 'relative', gridTemplateColumns: `repeat(${length},minmax(0,1fr))` }} onClick={() => ref.current?.focus()}>
        {Array.from({ length }, (_, i) => <span key={i} className={focus && i === Math.min(value.length, length - 1) ? 'f' : ''}>{value[i] ?? ''}</span>)}
        <input id={id} ref={ref} value={value} inputMode="numeric" autoComplete="one-time-code" maxLength={length}
          onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, length))} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%' }} />
      </div>
      {error ? <span className="fe"><Icon name="alert" size="xs" />{error}</span> : hint ? <span className="fh">{hint}</span> : null}
    </div>
  )
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className={cx('sw', on && 'on')} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}><i /></button>
}
export function Checkbox({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className={cx('cb', on && 'on')} role="checkbox" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}><Icon name="check" size="xs" /></button>
}
export function Radio({ on }: { on: boolean }) { return <span className={cx('rd', on && 'on')} aria-hidden="true" /> }

export function Segmented<K extends string>({ items, value, onChange, label }: { items: [K, ReactNode][]; value: K; onChange: (k: K) => void; label: string }) {
  const pill = `seg-${useId()}`
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {items.map(([k, l]) => (
        <button type="button" key={k} role="radio" aria-checked={k === value} className={k === value ? 'on' : ''} onClick={() => onChange(k)}>
          {k === value && <m.i className="npill" layoutId={pill} transition={SPRING} aria-hidden="true" />}{l}
        </button>
      ))}
    </div>
  )
}
export function Pills<K extends string>({ items, value, onChange, label }: { items: [K, string][]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <div className="rw g8 wr" role="radiogroup" aria-label={label}>
      {items.map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={k === value} className={cx('pill', k === value && 'on')} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  )
}

/* ---------- States ---------- */
export function Empty({ icon, title, text, action, tone }: { icon: IconName; title: string; text: string; action?: ReactNode; tone?: 'err' | 'ok' }) {
  return <div className={cx('empty', tone)}><span className="ill"><Icon name={icon} size="xl" /></span><b className="h3">{title}</b><p>{text}</p>{action}</div>
}
export function ErrorBlock({ text, onRetry }: { text: string; onRetry: () => void }) {
  return <Empty tone="err" icon="wifi" title="Maʼlumot yuklanmadi" text={text} action={<Button kind="sec" size="sm" onClick={onRetry}><Icon name="refresh" size="s" /> Qayta urinish</Button>} />
}
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Yuklanmoqda">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="rw g12" style={{ padding: '14px 0' }}>
          <span className="skel" style={{ width: 42, height: 42, borderRadius: '50%' }} />
          <span className="gr st g8"><span className="skel" style={{ height: 13, width: '60%' }} /><span className="skel" style={{ height: 11, width: '85%' }} /></span>
        </div>
      ))}
    </div>
  )
}

/* ---------- Journey line ---------- */
export function JourneyV({ nodes, renderExtra }: { nodes: JourneyNode[]; renderExtra?: (n: JourneyNode, i: number) => ReactNode }) {
  return (
    <ol className="jl">
      {nodes.map((n, i) => <li key={i} className={n.c} aria-current={n.c === 'n' ? 'step' : undefined}><i /><div><b>{n.b}</b><span>{n.s}</span>{renderExtra?.(n, i)}</div></li>)}
    </ol>
  )
}
export function JourneyH({ nodes, small }: { nodes: JourneyNode[]; small?: boolean }) {
  return (
    <ol className={cx('jh', small && 'jhs')}>
      {nodes.map((n, i) => <li key={i} className={n.c} aria-current={n.c === 'n' ? 'step' : undefined}><i /><b>{n.b}</b>{!small && <span>{n.s}</span>}</li>)}
    </ol>
  )
}

export function DateTile({ iso, big, withTime }: { iso: string; big?: boolean; withTime?: boolean }) {
  const d = new Date(iso)
  const MON3 = ['YAN', 'FEV', 'MAR', 'APR', 'MAY', 'IYN', 'IYL', 'AVG', 'SEN', 'OKT', 'NOY', 'DEK']
  return (
    <span className={cx('dtile', big && 'big')}>
      <b>{d.getDate()}</b><span>{MON3[d.getMonth()]}</span>
      {withTime && <em>{String(d.getHours()).padStart(2, '0')}:{String(d.getMinutes()).padStart(2, '0')}</em>}
    </span>
  )
}

/* ---------- Calendar (read-only month for the patient's clinic visit) ---------- */
export function MonthCalendar({ iso }: { iso: string }) {
  const d = new Date(iso), y = d.getFullYear(), m = d.getMonth(), sel = d.getDate()
  const today = new Date(), off = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), prev = new Date(y, m, 0).getDate()
  const tail = (7 - (off + days) % 7) % 7
  const isToday = (n: number) => today.getFullYear() === y && today.getMonth() === m && today.getDate() === n
  return (
    <div>
      <div className="calh"><b>{MONTH_NAMES[m]} {y}</b></div>
      <div className="cal" role="grid" aria-label={`${MONTH_NAMES[m]} ${y}`}>
        {DW.map(w => <span key={w} className="dw">{w}</span>)}
        {Array.from({ length: off }, (_, i) => <button key={'p' + i} type="button" className="dim" tabIndex={-1} disabled>{prev - off + 1 + i}</button>)}
        {Array.from({ length: days }, (_, i) => i + 1).map(n => (
          <button key={n} type="button" tabIndex={-1} className={cx(n === sel && 'on ev', isToday(n) && 'td')} aria-current={n === sel ? 'date' : undefined}>{n}</button>
        ))}
        {Array.from({ length: tail }, (_, i) => <button key={'n' + i} type="button" className="dim" tabIndex={-1} disabled>{i + 1}</button>)}
      </div>
    </div>
  )
}

/* ---------- Calendar with a day choice (doctor: clinic follow-up date) ---------- */
/** Days before `min` are dimmed and disabled; `ev` days get a dot (other visits that day). */
export function PickCalendar({ y, m, sel, min, ev = [], onPick }: { y: number; m: number; sel: number | null; min?: Date; ev?: number[]; onPick: (day: number) => void }) {
  const off = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), prev = new Date(y, m, 0).getDate()
  const tail = (7 - (off + days) % 7) % 7
  const today = new Date()
  const floor = min ? new Date(min.getFullYear(), min.getMonth(), min.getDate()).getTime() : -Infinity
  const isToday = (n: number) => today.getFullYear() === y && today.getMonth() === m && today.getDate() === n
  return (
    <div className="cal" role="grid" aria-label={`${MONTH_NAMES[m]} ${y}`}>
      {DW.map(w => <span key={w} className="dw">{w}</span>)}
      {Array.from({ length: off }, (_, i) => <button key={'p' + i} type="button" className="dim" tabIndex={-1} disabled>{prev - off + 1 + i}</button>)}
      {Array.from({ length: days }, (_, i) => i + 1).map(n => {
        const past = new Date(y, m, n).getTime() < floor
        return (
          <button key={n} type="button" disabled={past} aria-pressed={n === sel} onClick={() => onPick(n)}
            className={cx(n === sel && 'on', isToday(n) && 'td', ev.includes(n) && 'ev', past && 'dim')}>{n}</button>
        )
      })}
      {Array.from({ length: tail }, (_, i) => <button key={'n' + i} type="button" className="dim" tabIndex={-1} disabled>{i + 1}</button>)}
    </div>
  )
}
/** Time slots; taken ones are struck through and cannot be chosen. */
export function TimeSlots({ items, value, busy = [], onChange }: { items: string[]; value: string; busy?: string[]; onChange: (t: string) => void }) {
  return (
    <div className="times" role="radiogroup" aria-label="Vaqt">
      {items.map(t => {
        const x = busy.includes(t)
        return <button key={t} type="button" role="radio" aria-checked={t === value} disabled={x} className={cx(t === value && 'on', x && 'x')} onClick={() => onChange(t)}>{t}</button>
      })}
    </div>
  )
}

/* ---------- Voice waveform ---------- */
/** Recording level: the bars follow the microphone, newest on the right. Drawn outside React so it can update every frame. */
export function LiveWave({ stream, bars = 16 }: { stream: MediaStream | null; bars?: number }) {
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = box.current
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!stream || !el || !AC) return
    const ctx = new AC()
    const src = ctx.createMediaStreamSource(stream)
    const an = ctx.createAnalyser()
    an.fftSize = 512
    src.connect(an)
    const buf = new Uint8Array(an.fftSize)
    const levels = new Array<number>(bars).fill(0)
    const items = [...el.children] as HTMLElement[]
    let raf = 0, last = 0
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick)
      if (t - last < 70) return
      last = t
      an.getByteTimeDomainData(buf)
      let sum = 0
      for (const v of buf) { const d = (v - 128) / 128; sum += d * d }
      levels.shift(); levels.push(Math.min(1, Math.sqrt(sum / buf.length) * 5))
      items.forEach((it, i) => { it.style.transform = `scaleY(${(0.18 + levels[i] * 0.82).toFixed(3)})` })
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); src.disconnect(); ctx.close().catch(() => undefined) }
  }, [stream, bars])
  return <span className="wave live" ref={box} aria-hidden="true">{Array.from({ length: bars }, (_, i) => <i key={i} />)}</span>
}

/** A number that counts to its new value (from 0 the first time). Text stays readable for screen readers via aria-label. */
export function CountUp({ value, format, ms = 700 }: { value: number; format: (n: number) => string; ms?: number }) {
  const el = useRef<HTMLSpanElement>(null)
  /** What is on screen now, so a new value counts on from there. */
  const shown = useRef(0)
  useEffect(() => {
    const node = el.current
    const start = shown.current
    if (!node) return
    const put = (v: number) => { shown.current = v; node.textContent = format(v) }
    if (reducedMotion() || start === value) { put(value); return }
    let raf = 0
    const t0 = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms)
      put(p < 1 ? start + (value - start) * (1 - Math.pow(1 - p, 3)) : value)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, format, ms])
  return <span ref={el} aria-label={format(value)}>{format(shown.current)}</span>
}

export function Wave({ bars = 26, played = 0, seed = 3 }: { bars?: number; played?: number; seed?: number }) {
  return (
    <span className="wave" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const v = 5 + Math.round(Math.abs(Math.sin((i + seed) * 1.37) + Math.sin((i + seed) * 0.53)) * 8)
        return <i key={i} className={i < played ? 'p' : ''} style={{ height: v }} />
      })}
    </span>
  )
}

/* ---------- Birth date: three taps (day, month, year) instead of typing KK.OO.YYYY ---------- */
const pad2 = (n: number | string) => String(n).padStart(2, '0')
/** Full years at a birth date (YYYY-MM-DD), counted the way the server counts the age. */
function yearsSince(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date()
  return t.getFullYear() - y - (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d) ? 1 : 0)
}
type BirthPart = 'd' | 'm' | 'y'
const BIRTH_PART: Record<BirthPart, { name: string; title: string }> = {
  d: { name: 'Kun', title: 'Kunni tanlang' },
  m: { name: 'Oy', title: 'Oyni tanlang' },
  y: { name: 'Yil', title: 'Yilni tanlang' },
}
/**
 * value / onChange use "KK.OO.YYYY"; an unpicked part stays empty (".03.1990"), which parseBirth rejects.
 * One field in three parts (day, month, year). A tap on a part opens a panel of tiles under the field; a pick moves
 * on to the next empty part, so a whole date takes three taps. A whole date shows the age under the field.
 */
export function BirthPicker({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string | null }) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<BirthPart | null>(null)
  const [d = '', m = '', y = ''] = value.split('.')
  const now = new Date()
  const years = Array.from({ length: now.getFullYear() - 1919 }, (_, i) => String(now.getFullYear() - i))
  const max = m ? new Date(+(y || 2000), +m, 0).getDate() : 31
  const set = (nd: string, nm: string, ny: string) => {
    const lim = nm ? new Date(+(ny || 2000), +nm, 0).getDate() : 31
    onChange(`${nd && +nd > lim ? pad2(lim) : nd}.${nm}.${ny}`)
  }
  const iso = parseBirth(value)
  const age = iso === null ? null : yearsSince(iso)

  /* a tap outside or Escape closes the panel */
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(null) }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(null)
      box.current?.querySelector<HTMLElement>(`[data-part="${open}"]`)?.focus()
    }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key, true) }
  }, [open])
  /* the chosen tile (or, for an empty year, the 2000s) is in the middle of the list and has the focus */
  useEffect(() => {
    const g = grid.current
    if (!open || !g) return
    const t = g.querySelector<HTMLElement>('.on') ?? g.querySelector<HTMLElement>('[data-near]') ?? g.querySelector<HTMLElement>('button')
    if (!t) return
    g.scrollTop = t.offsetTop - g.clientHeight / 2 + t.offsetHeight / 2
    t.focus({ preventScroll: true })
  }, [open])

  const vals: Record<BirthPart, string> = { d, m, y }
  const shown: Record<BirthPart, string> = { d: d ? String(+d) : '', m: MONTH_NAMES[+m - 1] ?? '', y }
  const opts: Record<BirthPart, [string, string][]> = {
    d: Array.from({ length: max }, (_, i) => [pad2(i + 1), String(i + 1)]),
    m: MONTH_NAMES.map((n, i) => [pad2(i + 1), n]),
    y: years.map(v => [v, v]),
  }
  const pick = (k: BirthPart, v: string) => {
    const next = { ...vals, [k]: v }
    set(next.d, next.m, next.y)
    /* on to the next part that is still empty, else done */
    const order: BirthPart[] = ['d', 'm', 'y']
    const after = order.slice(order.indexOf(k) + 1).find(p => !next[p]) ?? null
    setOpen(after)
    if (!after) box.current?.querySelector<HTMLElement>(`[data-part="${k}"]`)?.focus()
  }
  const part = (k: BirthPart) => {
    const v = vals[k], name = BIRTH_PART[k].name
    return (
      <button type="button" data-part={k} className={cx('bdp', v && 'on', open === k && 'op')} aria-expanded={open === k} aria-controls={open === k ? `${id}-p` : undefined}
        aria-label={`${name}: ${v ? shown[k] : 'tanlanmagan'}`} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-e` : age !== null ? `${id}-h` : undefined}
        onClick={() => setOpen(o => (o === k ? null : k))}>
        <span className="bdc">{name}</span>
        {v && <span className="bdv">{shown[k]}</span>}
      </button>
    )
  }
  return (
    <div ref={box} className={cx('fld', error && 'is-e', open && 'is-f')} role="group" aria-labelledby={`${id}-l`}>
      <span className="fl" id={`${id}-l`}>{label}</span>
      <div className="fi bday">
        <Icon name="cal" />
        {part('d')}{part('m')}{part('y')}
      </div>
      {open && (
        <div className={cx('bdpop', `bd-${open}`)} id={`${id}-p`} role="group" aria-label={BIRTH_PART[open].title}>
          <div className="bdh">
            <b>{BIRTH_PART[open].title}</b>
            <button type="button" className="bdx" aria-label="Yopish" onClick={() => setOpen(null)}><Icon name="x" size="s" /></button>
          </div>
          <div className="bdg" ref={grid}>
            {opts[open].map(([k, l]) => (
              <button key={k} type="button" className={cx(k === vals[open] && 'on')} aria-pressed={k === vals[open]} data-near={open === 'y' && k === '2000' ? '' : undefined} onClick={() => pick(open, k)}>{l}</button>
            ))}
          </div>
        </div>
      )}
      {error ? <span className="fe" id={`${id}-e`}><Icon name="alert" size="xs" />{error}</span>
        : age !== null ? <span className="fh" id={`${id}-h`}>{age < 1 ? '1 yoshga toʻlmagan' : `${age} yosh`}</span> : null}
    </div>
  )
}
