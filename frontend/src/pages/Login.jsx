import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Shield, Mail, Lock, AlertTriangle } from 'lucide-react'
import { authAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import FormInput from '../components/FormInput'

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const from = location.state?.from?.pathname || '/dashboard'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await authAPI.login(form)
      const token = res.data.access_token
      // Store the JWT first: the request interceptor reads it from
      // localStorage, and the profile fetch below needs it.
      localStorage.setItem('token', token)

      // The login response only carries the JWT; fetch the profile so the UI
      // has a real user object (username, role, verification state).
      let profile = res.data.user
      if (!profile || !profile.username) {
        try {
          const me = await authAPI.me()
          profile = me.data
        } catch {
          profile = profile || {}
        }
      }

      // Use the context setter so React state updates, not just localStorage.
      login(token, profile || {})
      navigate(from, { replace: true })
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <Shield className="w-7 h-7 text-[var(--accent)]" />
            <span className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
              EvidenceFusion<span className="text-[var(--accent)]">AI</span>
            </span>
          </div>
          <p className="text-[var(--text-muted)] text-sm">Digital Forensics &amp; Cyberattack Investigation Platform</p>
        </div>

        <div className="rounded-2xl bg-[var(--card-bg)] p-8 shadow-2xl border border-[var(--border)]">
          <h1 className="mb-6 text-lg font-semibold text-[var(--text-primary)]">Sign in to your account</h1>

          {error && (
            <div className="mb-6 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)] p-4 text-xs text-[var(--danger)]">
              <AlertTriangle className="w-3 h-3 mr-2 mt-0.5" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <FormInput
              label="Username or Email"
              name="username"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
              placeholder="Enter your username or email"
            />
            <FormInput
              label="Password"
              type="password"
              name="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              placeholder="Enter your password"
              showPassword
            />

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" className="rounded bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--accent)] focus:ring-0" />
                <span className="text-[var(--text-muted)] text-xs">Remember me</span>
              </label>
              <a href="/reset-password" className="text-xs text-[var(--accent)] hover:underline">Forgot password?</a>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary disabled:opacity-50 disabled:pointer-events-none"
            >
              {loading ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            New to EvidenceFusion AI?
            <a href="/register" className="text-[var(--accent)] hover:underline font-medium ml-1">Create an account</a>
          </p>

          <div className="mt-6 border-t border-[var(--border)] pt-6">
            <p className="text-xs text-[var(--text-muted)] mb-3">Demo credentials</p>
            <div className="space-y-1 text-xs text-[var(--text-secondary)] font-mono">
              <div>admin / Admin@123 (admin)</div>
              <div>investigator / Investigator@123</div>
              <div>viewer / Viewer@123 (read-only)</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}