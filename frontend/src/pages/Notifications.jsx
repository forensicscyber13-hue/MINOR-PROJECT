import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  RefreshCw,
  CheckCheck,
  AlertTriangle,
  CheckCircle2,
  Inbox,
} from 'lucide-react'
import { notificationsAPI } from '../services/api'
import { errorMessage } from '../utils/errors'

const KIND_TONE = {
  submission: '#3b82f6',
  review: '#f59e0b',
  report: '#22c55e',
  feedback: '#a78bfa',
  share: '#22d3ee',
}

const kindTarget = (kind) => {
  switch (kind) {
    case 'submission':
      return '/submissions'
    case 'report':
      return '/reports'
    case 'feedback':
      return '/feedback'
    case 'share':
      return '/cases'
    case 'review':
      return '/cases'
    default:
      return '/cases'
  }
}

const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

export default function Notifications() {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await notificationsAPI.list()
      setItems(Array.isArray(res.data) ? res.data : [])
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Could not load notifications.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const open = async (n) => {
    if (!n.is_read) {
      try {
        await notificationsAPI.markRead(n.id)
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)))
      } catch {
        /* navigation still proceeds — the case routes re-check access anyway */
      }
    }
    navigate(kindTarget(n.kind))
  }

  const markAll = async () => {
    setBusy(true)
    try {
      await notificationsAPI.markAllRead()
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })))
    } catch (e) {
      setError(errorMessage(e, 'Could not update notifications.'))
    } finally {
      setBusy(false)
    }
  }

  const unread = items.filter((n) => !n.is_read).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Notifications
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            {unread > 0 ? (
              <>
                <span className="text-[var(--text-primary)] font-medium">{unread} unread</span>{' '}
                updates on your submissions, reviews, reports and assignments.
              </>
            ) : (
              'Updates on your submissions, reviews, reports and assignments.'
            )}
          </p>
        </div>
        <div className="flex gap-2.5">
          <button onClick={load} className="btn-outline text-sm" disabled={loading}>
            <RefreshCw className={`w-4 h-4 inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={markAll}
            className="btn-outline text-sm"
            disabled={busy || unread === 0}
          >
            <CheckCheck className="w-4 h-4 inline mr-1.5 -mt-0.5" />
            Mark all read
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card text-center py-14">
          <Bell className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
          <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
            No notifications
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm mx-auto">
            You will be notified when your submission is reviewed, a report is ready or a case is
            assigned to you.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => open(n)}
                className={`w-full flex items-start gap-3 rounded-lg border px-4 py-3.5 text-left transition-colors hover:border-[var(--accent)] ${
                  n.is_read
                    ? 'border-[var(--border)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--accent)] bg-[var(--accent-soft)]'
                }`}
              >
                <span
                  className="mt-1 w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: KIND_TONE[n.kind] || 'var(--accent)' }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-[var(--text-primary)]">{n.message}</span>
                    {!n.is_read && <span className="badge badge-info">New</span>}
                  </span>
                  <span className="block text-[11px] text-[var(--text-muted)] mono mt-1">
                    {n.kind}
                    {n.case_number ? ` · ${n.case_number}` : ''} · {fmt(n.created_at)}
                  </span>
                </span>
                {n.is_read && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-1" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
