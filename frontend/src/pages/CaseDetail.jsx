import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  RefreshCw,
  FolderOpen,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  User,
  FileText,
  Send,
  Download,
  Upload,
  Users,
  ShieldCheck,
  MessageSquareText,
  Activity,
  BarChart3,
  FileCheck2,
  Clock,
  Play,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import {
  casesAPI,
  submissionsAPI,
  reportsAPI,
  feedbackAPI,
  adminUsersAPI,
  analysesAPI,
} from '../services/api'
import { errorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'
import {
  statusMeta,
  ADMIN_STATUSES,
  CASE_LIFECYCLE,
  caseReportStatusMeta,
  analysisStatusMeta,
  moduleStatusMeta,
} from '../utils/caseStatus'
import { FEEDBACK_CATEGORIES } from '../utils/feedback'

const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

const MODULE_LABELS = {
  evidence_fusion: 'EvidenceFusion',
  anti_trace: 'AntiTrace',
  threat_replay: 'ThreatReplay',
}

/* =========================================================================
   Case detail page — the workflow hub at /cases/:id.
   Loads the full aggregate in one request, then exposes tabs for
   Overview / Evidence / Analysis / Reports / Activity.
   ========================================================================= */
export default function CaseDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isAdmin = (user?.role || '') === 'admin'

  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('overview')

  // Workflow controls
  const [newStatus, setNewStatus] = useState('')
  const [assignId, setAssignId] = useState('')
  const [shareId, setShareId] = useState('')
  const [respondText, setRespondText] = useState('')
  const [respondError, setRespondError] = useState('')
  const [users, setUsers] = useState([])

  // Report upload (admin, inline)
  const [rpTitle, setRpTitle] = useState('')
  const [rpNotes, setRpNotes] = useState('')
  const [rpFile, setRpFile] = useState(null)
  const [rpError, setRpError] = useState('')
  const rpRef = useRef(null)

  // Feedback (investigator)
  const [fbCat, setFbCat] = useState('')
  const [fbDesc, setFbDesc] = useState('')
  const [fbRemarks, setFbRemarks] = useState('')
  const [fbError, setFbError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await casesAPI.detail(id)
      setDetail(res.data)
      setNewStatus(res.data.case.status)
      setError('')
      if (isAdmin) {
        const u = await adminUsersAPI.list().catch(() => ({ data: [] }))
        setUsers(
          (Array.isArray(u.data) ? u.data : []).filter(
            (x) => x.role === 'investigator' && x.is_active
          )
        )
      }
    } catch (e) {
      setError(errorMessage(e, 'Could not load the case.'))
    } finally {
      setLoading(false)
    }
  }, [id, isAdmin])

  useEffect(() => { load() }, [load])

  const run = async (fn, okMsg) => {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await fn()
      await load()
      setSuccess(okMsg)
      return true
    } catch (e) {
      const msg = e.response?.data?.detail
      setError(typeof msg === 'string' ? msg : errorMessage(e, 'Action failed.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  const downloadReport = async (r) => {
    setError('')
    setSuccess('')
    try {
      const res = await reportsAPI.download(r.id)
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = r.original_filename || `report-${r.id}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setSuccess(`Downloaded "${r.title}" v${r.version}.`)
    } catch (e) {
      setError(errorMessage(e, 'Download failed.'))
    }
  }

  const uploadReport = async (e) => {
    e.preventDefault()
    setRpError('')
    if (!rpTitle.trim()) return setRpError('Report title is required.')
    if (!rpFile) return setRpError('Choose the report file.')
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('file', rpFile)
      fd.append('title', rpTitle.trim())
      fd.append('notes', rpNotes.trim())
      await reportsAPI.upload(id, fd)
      setRpTitle('')
      setRpNotes('')
      setRpFile(null)
      setSuccess('Report uploaded — case marked Report Ready, participants notified.')
      await load()
    } catch (err) {
      setRpError(errorMessage(err, 'Upload failed.'))
    } finally {
      setBusy(false)
    }
  }

  const fileFeedback = async (e) => {
    e.preventDefault()
    setFbError('')
    if (!fbCat) return setFbError('Choose a category.')
    if (!fbDesc.trim()) return setFbError('Describe your feedback.')
    setBusy(true)
    try {
      await feedbackAPI.submit(id, {
        category: fbCat,
        description: fbDesc.trim(),
        remarks: fbRemarks.trim() || undefined,
      })
      setFbCat('')
      setFbDesc('')
      setFbRemarks('')
      setSuccess('Feedback filed — stored separately from the report and evidence.')
      await load()
    } catch (err) {
      setFbError(errorMessage(err, 'Could not file feedback.'))
    } finally {
      setBusy(false)
    }
  }

  const inputCls = (bad) =>
    `input w-full${bad ? ' border-[var(--danger)]' : ''}`

  if (loading && !detail) {
    return (
      <div className="py-20 text-center">
        <RefreshCw className="w-6 h-6 inline animate-spin text-[var(--accent)]" />
        <p className="mt-3 text-sm text-[var(--text-muted)]">Loading case…</p>
      </div>
    )
  }

  // Covers both a fetch error AND a 403 (errorMessage returns '' for 403 —
  // never render the page body with a null detail aggregate).
  if (!detail) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <AlertTriangle className="w-10 h-10 mx-auto text-[var(--danger)]" />
        <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">Case unavailable</h2>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          {error || 'You do not have access to this case, or it no longer exists.'}
        </p>
        <button onClick={() => navigate('/cases')} className="mt-6 btn-outline text-sm">
          <ArrowLeft className="w-4 h-4 inline mr-1.5 -mt-0.5" /> Back to Cases
        </button>
      </div>
    )
  }

  const c = detail.case
  const meta = statusMeta(c.status)
  const inQueue = ['submitted', 'pending_review', 'additional_info_required'].includes(c.status)
  const myFeedbackAllowed =
    !isAdmin && ['report_ready', 'feedback_submitted'].includes(c.status)
  const reportMeta = caseReportStatusMeta(detail.report_status)
  const analysisMeta = analysisStatusMeta(detail.analysis_status)

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'evidence', label: `Evidence (${detail.evidence.length})` },
    { id: 'analysis', label: `Analysis (${detail.analyses.length})` },
    { id: 'reports', label: `Reports (${detail.reports.length})` },
    { id: 'activity', label: `Activity (${detail.activity.length})` },
    ...(isAdmin ? [{ id: 'workflow', label: 'Workflow' }] : []),
    ...(myFeedbackAllowed ? [{ id: 'feedback', label: 'Feedback' }] : []),
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            onClick={() => navigate('/cases')}
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0"
            aria-label="Back to cases"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <p className="mono text-xs text-[var(--accent)]">{c.case_number}</p>
            <h1 className="mt-1 text-xl font-bold text-[var(--text-primary)] tracking-tight break-words">
              {c.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={`badge ${meta.badge}`}>{meta.label}</span>
              <span className={`badge ${reportMeta.badge}`}>{reportMeta.label}</span>
              <span className={`badge ${analysisMeta.badge}`}>{analysisMeta.label}</span>
              {c.assigned_username && (
                <span className="badge badge-valid">
                  <User className="w-3 h-3 inline mr-1 -mt-0.5" />
                  {c.assigned_username}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Banners */}
      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div role="status" className="flex items-start gap-2.5 rounded-lg border border-[var(--success)] bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-[var(--border)] flex gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'border-[var(--accent)] text-[var(--accent)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ==================== Overview ==================== */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <dl className="space-y-4">
            <div>
              <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <FileText className="w-3.5 h-3.5" /> Description
              </dt>
              <dd className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap break-words">
                {c.description || <span className="text-[var(--text-muted)] italic">None provided.</span>}
              </dd>
            </div>
            {c.nature_of_investigation && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Nature / Type</dt>
                  <dd className="mt-1.5 text-sm text-[var(--text-secondary)]">{c.nature_of_investigation}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Submitted</dt>
                  <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">{fmt(c.submitted_at || c.created_at)}</dd>
                </div>
              </div>
            )}
            {c.investigation_request && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Investigation Request</dt>
                <dd className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">{c.investigation_request}</dd>
              </div>
            )}
            {c.case_details && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Case Details</dt>
                <dd className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">{c.case_details}</dd>
              </div>
            )}
            {c.remarks && (
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Remarks</dt>
                <dd className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">{c.remarks}</dd>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <User className="w-3.5 h-3.5" /> Submitted By
                </dt>
                <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">{c.owner_username || `#${c.owner_id}`}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Calendar className="w-3.5 h-3.5" /> Created
                </dt>
                <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">{fmt(c.created_at)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Reviewer</dt>
                <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">{c.reviewer_username || '—'}</dd>
              </div>
            </div>
          </dl>

          {/* Quick stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Evidence</p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{detail.evidence.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Analysis Runs</p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{detail.analyses.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Reports</p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{detail.reports.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Timeline Events</p>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{detail.counts.events}</p>
            </div>
          </div>

          {/* Lifecycle strip */}
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">Case Lifecycle</p>
            <ol className="flex flex-wrap gap-1.5">
              {CASE_LIFECYCLE.map((s, i) => {
                const active = s === c.status
                return (
                  <li
                    key={s}
                    className={`text-[10px] px-1.5 py-1 rounded border ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                    title={`Step ${i + 1}: ${s}`}
                  >
                    {i + 1}. {s.replace(/_/g, ' ')}
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
      )}

      {/* ==================== Evidence ==================== */}
      {tab === 'evidence' && (
        <div className="space-y-4">
          {detail.evidence.length === 0 ? (
            <div className="card py-14 text-center">
              <FileText className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
              <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">No evidence attached</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Evidence items appear here once uploaded to this case.</p>
            </div>
          ) : (
            <div className="card overflow-hidden !p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr>
                      <th className="table-header">ID</th>
                      <th className="table-header">File</th>
                      <th className="table-header">Type</th>
                      <th className="table-header">Size</th>
                      <th className="table-header">SHA-256</th>
                      <th className="table-header">Uploaded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.evidence.map((ev) => (
                      <tr key={ev.id} className="hover:bg-[var(--bg-elevated)] transition-colors">
                        <td className="table-cell font-mono text-xs text-[var(--accent)]">{ev.id}</td>
                        <td className="table-cell max-w-[220px]">
                          <span className="block truncate text-[var(--text-primary)]">{ev.original_filename}</span>
                        </td>
                        <td className="table-cell text-xs text-[var(--text-muted)]">{ev.mime_type || '—'}</td>
                        <td className="table-cell font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                          {ev.file_size ? `${(ev.file_size / 1024).toFixed(1)} KB` : '—'}
                        </td>
                        <td className="table-cell font-mono text-[11px] text-[var(--text-muted)] max-w-[140px]">
                          <span className="block truncate" title={ev.sha256 || ''}>
                            {ev.sha256 ? `${ev.sha256.slice(0, 16)}…` : '—'}
                          </span>
                        </td>
                        <td className="table-cell font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                          {fmt(ev.uploaded_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== Analysis ==================== */}
      {tab === 'analysis' && (
        <div className="space-y-4">
          {detail.analyses.length === 0 ? (
            <div className="card py-14 text-center">
              <BarChart3 className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
              <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">No analysis runs yet</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {isAdmin
                  ? 'Run forensic modules from their pages — outputs are saved against this Case ID.'
                  : 'The Administrator runs forensic modules; saved results appear here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {detail.analyses.map((run) => {
                const ms = moduleStatusMeta(run.status)
                const results = run.results || []
                return (
                  <div key={run.id} className="card">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {MODULE_LABELS[run.module] || run.module}
                      </span>
                      <span className={`badge ${ms.badge}`}>{ms.label}</span>
                      <span className="text-[11px] text-[var(--text-muted)] mono">
                        Run #{run.id} · {fmt(run.finished_at || run.started_at)}
                      </span>
                      <span className="ml-auto text-[11px] text-[var(--text-muted)]">
                        {results.length} result{results.length !== 1 ? 's' : ''}
                      </span>
                    </div>
                    {run.summary && (
                      <p className="mt-2 text-sm text-[var(--text-secondary)]">{run.summary}</p>
                    )}
                    {run.error && (
                      <p className="mt-2 text-xs text-[var(--warn)]">{run.error}</p>
                    )}
                    {results.length > 0 && (
                      <div className="mt-3 overflow-x-auto rounded-lg border border-[var(--border)]">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-[var(--bg-elevated)]">
                              <th className="px-3 py-2 font-semibold text-[var(--text-primary)]">Result</th>
                              <th className="px-3 py-2 font-semibold text-[var(--text-primary)]">Detail</th>
                              <th className="px-3 py-2 font-semibold text-[var(--text-primary)]">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {results.slice(0, 20).map((r) => (
                              <tr key={r.id} className="border-t border-[var(--border)]">
                                <td className="px-3 py-2 text-[var(--text-secondary)] max-w-[200px]">
                                  <span className="block truncate">{r.label}</span>
                                </td>
                                <td className="px-3 py-2 text-[var(--text-muted)] max-w-[300px]">
                                  <span className="block truncate">{r.detail || '—'}</span>
                                </td>
                                <td className="px-3 py-2">
                                  <span className={`badge ${r.status === 'ok' ? 'badge-valid' : r.status === 'fail' ? 'badge-invalid' : 'badge-info'}`}>
                                    {r.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== Reports ==================== */}
      {tab === 'reports' && (
        <div className="space-y-5">
          {/* Report list */}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              Report Versions
            </p>
            {detail.reports.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] rounded-lg border border-dashed border-[var(--border)] px-3.5 py-4 text-center">
                {isAdmin
                  ? 'No report generated or uploaded yet for this case.'
                  : 'No report has been released for this case yet.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {detail.reports.map((r) => {
                  const rs = reportStatusMeta(r.status)
                  return (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-[var(--text-primary)] truncate">
                          {r.title}{' '}
                          <span className="badge badge-info ml-1">v{r.version}</span>
                          <span className={`badge ${rs.badge} ml-1`}>{rs.label}</span>
                          <span className="badge badge ml-1">{r.kind === 'generated' ? 'Generated' : 'Upload'}</span>
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mono truncate">
                          {r.original_filename} · {fmt(r.generated_at || r.created_at)}
                          {r.sha256 ? ` · sha256 ${r.sha256.slice(0, 12)}…` : ''}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {r.kind === 'generated' && (
                          <button
                            className="btn-outline text-xs py-1.5"
                            onClick={() => navigate(`/reports/${r.id}`)}
                          >
                            <FileText className="w-3 h-3 inline mr-1 -mt-0.5" />
                            Preview
                          </button>
                        )}
                        <button
                          className="btn-outline text-xs py-1.5"
                          onClick={() => downloadReport(r)}
                        >
                          <Download className="w-3 h-3 inline mr-1 -mt-0.5" />
                          Download
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* Admin: generate + upload */}
          {isAdmin && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[var(--border)] p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                  Generate 15-Section Report
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mb-3">
                  Built from saved case data only — evidence hashes, analysis runs, chain of custody.
                  Missing outputs render as "Not Executed" / "Not Available" / "Not Applicable".
                </p>
                <button
                  className="btn-primary text-sm py-2.5"
                  disabled={busy}
                  onClick={() =>
                    run(
                      async () => {
                        const res = await reportsAPI.generate(id)
                        navigate(`/reports/${res.data.id}`)
                      },
                      'Draft report generated.'
                    )
                  }
                >
                  <FileCheck2 className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                  Generate Draft Report
                </button>
              </div>

              <form onSubmit={uploadReport} className="rounded-lg border border-[var(--border)] p-3.5 space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Upload External Report
                </p>
                <input
                  className="input w-full"
                  placeholder="Report title"
                  value={rpTitle}
                  onChange={(e) => setRpTitle(e.target.value)}
                  maxLength={255}
                  aria-label="Report title"
                />
                <textarea
                  className="input w-full"
                  rows={2}
                  placeholder="Notes (optional)"
                  value={rpNotes}
                  onChange={(e) => setRpNotes(e.target.value)}
                  aria-label="Report notes"
                />
                <div className="flex flex-wrap items-center gap-2.5">
                  <button type="button" className="btn-outline text-xs py-2" onClick={() => rpRef.current?.click()}>
                    <Upload className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                    {rpFile ? rpFile.name : 'Choose file'}
                  </button>
                  <input
                    ref={rpRef}
                    type="file"
                    className="hidden"
                    accept=".pdf,.doc,.docx,.txt,.rtf,.md,.xlsx,.csv,.zip"
                    onChange={(e) => {
                      setRpFile(e.target.files?.[0] || null)
                      e.target.value = ''
                    }}
                  />
                  <button type="submit" className="btn-primary text-xs py-2" disabled={busy}>
                    {busy ? 'Uploading…' : 'Upload Report'}
                  </button>
                </div>
                {rpError && <p className="text-xs text-[var(--danger)]">{rpError}</p>}
              </form>
            </div>
          )}
        </div>
      )}

      {/* ==================== Activity ==================== */}
      {tab === 'activity' && (
        <div className="space-y-3">
          {detail.activity.length === 0 ? (
            <div className="card py-14 text-center">
              <Clock className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
              <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">No activity recorded yet</p>
            </div>
          ) : (
            <div className="card">
              <ul className="space-y-3">
                {detail.activity.map((a, i) => (
                  <li key={i} className="flex gap-3 items-start">
                    <span
                      className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        a.kind === 'audit'
                          ? 'bg-[var(--info)]'
                          : a.kind === 'assignment'
                            ? 'bg-[var(--accent)]'
                            : a.kind === 'analysis'
                              ? 'bg-[var(--warn)]'
                              : a.kind === 'feedback'
                                ? 'bg-[var(--success)]'
                                : 'bg-[var(--text-muted)]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-[var(--text-secondary)] break-words">
                        {a.detail || a.action}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] mono mt-0.5">
                        {fmt(a.at)}
                        {a.actor ? ` · ${a.actor}` : ''}
                        {` · ${a.kind}`}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* ==================== Workflow (admin) ==================== */}
      {tab === 'workflow' && isAdmin && (
        <div className="space-y-5">
          {/* Status transition */}
          <div className="rounded-lg border border-[var(--border)] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">Case Status</p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                className="input flex-1"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                aria-label="Case status"
              >
                {CASE_LIFECYCLE.map((s) => (
                  <option key={s} value={s}>{statusMeta(s).label}</option>
                ))}
                {!CASE_LIFECYCLE.includes(c.status) && (
                  <option value={c.status}>{statusMeta(c.status).label}</option>
                )}
              </select>
              <button
                className="btn-primary text-sm py-2.5"
                disabled={busy || newStatus === c.status}
                onClick={() =>
                  run(
                    () => submissionsAPI.setStatus(c.id, newStatus),
                    `Status updated to ${statusMeta(newStatus).label}.`
                  )
                }
              >
                Apply Status
              </button>
            </div>
          </div>

          {/* Assignment */}
          <div className="rounded-lg border border-[var(--border)] p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              <Users className="w-3.5 h-3.5" /> Investigator Assignment
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                className="input flex-1"
                value={assignId}
                onChange={(e) => setAssignId(e.target.value)}
                aria-label="Assign investigator"
              >
                <option value="">
                  {c.assigned_username ? `Assigned: ${c.assigned_username}` : 'Select an investigator…'}
                </option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.username} ({u.email})</option>
                ))}
              </select>
              <div className="flex gap-2">
                <button
                  className="btn-primary text-sm py-2.5"
                  disabled={busy || !assignId}
                  onClick={async () => {
                    if (await run(() => submissionsAPI.assign(c.id, Number(assignId)), 'Investigator assigned.')) {
                      setAssignId('')
                    }
                  }}
                >
                  Assign
                </button>
                {c.assigned_to && (
                  <button
                    className="btn-outline text-sm py-2.5"
                    disabled={busy}
                    onClick={() => run(() => submissionsAPI.assign(c.id, null), 'Assignment cleared.')}
                  >
                    Unassign
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Sharing */}
          <div className="rounded-lg border border-[var(--border)] p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              <ShieldCheck className="w-3.5 h-3.5" /> Share With Another Investigator
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                className="input flex-1"
                value={shareId}
                onChange={(e) => setShareId(e.target.value)}
                aria-label="Share with investigator"
              >
                <option value="">Select an investigator…</option>
                {users
                  .filter(
                    (u) =>
                      u.id !== c.owner_id && u.id !== c.assigned_to &&
                      !(c.shared_with_ids || []).includes(u.id)
                  )
                  .map((u) => (
                    <option key={u.id} value={u.id}>{u.username} ({u.email})</option>
                  ))}
              </select>
              <button
                className="btn-primary text-sm py-2.5"
                disabled={busy || !shareId}
                onClick={async () => {
                  if (await run(() => submissionsAPI.share(c.id, Number(shareId)), 'Access shared.')) {
                    setShareId('')
                  }
                }}
              >
                Share
              </button>
            </div>
            {(c.shared_with_ids || []).length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {c.shared_with_ids.map((uid) => {
                  const u = users.find((x) => x.id === uid)
                  return (
                    <li
                      key={uid}
                      className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
                    >
                      <span className="text-xs text-[var(--text-secondary)] mono truncate">
                        {u ? u.username : `user #${uid}`}
                      </span>
                      <button
                        className="btn-outline text-[11px] py-1 px-2"
                        disabled={busy}
                        onClick={() => run(() => submissionsAPI.unshare(c.id, uid), 'Access revoked.')}
                      >
                        Revoke
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* ==================== Feedback ==================== */}
      {tab === 'feedback' && (
        <div className="space-y-5">
          {/* Feedback list */}
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
              <MessageSquareText className="w-3.5 h-3.5" /> Feedback
            </p>
            {detail.feedback.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] rounded-lg border border-dashed border-[var(--border)] px-3.5 py-4 text-center">
                No feedback on this case yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {detail.feedback.map((f) => (
                  <li key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge badge-warn">{f.category}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {f.investigator_username || `investigator #${f.investigator_id}`} · {fmt(f.created_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--text-secondary)] whitespace-pre-wrap">{f.description}</p>
                    {f.remarks && (
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">Remarks: {f.remarks}</p>
                    )}
                    {f.response ? (
                      <div className="mt-2 rounded-md border border-[var(--success)] bg-[var(--success-soft)] px-2.5 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--success)]">
                          Admin response · {fmt(f.responded_at)}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)] whitespace-pre-wrap">{f.response}</p>
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] text-[var(--text-muted)]">Awaiting administrator response</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* File feedback (investigator) */}
          {myFeedbackAllowed && (
            <form onSubmit={fileFeedback} className="rounded-lg border border-[var(--border)] p-3.5 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                File Feedback on the Report
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  className={inputCls(!fbCat && !!fbError)}
                  value={fbCat}
                  onChange={(e) => setFbCat(e.target.value)}
                  aria-label="Feedback category"
                >
                  <option value="">Category…</option>
                  {FEEDBACK_CATEGORIES.map((x) => (
                    <option key={x} value={x}>{x}</option>
                  ))}
                </select>
                <input
                  className="input w-full"
                  placeholder="Remarks (optional)"
                  value={fbRemarks}
                  onChange={(e) => setFbRemarks(e.target.value)}
                  aria-label="Feedback remarks"
                />
              </div>
              <textarea
                className={inputCls(!fbDesc.trim() && !!fbError)}
                rows={3}
                placeholder="What is missing, inconsistent or needs re-examination?"
                value={fbDesc}
                onChange={(e) => setFbDesc(e.target.value)}
                aria-label="Feedback description"
              />
              {fbError && <p className="text-xs text-[var(--danger)]">{fbError}</p>}
              <button type="submit" className="btn-primary text-xs py-2" disabled={busy}>
                <Send className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                Submit Feedback
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
