import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lock, Mail, ArrowLeft } from 'lucide-react'
import { authAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import FormInput from '../components/FormInput'

export default function PasswordReset() {
  const navigate = useNavigate()
  const [step, setStep] = useState('request') // 'request' | 'confirm'
  const [form, setForm] = useState({ email: '', token: '', newPassword: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState('')

  const handleRequest = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await authAPI.passwordResetRequest(form)
      setSuccess('If an account exists, a reset link has been sent to your email.')
      setForm({ email: '', token: '', newPassword: '' })
    } catch (err) {
      setError(errorMessage(err, 'Failed to send reset email.'))
    } finally {
      setLoading(false)
    }
  }

  const handleConfirm = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await authAPI.passwordResetConfirm({ token: form.token, new_password: form.newPassword })
      setSuccess('Password reset successful. Redirecting to login…')
      setTimeout(() => navigate('/login'), 2000)
    } catch (err) {
      setError(errorMessage(err, 'Reset failed. The link may have expired.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page min-h-screen bg-[var(--bg)] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2">
          <button onClick={() => navigate('/login')} className="btn-ghost">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <Lock className="w-7 h-7 text-[var(--accent)]" />
          <span className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Reset Password</span>
        </div>

        <div className="rounded-2xl bg-[var(--card-bg)] p-8 shadow-2xl border border-[var(--border)]">
          <h1 className="mb-6 text-lg font-semibold text-[var(--text-primary)]">
            {step === 'request' ? 'Forgot your password?' : 'Create a new password'}
          </h1>

          {error && (
            <div className="mb-6 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)] p-4 text-xs text-[var(--danger)]">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-6 rounded-lg bg-[var(--success-soft)] border border-[var(--success)] p-4 text-xs text-[var(--success)]">
              {success}
            </div>
          )}

          <form onSubmit={step === 'request' ? handleRequest : handleConfirm} className="space-y-4">
            {step === 'request' && (
              <>
                <p className="text-[var(--text-muted)] text-sm mb-6">
                  Enter your email and we'll send you a link to reset your password.
                </p>
                <FormInput
                  label="Email"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                  placeholder="admin@evidencefusion.local"
                />
              </>
            )}
            {step === 'confirm' && (
              <>
                <p className="text-[var(--text-muted)] text-sm mb-6">
                  Enter your reset token and new password.
                </p>
                <FormInput
                  label="Reset Token"
                  name="token"
                  value={form.token}
                  onChange={(e) => setForm({ ...form, token: e.target.value })}
                  required
                  placeholder="Paste your reset token here"
                />
                <FormInput
                  label="New Password"
                  type="password"
                  name="newPassword"
                  value={form.newPassword}
                  onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                  required
                  placeholder="At least 8 characters"
                  showPassword
                />
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary disabled:opacity-50 disabled:pointer-events-none"
            >
              {loading ? 'Processing…' : step === 'request' ? 'Send Reset Link' : 'Reset Password'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            Already have a token?{' '}
            {step === 'request' ? (
              <a href="#" onClick={(e) => { e.preventDefault(); setStep('confirm') }} className="text-[var(--accent)] hover:underline font-medium ml-1">Enter it here</a>
            ) : (
              <a href="#" onClick={(e) => { e.preventDefault(); setStep('request') }} className="text-[var(--accent)] hover:underline font-medium ml-1">Request a new link</a>
            )}
          </p>
          <p className="mt-3 text-center text-xs text-[var(--text-muted)]">
            <a href="/login" className="text-[var(--accent)] hover:underline">Back to sign in</a>
          </p>
        </div>
      </div>
    </div>
  )
}