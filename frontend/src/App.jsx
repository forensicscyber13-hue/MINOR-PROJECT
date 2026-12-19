import { useState, useEffect, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { LogOut, User, LayoutDashboard, File, FileText, ClipboardList, ShieldAlert, Activity, Network, BarChart3, Settings, EyeOff, Eye, Loader2, Menu, X, Mail, Phone, MapPin, Inbox, FileCheck2, Users, MessageSquareText, Bell, FilePlus2, KeyRound } from 'lucide-react'
import { useAuth } from './context/AuthContext'
import { AuthProvider } from './context/AuthContext'
import { getToken, getUserJson } from './utils/session'
import { ThemeProvider, useTheme } from './context/ThemeContext'
import CookieConsent from './components/CookieConsent'
import ThemeSwitcher from './components/ThemeSwitcher'
import { PageLoading } from './components/Loading'
import { warmApi } from './services/api'

// Pages — lazy so the first paint only downloads the shell. Each route's
// chunk (and its heavy libs: cytoscape for the graph, plotly for the
// timeline) arrives when the user actually opens that page.
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const PasswordReset = lazy(() => import('./pages/PasswordReset'))
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Cases = lazy(() => import('./pages/Cases'))
const Evidence = lazy(() => import('./pages/Evidence'))
const AntiTrace = lazy(() => import('./pages/AntiTrace'))
const ThreatReplay = lazy(() => import('./pages/ThreatReplay'))
const EvidenceFusion = lazy(() => import('./pages/EvidenceFusion'))
const Investigation = lazy(() => import('./pages/Investigation'))
const Audit = lazy(() => import('./pages/Audit'))
const SubmitCase = lazy(() => import('./pages/SubmitCase'))
const Submissions = lazy(() => import('./pages/Submissions'))
const Reports = lazy(() => import('./pages/Reports'))
const ReportPreview = lazy(() => import('./pages/ReportPreview'))
const CaseDetail = lazy(() => import('./pages/CaseDetail'))
const Investigators = lazy(() => import('./pages/Investigators'))
const AccessManagement = lazy(() => import('./pages/AccessManagement'))
const Feedback = lazy(() => import('./pages/Feedback'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Onboarding = lazy(() => import('./pages/Onboarding'))
const SettingsPage = lazy(() => import('./pages/Settings'))
const DeleteAccount = lazy(() => import('./pages/DeleteAccount'))
const DataDeletion = lazy(() => import('./pages/DataDeletion'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Terms = lazy(() => import('./pages/Terms'))
const Refund = lazy(() => import('./pages/Refund'))
const Contact = lazy(() => import('./pages/Contact'))
const Team = lazy(() => import('./pages/Team'))
const NotFound = lazy(() => import('./pages/NotFound'))

const AuthLoader = () => (
  <div className="flex flex-col items-center justify-center min-h-screen bg-[var(--bg)]">
    <div className="w-10 h-10 border-4 border-[var(--border)] border-t-[var(--accent)] rounded-full animate-spin mb-4" />
    <p className="text-[var(--text-muted)] text-sm">Loading EvidenceFusion AI…</p>
  </div>
)

const Public = ({ children }) => {
  const { user, loading } = useAuth()
  const storedUser = getUserJson()
  const storedToken = getToken()
  const isAuthenticated = Boolean(storedUser && storedToken)
  if (loading) return <AuthLoader />
  if (isAuthenticated) return <Navigate to="/dashboard" replace={true} />
  return children
}

const Private = ({ children }) => {
  const { user, loading } = useAuth()
  const storedUser = getUserJson()
  const storedToken = getToken()
  const isAuthenticated = Boolean(storedUser && storedToken)
  if (loading) return <AuthLoader />
  if (!isAuthenticated) return <Navigate to="/login" replace={true} />
  return children
}

/* Backend-enforced role gate: the API rejects cross-role requests anyway —
   this only keeps the navigation honest. Two roles exist: admin, investigator. */
const RequireRole = ({ roles, children }) => {
  const { user, loading } = useAuth()
  if (loading) return <AuthLoader />
  let role = user?.role
  if (!role) {
    try { role = JSON.parse(getUserJson() || '{}').role } catch { role = null }
  }
  if (!roles.includes(role)) return <Navigate to="/dashboard" replace={true} />
  return children
}

const NavLink = ({ to, icon: Icon, label, active, onNavigate }) => {
  const nav = useNavigate()
  return (
    <button
      onClick={() => {
        nav(to)
        if (onNavigate) onNavigate()
      }}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
        active
          ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] shadow-[inset_3px_0_0_0_var(--nav-active-border)]'
          : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
      }`}
    >
      <Icon className="w-[18px] h-[18px] shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  )
}

const Sidebar = ({ open, onClose }) => {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const active = (path) =>
    location.pathname === path ||
    (path !== '/dashboard' && location.pathname.startsWith(path + '/'))

  // Close the mobile drawer whenever the route changes
  useEffect(() => {
    onClose?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  // Lock background scroll while the mobile drawer is open
  useEffect(() => {
    document.body.classList.toggle('drawer-open', open)
    return () => document.body.classList.remove('drawer-open')
  }, [open])

  // Two-role navigation: Administrators get the full forensic workspace;
  // Investigators get only submission, tracking, reports and feedback.
  const isAdmin = (user?.role || '') === 'admin'
  const navItems = isAdmin
    ? [
        { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
        { to: '/cases', icon: File, label: 'Cases' },
        { to: '/submissions', icon: Inbox, label: 'Submissions' },
        { to: '/evidence', icon: FileText, label: 'Evidence' },
        { to: '/anti-trace', icon: ShieldAlert, label: 'AntiTrace' },
        { to: '/threat-replay', icon: Activity, label: 'ThreatReplay' },
        { to: '/evidence-fusion', icon: Network, label: 'EvidenceFusion' },
        { to: '/investigation', icon: BarChart3, label: 'Investigation' },
        { to: '/reports', icon: FileCheck2, label: 'Reports' },
        { to: '/investigators', icon: Users, label: 'Investigators' },
        { to: '/access-management', icon: KeyRound, label: 'Access Management' },
        { to: '/feedback', icon: MessageSquareText, label: 'Feedback' },
        { to: '/audit', icon: ClipboardList, label: 'Audit Log' },
        { to: '/settings', icon: Settings, label: 'Settings' },
      ]
    : [
        { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
        { to: '/submit-case', icon: FilePlus2, label: 'Submit New Case' },
        { to: '/cases', icon: File, label: 'My Cases' },
        { to: '/evidence', icon: FileText, label: 'Evidence' },
        { to: '/reports', icon: FileCheck2, label: 'My Reports' },
        { to: '/feedback', icon: MessageSquareText, label: 'Feedback' },
        { to: '/notifications', icon: Bell, label: 'Notifications' },
        { to: '/settings', icon: Settings, label: 'Settings' },
      ]

  return (
    <>
      {open && (
        <button
          className="sidebar-backdrop lg:hidden"
          onClick={onClose}
          aria-label="Close navigation menu"
          tabIndex={-1}
        />
      )}
      <aside
        id="app-sidebar"
        className={`app-sidebar ${open ? 'open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center shrink-0 overflow-hidden">
              <img src="/logo-mark.png" alt="" className="w-7 h-7 object-contain" />
            </span>
            <div className="min-w-0">
              <div className="font-bold text-[15px] leading-tight tracking-tight truncate">
                EvidenceFusion<span className="text-[var(--accent)]">AI</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mono truncate">
                v1.0 · Forensics
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav
          className="flex-1 p-3 space-y-1 overflow-y-auto"
          // Hovering/focusing the menu hints the backend to wake up before
          // the click lands (no-op when the API is already warm).
          onPointerEnter={warmApi}
          onFocusCapture={warmApi}
        >
          <p className="px-3.5 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            Investigation
          </p>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              {...item}
              active={active(item.to)}
              onNavigate={onClose}
            />
          ))}
        </nav>

        <div className="p-3 border-t border-[var(--border)] space-y-2">
          <div className="flex items-center gap-3 px-2.5 py-2 bg-[var(--bg-elevated)] rounded-lg">
            <span className="w-8 h-8 rounded-full bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-[var(--accent)]" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                {user?.username}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] capitalize mono truncate">
                {user?.role}
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              logout()
              onClose?.()
            }}
            className="w-full btn-danger text-xs py-2"
          >
            <LogOut className="w-4 h-4 inline mr-1.5 -mt-0.5" />
            Logout
          </button>
          <button
            onClick={() => {
              navigate('/delete-account')
              onClose?.()
            }}
            className="w-full btn-ghost text-xs py-2"
          >
            Delete Account
          </button>
        </div>
      </aside>
    </>
  )
}

