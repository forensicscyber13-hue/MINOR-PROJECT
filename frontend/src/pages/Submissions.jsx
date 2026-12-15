import { useState, useEffect, useCallback } from 'react'
import {
  Inbox,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  HelpCircle,
  AlertTriangle,
  User,
  Clock,
  ClipboardList,
  X,
} from 'lucide-react'
import { casesAPI, submissionsAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { statusMeta } from '../utils/caseStatus'

const QUEUE = ['submitted', 'pending_review', 'additional_info_required']

const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

export default function Submissions() {
  const [cases, setCases] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Review modal state: { c, action }
  const [modal, setModal] = useState(null)
  const [caseNumber, setCaseNumber] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await casesAPI.list()
      const all = Array.isArray(res.data) ? res.data : []
      setCases(all.filter((c) => QUEUE.includes(c.status)))
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Could not load the submission queue.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openModal = (c, action) => {
    setModal({ c, action })
    setCaseNumber('')
    setNote('')
    setActionError('')
  }

  const submitReview = async (e) => {
    e.preventDefault()
    if (!modal) return
    const { c, action } = modal
    setActionError('')
    if (action === 'accept' && !caseNumber.trim()) {
      setActionError('A unique case number is required to accept this submission.')
      return
    }
    if (action === 'request_info' && !note.trim()) {
      setActionError('Tell the investigator what additional information is required.')
      return
    }
    setBusy(true)
    try {
      await submissionsAPI.review(c.id, {
        action,
        case_number: action === 'accept' ? caseNumber.trim() : undefined,
        note: note.trim() || undefined,
      })
      setSuccess(
        action === 'accept'
          ? `Accepted ${c.submission_ref || c.case_number} as ${caseNumber.trim()}.`
          : action === 'reject'
            ? `Rejected ${c.submission_ref || c.case_number}.`
            : `Requested more information on ${c.submission_ref || c.case_number}.`
      )
      setModal(null)
      load()
    } catch (err) {
      const detail = err.response?.data?.detail
      setActionError(typeof detail === 'string' ? detail : errorMessage(err, 'Review action failed.'))
    } finally {
      setBusy(false)
    }
  }

  const filtered = cases.filter((c) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      String(c.submission_ref || '').toLowerCase().includes(q) ||
      String(c.case_number || '').toLowerCase().includes(q) ||
      String(c.title || '').toLowerCase().includes(q) ||
      String(c.nature_of_investigation || '').toLowerCase().includes(q)
    )
  })

  const counts = {
    submitted: cases.filter((c) => c.status === 'submitted').length,
    pending_review: cases.filter((c) => c.status === 'pending_review').length,
    additional_info_required: cases.filter((c) => c.status === 'additional_info_required').length,
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            New Case Submissions
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            Examine investigator submissions — accept with a unique case number, reject, or
            request additional information.
          </p>
        </div>
        <button onClick={load} className="btn-outline text-sm" disabled={loading}>
          <RefreshCw className={`w-4 h-4 inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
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

      {/* Queue counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Submitted', n: counts.submitted, tone: '#3b82f6' },
          { label: 'Pending Admin Review', n: counts.pending_review, tone: '#f59e0b' },
          { label: 'Additional Info Requested', n: counts.additional_info_required, tone: '#a78bfa' },
        ].map((s) => (
          <div key={s.label} className="card card-hover">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {s.label}
            </p>
            <p className="mt-2 text-3xl font-bold tabular-nums" style={{ color: s.tone }}>
              {loading ? '–' : s.n}
            </p>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden !p-0">
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              className="input w-full !pl-9"
              placeholder="Search by reference, title or nature…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search submissions"
            />
          </div>
          <span className="hidden sm:block text-xs text-[var(--text-muted)] shrink-0">
            {filtered.length} of {cases.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="table-header">Reference</th>
                <th className="table-header">Title</th>
                <th className="table-header">Nature</th>
                <th className="table-header">Submitted By</th>
                <th className="table-header">Status</th>
                <th className="table-header">Submitted</th>
                <th className="table-header w-40">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="table-cell text-center py-10">
                    <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)] mr-2 -mt-1" />
                    Loading submissions…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="table-cell">
                    <div className="py-14 text-center">
                      <Inbox className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
                      <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                        The review queue is empty
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                        New investigator submissions will appear here for examination.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const meta = statusMeta(c.status)
                  return (
                    <tr key={c.id} className="hover:bg-[var(--bg-elevated)] transition-colors align-top">
                      <td className="table-cell font-mono text-xs text-[var(--accent)] whitespace-nowrap">
                        {c.submission_ref || c.case_number}
                        <span className="block text-[10px] text-[var(--text-muted)] mt-0.5">
                          #{c.id}
                        </span>
                      </td>
                      <td className="table-cell max-w-[260px]">
                        <span className="block truncate text-[var(--text-primary)]">{c.title}</span>
                        {c.investigation_request && (
                          <span className="block truncate text-[11px] text-[var(--text-muted)] mt-0.5">
                            {c.investigation_request}
                          </span>
                        )}
                      </td>
                      <td className="table-cell text-xs text-[var(--text-secondary)] max-w-[160px]">
                        <span className="block truncate">{c.nature_of_investigation || '—'}</span>
                      </td>
                      <td className="table-cell text-xs text-[var(--text-muted)] whitespace-nowrap">
                        <User className="w-3 h-3 inline mr-1 -mt-0.5" />
                        {c.owner_username || `#${c.owner_id}`}
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${meta.badge}`}>{meta.label}</span>
                      </td>
                      <td className="table-cell font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                        <Clock className="w-3 h-3 inline mr-1 -mt-0.5" />
                        {fmt(c.submitted_at || c.created_at)}
                      </td>
                      <td className="table-cell">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            onClick={() => openModal(c, 'accept')}
                            className="btn-primary text-xs py-1.5 px-2.5"
                            title="Accept with a unique case number"
                          >
                            <CheckCircle2 className="w-3 h-3 inline mr-1 -mt-0.5" />
                            Accept
                          </button>
                          <button
                            onClick={() => openModal(c, 'request_info')}
                            className="btn-outline text-xs py-1.5 px-2.5"
                            title="Request additional information"
                          >
                            <HelpCircle className="w-3 h-3 inline mr-1 -mt-0.5" />
                            Info
                          </button>
                          <button
                            onClick={() => openModal(c, 'reject')}
                            className="btn-danger text-xs py-1.5 px-2.5"
                            title="Reject this submission"
                          >
                            <XCircle className="w-3 h-3 inline mr-1 -mt-0.5" />
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---- Review decision modal ---- */}
      {modal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) setModal(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-title"
            className="card w-full max-w-lg max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="mono text-xs text-[var(--accent)]">
                  {modal.c.submission_ref || modal.c.case_number}
                </p>
                <h3 id="review-title" className="text-lg font-bold text-[var(--text-primary)]">
                  {modal.action === 'accept'
                    ? 'Accept Submission'
                    : modal.action === 'reject'
                      ? 'Reject Submission'
                      : 'Request Additional Information'}
                </h3>
              </div>
              <button
                onClick={() => !busy && setModal(null)}
                aria-label="Close dialog"
                className="p-1.5 -mr-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Full submission details */}
            <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5 space-y-2.5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Title
                </p>
                <p className="text-sm text-[var(--text-primary)]">{modal.c.title}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Nature
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {modal.c.nature_of_investigation || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    From
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {modal.c.owner_username || `#${modal.c.owner_id}`}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Investigation Request
                </p>
                <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                  {modal.c.investigation_request || '—'}
                </p>
              </div>
              {modal.c.case_details && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Case Details
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                    {modal.c.case_details}
                  </p>
                </div>
              )}
              {modal.c.description && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Description
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                    {modal.c.description}
                  </p>
                </div>
              )}
              {modal.c.remarks && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Remarks
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                    {modal.c.remarks}
                  </p>
                </div>
              )}
              {modal.c.response_note && (
                <div className="rounded-md border border-[var(--info)] bg-[var(--info-soft)] p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--info)]">
                    Investigator's additional information
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap mt-1">
                    {modal.c.response_note}
                  </p>
                </div>
              )}
            </div>

            <form onSubmit={submitReview} className="mt-5 space-y-4" noValidate>
              {modal.action === 'accept' && (
                <div>
                  <label className="label" htmlFor="review-case-number">
                    Unique Case Number <span className="text-[var(--danger)]">*</span>
                  </label>
                  <input
                    id="review-case-number"
                    className="input w-full"
                    value={caseNumber}
                    onChange={(e) => setCaseNumber(e.target.value)}
                    placeholder="FC-2026-0042"
                    maxLength={100}
                  />
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                    Must not collide with an existing case number (409 otherwise).
                  </p>
                </div>
              )}

              <div>
                <label className="label" htmlFor="review-note">
                  Note{' '}
                  {modal.action === 'request_info' ? (
                    <span className="text-[var(--danger)]">*</span>
                  ) : (
                    <span className="text-[var(--text-muted)] font-normal">(optional)</span>
                  )}
                </label>
                <textarea
                  id="review-note"
                  className="input w-full"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    modal.action === 'accept'
                      ? 'Reason for acceptance / scope agreed…'
                      : modal.action === 'reject'
                        ? 'Reason for rejection…'
                        : 'Exactly what additional information is required…'
                  }
                />
              </div>

              {actionError && (
                <div className="rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">
                  <AlertTriangle className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                  {actionError}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  className="btn-outline py-2.5"
                  onClick={() => setModal(null)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`${modal.action === 'reject' ? 'btn-danger' : 'btn-primary'} py-2.5`}
                  disabled={busy}
                >
                  {busy ? (
                    <>
                      <RefreshCw className="w-4 h-4 inline animate-spin mr-2 -mt-0.5" />
                      Applying…
                    </>
                  ) : modal.action === 'accept' ? (
                    'Accept & Assign Case Number'
                  ) : modal.action === 'reject' ? (
                    'Reject Submission'
                  ) : (
                    'Request Information'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
