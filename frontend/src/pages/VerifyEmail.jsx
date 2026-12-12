import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mail, CheckCircle, AlertTriangle, ArrowLeft } from 'lucide-react'
import { authAPI } from '../services/api'
import { errorMessage } from '../utils/errors'

export default function VerifyEmail() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('checking') // 'checking' | 'verified' | 'error'
  const [message, setMessage] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const token = params.get('token')
    if (!token) {
      setStatus('error')
      setMessage('No verification token provided.')
      return
    }
    authAPI.verifyEmail({ token })
      .then(() => {
        setStatus('verified')
        setMessage('Your email has been verified successfully.')
      })
      .catch((err) => {
        setStatus('error')
        setMessage(errorMessage(err, 'Verification failed. The link may have expired.'))
      })
  }, [])

  const resend = () => {
    // Would need user email - redirect to login with message
    navigate('/login')
  }

  return (
    <div className="auth-page min-h-screen bg-[var(--bg)] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2">
          <button onClick={() => navigate('/login')} className="btn-ghost">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <Mail className="w-7 h-7 text-[var(--accent)]" />
          <span className="text-xl font-bold text-[var(--text-primary)] tracking-tight">Verify Email</span>
        </div>

        <div className="rounded-2xl bg-[var(--card-bg)] p-8 shadow-2xl border border-[var(--border)]">
          {status === 'checking' && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="w-8 h-8 border-4 border-[var(--bg-elevated)] border-t-[var(--accent)] rounded-full animate-spin mb-4" />
              <p className="text-[var(--text-muted)]">Verifying your email…</p>
            </div>
          )}
          {status === 'verified' && (
            <div className="text-center py-10">
              <div className="w-12 h-12 rounded-full bg-[var(--success-soft)] flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-6 h-6 text-[var(--success)]" />
              </div>
              <h1 className="text-lg font-bold text-[var(--text-primary)]">Email Verified</h1>
              <p className="text-[var(--text-muted)] mt-2">{message}</p>
              <button onClick={() => navigate('/login')} className="mt-6 btn-primary w-full">
                Go to Sign In
              </button>
            </div>
          )}
          {status === 'error' && (
            <div className="text-center py-10">
              <div className="w-12 h-12 rounded-full bg-[var(--danger-soft)] flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-6 h-6 text-[var(--danger)]" />
              </div>
              <h1 className="text-lg font-bold text-[var(--text-primary)]">Verification Failed</h1>
              <p className="text-[var(--text-muted)] mt-2">{message}</p>
              <div className="mt-6 flex gap-2">
                <button onClick={resend} className="flex-1 btn-outline">Request New Link</button>
                <button onClick={() => navigate('/login')} className="flex-1 btn-primary">Sign In</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}