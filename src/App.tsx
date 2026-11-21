import { useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { BackButton } from './lib/BackButton'
import { NotifyTaps } from './lib/notify'
import { useDevice } from './lib/device'
import { IS_APP } from './lib/platform'
import { useTheme } from './lib/theme'
import { AdminDashboard, AdminDoctors, AdminPatients, AdminPayments, AdminProfile, AdminServices } from './pages/admin'
import { AdminVideoSectionPage, AdminVideoSections } from './pages/adminVideos'
import { AdminLogin, Login, Register, Reset, StaffLogin } from './pages/auth'
import { Chat } from './pages/chat'
import { ConsultationDetail, Consultations } from './pages/consultations'
import { DoctorNotifications, DoctorProfile } from './pages/doctor/account'
import { DoctorDialogs } from './pages/doctor/dialogs'
import { Registry } from './pages/doctor/registry'
import { Schedule } from './pages/doctor/schedule'
import { Workplace } from './pages/doctor/work'
import { Home } from './pages/home'
import { ClinicVisit, DoctorPage, Doctors, Notifications, Profile, PushPrompt } from './pages/misc'
import { NewConsultation, PaymentResult } from './pages/newConsultation'
import { RecordPage, Records } from './pages/records'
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
  useEffect(() => { boot() }, [boot])
  useEffect(() => {
    if (status !== 'in' || role === 'admin') return
    const d = useData.getState()
    d.loadUnread()
    if (role === 'patient') d.loadConsultations()
    if (role === 'doctor') useDoctor.getState().load()
  }, [status, role])
  return (
    <div className={`viewport ${dc}${theme === 'dark' ? ' dark' : ''}`}>
      <IconSprite />
      <NotifyTaps />
      <BackButton home={status === 'in' && role ? HOME[role] : '/login'} />
      {status === 'unknown' ? null : (
        <Routes>
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
          <Route path="/reset" element={<GuestOnly><Reset /></GuestOnly>} />
          <Route path="/staff/login" element={<GuestOnly><StaffLogin /></GuestOnly>} />
          {/* Admin works on the website only; the phone app leaves these pages out. */}
          {!IS_APP && <>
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
          <Route path="/records" element={<Private><Records /></Private>} />
          <Route path="/records/:id" element={<Private><RecordPage /></Private>} />
          <Route path="/clinic/:id" element={<Private><ClinicVisit /></Private>} />
          <Route path="/notifications" element={<Private><Notifications /></Private>} />
          <Route path="/doctors" element={<Private><Doctors /></Private>} />
          <Route path="/doctors/:id" element={<Private><DoctorPage /></Private>} />
          <Route path="/profile" element={<Private><Profile /></Private>} />
          <Route path="/videos" element={<Private><VideoSections /></Private>} />
          <Route path="/videos/:sid" element={<Private><VideoSectionPage /></Private>} />
          <Route path="/videos/:sid/:vid" element={<Private><VideoWatch /></Private>} />
          <Route path="/doctor" element={<DoctorOnly><Workplace view="queue" /></DoctorOnly>} />
          <Route path="/doctor/active" element={<DoctorOnly><Workplace view="active" /></DoctorOnly>} />
          <Route path="/doctor/c/:id" element={<DoctorOnly><Workplace view="case" /></DoctorOnly>} />
          <Route path="/doctor/schedule" element={<DoctorOnly><Schedule /></DoctorOnly>} />
          <Route path="/doctor/registry" element={<DoctorOnly><Registry /></DoctorOnly>} />
          <Route path="/doctor/notifications" element={<DoctorOnly><DoctorNotifications /></DoctorOnly>} />
          <Route path="/doctor/profile" element={<DoctorOnly><DoctorProfile /></DoctorOnly>} />
          <Route path="*" element={<Fallback />} />
        </Routes>
      )}
      {status === 'in' && role === 'doctor' && <DoctorDialogs />}
      <Toast />
    </div>
  )
}
