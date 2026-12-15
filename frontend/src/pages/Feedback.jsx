import { useState, useEffect, useCallback } from 'react'
import {
  MessageSquareText,
  RefreshCw,
  Send,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Reply,
  FileCheck2,
} from 'lucide-react'
import { feedbackAPI, casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'
import { FEEDBACK_CATEGORIES } from '../utils/feedback'

const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

export default function Feedback() {
  const { user } = useAuth()
  const isAdmin = (user?.role || '') === 'admin'

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Filing form (investigator)
  const [cases, setCases] = useState([])
  const [form, setForm] = useState({ case_id: '', category: '', description: '', remarks: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [filing, setFiling] = useState(false)

  // Admin respond modal
  const [respondTo, setRespondTo] = useState(null)
  const [response, setResponse] = useState('')
  const [responding, setResponding] = useState(false)
  const [respondError, setRespondError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = isAdmin ? await feedbackAPI.all() : await feedbackAPI.mine()
      setItems(Array.isArray(res.data) ? res.data : [])
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Could not load feedback.'))
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => { load() }, [load])

  // Cases the investigator can file feedback on: report_ready / feedback_submitted
  useEffect(() => {
    if (isAdmin) return
    casesAPI
      .list()
      .then((res) => {
        const all = Array.isArray(res.data) ? res.data : []
        setCases(all.filter((c) => ['report_ready', 'feedback_submitted'].includes(c.status)))
      })
      .catch(() => setCases([]))
  }, [isAdmin])

  const fileFeedback = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.case_id) errs.case_id = 'Select the case this feedback belongs to.'
    if (!form.category) errs.category = 'Choose a feedback category.'
    if (!form.description.trim()) errs.description = 'Describe your feedback.'
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setFiling(true)
    setError('')
    try {
      await feedbackAPI.submit(form.case_id, {
        category: form.category,
        description: form.description.trim(),
        remarks: form.remarks.trim() || undefined,
      })
      setSuccess('Feedback filed — it is stored separately and cannot alter the report or evidence.')
      setForm({ case_id: '', category: '', description: '', remarks: '' })
      load()
    } catch (err) {
      setError(errorMessage(err, 'Could not file feedback.'))
    } finally {
      setFiling(false)
    }
  }

  const submitResponse = async (e) => {
    e.preventDefault()
    if (!respondTo || !response.trim()) {
      setRespondError('Write a response before sending.')
      return
    }
    setResponding(true)
    setRespondError('')
    try {
      await feedbackAPI.respond(respondTo.id, response.trim())
      setSuccess('Response recorded — the investigator was notified.')
      setRespondTo(null)
      setResponse('')
      load()
    } catch (err) {
      setRespondError(errorMessage(err, 'Could not record the response.'))
    } finally {
      setResponding(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
          {isAdmin ? 'Investigator Feedback' : 'My Feedback'}
        </h1>
        <p className="text-[var(--text-muted)] mt-1">
          {isAdmin
            ? 'Review feedback filed on final reports and respond — revised reports are uploaded as new versions.'
            : 'File feedback about the final reports you received. Feedback never modifies the report or the evidence.'}
        </p>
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

      {/* ---- Filing form (investigator) ---- */}
      {!isAdmin && (
        <form onSubmit={fileFeedback} className="card space-y-4" noValidate>
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              File Feedback on a Final Report
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="fb-case">
                Case <span className="text-[var(--danger)]">*</span>
              </label>
              <select
                id="fb-case"
                className={`input w-full${fieldErrors.case_id ? ' border-[var(--danger)]' : ''}`}
                value={form.case_id}
                onChange={(e) => setForm({ ...form, case_id: e.target.value })}
              >
                <option value="">
                  {cases.length ? 'Select a case with a ready report…' : 'No cases with a ready report'}
                </option>
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.case_number} — {c.title}
                  </option>
                ))}
              </select>
              {fieldErrors.case_id && (
                <p className="mt-1.5 text-xs text-[var(--danger)]">{fieldErrors.case_id}</p>
              )}
            </div>
            <div>
              <label className="label" htmlFor="fb-category">
                Category <span className="text-[var(--danger)]">*</span>
              </label>
              <select
                id="fb-category"
                className={`input w-full${fieldErrors.category ? ' border-[var(--danger)]' : ''}`}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="">Select a category…</option>
                {FEEDBACK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <p className="mt-1.5 text-xs text-[var(--danger)]">{fieldErrors.category}</p>
              )}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="fb-desc">
              Description <span className="text-[var(--danger)]">*</span>
            </label>
            <textarea
              id="fb-desc"
              className={`input w-full${fieldErrors.description ? ' border-[var(--danger)]' : ''}`}
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What is missing, inconsistent or needs re-examination?"
            />
            {fieldErrors.description && (
              <p className="mt-1.5 text-xs text-[var(--danger)]">{fieldErrors.description}</p>
            )}
          </div>

          <div>
            <label className="label" htmlFor="fb-remarks">Remarks</label>
            <textarea
              id="fb-remarks"
              className="input w-full"
              rows={2}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              placeholder="Optional priority or context (optional)…"
            />
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Clock className="w-3.5 h-3.5" />
            Filed {fmt(new Date().toISOString())} — stored in its own table, never on the report.
          </div>

          <div className="flex sm:justify-end">
            <button type="submit" className="btn-primary py-2.5" disabled={filing}>
              {filing ? (
                <>
                  <RefreshCw className="w-4 h-4 inline animate-spin mr-2 -mt-0.5" />
                  Filing…
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                  Submit Feedback
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* ---- Feedback list ---- */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">
          {isAdmin ? 'All Feedback' : 'Feedback History'}
        </h2>
        <button onClick={load} className="btn-outline text-xs" disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-24 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card text-center py-12">
          <MessageSquareText className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
          <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
            No feedback yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm mx-auto">
            {isAdmin
              ? 'Feedback filed by investigators on final reports will appear here.'
              : 'Once you receive a final report you can file feedback from the form above.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((f) => (
            <li key={f.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge badge-warn">{f.category}</span>
                    <span className="mono text-xs text-[var(--accent)]">
                      {f.case_number || `case #${f.case_id}`}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {f.case_title}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                    {f.description}
                  </p>
                  {f.remarks && (
                    <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                      Remarks: {f.remarks}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {f.investigator_username || `investigator #${f.investigator_id}`}
                  </p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    {fmt(f.created_at)}
                  </p>
                </div>
              </div>

              {f.response ? (
                <div className="mt-3 rounded-lg border border-[var(--success)] bg-[var(--success-soft)] px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--success)]">
                    <Reply className="w-3 h-3" /> Administrator response
                    <span className="font-mono normal-case tracking-normal ml-1">
                      {fmt(f.responded_at)}
                    </span>
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                    {f.response}
                  </p>
                  <p className="mt-2 text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                    <FileCheck2 className="w-3 h-3" />
                    Need a revision? The Administrator uploads a revised report as a new version.
                  </p>
                </div>
              ) : isAdmin ? (
                <div className="mt-3 flex sm:justify-end">
                  <button
                    className="btn-primary text-xs py-2"
                    onClick={() => {
                      setRespondTo(f)
                      setResponse('')
                      setRespondError('')
                    }}
                  >
                    <Reply className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                    Respond
                  </button>
                </div>
              ) : (
                <p className="mt-3 text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Awaiting administrator response
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* ---- Respond modal (admin) ---- */}
      {respondTo && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !responding) setRespondTo(null)
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="respond-title" className="card w-full max-w-lg">
            <h3 id="respond-title" className="text-lg font-bold text-[var(--text-primary)]">
              Respond to Feedback
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {respondTo.case_number} · {respondTo.category}
            </p>

            <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3.5">
              <p className="text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                {respondTo.description}
              </p>
              {respondTo.remarks && (
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  Remarks: {respondTo.remarks}
                </p>
              )}
            </div>

            <form onSubmit={submitResponse} className="mt-4 space-y-3">
              <textarea
                className="input w-full"
                rows={4}
                value={response}
                onChange={(e) => setResponse(e.target.value)}
                placeholder="Your response to the investigator…"
                aria-label="Response"
              />
              {respondError && (
                <div className="rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">
                  <AlertTriangle className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                  {respondError}
                </div>
              )}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  className="btn-outline py-2.5"
                  onClick={() => setRespondTo(null)}
                  disabled={responding}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary py-2.5" disabled={responding}>
                  {responding ? 'Sending…' : 'Send Response'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