const TopBar = ({ onToggleSidebar, sidebarOpen }) => {
  const { user } = useAuth()
  const location = useLocation()

  const titles = {
    '/dashboard': 'Dashboard',
    '/cases': 'Cases',
    '/evidence': 'Evidence',
    '/anti-trace': 'AntiTrace',
    '/threat-replay': 'ThreatReplay',
    '/evidence-fusion': 'EvidenceFusion',
    '/investigation': 'Investigation',
    '/audit': 'Audit Log',
    '/settings': 'Settings',
    '/delete-account': 'Delete Account',
    '/data-deletion': 'Data Deletion',
    '/submit-case': 'Submit New Case',
    '/submissions': 'New Case Submissions',
    '/reports': 'Reports',
    '/investigators': 'Investigator Management',
    '/access-management': 'Case Assignment & Access Management',
    '/feedback': 'Feedback',
    '/notifications': 'Notifications',
  }
  const title =
    titles[location.pathname] ||
    (location.pathname.startsWith('/cases/') ? 'Case Details' :
     location.pathname.startsWith('/reports/') ? 'Report Preview' : 'EvidenceFusion AI')

  return (
    <header className="app-topbar">
      <div className="app-topbar-inner">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onToggleSidebar}
            className="lg:hidden p-2 -ml-2 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label="Open navigation menu"
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <img src="/logo-mark.png" alt="" className="w-5 h-5 shrink-0 hidden sm:block object-contain" />
            <span className="font-semibold text-[var(--text-secondary)] truncate">
              {title}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--text-muted)] px-2.5 py-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)] animate-pulse" />
            API Online
          </span>
          <ThemeSwitcher />
          <span
            className="w-8 h-8 rounded-full bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center text-xs font-bold text-[var(--accent)]"
            title={user?.username}
          >
            {(user?.username || '?').charAt(0).toUpperCase()}
          </span>
        </div>
      </div>
    </header>
  )
}

const AppLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:top-2 focus:left-2 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[var(--accent)] focus:text-[var(--bg)] focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>
      <TopBar onToggleSidebar={() => setSidebarOpen((v) => !v)} sidebarOpen={sidebarOpen} />
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main id="main-content" className="app-main" tabIndex={-1}>
        <div className="px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1600px] mx-auto">
          {/* Nearest boundary for protected routes: the shell (topbar/sidebar)
              stays mounted while the route chunk downloads. */}
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  )
}

export default function App() {
  // Wake the API as soon as the SPA boots: Render's free tier sleeps after
  // idle, and this overlap saves the cold start from the first click.
  useEffect(() => {
    warmApi()
  }, [])

  return (
    <ThemeProvider>
      <AuthProvider>
        <CookieConsent />
        <BrowserRouter>
          <div className="min-h-screen bg-[var(--bg)]">
            {/* Outer boundary: public pages + the very first paint show the
                full-screen loader while their chunk arrives. */}
            <Suspense fallback={<AuthLoader />}>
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
              <Route path="/404" element={<NotFound standalone />} />

              {/* Protected routes */}
              <Route element={<Private><AppLayout /></Private>}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/cases" element={<Cases />} />
                <Route path="/cases/:id" element={<CaseDetail />} />
                <Route path="/evidence" element={<Evidence />} />
                {/* Forensic engines + audit + admin modules are Admin-only
                    (the API enforces the same rules server-side). */}
                <Route path="/anti-trace" element={<RequireRole roles={['admin']}><AntiTrace /></RequireRole>} />
                <Route path="/threat-replay" element={<RequireRole roles={['admin']}><ThreatReplay /></RequireRole>} />
                <Route path="/evidence-fusion" element={<RequireRole roles={['admin']}><EvidenceFusion /></RequireRole>} />
                <Route path="/investigation" element={<RequireRole roles={['admin']}><Investigation /></RequireRole>} />
                <Route path="/audit" element={<RequireRole roles={['admin']}><Audit /></RequireRole>} />
                <Route path="/submissions" element={<RequireRole roles={['admin']}><Submissions /></RequireRole>} />
                <Route path="/investigators" element={<RequireRole roles={['admin']}><Investigators /></RequireRole>} />
                {/* Admin-only: the ONE place case permissions are granted,
                    revoked, transferred and audited (API enforces the same). */}
                <Route path="/access-management" element={<RequireRole roles={['admin']}><AccessManagement /></RequireRole>} />
                {/* Workflow pages shared by both roles (content is scoped
                    server-side to what the caller may see). */}
                <Route path="/submit-case" element={<RequireRole roles={['investigator']}><SubmitCase /></RequireRole>} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/reports/:id" element={<ReportPreview />} />
                <Route path="/feedback" element={<Feedback />} />
                <Route path="/notifications" element={<Notifications />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/delete-account" element={<DeleteAccount />} />
                <Route path="/data-deletion" element={<DataDeletion />} />
              </Route>
              {/* Custom 404 — outside the protected shell so logged-out
                  visitors get the real 404 page instead of a login redirect. */}
              <Route path="*" element={<NotFound standalone />} />
            </Routes>
            </Suspense>
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}