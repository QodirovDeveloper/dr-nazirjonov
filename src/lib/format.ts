/* Content rules from the Design System README: 120 000 soʻm, 12.11.2026, 10:05, № 2026-000124. */

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const MON3 = ['YAN', 'FEV', 'MAR', 'APR', 'MAY', 'IYN', 'IYL', 'AVG', 'SEN', 'OKT', 'NOY', 'DEK']
export const WEEKDAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba']
export const DW = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']
export const MONTH_NAMES = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']

const pad = (n: number) => String(n).padStart(2, '0')

export function num(n: number) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') }
export function som(tiyin: number) { return num(tiyin / 100) + ' soʻm' }
export function date(iso: string) { const d = new Date(iso); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` }
export function shortDate(iso: string) { const d = new Date(iso); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}` }
export function time(iso: string) { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
export function dateTime(iso: string) { return `${date(iso)}, ${time(iso)}` }
export function longDate(iso: string) { const d = new Date(iso); return `${d.getDate()}-${MONTHS[d.getMonth()]}` }
export function weekday(iso: string) { const d = new Date(iso); return WEEKDAYS[(d.getDay() + 6) % 7] }
export function mon3(iso: string) { return MON3[new Date(iso).getMonth()] }
export function isToday(iso: string) { return new Date(iso).toDateString() === new Date().toDateString() }
export function isTomorrow(iso: string) { const t = new Date(); t.setDate(t.getDate() + 1); return new Date(iso).toDateString() === t.toDateString() }

/** "Bugun", "Kecha" or the date, for list stamps and chat day dividers. */
export function dayLabel(iso: string) {
  const d = new Date(iso), y = new Date(); y.setDate(y.getDate() - 1)
  if (isToday(iso)) return 'Bugun'
  if (d.toDateString() === y.toDateString()) return 'Kecha'
  return date(iso)
}
export function stamp(iso: string) { return isToday(iso) ? time(iso) : shortDate(iso) }

/** +998 90 000 45 67, joined by no-break spaces: a narrow phone or a large font moves the whole number to the next
 *  line instead of leaving «+998» at the end of one line and the digits on the next. Display only (copy uses the raw phone). */
export function phone(p: string) {
  const d = p.replace(/\D/g, '').replace(/^998/, '')
  return ['+998', d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ')
}
/** Local part typed by the user (9 digits) → +998XXXXXXXXX */
export function toE164(local: string) { return '+998' + local.replace(/\D/g, '').slice(-9) }
export function localDigits(p: string) { return p.replace(/\D/g, '').replace(/^998/, '') }
export function formatLocal(digits: string) {
  const d = digits.replace(/\D/g, '').slice(0, 9)
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ')
}

export function bytes(n: number) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB' }
export function duration(s: number) { return `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}` }
/** Minutes as a short span: 45 daq, 3 soat 20 daq, 1 kun 4 soat, 9 kun. */
export function minutes(m: number) {
  m = Math.max(0, Math.round(m))
  if (m < 60) return `${m} daq`
  if (m < 1440) { const h = Math.floor(m / 60), r = m % 60; return r ? `${h} soat ${r} daq` : `${h} soat` }
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60)
  return d < 7 && h ? `${d} kun ${h} soat` : `${d} kun`
}
export function countdown(ms: number) { const m = Math.max(0, Math.floor(ms / 60000)); return `${Math.floor(m / 60)}:${pad(m % 60)}` }

/** KK.OO.YYYY → YYYY-MM-DD (null when the date is not real) */
export function parseBirth(s: string): string | null {
  const m = s.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/)
  if (!m) return null
  const [, dd, mm, yy] = m
  const d = new Date(`${yy}-${mm}-${dd}T00:00:00`)
  if (isNaN(d.getTime()) || d.getDate() !== +dd || d > new Date() || +yy < 1900) return null
  return `${yy}-${mm}-${dd}`
}
export function birthText(isoDate: string) { const [y, m, d] = isoDate.split('-'); return `${d}.${m}.${y}` }
export function initials(name: string) {
  const w = name.replace(/^Dr\s+/, 'D ').split(/\s+/).filter(Boolean)
  return ((w[0]?.[0] ?? '') + (w[1]?.[0] ?? '')).toUpperCase()
}
export function firstName(full: string) { const w = full.split(/\s+/); return w[1] ?? w[0] }
