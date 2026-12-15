import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mail, Lock, AlertTriangle } from 'lucide-react'
import { authAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import FormInput from '../components/FormInput'

export default function Register() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', username: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await authAPI.register(form)
      setSuccess('Account created successfully! Please check your email to verify your account, then log in.')
      setForm({ email: '', username: '', password: '' })
    } catch (err) {
      setError(errorMessage(err, 'Registration failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page min-h-screen bg-[var(--bg)] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <img src="/logo-mark.png" alt="" className="w-8 h-8 object-contain" />
            <span className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
              EvidenceFusion<span className="text-[var(--accent)]">AI</span>
            </span>
          </div>
          <p className="text-[var(--text-muted)] text-sm">Create your forensic investigator account</p>
        </div>

        <div className="rounded-2xl bg-[var(--card-bg)] p-8 shadow-2xl border border-[var(--border)]">
          <h1 className="mb-6 text-lg font-semibold text-[var(--text-primary)]">Create Account</h1>

          {error && (
            <div className="mb-6 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)] p-4 text-xs text-[var(--danger)]">
              <AlertTriangle className="w-3 h-3 mr-2 mt-0.5" />
              {error}
            </div>
          )}
          {success && (
            <div className="mb-6 rounded-lg bg-[var(--success-soft)] border border-[var(--success)] p-4 text-xs text-[var(--success)]">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <FormInput
              label="Email"
              type="email"
              name="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              placeholder="jane@example.com"
            />
            <FormInput
              label="Username"
              name="username"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
              placeholder="janedoe"
            />
            <FormInput
              label="Password"
              type="password"
              name="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              placeholder="At least 8 characters"
              showPassword
            />
            <p className="text-[var(--text-muted)] text-xs">
              Password must be at least 8 characters. New accounts are created as
              <span className="text-[var(--text-primary)] font-medium"> Investigator</span> — Administrator
              accounts are provisioned by the platform administrator.
            </p>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary disabled:opacity-50 disabled:pointer-events-none"
            >
              {loading ? 'Creating account…' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            Already have an account?
            <a href="/login" className="text-[var(--accent)] hover:underline font-medium ml-1">Sign in</a>
          </p>
        </div>
      </div>
    </div>
  )
}