import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield, Lock, Mail, User as UserIcon, AlertTriangle } from 'lucide-react'
import { authAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const [form, setForm] = useState({ username: 'admin', password: 'Admin@123' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const { login } = useAuth()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await authAPI.login({ username: form.username, password: form.password })
      localStorage.setItem('token', res.data.access_token)
      localStorage.setItem('user', JSON.stringify(res.data))
      // fetch profile to get role
      const me = await authAPI.me()
      login(res.data.access_token, me.data)
      navigate('/dashboard')
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-forensic-dark p-4">
      <div className="w-full max-w-md">
        <div className="card mb-8">
          <div className="flex items-center gap-2 mb-6">
            <Shield className="w-8 h-8 text-cyan-400" />
            <span className="text-2xl font-bold tracking-tight">EvidenceFusion<span className="text-cyan-400">AI</span></span>
          </div>
          <p className="text-slate-400 text-sm mb-6">Digital Forensics &amp; Cyberattack Investigation Platform</p>
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-danger/10 border border-danger/50 text-danger text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> {error}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label">Username</label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  className="input pl-10"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="admin"
                />
              </div>
            </div>
            <div>
              <label className="label">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  className="input pl-10"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
            </div>
            <button
              className="btn-primary w-full"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
          <div className="mt-6 pt-4 border-t border-slate-700/50 text-xs text-slate-500 mono space-y-1">
            <div>Demo credentials:</div>
            <div>admin / Admin@123 (admin)</div>
            <div>investigator / Investigator@123</div>
            <div>viewer / Viewer@123</div>
          </div>
        </div>
      </div>
    </div>
  )
}
