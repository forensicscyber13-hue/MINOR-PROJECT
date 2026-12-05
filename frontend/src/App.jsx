import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { Shield, LogOut, User, LayoutDashboard, File, FileText, ShieldAlert, Activity, Network, BarChart3, Settings, EyeOff, Eye, Loader2, Menu, X, Mail, Phone, MapPin } from 'lucide-react'
import { useAuth } from './context/AuthContext'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider, useTheme } from './context/ThemeContext'
import CookieConsent from './components/CookieConsent'

// Pages
import Login from './pages/Login'
import Register from './pages/Register'
import PasswordReset from './pages/PasswordReset'
import VerifyEmail from './pages/VerifyEmail'
import Dashboard from './pages/Dashboard'
import Cases from './pages/Cases'
import Evidence from './pages/Evidence'
import AntiTrace from './pages/AntiTrace'
import ThreatReplay from './pages/ThreatReplay'
import EvidenceFusion from './pages/EvidenceFusion'
import Investigation from './pages/Investigation'
import Audit from './pages/Audit'
import Onboarding from './pages/Onboarding'
import SettingsPage from './pages/Settings'
import DeleteAccount from './pages/DeleteAccount'
import DataDeletion from './pages/DataDeletion'
import Privacy from './pages/Privacy'
import Terms from './pages/Terms'
import Refund from './pages/Refund'
import Contact from './pages/Contact'
import Team from './pages/Team'
import NotFound from './pages/NotFound'

const AuthLoader = () => (
  <div className="flex flex-col items-center justify-center min-h-screen bg-[var(--bg)]">
    <div className="w-10 h-10 border-4 border-[var(--border)] border-t-[var(--accent)] rounded-full animate-spin mb-4" />
    <p className="text-[var(--text-muted)] text-sm">Loading EvidenceFusion AI…</p>
  </div>
)

const Public = ({ children }) => {
  const { user, loading } = useAuth()
  const storedUser = localStorage.getItem('user')
  const storedToken = localStorage.getItem('token')
  const isAuthenticated = Boolean(storedUser && storedToken)
  if (loading) return <AuthLoader />
  if (isAuthenticated) return <Navigate to="/dashboard" replace={true} />
  return children
}

const Private = ({ children }) => {
  const { user, loading } = useAuth()
  const storedUser = localStorage.getItem('user')
  const storedToken = localStorage.getItem('token')
  const isAuthenticated = Boolean(storedUser && storedToken)
  if (loading) return <AuthLoader />
  if (!isAuthenticated) return <Navigate to="/login" replace={true} />
  return children
}

const NavLink = ({ to, icon: Icon, label, active }) => {
  const nav = useNavigate()
  const isActive = active
  return (
    <button
      onClick={() => nav(to)}
      className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 ${isActive ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] border-r-2 border-[var(--nav-active-border)]' : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'}`}
    >
      <Icon className="w-5 h-5" />
      <span>{label}</span>
    </button>
  )
}

const Sidebar = () => {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const active = (path) => location.pathname === path

  return (
    <aside className="sidebar">
      <div className="p-6 border-b border-[var(--border)]">
        <div className="flex items-center gap-2">
          <Shield className="w-7 h-7 text-[var(--accent)]" />
          <span className="font-bold text-lg tracking-tight">EvidenceFusion<span className="text-[var(--accent)]">AI</span></span>
        </div>
        <p className="text-xs text-[var(--text-muted)] mt-1 mono">Digital Forensics Platform</p>
      </div>
      <nav className="p-3 space-y-1">
        <NavLink to="/dashboard" icon={LayoutDashboard} label="Dashboard" active={active('/dashboard')} />
        <NavLink to="/cases" icon={File} label="Cases" active={active('/cases')} />
        <NavLink to="/evidence" icon={File} label="Evidence" active={active('/evidence')} />
        <NavLink to="/anti-trace" icon={ShieldAlert} label="AntiTrace" active={active('/anti-trace')} />
        <NavLink to="/threat-replay" icon={Activity} label="ThreatReplay" active={active('/threat-replay')} />
        <NavLink to="/evidence-fusion" icon={Network} label="EvidenceFusion" active={active('/evidence-fusion')} />
        <NavLink to="/investigation" icon={BarChart3} label="Investigation" active={active('/investigation')} />
        <NavLink to="/audit" icon={FileText} label="Audit Log" active={active('/audit')} />
        <NavLink to="/settings" icon={Settings} label="Settings" active={active('/settings')} />
      </nav>
      <div className="mt-auto p-4 border-t border-[var(--border)]">
        <div className="flex items-center gap-3 p-2 bg-[var(--bg-elevated)] rounded-lg">
          <Eye className="w-4 h-4 text-[var(--text-muted)]" />
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">{user?.username}</div>
            <div className="text-xs text-[var(--text-muted)] capitalize mono">{user?.role}</div>
          </div>
        </div>
        <button onClick={logout} className="mt-3 w-full btn-danger text-xs">
          Logout
        </button>
        <button
          onClick={() => navigate('/delete-account')}
          className="mt-2 w-full btn-ghost text-xs"
        >
          Delete Account
        </button>
      </div>
    </aside>
  )
}

const TopBar = () => {
  const { user } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <header className="topbar">
      <div className="flex items-center justify-between px-6 py-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="lg:hidden text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Toggle sidebar"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[var(--accent)]" />
            <span className="font-semibold text-[var(--text-secondary)] hidden sm:block">EvidenceFusion AI</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" />
            API Online
          </span>
        </div>
      </div>
    </header>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CookieConsent />
        <BrowserRouter>
          <div className="min-h-screen bg-[var(--bg)]">
            <Routes>
              {/* Public routes */}
              <Route path="/login" element={<Public><Login /></Public>} />
              <Route path="/register" element={<Public><Register /></Public>} />
              <Route path="/reset-password" element={<Public><PasswordReset /></Public>} />
              <Route path="/verify-email" element={<Public><VerifyEmail /></Public>} />
              <Route path="/onboarding" element={<Public><Onboarding /></Public>} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/refund" element={<Refund />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/team" element={<Team />} />
              <Route path="/404" element={<NotFound />} />

              {/* Protected routes */}
              <Route
                element={
                  <Private>
                    <TopBar />
                    <div className="flex h-[calc(100vh-rem(56px))]">
                      <Sidebar />
                      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
                        <Outlet />
                      </main>
                    </div>
                  </Private>
                }
              >
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/cases" element={<Cases />} />
                <Route path="/evidence" element={<Evidence />} />
                <Route path="/anti-trace" element={<AntiTrace />} />
                <Route path="/threat-replay" element={<ThreatReplay />} />
                <Route path="/evidence-fusion" element={<EvidenceFusion />} />
                <Route path="/investigation" element={<Investigation />} />
                <Route path="/audit" element={<Audit />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/delete-account" element={<DeleteAccount />} />
                <Route path="/data-deletion" element={<DataDeletion />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}