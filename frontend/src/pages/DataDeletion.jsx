import { useState, useEffect } from 'react'
import { AlertTriangle, FileText, Clock } from 'lucide-react'
import { usersAPI } from '../services/api'
import EmptyState from '../components/EmptyState'
import { PageLoading } from '../components/Loading'

export default function DataDeletion() {
  const [requests, setRequests] = useState([])
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    usersAPI.listDataDeletionRequests()
      .then((res) => setRequests(res.data || []))
      .catch(() => setRequests([]))
      .finally(() => setLoading(false))
  }, [])

  const handleRequest = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await usersAPI.dataDeletionRequestCreate({ reason })
      setRequests([res.data, ...requests])
      setReason('')
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to submit request.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <nav className="topbar">
        <div className="flex items-center justify-between px-6 py-3">
          <button onClick={() => window.history.back()} className="btn-ghost mr-2">
            Back
          </button>
          <span className="font-semibold text-[var(--text-secondary)]">Data Deletion Request</span>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" /> API Online
          </div>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto p-6">
        <div className="flex items-center gap-2 mb-6">
          <FileText className="w-6 h-6 text-[var(--accent)]" />
          <h1 className="text-xl font-bold text-[var(--text-primary)]">Data Deletion Request</h1>
        </div>

        <p className="text-[var(--text-muted)] mb-6">
          Request deletion of your personal data. We will review your request and process it according to our retention policies.
        </p>

        <form onSubmit={handleRequest} className="space-y-4 mb-8">
          <div className="rounded-lg bg-[var(--bg-elevated)] p-4 border border-[var(--border)]/50">
            <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-3">Reason for deletion</p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input h-32"
              placeholder="Tell us why you want your data deleted (optional)"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full btn-primary disabled:opacity-50 disabled:pointer-events-none"
          >
            {submitting ? 'Submitting…' : 'Submit Deletion Request'}
          </button>
          {error && <p className="text-xs text-[var(--danger)] mt-2">{error}</p>}
        </form>

        <h3 className="text-sm font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-3">Your Requests</h3>
        {loading ? (
          <PageLoading />
        ) : requests.length === 0 ? (
          <EmptyState type="default" title="No deletion requests" subtitle="Submit a request above to delete your data." />
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <div key={r.id} className="card p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--text-primary)]">{r.status}</span>
                  <span className="text-xs text-[var(--text-muted)]">{new Date(r.created_at).toLocaleDateString()}</span>
                </div>
                {r.reason && (
                  <p className="text-xs text-[var(--text-muted)] mb-2">{r.reason}</p>
                )}
                <div className="flex items-center gap-2">
                  <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                  <span className="text-[var(--text-muted)] text-[10px]">
                    {r.processed_at ? `Processed: ${new Date(r.processed_at).toLocaleDateString()}` : 'Pending'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}