import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { m } from 'motion/react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { doctorSub } from '../lib/doctor'
import { useDevice, type DeviceClass } from '../lib/device'
import { initials } from '../lib/format'
import { enterPage, SPRING } from '../lib/motion'
import { useStickToBottom } from '../lib/stickBottom'
import { useAuth, useData } from '../stores/app'
import { useDoctor } from '../stores/doctor'
import { Icon, Spike, type IconName } from '../ui/Icon'
import { Face, IconButton } from '../ui/kit'

/** path, label, icon, and a shorter label for the phone tab bar when the full one does not fit five tabs */
type NavItem = [string, string, IconName, string?]

/** The highlight behind the active menu item; it slides to the next item instead of jumping. */
function Pill({ on, group }: { on: boolean; group: string }) {
  return on ? <m.i className="npill" layoutId={group} transition={SPRING} aria-hidden="true" /> : null
}
const PATIENT_NAV: NavItem[] = [['/', 'Asosiy', 'home'], ['/consultations', 'Konsultatsiyalar', 'chat', 'Suhbatlar'], ['/records', 'Xulosalar', 'doc'], ['/videos', 'Videolar', 'video'], ['/profile', 'Profil', 'user']]
/** The doctor's menu: four tabs on the phone, three rail items on wider screens (prototype NAV.docPh / docLp). */
/* receipts: the chief in manual payment mode also checks payment receipts (a fifth tab, a fourth rail item) */
const RECEIPTS: NavItem = ['/doctor/payments', 'Cheklar', 'card']
function doctorNav(dc: DeviceClass, chief: boolean, receipts = false): NavItem[] {
  if (dc === 'ph') return [['/doctor', chief ? 'Navbat' : 'Yoʻnaltirilgan', 'queue'], ...(receipts ? [RECEIPTS] : []), ['/doctor/active', 'Suhbatlar', 'chat'], ['/doctor/schedule', 'Klinika', 'cal'], ['/doctor/registry', 'Reyestr', 'grid']]
  return [['/doctor', 'Konsultatsiyalar', 'queue'], ...(receipts ? [RECEIPTS] : []), ['/doctor/schedule', 'Klinika jadvali', 'cal'], ['/doctor/registry', 'Reyestr', 'grid']]
}
/** The clinic admin: six sections, the same on every screen. */
const ADMIN_NAV: NavItem[] = [['/admin', 'Panel', 'grid'], ['/admin/doctors', 'Shifokorlar', 'users'], ['/admin/patients', 'Bemorlar', 'user'], ['/admin/payments', 'Toʻlovlar', 'card'], ['/admin/services', 'Xizmatlar', 'tag'], ['/admin/videos', 'Videolar', 'video']]
function adminKey(path: string) { return ADMIN_NAV.slice(1).find(([to]) => path.startsWith(to))?.[0] ?? (path === '/admin' ? '/admin' : '') }
/** Which tab a route belongs to (the prototype's navKey). */
function patientKey(path: string) {
  if (path.startsWith('/consultations') || path.startsWith('/clinic')) return '/consultations'
  if (path.startsWith('/records')) return '/records'
  if (path.startsWith('/videos')) return '/videos'
  if (path.startsWith('/profile')) return '/profile'
  if (path === '/' || path.startsWith('/new') || path.startsWith('/pay')) return '/'
  return ''
}
function doctorKey(path: string, dc: DeviceClass) {
  if (path.startsWith('/doctor/payments')) return '/doctor/payments'
  if (path.startsWith('/doctor/schedule')) return '/doctor/schedule'
  if (path.startsWith('/doctor/registry')) return '/doctor/registry'
  if (path.startsWith('/doctor/notifications') || path.startsWith('/doctor/profile')) return ''
  if (dc === 'ph' && (path.startsWith('/doctor/active') || path.startsWith('/doctor/c/'))) return '/doctor/active'
  return path.startsWith('/doctor') ? '/doctor' : ''
}

/** Who is signed in, and where their menu points. */
function useWho() {
  const dc = useDevice()
  const role = useAuth(s => s.role)
  const me = useAuth(s => s.me)
  const doctor = useAuth(s => s.doctor)
  const admin = useAuth(s => s.admin)
  /* the chief's receipts: the section shows once the list was read (manual mode), with a dot while some wait */
  const reviews = useDoctor(s => s.reviews)
  if (role === 'admin') {
    return {
      nav: ADMIN_NAV, key: adminKey, name: admin?.full_name ?? '', ini: admin ? initials(admin.full_name) : '', sub: 'Administrator',
      notifications: null, profile: '/admin/profile', login: '/admin/login',
    }
  }
  if (role === 'doctor') {
    return {
      nav: doctorNav(dc, !!doctor?.is_chief, !!doctor?.is_chief && reviews !== null), key: (p: string) => doctorKey(p, dc),
      dot: { '/doctor/payments': !!reviews?.length } as Record<string, boolean>,
      name: doctor?.full_name ?? '', ini: doctor ? initials(doctor.full_name) : '', img: doctor?.image ?? null, sub: doctor ? doctorSub(doctor) : '',
      notifications: '/doctor/notifications' as string | null, profile: '/doctor/profile', login: '/staff/login',
    }
  }
  return {
    nav: PATIENT_NAV, key: patientKey,
    name: me?.full_name ?? '', ini: me ? initials(me.full_name) : '', sub: 'Bemor',
    notifications: '/notifications' as string | null, profile: '/profile', login: '/login',
  }
}

