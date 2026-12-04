import { useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { BackButton } from './lib/BackButton'
import { NotifyTaps } from './lib/notify'
import { useDevice } from './lib/device'
import { IS_APP } from './lib/platform'
import { TG, TG_KIND, useTgGate } from './lib/telegram'
import { useTheme } from './lib/theme'
import { AdminDashboard, AdminDoctors, AdminPatients, AdminPayments, AdminProfile, AdminServices } from './pages/admin'
import { AdminVideoSectionPage, AdminVideoSections } from './pages/adminVideos'
import { AdminLogin, Login, Register, Reset, StaffLogin } from './pages/auth'
import { Chat } from './pages/chat'
import { ConsultationDetail, Consultations } from './pages/consultations'
import { DoctorNotifications, DoctorProfile } from './pages/doctor/account'
import { DoctorDialogs } from './pages/doctor/dialogs'
import { PaymentReviews } from './pages/doctor/payments'
import { Registry } from './pages/doctor/registry'
import { Schedule } from './pages/doctor/schedule'
import { Workplace } from './pages/doctor/work'
import { Home } from './pages/home'
import { ClinicVisit, DoctorPage, Doctors, Notifications, Profile, PushPrompt } from './pages/misc'
import { NewConsultation, PaymentResult } from './pages/newConsultation'
import { ConsultationPay } from './pages/pay'
import { RecordPage, Records } from './pages/records'
import { TgGateScreen, TgLink, TgOutside } from './pages/telegram'
import { VideoPay } from './pages/videoPay'
import { VideoSectionPage, VideoSections, VideoWatch } from './pages/videos'
import { useAuth, useData, type Role } from './stores/app'
import { useDoctor } from './stores/doctor'
import { IconSprite } from './ui/Icon'
import { Toast } from './ui/Overlay'

const HOME: Record<Role, string> = { patient: '/', doctor: '/doctor', admin: '/admin' }

/** Patient pages: a guest goes to the patient login, a doctor to the workplace. */
function Private({ children }: { children: ReactNode }) {
  const status = useAuth(s => s.status)
  const role = useAuth(s => s.role)
  const loc = useLocation()
  if (status === 'guest') return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (role !== 'patient') return <Navigate to={HOME[role ?? 'doctor']} replace />
  return <>{children}</>
}
/** Doctor pages: a guest goes to the staff login, a patient home. */
function DoctorOnly({ children }: { children: ReactNode }) {
  const status = useAuth(s => s.status)
  const role = useAuth(s => s.role)
  if (status === 'guest') return <Navigate to="/staff/login" replace />
  if (role !== 'doctor') return <Navigate to="/" replace />
  return <>{children}</>
}
/** Admin pages: a guest goes to the admin login, anyone else to their own home. */
function AdminOnly({ children }: { children: ReactNode }) {
  const status = useAuth(s => s.status)
  const role = useAuth(s => s.role)
  if (status === 'guest') return <Navigate to="/admin/login" replace />
  if (role !== 'admin') return <Navigate to={HOME[role ?? 'patient']} replace />
  return <>{children}</>
}
function GuestOnly({ children }: { children: ReactNode }) {
  const status = useAuth(s => s.status)
  const role = useAuth(s => s.role)
  if (status === 'in') return <Navigate to={HOME[role ?? 'patient']} replace />
  return <>{children}</>
}
function Fallback() {
  const status = useAuth(s => s.status)
  const role = useAuth(s => s.role)
  return <Navigate to={status === 'in' && role ? HOME[role] : '/login'} replace />
}

export default function App() {
  const dc = useDevice()
  const theme = useTheme()
  const status = useAuth(s => s.status)
  const role = useAuth(s => s.role)
  const boot = useAuth(s => s.boot)
  const gate = useTgGate(s => s.gate)
  useEffect(() => { if (!TG_KIND || TG) boot() }, [boot])
  useEffect(() => {
    if (status !== 'in' || role === 'admin') return
    const d = useData.getState()
    d.loadUnread()
    if (role === 'patient') d.loadConsultations()
    if (role === 'doctor') useDoctor.getState().load()
  }, [status, role])
  /* Telegram Mini App (lib/telegram.ts): /tg/... outside Telegram, or an open that could not sign in */
  const tgScreen = TG_KIND && !TG ? <TgOutside /> : TG && status === 'guest' && (gate === 'reopen' || gate === 'error') ? <TgGateScreen /> : null
  return (
    <div className={`viewport ${dc}${theme === 'dark' ? ' dark' : ''}${TG ? ' tg' : ''}`}>
      <IconSprite />
      <NotifyTaps />
      <BackButton home={status === 'in' && role ? HOME[role] : '/login'} />
      {tgScreen ?? (status === 'unknown' ? null : (
        <Routes>
          {/* inside the Mini App both sign-in pages are the Telegram one: the password once, then Telegram is linked */}
          <Route path="/login" element={<GuestOnly>{TG ? <TgLink /> : <Login />}</GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
          <Route path="/reset" element={<GuestOnly><Reset /></GuestOnly>} />
          <Route path="/staff/login" element={<GuestOnly>{TG ? <TgLink /> : <StaffLogin />}</GuestOnly>} />
          {/* Admin works on the website only; the phone app and the Telegram Mini App leave these pages out. */}
          {!IS_APP && !TG && <>
            <Route path="/admin/login" element={<GuestOnly><AdminLogin /></GuestOnly>} />
            <Route path="/admin" element={<AdminOnly><AdminDashboard /></AdminOnly>} />
            <Route path="/admin/doctors" element={<AdminOnly><AdminDoctors /></AdminOnly>} />
            <Route path="/admin/patients" element={<AdminOnly><AdminPatients /></AdminOnly>} />
            <Route path="/admin/payments" element={<AdminOnly><AdminPayments /></AdminOnly>} />
            <Route path="/admin/services" element={<AdminOnly><AdminServices /></AdminOnly>} />
            <Route path="/admin/videos" element={<AdminOnly><AdminVideoSections /></AdminOnly>} />
            <Route path="/admin/videos/:sid" element={<AdminOnly><AdminVideoSectionPage /></AdminOnly>} />
            <Route path="/admin/profile" element={<AdminOnly><AdminProfile /></AdminOnly>} />
          </>}
          <Route path="/" element={<Private><Home /></Private>} />
          <Route path="/push" element={<Private><PushPrompt /></Private>} />
          <Route path="/new" element={<Private><NewConsultation /></Private>} />
          <Route path="/pay/:id" element={<Private><PaymentResult /></Private>} />
          <Route path="/consultations" element={<Private><Consultations /></Private>} />
          <Route path="/consultations/:id" element={<Private><ConsultationDetail /></Private>} />
          <Route path="/consultations/:id/chat" element={<Private><Chat /></Private>} />
          <Route path="/consultations/:id/pay" element={<Private><ConsultationPay /></Private>} />
          <Route path="/records" element={<Private><Records /></Private>} />
          <Route path="/records/:id" element={<Private><RecordPage /></Private>} />
          <Route path="/clinic/:id" element={<Private><ClinicVisit /></Private>} />
          <Route path="/notifications" element={<Private><Notifications /></Private>} />
          <Route path="/doctors" element={<Private><Doctors /></Private>} />
          <Route path="/doctors/:id" element={<Private><DoctorPage /></Private>} />
          <Route path="/profile" element={<Private><Profile /></Private>} />
          <Route path="/videos" element={<Private><VideoSections /></Private>} />
          <Route path="/videos/:sid" element={<Private><VideoSectionPage /></Private>} />
          <Route path="/videos/:sid/pay" element={<Private><VideoPay /></Private>} />
          <Route path="/videos/:sid/:vid" element={<Private><VideoWatch /></Private>} />
          <Route path="/doctor" element={<DoctorOnly><Workplace view="queue" /></DoctorOnly>} />
          <Route path="/doctor/active" element={<DoctorOnly><Workplace view="active" /></DoctorOnly>} />
          <Route path="/doctor/c/:id" element={<DoctorOnly><Workplace view="case" /></DoctorOnly>} />
          <Route path="/doctor/payments" element={<DoctorOnly><PaymentReviews /></DoctorOnly>} />
          <Route path="/doctor/payments/:id" element={<DoctorOnly><PaymentReviews /></DoctorOnly>} />
          <Route path="/doctor/schedule" element={<DoctorOnly><Schedule /></DoctorOnly>} />
          <Route path="/doctor/registry" element={<DoctorOnly><Registry /></DoctorOnly>} />
          <Route path="/doctor/notifications" element={<DoctorOnly><DoctorNotifications /></DoctorOnly>} />
          <Route path="/doctor/profile" element={<DoctorOnly><DoctorProfile /></DoctorOnly>} />
          <Route path="*" element={<Fallback />} />
        </Routes>
      ))}
      {status === 'in' && role === 'doctor' && <DoctorDialogs />}
      <Toast />
    </div>
  )
}
