import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { AlertTriangle, ShieldCheck } from 'lucide-react'
import { usersAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { clearSession } from '../utils/session'

export default function DeleteAccount() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [confirm, setConfirm] = useState('')
  const [step, setStep] = useState('confirm') // 'confirm' | 'deleting' | 'done'
  const [error, setError] = useState('')

  const handleDelete = async (e) => {
    e.preventDefault()
    if (confirm !== 'DELETE MY ACCOUNT') {
      setError('Please type "DELETE MY ACCOUNT" to confirm.')
      return
    }
    setError('')
    setStep('deleting')
    try {
      await usersAPI.deleteAccount()
      // This account is gone — end this session (other tabs holding it get a
      // 401 from the server on their next request and return to /login).
      clearSession()
      setStep('done')
    } catch (err) {
      setError(errorMessage(err, 'Failed to delete account.'))
      setStep('confirm')
    }
  }

  if (step === 'done') {
    return (
      <div className="flex items-center justify-center py-16 px-2">
        <div className="w-full max-w-md">
          <div className="rounded-2xl bg-[var(--card-bg)] p-8 shadow-2xl border border-[var(--border)] text-center">
            <div className="w-16 h-16 rounded-full bg-[var(--success-soft)] flex items-center justify-center mx-auto mb-4">
              <ShieldCheck className="w-8 h-8 text-[var(--success)]" />
            </div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">Account Deleted</h1>
            <p className="text-[var(--text-muted)] mt-2">
              Your account has been deleted and your data anonymized.
            </p>
            <button
              onClick={() => navigate('/login')}
              className="mt-6 btn-primary w-full"
            >
              Return to Login
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start justify-center py-4 px-2">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2">
          <button onClick={() => window.history.back()} className="btn-ghost">
            Back
          </button>
          <AlertTriangle className="w-7 h-7 text-[var(--warn)]" />
          <span className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Delete Account</span>
        </div>

        <div className="rounded-2xl bg-[var(--card-bg)] p-8 shadow-2xl border border-[var(--border)]">
          <h1 className="mb-6 text-lg font-semibold text-[var(--text-primary)]">Permanently delete your account</h1>

          <div className="rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)] p-4 mb-6">
            <p className="text-sm text-[var(--text-secondary)]">
              <strong>This action cannot be undone.</strong> Your account will be deactivated and your personal data anonymized. Evidence files will be retained per applicable retention laws.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <input
                type="text"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="flex-1 input"
                placeholder="Type DELETE MY ACCOUNT"
              />
              <span className="text-xs font-mono text-[var(--text-muted)] self-center">DELETE MY ACCOUNT</span>
            </div>
            {error && (
              <p className="text-xs text-[var(--danger)]">{error}</p>
            )}
            <button
              onClick={handleDelete}
              disabled={confirm !== 'DELETE MY ACCOUNT'}
              className="w-full btn-danger disabled:opacity-50 disabled:pointer-events-none"
            >
              {step === 'deleting' ? 'Deleting account…' : 'Delete My Account'}
            </button>
          </div>

          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            <a href="/settings" className="text-[var(--accent)] hover:underline">Back to Settings</a>
          </p>
        </div>
      </div>
    </div>
  )
}