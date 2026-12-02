import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { Shield, LogOut, User, LayoutDashboard, File, ShieldAlert, Activity, Network, BarChart3, Settings, EyeOff, Eye, Loader2 } from 'lucide-react'
import { useAuth } from './context/AuthContext'
import { AuthProvider } from './context/AuthContext'

// Pages
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Cases from './pages/Cases'
import Evidence from './pages/Evidence'
import AntiTrace from './pages/AntiTrace'
import ThreatReplay from './pages/ThreatReplay'
import EvidenceFusion from './pages/EvidenceFusion'
import Investigation from './pages/Investigation'
import Audit from './pages/Audit'

const AuthLoader = () => (
  <div className="flex flex-col items-center justify-center min-h-screen bg-forensic-dark">
    <div className="w-10 h-10 border-4 border-slate-700 border-t-forensic-accent rounded-full animate-spin mb-4" />
    <p className="text-slate-400 text-sm">Loading EvidenceFusion AI…</p>
  </div>
)

const Public = ({ children }) => {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  useEffect(() => {
    if (!loading && user) navigate('/dashboard', { replace: true })
  }, [user, loading, navigate])
  if (loading) return <AuthLoader />
  return children
}

const Private = ({ children }) => {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  // Fallback: check localStorage for immediate auth state (fixes setUser race condition)
  const storedUser = localStorage.getItem('user')
  const storedToken = localStorage.getItem('token')
  const isAuthenticated = Boolean(storedUser && storedToken)

  useEffect(() => {
    if (!loading && !isAuthenticated) navigate('/login', { replace: true })
  }, [loading, isAuthenticated, navigate])
  if (loading) return <AuthLoader />
  if (!isAuthenticated) return null
  return children
}

const NavLink = ({ to, icon, label, active }) => {
  const nav = useNavigate()
  const isActive = active
  return (
    <button
      onClick={() => nav(to)}
      className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg text-sm font-medium transition ${
        isActive
          ? 'bg-cyan-500/20 text-cyan-400 border-r-2 border-cyan-500'
          : 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-200'
      }`}
    >
      <icon className="w-5 h-5" />
      <span>{label}</span>
    </button>
  )
}

const Sidebar = () => {
  const { user, logout } = useAuth()
  const location = useLocation()
  const active = (path) => location.pathname === path
  return (
    <aside className="fixed inset-y-0 left-0 z-20 w-64 bg-forensic-dark border-r border-slate-700">
      <div className="p-6 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <Shield className="w-7 h-7 text-cyan-400" />
          <span className="font-bold text-lg tracking-tight">EvidenceFusion<span className="text-cyan-400">AI</span></span>
        </div>
        <p className="text-xs text-slate-500 mt-1 mono">Digital Forensics Platform</p>
      </div>
      <nav className="p-3 space-y-1">
        <NavLink to="/dashboard" icon={LayoutDashboard} label="Dashboard" active={active('/dashboard')} />
        <NavLink to="/cases" icon={File} label="Cases" active={active('/cases')} />
        <NavLink to="/evidence" icon={File} label="Evidence" active={active('/evidence')} />
        <NavLink to="/anti-trace" icon={ShieldAlert} label="AntiTrace" active={active('/anti-trace')} />
        <NavLink to="/threat-replay" icon={Activity} label="ThreatReplay" active={active('/threat-replay')} />
        <NavLink to="/evidence-fusion" icon={Network} label="EvidenceFusion" active={active('/evidence-fusion')} />
        <NavLink to="/investigation" icon={BarChart3} label="Investigation" active={active('/investigation')} />
        <NavLink to="/audit" icon={Settings} label="Audit Log" active={active('/audit')} />
      </nav>
      <div className="absolute bottom-0 left-0 w-full p-4 border-t border-slate-700">
        <div className="flex items-center gap-3 p-2 bg-slate-800/50 rounded-lg">
          <Eye className="w-4 h-4 text-slate-400" />
          <div>
            <div className="text-sm font-medium text-slate-100">{user?.username}</div>
            <div className="text-xs text-slate-500 capitalize mono">{user?.role}</div>
          </div>
        </div>
        <button onClick={logout} className="mt-3 w-full btn-danger text-xs">Logout</button>
      </div>
    </aside>
  )
}

const TopBar = () => {
  const { user } = useAuth()
  return (
    <header className="sticky top-0 z-10 bg-forensic-dark/80 backdrop-blur border-b border-slate-700">
      <div className="flex items-center justify-between px-6 py-3">
        <div className="flex items-center gap-3">
          <button className="text-slate-400 hover:text-white" aria-label="Toggle sidebar">☰</button>
          <span className="font-semibold text-slate-200 hidden md:block">Case Management Console</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400 mono">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-success" /> API Online
          </span>
        </div>
      </div>
    </header>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-forensic-dark">
          <Routes>
            <Route
              path="/login"
              element={
                <Public>
                  <Login />
                </Public>
              }
            />
            <Route
              element={
                <Private>
                  <TopBar />
                  <div className="flex">
                    <Sidebar />
                    <main className="flex-1 ml-64 p-6">
                      <Routes>
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/cases" element={<Cases />} />
                        <Route path="/evidence" element={<Evidence />} />
                        <Route path="/anti-trace" element={<AntiTrace />} />
                        <Route path="/threat-replay" element={<ThreatReplay />} />
                        <Route path="/evidence-fusion" element={<EvidenceFusion />} />
                        <Route path="/investigation" element={<Investigation />} />
                        <Route path="/audit" element={<Audit />} />
                        <Route index element={<Navigate to="/dashboard" replace />} />
                      </Routes>
                    </main>
                  </div>
                </Private>
              }
            >
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Routes>
        </div>
      </BrowserRouter>
    </AuthProvider>
  )
}
