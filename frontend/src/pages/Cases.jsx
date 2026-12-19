import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Inbox,
  X,
} from 'lucide-react'
import { casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'
import { statusMeta, CASE_LIFECYCLE, caseReportStatusMeta, analysisStatusMeta } from '../utils/caseStatus'

const EMPTY_FORM = { case_number: '', title: '', description: '' }
/* =========================================================================
   Cases page — role-aware list.
   ========================================================================= */
export default function Cases() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isAdmin = (user?.role || '') === 'admin'
  const [cases, setCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const firstFieldRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await casesAPI.list()
      setCases(Array.isArray(res.data) ? res.data : [])
      setError('')
    } catch (e) {
      setError(
        errorMessage(e, 'Could not load cases. Check your connection and try again.')
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Close modals on Escape.
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (open) firstFieldRef.current?.focus()
  }, [open])

  const validate = () => {
    const errs = {}
    const cn = form.case_number.trim()
    const title = form.title.trim()
    if (!cn) errs.case_number = 'Case number is required.'
    else if (cn.length < 3) errs.case_number = 'Case number must be at least 3 characters.'
    if (!title) errs.title = 'Title is required.'
    else if (title.length < 3) errs.title = 'Title must be at least 3 characters.'
    if (form.description.length > 2000)
      errs.description = 'Description must be 2000 characters or fewer.'
    return errs
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    const errs = validate()
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSubmitting(true)
    try {
      await casesAPI.create({
        case_number: form.case_number.trim(),
        title: form.title.trim(),
        description: form.description.trim(),
      })
      setOpen(false)
      setForm(EMPTY_FORM)
      setFieldErrors({})
      setSuccess('Case created successfully.')
      load()
    } catch (err) {
      const detailMsg = err.response?.data?.detail
      if (err.response?.status === 409) {
        setFieldErrors({ case_number: detailMsg || 'That case number already exists.' })
      } else if (typeof detailMsg === 'string') {
        setError(detailMsg)
      } else if (Array.isArray(detailMsg)) {
        setError(detailMsg.map((d) => d.msg).join(' '))
      } else {
        setError('Failed to create case. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const filtered = cases.filter((c) => {
    if (statusFilter && c.status !== statusFilter) return false
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      String(c.case_number || '').toLowerCase().includes(q) ||
      String(c.submission_ref || '').toLowerCase().includes(q) ||
      String(c.title || '').toLowerCase().includes(q) ||
      String(c.status || '').toLowerCase().includes(q) ||
      String(c.owner_username || '').toLowerCase().includes(q) ||
      String(c.assigned_username || '').toLowerCase().includes(q) ||
      String(c.report_status || '').toLowerCase().includes(q) ||
      String(c.analysis_status || '').toLowerCase().includes(q)
    )
  })

  const inputCls = (hasError) =>
    `input w-full${hasError ? ' border-[var(--danger)] focus:border-[var(--danger)] focus:ring-[var(--danger)]' : ''}`

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            {isAdmin ? 'Cases' : 'My Cases'}
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            {isAdmin
              ? 'All investigations across your workspace — open one to review, examine and report.'
              : 'Cases the Administrator has explicitly assigned to you — open one to examine evidence and reports.'}
          </p>
        </div>
        {isAdmin ? (
          <button onClick={() => setOpen(true)} className="btn-primary">
            <Plus className="w-4 h-4 inline mr-1.5 -mt-0.5" /> New Case
          </button>
        ) : (
          <button onClick={() => navigate('/submit-case')} className="btn-primary">
            <Plus className="w-4 h-4 inline mr-1.5 -mt-0.5" /> Submit New Case
          </button>
        )}
      </div>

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

      <div className="card overflow-hidden !p-0">
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              className="input w-full !pl-9"
              placeholder="Search by case number, title, investigator, status…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search cases"
            />
          </div>
          <select
            className="input w-auto max-w-[190px]"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {CASE_LIFECYCLE.map((s) => (
              <option key={s} value={s}>{statusMeta(s).label}</option>
            ))}
            {!CASE_LIFECYCLE.includes(statusFilter) && statusFilter && (
              <option value={statusFilter}>{statusMeta(statusFilter).label}</option>
            )}
          </select>
          <span className="hidden sm:block text-xs text-[var(--text-muted)] shrink-0">
            {filtered.length} of {cases.length}
          </span>
          <button onClick={load} className="btn-outline text-xs ml-auto" disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="table-header">Case ID</th>
                <th className="table-header">Title</th>
                <th className="table-header">Submitted</th>
                <th className="table-header">Investigator</th>
                <th className="table-header">Evidence</th>
                <th className="table-header">Investigation</th>
                <th className="table-header">Analysis</th>
                <th className="table-header">Report</th>
                <th className="table-header w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="table-cell text-center py-10">
                    <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)] mr-2 -mt-1" />
                    Loading cases…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="table-cell">
                    <div className="py-14 text-center">
                      <Inbox className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
                      <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                        {query ? 'No cases match your search' : 'No cases assigned yet'}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                        {query
                          ? `Nothing matches “${query}”. Try a different case number, title or status.`
                          : isAdmin
                            ? 'Create a case directly, or wait for an investigator submission.'
                            : 'Cases appear here once the Administrator assigns them to you. Submitted cases can be tracked on the Submit Case page.'}
                      </p>
                      {query ? (
                        <button onClick={() => setQuery('')} className="mt-4 btn-outline text-sm">
                          Clear search
                        </button>
                      ) : isAdmin ? (
                        <button onClick={() => setOpen(true)} className="mt-4 btn-primary text-sm">
                          <Plus className="w-4 h-4 inline mr-1.5 -mt-0.5" /> New Case
                        </button>
                      ) : (
                        <button
                          onClick={() => navigate('/submit-case')}
                          className="mt-4 btn-primary text-sm"
                        >
                          <Plus className="w-4 h-4 inline mr-1.5 -mt-0.5" /> Submit or Track Submissions
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const m = statusMeta(c.status)
                  const rm = caseReportStatusMeta(c.report_status)
                  const am = analysisStatusMeta(c.analysis_status)
                  return (
                    <tr key={c.id} className="hover:bg-[var(--bg-elevated)] transition-colors">
                      <td className="table-cell font-mono text-xs text-[var(--accent)] whitespace-nowrap">
                        {c.case_number}
                        {c.submission_ref && c.submission_ref !== c.case_number && (
                          <span className="block text-[10px] text-[var(--text-muted)]">
                            {c.submission_ref}
                          </span>
                        )}
                      </td>
                      <td className="table-cell max-w-[240px]">
                        <span className="block truncate text-[var(--text-primary)]">{c.title}</span>
                      </td>
                      <td className="table-cell font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {c.submitted_at || c.created_at
                          ? new Date(c.submitted_at || c.created_at).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="table-cell text-xs text-[var(--text-secondary)] max-w-[140px]">
                        <span className="block truncate">
                          {c.assigned_username || c.owner_username || '—'}
                        </span>
                        {c.assigned_username && (
                          <span className="block text-[10px] text-[var(--text-muted)]">assigned</span>
                        )}
                      </td>
                      <td className="table-cell font-mono text-xs text-[var(--text-secondary)]">
                        {c.evidence_count ?? 0}
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${m.badge}`}>{m.label}</span>
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${am.badge}`}>{am.label}</span>
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${rm.badge}`}>{rm.label}</span>
                      </td>
                      <td className="table-cell">
                        <button onClick={() => navigate(`/cases/${c.id}`)} className="btn-outline text-xs py-1.5">
                          Open
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---- Create case modal (Administrator) ---- */}
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-case-title"
            className="card w-full max-w-md max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3 mb-1">
              <h3 id="create-case-title" className="text-lg font-bold text-[var(--text-primary)]">
                Create Case
              </h3>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 -mr-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)] mb-4">
              A unique case number groups all evidence, events and audit entries. Directly created
              cases start as <span className="text-[var(--text-primary)]">Accepted</span> —
              submissions from investigators go through the review queue instead.
            </p>

            <form onSubmit={handleCreate} className="space-y-4" noValidate>
              <div>
                <label className="label" htmlFor="case-number">
                  Case Number <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  id="case-number"
                  ref={firstFieldRef}
                  className={inputCls(fieldErrors.case_number)}
                  value={form.case_number}
                  onChange={(e) => setForm({ ...form, case_number: e.target.value })}
                  placeholder="CASE-2026-001"
                  aria-invalid={!!fieldErrors.case_number}
                  aria-describedby={fieldErrors.case_number ? 'case-number-err' : undefined}
                />
                {fieldErrors.case_number && (
                  <p id="case-number-err" className="mt-1.5 text-xs text-[var(--danger)]">
                    {fieldErrors.case_number}
                  </p>
                )}
              </div>

              <div>
                <label className="label" htmlFor="case-title">
                  Title <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  id="case-title"
                  className={inputCls(fieldErrors.title)}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Ransomware incident — HQ servers"
                  aria-invalid={!!fieldErrors.title}
                  aria-describedby={fieldErrors.title ? 'case-title-err' : undefined}
                />
                {fieldErrors.title && (
                  <p id="case-title-err" className="mt-1.5 text-xs text-[var(--danger)]">
                    {fieldErrors.title}
                  </p>
                )}
              </div>

              <div>
                <label className="label" htmlFor="case-desc">Description</label>
                <textarea
                  id="case-desc"
                  className={inputCls(fieldErrors.description)}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                  placeholder="Optional scope, requester or context…"
                  aria-invalid={!!fieldErrors.description}
                />
                <div className="mt-1 flex justify-between gap-2">
                  {fieldErrors.description ? (
                    <p className="text-xs text-[var(--danger)]">{fieldErrors.description}</p>
                  ) : (
                    <span />
                  )}
                  <span className="text-[11px] text-[var(--text-muted)] mono">
                    {form.description.length}/2000
                  </span>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="btn-outline py-2.5"
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary py-2.5" disabled={submitting}>
                  {submitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 inline animate-spin mr-2 -mt-0.5" />
                      Creating…
                    </>
                  ) : (
                    'Create Case'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---- Case detail is now a real route at /cases/:id ---- */}
    </div>
  )
}
