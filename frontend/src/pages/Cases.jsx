import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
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
  Send,
  Download,
  Upload,
  Users,
  ShieldCheck,
  MessageSquareText,
} from 'lucide-react'
import {
  casesAPI,
  submissionsAPI,
  reportsAPI,
  feedbackAPI,
  adminUsersAPI,
} from '../services/api'
import { errorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'
import { statusMeta, ADMIN_STATUSES, CASE_LIFECYCLE } from '../utils/caseStatus'
import { FEEDBACK_CATEGORIES } from '../utils/feedback'

const EMPTY_FORM = { case_number: '', title: '', description: '' }
const QUEUE = ['submitted', 'pending_review', 'additional_info_required']

const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

/* =========================================================================
   Case detail — the workflow hub. Shows the lifecycle, the admin review /
   assignment / sharing controls, the final reports and the feedback thread.
   Every action calls the API; the backend re-checks authorization anyway.
   ========================================================================= */
function CaseDetail({ initial, onClose, onChanged }) {
  const { user } = useAuth()
  const isAdmin = (user?.role || '') === 'admin'
  const [c, setC] = useState(initial)
  const [tab, setTab] = useState('overview')
  const [reports, setReports] = useState([])
  const [fb, setFb] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  // Workflow controls
  const [newStatus, setNewStatus] = useState(initial.status || '')
  const [assignId, setAssignId] = useState('')
  const [shareId, setShareId] = useState('')
  const [respondText, setRespondText] = useState('')
  const [respondError, setRespondError] = useState('')

  // Admin report upload (inline)
  const [rpTitle, setRpTitle] = useState('')
  const [rpNotes, setRpNotes] = useState('')
  const [rpFile, setRpFile] = useState(null)
  const [rpError, setRpError] = useState('')
  const rpRef = useRef(null)

  // Investigator feedback (inline)
  const [fbCat, setFbCat] = useState('')
  const [fbDesc, setFbDesc] = useState('')
  const [fbRemarks, setFbRemarks] = useState('')
  const [fbError, setFbError] = useState('')

  const refresh = useCallback(async (id) => {
    try {
      const res = await casesAPI.get(id)
      setC(res.data)
      setNewStatus(res.data.status)
      return res.data
    } catch (e) {
      setError(errorMessage(e, 'Could not refresh the case.'))
      return null
    }
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [rep, fbs] = await Promise.all([
        reportsAPI.byCase(initial.id).catch(() => ({ data: [] })),
        feedbackAPI.byCase(initial.id).catch(() => ({ data: [] })),
      ])
      setReports(Array.isArray(rep.data) ? rep.data : [])
      setFb(Array.isArray(fbs.data) ? fbs.data : [])
      if (isAdmin) {
        const u = await adminUsersAPI.list().catch(() => ({ data: [] }))
        setUsers(
          (Array.isArray(u.data) ? u.data : []).filter((x) => x.role === 'investigator' && x.is_active)
        )
      }
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Could not load case details.'))
    } finally {
      setLoading(false)
    }
  }, [initial.id, isAdmin])

  useEffect(() => { loadAll() }, [loadAll])

  const run = async (fn, okMsg) => {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await fn()
      await refresh(initial.id)
      await loadAll()
      setSuccess(okMsg)
      onChanged?.()
      return true
    } catch (e) {
      const detail = e.response?.data?.detail
      setError(typeof detail === 'string' ? detail : errorMessage(e, 'Action failed.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  const meta = statusMeta(c.status)
  const inQueue = QUEUE.includes(c.status)
  const myFeedbackAllowed =
    !isAdmin && ['report_ready', 'feedback_submitted'].includes(c.status)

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
      await reportsAPI.upload(c.id, fd)
      setRpTitle('')
      setRpNotes('')
      setRpFile(null)
      setSuccess('Report uploaded — case marked Report Ready, participants notified.')
      await refresh(initial.id)
      await loadAll()
      onChanged?.()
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
      await feedbackAPI.submit(c.id, {
        category: fbCat,
        description: fbDesc.trim(),
        remarks: fbRemarks.trim() || undefined,
      })
      setFbCat('')
      setFbDesc('')
      setFbRemarks('')
      setSuccess('Feedback filed — stored separately from the report and evidence.')
      await refresh(initial.id)
      await loadAll()
      onChanged?.()
    } catch (err) {
      setFbError(errorMessage(err, 'Could not file feedback.'))
    } finally {
      setBusy(false)
    }
  }

  const inputCls = (bad) =>
    `input w-full${bad ? ' border-[var(--danger)]' : ''}`

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="case-detail-title"
        className="card w-full max-w-3xl max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5 text-[var(--accent)]" />
            </span>
            <div className="min-w-0">
              <p className="mono text-xs text-[var(--accent)]">{c.case_number}</p>
              <h3 id="case-detail-title" className="text-lg font-bold text-[var(--text-primary)] truncate">
                {c.title}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 -mr-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className={`badge ${meta.badge}`}>{meta.label}</span>
          <span className="badge badge-info">ID #{c.id}</span>
          {c.submission_ref && c.submission_ref !== c.case_number && (
            <span className="badge badge-info mono">Ref {c.submission_ref}</span>
          )}
          {c.assigned_username && (
            <span className="badge badge-valid">
              <User className="w-3 h-3 inline mr-1 -mt-0.5" />
              {c.assigned_username}
            </span>
          )}
        </div>

        {/* Feedback / error banners */}
        {error && (
          <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <AlertTriangle className="w-3.5 h-3.5 text-[var(--danger)] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div role="status" className="mt-4 flex items-start gap-2.5 rounded-lg border border-[var(--success)] bg-[var(--success-soft)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)] shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="mt-4 border-b border-[var(--border)] flex gap-1">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'workflow', label: isAdmin ? 'Review & Assignment' : 'Status Tracking' },
            { id: 'reports', label: `Reports (${reports.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 text-xs font-medium border-b-2 -mb-px transition-colors ${
                tab === t.id
                  ? 'border-[var(--accent)] text-[var(--accent)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-14 text-center">
            <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)]" />
            <p className="mt-2 text-xs text-[var(--text-muted)]">Loading case…</p>
          </div>
        ) : (
          <div className="mt-5">
            {/* ---------------- Overview ---------------- */}
            {tab === 'overview' && (
              <div className="space-y-4">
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
                        <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Nature / Type
                        </dt>
                        <dd className="mt-1.5 text-sm text-[var(--text-secondary)]">
                          {c.nature_of_investigation}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Submitted
                        </dt>
                        <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">
                          {fmt(c.submitted_at || c.created_at)}
                        </dd>
                      </div>
                    </div>
                  )}

                  {c.investigation_request && (
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Investigation Request
                      </dt>
                      <dd className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                        {c.investigation_request}
                      </dd>
                    </div>
                  )}

                  {c.case_details && (
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Case Details
                      </dt>
                      <dd className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                        {c.case_details}
                      </dd>
                    </div>
                  )}

                  {c.remarks && (
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Remarks
                      </dt>
                      <dd className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                        {c.remarks}
                      </dd>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        <User className="w-3.5 h-3.5" /> Submitted By
                      </dt>
                      <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">
                        {c.owner_username || `#${c.owner_id}`}
                      </dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        <Calendar className="w-3.5 h-3.5" /> Created
                      </dt>
                      <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">
                        {fmt(c.created_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Reviewer
                      </dt>
                      <dd className="mt-1.5 text-sm text-[var(--text-secondary)] mono">
                        {c.reviewer_username || '—'}
                      </dd>
                    </div>
                  </div>
                </dl>

                {/* Lifecycle strip (10 statuses) */}
                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                    Case Lifecycle
                  </p>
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

            {/* ---------------- Workflow ---------------- */}
            {tab === 'workflow' && (
              <div className="space-y-5">
                {/* Admin: review decisions */}
                {isAdmin && inQueue && (
                  <div className="rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--warn)]">
                      Submission awaiting your decision
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Accept (assign a unique case number), reject, or request more information —
                      the full queue with the submission form lives on the
                      <span className="text-[var(--text-primary)]"> Submissions</span> page.
                    </p>
                  </div>
                )}

                {/* Investigator: admin review note + respond */}
                {!isAdmin && (
                  <div className="space-y-4">
                    {c.review_note && (
                      <div className="rounded-lg border border-[var(--info)] bg-[var(--info-soft)] p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--info)]">
                          Administrator review note
                          <span className="font-mono normal-case tracking-normal ml-2">
                            {fmt(c.reviewed_at)}
                          </span>
                        </p>
                        <p className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                          {c.review_note}
                        </p>
                      </div>
                    )}

                    {c.status === 'additional_info_required' && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault()
                          setRespondError('')
                          if (!respondText.trim()) {
                            setRespondError('Provide the requested information.')
                            return
                          }
                          await run(
                            () => submissionsAPI.respond(c.id, { response_note: respondText.trim() }),
                            'Information sent — the case returned to Pending Admin Review.'
                          )
                          setRespondText('')
                        }}
                        className="space-y-2.5"
                      >
                        <label className="label" htmlFor="respond-note">
                          Additional Information Requested{' '}
                          <span className="text-[var(--danger)]">*</span>
                        </label>
                        <textarea
                          id="respond-note"
                          className={inputCls(!!respondError)}
                          rows={3}
                          value={respondText}
                          onChange={(e) => setRespondText(e.target.value)}
                          placeholder="Answer the Administrator's request…"
                        />
                        {respondError && (
                          <p className="text-xs text-[var(--danger)]">{respondError}</p>
                        )}
                        <button type="submit" className="btn-primary text-sm py-2" disabled={busy}>
                          <Send className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                          Send Response
                        </button>
                      </form>
                    )}

                    {c.response_note && (
                      <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Your previous response
                          <span className="font-mono normal-case tracking-normal ml-2">
                            {fmt(c.responded_at)}
                          </span>
                        </p>
                        <p className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                          {c.response_note}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Admin: status transition */}
                {isAdmin && (
                  <div className="rounded-lg border border-[var(--border)] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                      Case Status
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <select
                        className="input flex-1"
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value)}
                        aria-label="Case status"
                      >
                        {CASE_LIFECYCLE.map((s) => (
                          <option key={s} value={s}>
                            {statusMeta(s).label}
                          </option>
                        ))}
                        {/* legacy values stay selectable so old rows remain manageable */}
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
                    <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                      Current: {meta.label} · transitions are written to the audit log.
                    </p>
                  </div>
                )}

                {/* Admin: assignment */}
                {isAdmin && (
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
                          {c.assigned_username
                            ? `Assigned: ${c.assigned_username}`
                            : 'Select an investigator…'}
                        </option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.username} ({u.email})
                          </option>
                        ))}
                      </select>
                      <div className="flex gap-2">
                        <button
                          className="btn-primary text-sm py-2.5"
                          disabled={busy || !assignId}
                          onClick={async () => {
                            if (
                              await run(
                                () => submissionsAPI.assign(c.id, Number(assignId)),
                                'Investigator assigned.'
                              )
                            ) {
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
                            onClick={() =>
                              run(
                                () => submissionsAPI.assign(c.id, null),
                                'Assignment cleared.'
                              )
                            }
                          >
                            Unassign
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Admin: explicit sharing */}
                {isAdmin && (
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
                            <option key={u.id} value={u.id}>
                              {u.username} ({u.email})
                            </option>
                          ))}
                      </select>
                      <button
                        className="btn-primary text-sm py-2.5"
                        disabled={busy || !shareId}
                        onClick={async () => {
                          if (
                            await run(
                              () => submissionsAPI.share(c.id, Number(shareId)),
                              'Access shared (recorded in the audit log).'
                            )
                          ) {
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
                                onClick={() =>
                                  run(
                                    () => submissionsAPI.unshare(c.id, uid),
                                    'Access revoked.'
                                  )
                                }
                              >
                                Revoke
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ---------------- Reports & Feedback ---------------- */}
            {tab === 'reports' && (
              <div className="space-y-5">
                {/* Report list */}
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                    Final Reports
                  </p>
                  {reports.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] rounded-lg border border-dashed border-[var(--border)] px-3.5 py-4 text-center">
                      {isAdmin
                        ? 'No report uploaded yet for this case.'
                        : 'The Administrator has not uploaded a report for this case yet.'}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {reports.map((r) => (
                        <li
                          key={r.id}
                          className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-[var(--text-primary)] truncate">
                              {r.title} <span className="badge badge-info ml-1">v{r.version}</span>
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] mono truncate">
                              {r.original_filename} · {fmt(r.created_at)}
                              {r.sha256 ? ` · sha256 ${r.sha256.slice(0, 12)}…` : ''}
                            </p>
                          </div>
                          <button
                            className="btn-outline text-xs py-1.5"
                            onClick={() => downloadReport(r)}
                          >
                            <Download className="w-3 h-3 inline mr-1 -mt-0.5" />
                            Download
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Admin: inline upload */}
                {isAdmin && (
                  <form onSubmit={uploadReport} className="rounded-lg border border-[var(--border)] p-3.5 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Upload / Replace Final Report
                    </p>
                    <input
                      className="input w-full"
                      placeholder="Report title (e.g. Final Examination Report)"
                      value={rpTitle}
                      onChange={(e) => setRpTitle(e.target.value)}
                      maxLength={255}
                      aria-label="Report title"
                    />
                    <textarea
                      className="input w-full"
                      rows={2}
                      placeholder="Notes / revision reason (optional)"
                      value={rpNotes}
                      onChange={(e) => setRpNotes(e.target.value)}
                      aria-label="Report notes"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        className="btn-outline text-xs py-2"
                        onClick={() => rpRef.current?.click()}
                      >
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
                    <p className="text-[11px] text-[var(--text-muted)]">
                      PDF, DOC/DOCX, TXT, RTF, MD, XLSX, CSV, ZIP · max 500 MB. Each upload is a
                      new immutable version; the case becomes Report Ready.
                    </p>
                  </form>
                )}

                {/* Feedback thread */}
                <div>
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                    <MessageSquareText className="w-3.5 h-3.5" /> Feedback
                  </p>
                  {fb.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] rounded-lg border border-dashed border-[var(--border)] px-3.5 py-4 text-center">
                      No feedback on this case yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {fb.map((f) => (
                        <li key={f.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="badge badge-warn">{f.category}</span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {f.investigator_username || `investigator #${f.investigator_id}`} ·{' '}
                              {fmt(f.created_at)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                            {f.description}
                          </p>
                          {f.remarks && (
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              Remarks: {f.remarks}
                            </p>
                          )}
                          {f.response ? (
                            <div className="mt-2 rounded-md border border-[var(--success)] bg-[var(--success-soft)] px-2.5 py-2">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--success)]">
                                Admin response · {fmt(f.responded_at)}
                              </p>
                              <p className="mt-1 text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                                {f.response}
                              </p>
                            </div>
                          ) : (
                            <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                              Awaiting administrator response
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Investigator: file feedback */}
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
                          <option key={x} value={x}>
                            {x}
                          </option>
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
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Stored in its own table — it never edits the evidence or the report.
                    </p>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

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

  // Close modals on Escape.
  useEffect(() => {
    if (!open && !detail) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setDetail(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, detail])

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
      String(c.submission_ref || '').toLowerCase().includes(q) ||
      String(c.title || '').toLowerCase().includes(q) ||
      String(c.status || '').toLowerCase().includes(q) ||
      String(c.owner_username || '').toLowerCase().includes(q)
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
              placeholder="Search by case number, reference, title or status…"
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
                <th className="table-header">{isAdmin ? 'Owner' : 'Assigned To'}</th>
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
                      <td className="table-cell max-w-[280px]">
                        <span className="block truncate text-[var(--text-primary)]">{c.title}</span>
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${m.badge}`}>{m.label}</span>
                      </td>
                      <td className="table-cell text-xs text-[var(--text-muted)]">
                        {isAdmin
                          ? c.owner_username || `#${c.owner_id}`
                          : c.assigned_username || c.owner_username || '—'}
                      </td>
                      <td className="table-cell font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {c.created_at ? new Date(c.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="table-cell">
                        <button onClick={() => setDetail(c)} className="btn-outline text-xs py-1.5">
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

      {/* ---- Case detail (workflow hub) ---- */}
      {detail && (
        <CaseDetail
          key={detail.id}
          initial={detail}
          onClose={() => setDetail(null)}
          onChanged={load}
        />
      )}
    </div>
  )
}
