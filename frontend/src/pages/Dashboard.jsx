import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { errorMessage } from '../utils/errors'
import {
  FilePlus2,
  FolderOpen,
  ShieldCheck,
  AlertTriangle,
  Activity,
  Layers,
  ArrowRight,
  Clock,
  TrendingUp,
  Server,
  Bell,
  FileCheck2,
  MessageSquareText,
  BarChart3,
  Users,
  KeyRound,
  Inbox,
  CheckCircle2,
} from 'lucide-react'
import {
  casesAPI,
  auditAPI,
  reportsAPI,
  notificationsAPI,
  dashboardAPI,
} from '../services/api'
import { CASE_LIFECYCLE, statusMeta } from '../utils/caseStatus'

const formatAgo = (iso) => {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}d ago`
  return new Date(iso).toLocaleDateString()
}

const StatCard = ({ label, value, hint, icon: Icon, tone, loading, to }) => (
  <div
    className="card card-hover relative overflow-hidden cursor-pointer"
    onClick={to ? () => window.location.assign(to) : undefined}
    role={to ? 'button' : undefined}
    tabIndex={to ? 0 : undefined}
    onKeyDown={to ? (e) => e.key === 'Enter' && window.location.assign(to) : undefined}
  >
    <div
      className="absolute inset-x-0 top-0 h-[3px]"
      style={{ background: `linear-gradient(90deg, ${tone} 0%, transparent 100%)` }}
      aria-hidden="true"
    />
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </p>
        <p className="mt-2 text-3xl font-bold tabular-nums text-[var(--text-primary)]">
          {loading ? (
            <span className="inline-block w-12 h-8 rounded bg-[var(--bg-elevated)] animate-pulse" />
          ) : (
            value
          )}
        </p>
        <p className="mt-1.5 text-xs text-[var(--text-muted)] truncate">{hint}</p>
      </div>
      <span
        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${tone}1f`, color: tone }}
      >
        <Icon className="w-5 h-5" />
      </span>
    </div>
  </div>
)

const actionTone = (action = '') => {
  const a = action.toLowerCase()
  if (a.includes('delete') || a.includes('fail')) return 'var(--danger)'
  if (a.includes('create') || a.includes('add') || a.includes('upload'))
    return 'var(--success)'
  if (a.includes('verify') || a.includes('integrity')) return 'var(--accent)'
  return 'var(--info)'
}

/* The full 10-step case lifecycle with live counts — rendered on both the
   Administrator and Investigator dashboards. */
