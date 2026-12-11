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
} from 'lucide-react'
import {
  casesAPI,
  evidenceAPI,
  antiTraceAPI,
  threatReplayAPI,
  auditAPI,
} from '../services/api'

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

const StatCard = ({ label, value, hint, icon: Icon, tone, loading }) => (
  <div className="card card-hover relative overflow-hidden">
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

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [stats, setStats] = useState({ cases: 0, evidence: 0, alerts: 0, events: 0 })
  const [recent, setRecent] = useState([])
  const [activeCases, setActiveCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const casesRes = await casesAPI.list()
        const cases = Array.isArray(casesRes.data) ? casesRes.data : []

        const perCase = await Promise.all(
          cases.map(async (c) => {
            const [ev, tl, verify] = await Promise.all([
              evidenceAPI.list(c.id).catch(() => ({ data: [] })),
              threatReplayAPI.timeline(c.id).catch(() => ({ data: {} })),
              antiTraceAPI.verifyCase(c.id).catch(() => ({ data: null })),
            ])
            const evidenceCount = Array.isArray(ev.data) ? ev.data.length : 0
            const eventCount = tl.data?.total_events || 0
            const rows = Array.isArray(verify.data?.results) ? verify.data.results : []
            const alerts = rows.filter(
              (r) => r.integrity_valid === false || r.anomaly_detected === true
            ).length
            return { evidenceCount, eventCount, alerts }
          })
        )

        const auditRes = await auditAPI.list().catch(() => ({ data: [] }))
        const logs = Array.isArray(auditRes.data) ? auditRes.data : []

        if (cancelled) return
        setStats({
          cases: cases.length,
          evidence: perCase.reduce((s, x) => s + x.evidenceCount, 0),
          alerts: perCase.reduce((s, x) => s + x.alerts, 0),
          events: perCase.reduce((s, x) => s + x.eventCount, 0),
        })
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
  }, [])

  const statsList = [
    {
      label: 'Active Cases',
      value: stats.cases,
      hint: 'Investigations opened',
      icon: FolderOpen,
      tone: '#3b82f6',
      to: '/cases',
    },
    {
      label: 'Evidence Items',
      value: stats.evidence,
      hint: 'Verified working copies',
      icon: Layers,
      tone: '#22d3ee',
      to: '/evidence',
    },
    {
      label: 'Integrity Alerts',
      value: stats.alerts,
      hint: 'Hash mismatches flagged',
      icon: AlertTriangle,
      tone: stats.alerts > 0 ? '#f59e0b' : '#22c55e',
      to: '/anti-trace',
    },
    {
      label: 'Timeline Events',
      value: stats.events,
      hint: 'Reconstructed events',
      icon: Activity,
      tone: '#a78bfa',
      to: '/threat-replay',
    },
  ]

  const quickActions = [
    { label: 'Open Cases', desc: 'Browse and manage investigations', icon: FolderOpen, to: '/cases' },
    { label: 'Upload Evidence', desc: 'Ingest a new working copy', icon: Layers, to: '/evidence' },
    { label: 'Verify Integrity', desc: 'Re-check SHA-256/512 hashes', icon: ShieldCheck, to: '/anti-trace' },
    { label: 'View Timeline', desc: 'Replay reconstructed events', icon: Activity, to: '/threat-replay' },
  ]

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
              Chain of custody active
            </span>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              Welcome back, {user?.username || 'Investigator'}
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)] max-w-xl">
              Overview of active investigations, evidence integrity and forensic
              findings across your workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button className="btn-primary text-sm" onClick={() => navigate('/cases')}>
              <FilePlus2 className="w-4 h-4 inline mr-1.5 -mt-0.5" />
              New Case
            </button>
            <button className="btn-outline text-sm" onClick={() => navigate('/audit')}>
              Audit Log
              <ArrowRight className="w-4 h-4 inline ml-1.5 -mt-0.5" />
            </button>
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

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statsList.map((s) => (
          <StatCard key={s.label} {...s} loading={loading} />
        ))}
      </div>

      {/* Activity + actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 card">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Recent Activity
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Latest entries from the immutable audit log
              </p>
            </div>
            <button
              onClick={() => navigate('/audit')}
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
                No audit entries yet. Create a case to get started.
              </p>
              <button
                onClick={() => navigate('/cases')}
                className="mt-4 btn-outline text-sm"
              >
                Create your first case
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
                    style={{ backgroundColor: actionTone(log.action) }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {String(log.action || '').replace(/_/g, ' ')}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mono truncate mt-0.5">
                      {log.resource_type || 'system'}
                      {log.resource_id ? ` #${log.resource_id}` : ''}
                      {log.details ? ` · ${log.details}` : ''}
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
                      onClick={() => navigate('/cases')}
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
                        {c.status}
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