export interface ShellOpts {
  title?: ReactNode
  sub?: string
  back?: string
  right?: ReactNode
  noTab?: boolean
  noHdr?: boolean
  foot?: ReactNode
  /** Fixed-height main (chat): children manage their own scroll. */
  fix?: boolean
  /** Keep the scroll pinned to the bottom (phone chat). */
  end?: boolean
  endKey?: unknown
}

export function Shell({ children, ...o }: ShellOpts & { children: ReactNode }) {
  const dc = useDevice()
  const main = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const who = useWho()
  const tab = who.nav.findIndex(([to]) => to === who.key(pathname))
  useLayoutEffect(() => { enterPage(main.current, pathname, tab) }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!o.end) main.current?.scrollTo(0, 0) }, [pathname, o.end])
  useLayoutEffect(() => { if (o.end && main.current) main.current.scrollTop = main.current.scrollHeight }, [o.end, o.endKey])
  useStickToBottom(main, !!o.end, o.endKey)
  if (dc === 'ph') {
    const tab = !o.noTab
    return (
      <div className={`app ph${tab ? ' has-tab' : ''}`}>
        {!o.noHdr && <Header {...o} />}
        <m.main className={`main${o.fix ? ' fix' : ''}`} ref={main} id="main" layoutScroll>{children}</m.main>
        {o.foot}
        {tab && <TabBar />}
      </div>
    )
  }
  return (
    <div className="app row wide">
      <Rail />
      <div className="colx">
        <m.main className={`main${o.fix ? ' fix' : ''}`} ref={main} id="main" layoutScroll>{children}</m.main>
      </div>
    </div>
  )
}

function Header({ title, sub, back, right }: ShellOpts) {
  const nav = useNavigate()
  const unread = useData(s => s.unread)
  const who = useWho()
  const r = right !== undefined ? right : (
    <>
      {who.notifications && <IconButton icon="bell" label="Bildirishnomalar" dot={unread > 0} onClick={() => nav(who.notifications!)} />}
      <button type="button" className="av sm" onClick={() => nav(who.profile)} aria-label="Profil">{who.img ? <Face src={who.img} name={who.name} /> : who.ini}</button>
    </>
  )
  return (
    <header className="hdr">
      {back ? (
        <>
          <IconButton icon="back" label="Orqaga" onClick={() => (back === '-1' ? nav(-1) : nav(back))} />
          <div className="tt">{title}{sub && <small>{sub}</small>}</div>
        </>
      ) : (
        <div className="sp"><span className="bB"><Spike />Dr Nazirjonov</span></div>
      )}
      {r}
    </header>
  )
}

function TabBar() {
  const { pathname } = useLocation()
  const who = useWho()
  const k = who.key(pathname)
  return (
    <nav className="tabbar" aria-label="Asosiy menyu">
      {who.nav.map(([to, label, ic, short]) => (
        <NavLink key={to} to={to} className={to === k ? 'on' : ''} aria-current={to === k ? 'page' : undefined} aria-label={short ? label : undefined}>
          <Pill on={to === k} group="tab-pill" /><Icon name={ic} />{who.dot?.[to] && <i className="dot" />}<span>{short ?? label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

function Rail() {
  const { pathname } = useLocation()
  const who = useWho()
  const k = who.key(pathname)
  const unread = useData(s => s.unread)
  const logout = useAuth(s => s.logout)
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <aside className="rail" aria-label="Asosiy menyu">
      <span className="lg"><Spike /></span>
      {who.nav.map(([to, label, ic]) => (
        <NavLink key={to} to={to} className={to === k ? 'on' : ''} aria-current={to === k ? 'page' : undefined}><Pill on={to === k} group="rail-pill" /><Icon name={ic} />{who.dot?.[to] && <i className="dot" />}<span>{label}</span></NavLink>
      ))}
      <div className="bot">
        {who.notifications && <NavLink to={who.notifications} className={pathname.startsWith(who.notifications) ? 'on' : ''}><Pill on={pathname.startsWith(who.notifications)} group="rail-pill" /><Icon name="bell" />{unread > 0 && <i className="dot" />}<span>Xabarlar</span></NavLink>}
        <span className="dd" ref={menu}>
          <button type="button" className="av sm" aria-label="Profil menyusi" aria-expanded={open} onClick={() => setOpen(o => !o)}>{who.img ? <Face src={who.img} name={who.name} /> : who.ini}</button>
          {open && (
            <div className="menu r" role="menu">
              <div style={{ padding: '10px 12px' }}><b>{who.name}</b><div className="xs mu2">{who.sub}</div></div>
              <hr />
              <button type="button" role="menuitem" onClick={() => { setOpen(false); nav(who.profile) }}><Icon name="user" size="s" />Profil</button>
              {who.notifications && <button type="button" role="menuitem" onClick={() => { setOpen(false); nav(who.notifications!) }}><Icon name="bell" size="s" />Bildirishnomalar</button>}
              <hr />
              <button type="button" role="menuitem" onClick={async () => { setOpen(false); const to = who.login; await logout(); nav(to) }}><Icon name="out" size="s" />Chiqish</button>
            </div>
          )}
        </span>
      </div>
    </aside>
  )
}
