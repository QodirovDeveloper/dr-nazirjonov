/* The diagnosis in the record form: one search field instead of typing the ICD-10 code by hand.
   The doctor types a few letters of the name (or of the code) and taps a line: the code and the text fill themselves,
   the text stays editable. The doctor's last choices on this device show as buttons. A diagnosis that is not in the
   list (lib/icd10.ts) is written by hand, and "Kodni qoʻlda kiritish" opens a small code field. */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Dx } from '../../lib/icd10'
import { Icon } from '../../ui/Icon'

const RECENT_KEY = 'drn-dx-recent'
const norm = (s: string) => s.toLowerCase().replace(/[ʻʼ'`’‘]/g, '').replace(/\s+/g, ' ').trim()
function readRecent(): [string, string][] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is [string, string] => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string').slice(0, 8) : []
  } catch { return [] }
}
function remember(code: string, text: string) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([[code, text], ...readRecent().filter(([c]) => c !== code)].slice(0, 8))) } catch { /* private mode */ }
}

/** Code prefix first ("g44" → G44.x); then the query as whole words: at the start of the name ("bel" → "Bel ogʻrigʻi"
 *  before "Bell falaji"), then anywhere in it ("bosh" → "Klaster bosh ogʻrigʻi" before "Boshqa …"); then any name start;
 *  then names (or the extra words) that hold every word. Within a rank the list's own order stays: the commoner
 *  diagnosis of a group comes first there. */
export function searchDx(list: readonly Dx[], q: string, limit = 8): Dx[] {
  const n = norm(q)
  if (!n) return []
  const codeQ = n.replace(/[\s.]/g, '').toUpperCase()
  const words = n.split(' ')
  const whole = new RegExp(`(^|[\\s,(-])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[\\s,)-])`)
  const hits: [number, Dx][] = []
  for (const d of list) {
    const name = norm(d[1])
    const at = name.search(whole)
    const rank = d[0].replace('.', '').startsWith(codeQ) ? 0
      : at === 0 ? 1
        : at > 0 ? 2
          : name.startsWith(n) ? 3
            : words.every(w => name.includes(w)) ? 4
              : words.every(w => name.includes(w) || norm(d[2] ?? '').includes(w)) ? 5 : -1
    if (rank >= 0) hits.push([rank, d])
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, limit).map(h => h[1])
}

export function DiagnosisField({ code, text, onChange }: { code: string; text: string; onChange: (p: { diagnosis_code?: string; diagnosis_text?: string }) => void }) {
  const [list, setList] = useState<readonly Dx[] | null>(null)
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const [manual, setManual] = useState(false)
  const [recent, setRecent] = useState(readRecent)
  const input = useRef<HTMLInputElement>(null)
  /* the list closes a moment after the field loses focus (so a tap on a line still counts); coming back cancels that */
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const reopen = () => { clearTimeout(blurTimer.current); setOpen(true) }
  useEffect(() => () => clearTimeout(blurTimer.current), [])
  const lid = useId()
  /* the list is a separate chunk, loaded only when a record form opens */
  useEffect(() => { let alive = true; void import('../../lib/icd10').then(m => { if (alive) setList(m.ICD10) }); return () => { alive = false } }, [])
  const hits = useMemo(() => (list && open ? searchDx(list, text) : []), [list, open, text])
  const show = open && hits.length > 0
  /* Android and Telegram back buttons send Escape: an open list closes first */
  useEffect(() => {
    if (!show) return
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [show])
  const pick = (c: string, t: string) => {
    onChange({ diagnosis_code: c, diagnosis_text: t })
    remember(c, t); setRecent(readRecent()); setOpen(false); setManual(false)
  }
  const type = (v: string) => {
    /* emptied: the code goes too, a new search starts */
    onChange(v.trim() ? { diagnosis_text: v } : { diagnosis_text: v, diagnosis_code: '' })
    reopen(); setHi(0)
  }
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!show) { if (e.key === 'ArrowDown') { e.preventDefault(); reopen() } return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => (h + 1) % hits.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => (h - 1 + hits.length) % hits.length) }
    else if (e.key === 'Enter') { e.preventDefault(); const d = hits[hi]; if (d) pick(d[0], d[1]) }
  }
  const showRecent = !text.trim() && !code && recent.length > 0
  const canManual = !code && !!text.trim() && !show
  return (
    <div className="fld">
      <label className="fl" htmlFor={`${lid}-i`}>Tashxis</label>
      <div className="dd dx">
        <span className="fi">
          {code && !manual ? (
            <span className="dxc num">{code}
              <button type="button" aria-label="Kodni olib tashlash" onMouseDown={e => e.preventDefault()} onClick={() => { onChange({ diagnosis_code: '' }); input.current?.focus(); reopen() }}><Icon name="x" size="xs" /></button>
            </span>
          ) : <Icon name="search" size="s" />}
          <input ref={input} id={`${lid}-i`} value={text} onChange={e => type(e.target.value)} onKeyDown={keys}
            onFocus={reopen} onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150) }}
            placeholder="Tashxis nomi yoki kodi: migren, G43…" autoComplete="off"
            role="combobox" aria-expanded={show} aria-controls={`${lid}-l`} aria-autocomplete="list" />
        </span>
        {show && (
          <div className="menu dxm" role="listbox" id={`${lid}-l`} aria-label="Tashxislar">
            {hits.map((d, i) => (
              <button key={d[0]} type="button" role="option" aria-selected={i === hi} className={i === hi ? 'hi' : undefined}
                onMouseDown={e => e.preventDefault()} onClick={() => pick(d[0], d[1])}>
                <b className="num">{d[0]}</b><span>{d[1]}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {showRecent && (
        <div className="dxr" aria-label="Oxirgi tashxislar">
          {recent.slice(0, 6).map(([c, t]) => <button key={c} type="button" onClick={() => pick(c, t)}><b className="num">{c}</b>{t}</button>)}
        </div>
      )}
      {manual && (
        <span className="fi" style={{ maxWidth: 220 }}>
          <input value={code} onChange={e => onChange({ diagnosis_code: e.target.value.toUpperCase().replace(/[^A-Z0-9.]/g, '').slice(0, 8) })}
            placeholder="Kod, masalan G44.2" aria-label="Tashxis kodi" autoComplete="off" autoFocus />
        </span>
      )}
      <span className="fh">
        {manual ? 'Kod qoʻlda yoziladi. Roʻyxatdan tanlasangiz, kod oʻzi almashadi.'
          : code ? 'Matnni oʻzgartirsangiz ham kod qoladi. Boshqa tashxis uchun kodni × bilan olib tashlang.'
            : canManual ? <>Roʻyxatda topilmadimi? <button type="button" className="lnk" onClick={() => setManual(true)}>Kodni qoʻlda kiritish</button></>
              : 'Nomini yoki kodini yozing va roʻyxatdan tanlang: kod oʻzi qoʻyiladi.'}
      </span>
    </div>
  )
}
