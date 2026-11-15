import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { m, useDragControls, type PanInfo } from 'motion/react'
import { useDevice } from '../lib/device'
import { SHEET_SPRING } from '../lib/motion'
import { useToast } from '../stores/app'
import { Icon } from './Icon'
import { IconButton } from './kit'

const LEAVE = { duration: 0.18, ease: [0.4, 0, 1, 1] } as const
const ENTER = { duration: 0.22, ease: [0.22, 1, 0.36, 1] } as const

/**
 * Modal on wide screens, bottom sheet on phones, side drawer when asked. Escape and the scrim close it; focus stays inside.
 * It plays its own closing animation before calling onClose, so callers keep mounting it with `{open && <Overlay />}`.
 * On phones the sheet can be pulled down by its handle or title to close.
 */
export function Overlay({ title, label, onClose, children, foot, drawer, width }: {
  title?: string; /** Accessible name when the dialog has no visible title. */ label?: string
  onClose: () => void; children: ReactNode; foot?: ReactNode; drawer?: boolean; width?: number
}) {
  const dc = useDevice()
  const box = useRef<HTMLDivElement>(null)
  const kind = dc === 'ph' ? 'sheet' : drawer ? 'drw' : ''
  const sheet = kind === 'sheet'
  const drag = useDragControls()
  const [leaving, setLeaving] = useState(false)
  const latest = useRef(onClose)
  latest.current = onClose
  const done = useRef(false)
  const finish = useCallback(() => { if (!done.current) { done.current = true; latest.current() } }, [])
  const close = useCallback(() => setLeaving(true), [])

  // Safety net: close even if the animation never reports back (e.g. the tab is hidden).
  useEffect(() => { if (!leaving) return; const t = setTimeout(finish, 400); return () => clearTimeout(t) }, [leaving, finish])

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = box.current
    const first = el?.querySelector<HTMLElement>('input,textarea,button:not([aria-label="Yopish"]),[href]')
    ;(first ?? el)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close() }
      if (e.key === 'Tab' && el) {
        const f = [...el.querySelectorAll<HTMLElement>('button:not([disabled]),input,textarea,[href],[tabindex]:not([tabindex="-1"])')]
        if (!f.length) return
        const a = f[0], z = f[f.length - 1]
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [close])

  const hidden = sheet ? { y: '100%' } : kind === 'drw' ? { x: '100%' } : { opacity: 0, scale: 0.96, y: 8 }
  const shown = sheet ? { y: 0 } : kind === 'drw' ? { x: 0 } : { opacity: 1, scale: 1, y: 0 }
  const grab = (e: PointerEvent) => { if (sheet && !(e.target as HTMLElement).closest('button')) drag.start(e) }
  const dragEnd = (_: unknown, i: PanInfo) => { if (i.offset.y > 90 || i.velocity.y > 500) close() }

  return (
    <m.div className={`ovl ${kind}`} initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1 }} transition={leaving ? LEAVE : ENTER}
      onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
      <m.div className="mdl" ref={box} role="dialog" aria-modal="true" aria-label={title ?? label} tabIndex={-1}
        style={width ? ({ '--mdw': width + 'px' } as CSSProperties) : undefined}
        initial={hidden} animate={leaving ? hidden : shown} transition={leaving ? LEAVE : kind ? SHEET_SPRING : ENTER}
        onAnimationComplete={() => { if (leaving) finish() }}
        drag={sheet ? 'y' : false} dragListener={false} dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 1 }} onDragEnd={dragEnd}>
        {sheet && <div className="grab" onPointerDown={grab} aria-hidden="true"><i /></div>}
        {title && <div className="mh" onPointerDown={grab}><b className="h2">{title}</b><IconButton icon="x" label="Yopish" onClick={close} /></div>}
        <div className="mb">{children}</div>
        {foot && <div className="mf">{foot}</div>}
      </m.div>
    </m.div>
  )
}

export function Toast() {
  const text = useToast(s => s.text)
  const tone = useToast(s => s.tone)
  if (!text) return null
  return (
    <div className={`toast ${tone}`} role={tone === 'bad' ? 'alert' : 'status'} aria-live={tone === 'bad' ? 'assertive' : 'polite'}>
      <Icon name={tone === 'bad' ? 'alert' : tone === 'info' ? 'info' : 'check'} size="s" />{text}
    </div>
  )
}