const StatusLifecycle = ({ counts, loading }) => {
  const total = CASE_LIFECYCLE.reduce((s, k) => s + (counts[k] || 0), 0)
  return (
    <div className="card">
      <div className="flex items-center justify-between gap-3 mb-1">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Case Lifecycle</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            All ten workflow stages across your cases
          </p>
        </div>
        <span className="badge badge-info shrink-0">{loading ? '…' : total} cases</span>
      </div>
      <ol className="mt-4 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
        {CASE_LIFECYCLE.map((status, i) => {
          const n = counts[status] || 0
          return (
            <li
              key={status}
              className={`rounded-lg border px-2.5 py-2 transition-colors ${
                n > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg-elevated)]'
              }`}
              title={`${status} (${n})`}
            >
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-[var(--bg)] border border-[var(--border)] text-[9px] font-bold flex items-center justify-center text-[var(--text-muted)] shrink-0">
                  {i + 1}
                </span>
                <span className="text-[10px] font-medium text-[var(--text-muted)] truncate">
                  {statusMeta(status).label}
                </span>
              </div>
              <p className="mt-1 text-lg font-bold tabular-nums text-[var(--text-primary)]">
                {loading ? '–' : n}
              </p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/* Icon + tone per counter key — shared by both role variants. */
const COUNTER_STYLE = {
  total_cases: { icon: FolderOpen, tone: '#3b82f6', to: '/cases' },
  pending_review: { icon: Inbox, tone: '#f59e0b', to: '/submissions' },
  under_examination: { icon: Activity, tone: '#a78bfa', to: '/cases' },
  evidence_items: { icon: Layers, tone: '#22d3ee', to: '/evidence' },
  reports_released: { icon: FileCheck2, tone: '#22c55e', to: '/reports' },
  reports_awaiting_approval: { icon: CheckCircle2, tone: '#f59e0b', to: '/reports' },
  active_assignments: { icon: KeyRound, tone: '#3b82f6', to: '/access-management' },
  analysis_runs: { icon: BarChart3, tone: '#a78bfa', to: '/investigation' },
  my_cases: { icon: FolderOpen, tone: '#3b82f6', to: '/cases' },
  my_evidence: { icon: Layers, tone: '#22d3ee', to: '/evidence' },
  released_reports: { icon: FileCheck2, tone: '#22c55e', to: '/reports' },
  awaiting_feedback: { icon: MessageSquareText, tone: '#f59e0b', to: '/reports' },
  my_feedback: { icon: MessageSquareText, tone: '#22d3ee', to: '/feedback' },
  unread_notifications: { icon: Bell, tone: '#f59e0b', to: '/notifications' },
  submissions_in_review: { icon: Clock, tone: '#f59e0b', to: '/submit-case' },
}

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isAdmin = (user?.role || '') === 'admin'
  const [counters, setCounters] = useState([])
  const [counts, setCounts] = useState({})
  const [recent, setRecent] = useState([])
  const [activeCases, setActiveCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        // 8 role-scoped counters from one endpoint (no N+1 fan-out).
        const [statsRes, casesRes] = await Promise.all([
          dashboardAPI.stats().catch(() => ({ data: { counters: [] } })),
          casesAPI.list().catch(() => ({ data: [] })),
        ])
        const cases = Array.isArray(casesRes.data) ? casesRes.data : []

        const statusCounts = {}
        cases.forEach((c) => {
          statusCounts[c.status] = (statusCounts[c.status] || 0) + 1
        })

        const [reportsRes, notesRes, auditRes] = await Promise.all([
          reportsAPI.mine().catch(() => ({ data: [] })),
          notificationsAPI.list().catch(() => ({ data: [] })),
          isAdmin ? auditAPI.list().catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
        ])
        const myReports = Array.isArray(reportsRes.data) ? reportsRes.data : []
        const myNotes = Array.isArray(notesRes.data) ? notesRes.data : []
        const logs = isAdmin ? (Array.isArray(auditRes.data) ? auditRes.data : []) : myNotes

        if (cancelled) return
        setCounters(Array.isArray(statsRes.data?.counters) ? statsRes.data.counters : [])
        setCounts(statusCounts)
        setRecent(logs.slice(0, 6))
        setActiveCases(cases.slice(0, 5))
        setError('')
      } catch (e) {
        if (!cancelled) {
          setError(
            errorMessage(e, 'Could not reach the API. Check your connection and try again.')
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [isAdmin])

  const quickActions = isAdmin
    ? [
        { label: 'Open Cases', desc: 'Browse and manage investigations', icon: FolderOpen, to: '/cases' },
        { label: 'Upload Evidence', desc: 'Ingest a new working copy', icon: Layers, to: '/evidence' },
        { label: 'Verify Integrity', desc: 'Re-check SHA-256/512 hashes', icon: ShieldCheck, to: '/anti-trace' },
        { label: 'Generate Report', desc: '15-section report from saved outputs', icon: FileCheck2, to: '/reports' },
      ]
    : [
        { label: 'Submit New Case', desc: 'Send a case for admin review', icon: FilePlus2, to: '/submit-case' },
        { label: 'Track Submissions', desc: 'Follow your submission status', icon: Clock, to: '/submit-case' },
        { label: 'My Cases', desc: 'Cases assigned to me', icon: FolderOpen, to: '/cases' },
        { label: 'My Reports', desc: 'Download released reports', icon: FileCheck2, to: '/reports' },
      ]

  const activityTitle = isAdmin ? 'Recent Activity' : 'Recent Notifications'
  const activityHint = isAdmin
    ? 'Latest entries from the immutable audit log'
    : 'Updates on your submissions, reviews and reports'

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="card relative overflow-hidden">
        <div
          className="absolute -right-24 -top-24 w-72 h-72 rounded-full opacity-20 blur-3xl"
          style={{ background: 'var(--accent)' }}
          aria-hidden="true"
        />
        <div className="relative flex flex-col md:flex-row md:items-end md:justify-between gap-5">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[var(--accent)]">
              <Server className="w-3.5 h-3.5" />
              {isAdmin ? 'Administrator workspace' : 'Chain of custody active'}
            </span>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              Welcome back, {user?.username || 'Investigator'}
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)] max-w-xl">
              {isAdmin
                ? 'Review submissions, examine evidence with the forensic engines, generate reports and release them.'
                : 'Submit cases for review, track your submissions and work the cases the Administrator assigns to you.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            {isAdmin ? (
              <>
                <button className="btn-primary text-sm" onClick={() => navigate('/cases')}>
                  <FilePlus2 className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                  New Case
                </button>
                <button className="btn-outline text-sm" onClick={() => navigate('/audit')}>
                  Audit Log
                  <ArrowRight className="w-4 h-4 inline ml-1.5 -mt-0.5" />
                </button>
              </>
            ) : (
              <>
                <button className="btn-primary text-sm" onClick={() => navigate('/submit-case')}>
                  <FilePlus2 className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                  Submit New Case
                </button>
                <button className="btn-outline text-sm" onClick={() => navigate('/notifications')}>
                  Notifications
                  <ArrowRight className="w-4 h-4 inline ml-1.5 -mt-0.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {error && (
          <div
            className="relative mt-5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]"
            role="alert"
          >
            <AlertTriangle className="w-4 h-4 inline mr-2 -mt-0.5 text-[var(--danger)]" />
            {error}
          </div>
        )}
      </div>

      {/* 8 role-scoped counters from /dashboard/stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {counters.map((c) => {
          const style = COUNTER_STYLE[c.key] || { icon: BarChart3, tone: '#3b82f6' }
          return (
            <StatCard
              key={c.key}
              label={c.label}
              value={c.value}
              hint={isAdmin ? 'All workspace data' : 'Scoped to your assignments'}
              icon={style.icon}
              tone={style.tone}
              to={style.to}
              loading={loading}
            />
          )
        })}
        {loading && counters.length === 0 &&
          Array.from({ length: 8 }).map((_, i) => (
            <StatCard key={`skeleton-${i}`} label="Loading…" value={0} hint="" icon={BarChart3} tone="#3b82f6" loading />
          ))}
      </div>

      {/* 10-status lifecycle (both roles) */}
      <StatusLifecycle counts={counts} loading={loading} />

      {/* Activity + actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 card">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {activityTitle}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">{activityHint}</p>
            </div>
            <button
              onClick={() => navigate(isAdmin ? '/audit' : '/notifications')}
              className="text-xs font-medium text-[var(--accent)] hover:underline shrink-0"
            >
              View all
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-lg bg-[var(--bg-elevated)] animate-pulse"
                />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="py-12 text-center">
              <Clock className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
              <p className="mt-3 text-sm text-[var(--text-muted)]">
                {isAdmin
                  ? 'No audit entries yet. Create a case to get started.'
                  : 'No notifications yet. Submit a case to get started.'}
              </p>
              <button
                onClick={() => navigate(isAdmin ? '/cases' : '/submit-case')}
                className="mt-4 btn-outline text-sm"
              >
                {isAdmin ? 'Create your first case' : 'Submit your first case'}
              </button>
            </div>
          ) : (
            <ul className="space-y-2">
              {recent.map((log, i) => (
                <li
                  key={log.id || i}
                  className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-3"
                >
                  <span
                    className="mt-0.5 w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: isAdmin ? actionTone(log.action) : 'var(--accent)' }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {isAdmin
                        ? String(log.action || '').replace(/_/g, ' ')
                        : log.message || 'Notification'}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mono truncate mt-0.5">
                      {isAdmin
                        ? `${log.resource_type || 'system'}${log.resource_id ? ` #${log.resource_id}` : ''}${
                            log.details ? ` · ${log.details}` : ''
                          }`
                        : `${log.kind || 'update'}${log.case_number ? ` · ${log.case_number}` : ''}`}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)] shrink-0 whitespace-nowrap">
                    {formatAgo(log.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-5">
          <div className="card">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-1">
              Quick Actions
            </h2>
            <p className="text-xs text-[var(--text-muted)] mb-4">
              Jump straight to a workflow
            </p>
            <div className="space-y-2">
              {quickActions.map((a) => (
                <button
                  key={a.label}
                  onClick={() => navigate(a.to)}
                  className="w-full flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-3 text-left transition-all duration-200 hover:border-[var(--accent)] hover:-translate-y-0.5"
                >
                  <span className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] flex items-center justify-center shrink-0">
                    <a.icon className="w-4.5 h-4.5 text-[var(--accent)]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-[var(--text-primary)] truncate">
                      {a.label}
                    </span>
                    <span className="block text-[11px] text-[var(--text-muted)] truncate">
                      {a.desc}
                    </span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Recent Cases
              </h2>
              <TrendingUp className="w-4 h-4 text-[var(--text-muted)]" />
            </div>
            {loading ? (
              <div className="space-y-2">
                {[0, 1].map((i) => (
                  <div key={i} className="h-12 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
                ))}
              </div>
            ) : activeCases.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4 text-center">
                No cases yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {activeCases.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => navigate(`/cases/${c.id}`)}
                      className="w-full flex items-center gap-3 rounded-lg border border-[var(--border)] px-3 py-2.5 text-left transition-colors hover:border-[var(--accent)]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-[var(--text-primary)] truncate">
                          {c.title}
                        </span>
                        <span className="block text-[11px] text-[var(--text-muted)] mono truncate">
                          {c.case_number}
                        </span>
                      </span>
                      <span className="badge badge-info shrink-0 capitalize">
                        {c.status.replace(/_/g, ' ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
