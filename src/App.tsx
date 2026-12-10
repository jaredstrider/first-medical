import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { TourProvider } from './tour/Tour'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Patients from './pages/Patients'
import PatientForm from './pages/PatientForm'
import PatientDetail from './pages/PatientDetail'
import Library from './pages/Library'
import CalendarSync from './pages/CalendarSync'
import Admin from './pages/Admin'
import Install from './pages/Install'
import HowTo from './pages/HowTo'
import Pending from './pages/Pending'
import AccountCheck from './pages/AccountCheck'

function Shell() {
  const { session, profile, loading, profileError } = useAuth()
  const location = useLocation()
  if (loading) return <div className="flex min-h-screen items-center justify-center text-slate-400">Loading…</div>
  if (!session) {
    // the install guide is open to everyone, so people can set up their phone before signing in
    if (location.pathname === '/install') {
      return (
        <div className="min-h-screen px-4 py-8">
          <Install signedIn={false} />
        </div>
      )
    }
    // the training videos are open to everyone too, so new staff can watch before they sign up
    if (location.pathname === '/how-to') {
      return (
        <div className="min-h-screen px-4 py-8">
          <HowTo signedIn={false} />
        </div>
      )
    }
    return <Login />
  }
  // the app renders only for a known, active profile: unknown state = retry screen, never the app
  if (!profile) return <AccountCheck failed={profileError} />
  // non-First Medical sign-ups wait here until an admin switches them on (the database also blocks them)
  if (!profile.active) {
    if (location.pathname === '/how-to') {
      return (
        <div className="min-h-screen px-4 py-8">
          <HowTo signedIn={false} />
        </div>
      )
    }
    return <Pending />
  }
  return (
    <Routes>
      <Route element={<TourProvider><Layout /></TourProvider>}>
        <Route index element={<Dashboard />} />
        <Route path="patients" element={<Patients />} />
        <Route path="patients/new" element={<PatientForm />} />
        <Route path="patients/:id" element={<PatientDetail />} />
        <Route path="library" element={<Library />} />
        <Route path="calendar-sync" element={<CalendarSync />} />
        <Route path="install" element={<Install />} />
        <Route path="how-to" element={<HowTo />} />
        {profile?.role === 'admin' && <Route path="admin" element={<Admin />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </BrowserRouter>
  )
}
