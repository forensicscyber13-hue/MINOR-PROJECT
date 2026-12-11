import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Plus,
  Search,
  RefreshCw,
  FolderOpen,
  X,
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Calendar,
  User,
  FileText,
} from 'lucide-react'
import { casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'

const EMPTY_FORM = { case_number: '', title: '', description: '' }

export default function Cases() {
  const [cases, setCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState(null)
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

  // Close the create modal on Escape.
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
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      String(c.case_number || '').toLowerCase().includes(q) ||
      String(c.title || '').toLowerCase().includes(q) ||
      String(c.status || '').toLowerCase().includes(q)
    )
  })

  const inputCls = (hasError) =>
    `input w-full${hasError ? ' border-[var(--danger)] focus:border-[var(--danger)] focus:ring-[var(--danger)]' : ''}`

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">Cases</h1>
          <p className="text-[var(--text-muted)] mt-1">Manage forensic investigation cases.</p>
        </div>
        <button onClick={() => setOpen(true)} className="btn-primary">
          <Plus className="w-4 h-4 inline mr-1.5 -mt-0.5" /> New Case
        </button>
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
              placeholder="Search by case number, title or status…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search cases"
            />
          </div>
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
                <th className="table-header">Case Number</th>
                <th className="table-header">Title</th>
                <th className="table-header">Status</th>
                <th className="table-header">Owner</th>
                <th className="table-header">Created</th>
                <th className="table-header w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="table-cell text-center py-10">
                    <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)] mr-2 -mt-1" />
                    Loading cases…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-cell">
                    <div className="py-14 text-center">
                      <Inbox className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
                      <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                        {query ? 'No cases match your search' : 'No cases yet'}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                        {query
                          ? `Nothing matches “${query}”. Try a different case number, title or status.`
                          : 'Create your first case to start ingesting evidence.'}
                      </p>
                      {query ? (
                        <button onClick={() => setQuery('')} className="mt-4 btn-outline text-sm">
                          Clear search
                        </button>
                      ) : (
                        <button onClick={() => setOpen(true)} className="mt-4 btn-primary text-sm">
                          <Plus className="w-4 h-4 inline mr-1.5 -mt-0.5" /> New Case
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-elevated)] transition-colors">
                    <td className="table-cell font-mono text-xs text-[var(--accent)] whitespace-nowrap">
                      {c.case_number}
                    </td>
                    <td className="table-cell max-w-[280px]">
                      <span className="block truncate text-[var(--text-primary)]">{c.title}</span>
                    </td>
                    <td className="table-cell">
                      <span className={`badge ${c.status === 'open' ? 'badge-valid' : 'badge-info'} capitalize`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="table-cell text-xs text-[var(--text-muted)]">{c.owner_id}</td>
                    <td className="table-cell font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                      {c.created_at ? new Date(c.created_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="table-cell">
                      <button onClick={() => setDetail(c)} className="btn-outline text-xs py-1.5">
                        Open
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---- Create case modal ---- */}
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
              A unique case number groups all evidence, events and audit entries.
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

      {/* ---- Case detail modal ---- */}
      {detail && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDetail(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="case-detail-title"
            className="card w-full max-w-lg max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center shrink-0">
                  <FolderOpen className="w-5 h-5 text-[var(--accent)]" />
                </span>
                <div className="min-w-0">
                  <p className="mono text-xs text-[var(--accent)]">{detail.case_number}</p>
                  <h3 id="case-detail-title" className="text-lg font-bold text-[var(--text-primary)] truncate">
                    {detail.title}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setDetail(null)}
                aria-label="Close dialog"
                className="p-1.5 -mr-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <span className={`badge ${detail.status === 'open' ? 'badge-valid' : 'badge-info'} capitalize`}>
                {detail.status}
              </span>
              <span className="badge badge-info">ID #{detail.id}</span>
            </div>

            <dl className="mt-5 space-y-4">
              <div>
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <FileText className="w-3.5 h-3.5" /> Description
                </dt>
                <dd className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap break-words">
                  {detail.description || (
                    <span className="text-[var(--text-muted)] italic">No description provided.</span>
                  )}
                </dd>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <User className="w-3.5 h-3.5" /> Owner
                  </dt>
                  <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">
                    {detail.owner_id ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <Calendar className="w-3.5 h-3.5" /> Created
                  </dt>
                  <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">
                    {detail.created_at ? new Date(detail.created_at).toLocaleString() : '—'}
                  </dd>
                </div>
              </div>
            </dl>

            <div className="mt-6 flex sm:justify-end">
              <button onClick={() => setDetail(null)} className="btn-outline py-2.5 w-full sm:w-auto">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
