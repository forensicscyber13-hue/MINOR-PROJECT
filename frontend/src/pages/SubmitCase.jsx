import { useState, useRef, useEffect, Fragment } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FilePlus2,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  File as FileIcon,
  Clock,
  Send,
  Inbox,
  Lock,
  ChevronDown,
} from 'lucide-react'
import { submissionsAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { statusMeta } from '../utils/caseStatus'

const EMPTY = {
  title: '',
  nature_of_investigation: '',
  investigation_request: '',
  description: '',
  case_details: '',
  remarks: '',
}

const NATURE_OPTIONS = [
  'Malware Analysis',
  'Network Intrusion',
  'Data Breach / Exfiltration',
  'Ransomware Incident',
  'Insider Threat',
  'Financial Cybercrime',
  'Digital Asset Trace',
  'Other',
]

const formatSize = (bytes) => {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

export default function SubmitCase() {
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [files, setFiles] = useState([])
  const [fieldErrors, setFieldErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(null) // { ref, title, evidence, fileErrors }
  const fileInputRef = useRef(null)

  /* ---- My Submissions: the submitter's OWN tracking view (status + review
     dialogue only; the case itself stays hidden until the Administrator
     assigns it to this investigator). ---- */
  const [subs, setSubs] = useState([])
  const [subsLoading, setSubsLoading] = useState(true)
  const [subsError, setSubsError] = useState('')
  const [subsSuccess, setSubsSuccess] = useState('')
  const [expandedId, setExpandedId] = useState(null)
  const [respondText, setRespondText] = useState('')
  const [respondError, setRespondError] = useState('')
  const [responding, setResponding] = useState(false)

  const loadSubs = async () => {
    setSubsLoading(true)
    try {
      const res = await submissionsAPI.mine()
      setSubs(Array.isArray(res.data) ? res.data : [])
      setSubsError('')
    } catch (err) {
      setSubsError(errorMessage(err, 'Could not load your submissions.'))
    } finally {
      setSubsLoading(false)
    }
  }

  useEffect(() => {
    loadSubs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleRespond = async (caseId) => {
    setRespondError('')
    setSubsSuccess('')
    if (!respondText.trim()) {
      setRespondError('Provide the requested information.')
      return
    }
    setResponding(true)
    try {
      await submissionsAPI.respond(caseId, { response_note: respondText.trim() })
      setRespondText('')
      setSubsSuccess('Information sent — the submission returned to Pending Admin Review.')
      await loadSubs()
    } catch (err) {
      setRespondError(errorMessage(err, 'Could not send the response.'))
    } finally {
      setResponding(false)
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const addFiles = (e) => {
    const picked = Array.from(e.target.files || [])
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}`))
      return [...prev, ...picked.filter((f) => !seen.has(`${f.name}:${f.size}`))]
    })
    e.target.value = ''
  }

  const removeFile = (i) => setFiles(files.filter((_, idx) => idx !== i))

  const validate = () => {
    const errs = {}
    if (!form.title.trim()) errs.title = 'Case title is required.'
    if (!form.nature_of_investigation)
      errs.nature_of_investigation = 'Nature / type of investigation is required.'
    if (!form.investigation_request.trim())
      errs.investigation_request = 'Investigation request is required.'
    if (form.title.length > 255) errs.title = 'Title must be 255 characters or fewer.'
    if (form.nature_of_investigation.length > 255)
      errs.nature_of_investigation = 'Too long (255 max).'
    return errs
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const errs = validate()
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setSubmitting(true)
    try {
      const fd = new FormData()
      Object.entries(form).forEach(([k, v]) => fd.append(k, v))
      files.forEach((f) => fd.append('files', f))
      const res = await submissionsAPI.submit(fd)
      const d = res.data || {}
      setDone({
        ref: d.case?.submission_ref || d.case?.case_number || '—',
        title: d.case?.title || form.title,
        evidence: d.evidence_uploaded || 0,
        fileErrors: d.file_errors || [],
      })
      setForm(EMPTY)
      setFiles([])
      loadSubs()
    } catch (err) {
      setError(errorMessage(err, 'Submission failed. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  const inputCls = (hasError) =>
    `input w-full${hasError ? ' border-[var(--danger)] focus:border-[var(--danger)] focus:ring-[var(--danger)]' : ''}`

  /* ---------- Success screen ---------- */
  if (done) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="card text-center">
          <span className="w-14 h-14 mx-auto rounded-full bg-[var(--success-soft)] border border-[var(--success)] flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7 text-[var(--success)]" />
          </span>
          <h1 className="mt-4 text-xl font-bold text-[var(--text-primary)]">
            Case submitted for review
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Your submission was recorded and sent to the Administrator queue.
          </p>

          <dl className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Submission Reference
              </dt>
              <dd className="mt-1 mono text-sm text-[var(--accent)] break-all">{done.ref}</dd>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Initial Status
              </dt>
              <dd className="mt-1">
                <span className="badge badge-warn">Pending Admin Review</span>
              </dd>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5 sm:col-span-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Case Title
              </dt>
              <dd className="mt-1 text-sm text-[var(--text-primary)]">{done.title}</dd>
            </div>
          </dl>

          <p className="mt-4 text-xs text-[var(--text-muted)]">
            Evidence files ingested: <span className="text-[var(--text-primary)]">{done.evidence}</span>
          </p>
          {done.fileErrors.length > 0 && (
            <div className="mt-3 rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] px-3.5 py-3 text-left text-xs text-[var(--text-secondary)]">
              <AlertTriangle className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5 text-[var(--warn)]" />
              Some files were not ingested:
              <ul className="mt-1.5 list-disc pl-5 space-y-0.5">
                {done.fileErrors.map((fe, i) => (
                  <li key={i}>{fe}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex flex-col sm:flex-row justify-center gap-2.5">
            <button
              className="btn-primary"
              onClick={() => {
                setDone(null)
                setTimeout(
                  () =>
                    document
                      .getElementById('my-submissions')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                  80
                )
              }}
            >
              Track My Submission
            </button>
            <button className="btn-outline" onClick={() => setDone(null)}>
              Submit Another Case
            </button>
          </div>
        </div>
      </div>
    )
  }

  /* ---------- Submission form ---------- */
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
          Submit New Case
        </h1>
        <p className="text-[var(--text-muted)] mt-1">
          Your case receives a unique submission reference and enters the
          <span className="text-[var(--text-primary)]"> Pending Admin Review</span> queue.
          The Administrator will accept, reject or request more information.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card space-y-5" noValidate>
        <div>
          <label className="label" htmlFor="sc-title">
            Case Title <span className="text-[var(--danger)]">*</span>
          </label>
          <input
            id="sc-title"
            className={inputCls(fieldErrors.title)}
            value={form.title}
            onChange={set('title')}
            placeholder="Suspicious outbound traffic — branch office"
            maxLength={255}
          />
          {fieldErrors.title && (
            <p className="mt-1.5 text-xs text-[var(--danger)]">{fieldErrors.title}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="label" htmlFor="sc-nature">
              Nature / Type of Investigation <span className="text-[var(--danger)]">*</span>
            </label>
            <select
              id="sc-nature"
              className={inputCls(fieldErrors.nature_of_investigation)}
              value={form.nature_of_investigation}
              onChange={set('nature_of_investigation')}
            >
              <option value="">Select the nature of investigation…</option>
              {NATURE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            {fieldErrors.nature_of_investigation && (
              <p className="mt-1.5 text-xs text-[var(--danger)]">
                {fieldErrors.nature_of_investigation}
              </p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="sc-request">
              Investigation Request <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="sc-request"
              className={inputCls(fieldErrors.investigation_request)}
              value={form.investigation_request}
              onChange={set('investigation_request')}
              placeholder="e.g. Extract and hash all executables, reconstruct timeline"
            />
            {fieldErrors.investigation_request && (
              <p className="mt-1.5 text-xs text-[var(--danger)]">
                {fieldErrors.investigation_request}
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="sc-desc">Description</label>
          <textarea
            id="sc-desc"
            className={inputCls(false)}
            rows={3}
            value={form.description}
            onChange={set('description')}
            placeholder="Short summary of the incident and why it is being investigated…"
          />
        </div>

        <div>
          <label className="label" htmlFor="sc-details">Case Details</label>
          <textarea
            id="sc-details"
            className={inputCls(false)}
            rows={4}
            value={form.case_details}
            onChange={set('case_details')}
            placeholder="Systems involved, time window, source of evidence, custody hand-over notes…"
          />
        </div>

        <div>
          <label className="label" htmlFor="sc-remarks">Remarks</label>
          <textarea
            id="sc-remarks"
            className={inputCls(false)}
            rows={2}
            value={form.remarks}
            onChange={set('remarks')}
            placeholder="Anything else the Administrator should know (optional)…"
          />
        </div>

        {/* Evidence upload */}
        <div>
          <span className="label">Evidence Files (optional)</span>
          <div
            className="mt-1 rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-5 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const picked = Array.from(e.dataTransfer.files || [])
              setFiles((prev) => [...prev, ...picked])
            }}
          >
            <Upload className="w-5 h-5 mx-auto text-[var(--text-muted)]" />
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Drag &amp; drop files here, or
              <button
                type="button"
                className="ml-1 text-[var(--accent)] hover:underline font-medium"
                onClick={() => fileInputRef.current?.click()}
              >
                browse
              </button>
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Allowed: documents, images, logs, archives, disk images · max 500 MB per file
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={addFiles}
            />
          </div>

          {files.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {files.map((f, i) => (
                <li
                  key={`${f.name}:${f.size}:${i}`}
                  className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2"
                >
                  <FileIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-primary)]">
                    {f.name}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] mono shrink-0">
                    {formatSize(f.size)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => removeFile(i)}
                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center gap-2 pt-1 text-[11px] text-[var(--text-muted)]">
          <Clock className="w-3.5 h-3.5" />
          Submissions are immutable: the Administrator reviews exactly what you send here.
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            className="btn-outline py-2.5"
            onClick={() => navigate('/dashboard')}
            disabled={submitting}
          >
            Cancel
          </button>
          <button type="submit" className="btn-primary py-2.5" disabled={submitting}>
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 inline animate-spin mr-2 -mt-0.5" />
                Submitting…
              </>
            ) : (
              <>
                <FilePlus2 className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                Submit for Review
              </>
            )}
          </button>
        </div>
      </form>

      {/* ---------- My Submissions: tracking view of OWN submissions ---------- */}
      <div id="my-submissions" className="card overflow-hidden !p-0 scroll-mt-24">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Inbox className="w-4 h-4 text-[var(--accent)]" />
              My Submissions
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Track the review status of what you sent. Case data stays hidden until the
              Administrator assigns the case to you.
            </p>
          </div>
          <button onClick={loadSubs} className="btn-outline text-xs shrink-0" disabled={subsLoading}>
            <RefreshCw className={`w-3.5 h-3.5 inline mr-1.5 -mt-0.5 ${subsLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {subsError && (
          <div role="alert" className="mx-4 sm:mx-5 mt-3 flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <AlertTriangle className="w-3.5 h-3.5 text-[var(--danger)] shrink-0 mt-0.5" />
            <span>{subsError}</span>
          </div>
        )}
        {subsSuccess && (
          <div role="status" className="mx-4 sm:mx-5 mt-3 flex items-start gap-2.5 rounded-lg border border-[var(--success)] bg-[var(--success-soft)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)] shrink-0 mt-0.5" />
            <span>{subsSuccess}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="table-header">Reference</th>
                <th className="table-header">Title</th>
                <th className="table-header">Status</th>
                <th className="table-header">Submitted</th>
                <th className="table-header">Case Access</th>
                <th className="table-header w-24" />
              </tr>
            </thead>
            <tbody>
              {subsLoading && subs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-cell text-center py-8 text-xs text-[var(--text-muted)]">
                    <RefreshCw className="w-4 h-4 inline animate-spin text-[var(--accent)] mr-2 -mt-0.5" />
                    Loading your submissions…
                  </td>
                </tr>
              ) : subs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-cell">
                    <div className="py-10 text-center">
                      <Inbox className="w-8 h-8 mx-auto text-[var(--text-muted)] opacity-50" />
                      <p className="mt-2.5 text-sm text-[var(--text-secondary)]">No submissions yet.</p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        Use the form above to submit your first case for review.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                subs.map((s) => {
                  const meta = statusMeta(s.status)
                  const access = s.assigned_to_me
                    ? { text: 'Assigned to you', cls: 'badge-valid' }
                    : s.assigned
                      ? { text: 'Assigned', cls: 'badge-info' }
                      : { text: 'Awaiting assignment', cls: 'badge-warn' }
                  const open = expandedId === s.id
                  return (
                    <Fragment key={s.id}>
                      <tr className="border-b border-[var(--border)]">
                        <td className="table-cell mono text-xs text-[var(--accent)] whitespace-nowrap">
                          {s.submission_ref || `#${s.id}`}
                        </td>
                        <td className="table-cell text-sm text-[var(--text-primary)]">
                          <span className="block max-w-[16rem] truncate">{s.title}</span>
                          <span className="block text-[11px] mono text-[var(--text-muted)]">
                            {s.case_number}
                          </span>
                        </td>
                        <td className="table-cell whitespace-nowrap">
                          <span className={`badge ${meta.badge}`}>{meta.label}</span>
                        </td>
                        <td className="table-cell text-xs mono text-[var(--text-muted)] whitespace-nowrap">
                          {fmtDate(s.submitted_at || s.created_at)}
                        </td>
                        <td className="table-cell whitespace-nowrap">
                          <span className={`badge ${access.cls}`}>{access.text}</span>
                        </td>
                        <td className="table-cell text-right">
                          <button
                            className="btn-outline text-xs py-1 px-2.5 inline-flex items-center gap-1"
                            onClick={() => {
                              setExpandedId(open ? null : s.id)
                              setRespondError('')
                              setSubsSuccess('')
                            }}
                            aria-expanded={open}
                          >
                            {open ? 'Close' : 'Details'}
                            <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)]">
                          <td colSpan={6} className="table-cell">
                            <div className="space-y-3.5 py-1">
                              {s.review_note && (
                                <div className="rounded-lg border border-[var(--info)] bg-[var(--info-soft)] p-3">
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--info)]">
                                    Administrator review note
                                    <span className="font-mono normal-case tracking-normal ml-2">
                                      {fmtDate(s.reviewed_at)}
                                    </span>
                                  </p>
                                  <p className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                                    {s.review_note}
                                  </p>
                                </div>
                              )}

                              {s.status === 'additional_info_required' && (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault()
                                    handleRespond(s.id)
                                  }}
                                  className="space-y-2"
                                >
                                  <label className="label" htmlFor="respond-note">
                                    Additional Information Requested{' '}
                                    <span className="text-[var(--danger)]">*</span>
                                  </label>
                                  <textarea
                                    id="respond-note"
                                    rows={3}
                                    className={`input w-full${respondError ? ' border-[var(--danger)] focus:border-[var(--danger)] focus:ring-[var(--danger)]' : ''}`}
                                    value={respondText}
                                    onChange={(e) => setRespondText(e.target.value)}
                                    placeholder="Answer the Administrator's request…"
                                  />
                                  {respondError && (
                                    <p className="text-xs text-[var(--danger)]">{respondError}</p>
                                  )}
                                  <button type="submit" className="btn-primary text-sm py-2" disabled={responding}>
                                    {responding ? (
                                      <RefreshCw className="w-3.5 h-3.5 inline animate-spin mr-1.5 -mt-0.5" />
                                    ) : (
                                      <Send className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                                    )}
                                    Send Response
                                  </button>
                                </form>
                              )}

                              {s.response_note && (
                                <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                                    Your previous response
                                    <span className="font-mono normal-case tracking-normal ml-2">
                                      {fmtDate(s.responded_at)}
                                    </span>
                                  </p>
                                  <p className="mt-1.5 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                                    {s.response_note}
                                  </p>
                                </div>
                              )}

                              <p className="flex items-start gap-1.5 text-[11px] text-[var(--text-muted)]">
                                <Lock className="w-3.5 h-3.5 shrink-0 mt-px" />
                                {s.assigned_to_me
                                  ? 'The Administrator assigned this case to you — it is now open under My Cases.'
                                  : s.assigned
                                    ? 'The Administrator assigned this submission to an investigator. Case details stay hidden from this tracking view.'
                                    : 'This submission is visible to the Administrator only. It appears under My Cases once the Administrator assigns it to you.'}
                              </p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
