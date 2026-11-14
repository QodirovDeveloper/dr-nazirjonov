import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { useDevice } from '../lib/device'
import { useToast } from '../stores/app'
import { Icon } from './Icon'
import { IconButton } from './kit'

/** Modal on wide screens, bottom sheet on phones, side drawer when asked. Escape and the scrim close it; focus stays inside. */
export function Overlay({ title, label, onClose, children, foot, drawer, width }: {
  title?: string; /** Accessible name when the dialog has no visible title. */ label?: string
  onClose: () => void; children: ReactNode; foot?: ReactNode; drawer?: boolean; width?: number
}) {
  const dc = useDevice()
  const box = useRef<HTMLDivElement>(null)
  const kind = dc === 'ph' ? 'sheet' : drawer ? 'drw' : ''
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = box.current
    const first = el?.querySelector<HTMLElement>('input,textarea,button:not([aria-label="Yopish"]),[href]')
    ;(first ?? el)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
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
  }, [onClose])
  return (
    <div className={`ovl ${kind}`} onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="mdl" ref={box} role="dialog" aria-modal="true" aria-label={title ?? label} tabIndex={-1} style={width ? ({ '--mdw': width + 'px' } as CSSProperties) : undefined}>
        {title && <div className="mh"><b className="h2">{title}</b><IconButton icon="x" label="Yopish" onClick={onClose} /></div>}
        <div className="mb">{children}</div>
        {foot && <div className="mf">{foot}</div>}
      </div>
    </div>
  )
}

export function Toast() {
  const text = useToast(s => s.text)
  if (!text) return null
  return <div className="toast" role="status" aria-live="polite"><Icon name="check" size="s" />{text}</div>
}
