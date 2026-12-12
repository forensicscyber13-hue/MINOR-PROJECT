import { useNavigate } from 'react-router-dom'
import { AlertCircle, Home } from 'lucide-react'

export default function NotFound({ standalone = false }) {
  const navigate = useNavigate()

  // `standalone` = routed outside the app shell (e.g. /404), so it must fill
  // the viewport itself. Inside the shell the parent already handles layout.
  return (
    <div
      className={
        standalone
          ? 'auth-page min-h-screen bg-[var(--bg)] flex items-center justify-center px-4'
          : 'flex items-center justify-center py-16 px-2'
      }
    >
      <div className="w-full max-w-md text-center">
        <div className="w-24 h-24 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center mx-auto mb-6 border border-[var(--border)]">
          <AlertCircle className="w-12 h-12 text-[var(--warn)]" />
        </div>
        <h1 className="text-3xl font-bold text-[var(--text-primary)] mb-2">Page Not Found</h1>
        <p className="text-[var(--text-muted)] mb-8">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => navigate('/dashboard')}
            className="btn-primary w-full sm:w-auto"
          >
            <Home className="w-4 h-4 mr-2" /> Back to Dashboard
          </button>
          <button
            onClick={() => window.history.back()}
            className="btn-outline w-full sm:w-auto"
          >
            Go Back
          </button>
        </div>
      </div>
    </div>
  )
}