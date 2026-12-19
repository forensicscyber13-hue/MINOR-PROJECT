import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Clock,
  Sparkles,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import { reportsAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'
import { reportStatusMeta } from '../utils/caseStatus'

const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : '—')
const fmtSize = (bytes) => {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/* ---------- Block renderers (mirror the PDF exactly) ---------- */

function KvBlock({ label, value }) {
  return (
    <div className="flex flex-col sm:flex-row sm:gap-4 py-1.5 border-b border-[var(--border)] last:border-b-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] sm:w-56 shrink-0">
        {label}
      </dt>
      <dd className="text-sm text-[var(--text-secondary)] break-words flex-1 mt-0.5 sm:mt-0">
        {value}
      </dd>
    </div>
  )
}

function NoteBlock({ text, tone }) {
  const isWarn = tone === 'warn'
  return (
    <div
      className={`rounded-lg border-l-2 px-4 py-3 text-sm whitespace-pre-wrap break-words ${
        isWarn
          ? 'border-l-[var(--warn)] bg-[var(--warn-soft)] text-[var(--text-secondary)]'
          : 'border-l-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-secondary)]'
      }`}
    >
      {text}
    </div>
  )
}

function TableBlock({ headers, rows }) {
  if (!headers?.length || !rows?.length) return null
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="bg-[var(--bg-elevated)]">
            {headers.map((h, i) => (
              <th key={i} className="px-3 py-2 font-semibold text-[var(--text-primary)] whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className={ri % 2 === 1 ? 'bg-[var(--bg-elevated)]/40' : ''}>
              {row.map((cell, ci) => (
                <td key={ci} className="px-3 py-2 text-[var(--text-secondary)] break-words align-top">
                  {cell === null || cell === undefined || cell === '' ? (
                    <span className="text-[var(--text-muted)] italic">—</span>
                  ) : (
                    String(cell)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BlockList({ blocks }) {
  if (!blocks?.length) return null
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'kv':
            return <KvBlock key={i} label={b.label} value={b.value} />
          case 'p':
            return (
              <p key={i} className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap break-words">
                {b.text}
              </p>
            )
          case 'ul':
            return (
              <div key={i}>
                {b.label && (
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                    {b.label}
                  </p>
                )}
                <ul className="space-y-1.5">
                  {(b.items || []).map((item, j) => (
                    <li key={j} className="flex gap-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                      <span className="text-[var(--accent)] mt-0.5 shrink-0">•</span>
                      <span className="break-words">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          case 'table':
            return <TableBlock key={i} headers={b.headers} rows={b.rows} />
          case 'note':
            return <NoteBlock key={i} text={b.text} tone={b.tone} />
          default:
            return null
        }
      })}
    </div>
  )
}

/* ---------- Main page ---------- */

export default function ReportPreview() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isAdmin = (user?.role || '') === 'admin'

  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [openSections, setOpenSections] = useState(new Set([1]))
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await reportsAPI.get(id)
      setReport(res.data)
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Could not load the report.'))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const toggleSection = (sid) => {
    setOpenSections((prev) => {
      const next = new Set(prev)
      if (next.has(sid)) next.delete(sid)
      else next.add(sid)
      return next
    })
  }

  const download = async () => {
    setError('')
    setSuccess('')
    try {
      const res = await reportsAPI.download(id)
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = report.original_filename || `report-${id}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setSuccess('PDF downloaded.')
    } catch (e) {
      setError(errorMessage(e, 'Download failed.'))
    }
  }

  const transition = async (action, okMsg) => {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const fn = {
        submit: () => reportsAPI.submitForApproval(id, note || undefined),
        approve: () => reportsAPI.approve(id, note || undefined),
        reject: () => reportsAPI.reject(id, note),
        release: () => reportsAPI.release(id, note || undefined),
      }[action]
      const res = await fn()
      setReport(res.data)
      setNote('')
      setSuccess(okMsg)
    } catch (e) {
      const detail = e.response?.data?.detail
      setError(typeof detail === 'string' ? detail : errorMessage(e, 'Action failed.'))
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="py-20 text-center">
        <RefreshCw className="w-6 h-6 inline animate-spin text-[var(--accent)]" />
        <p className="mt-3 text-sm text-[var(--text-muted)]">Loading report…</p>
      </div>
    )
  }

  // Covers both a fetch error AND a 403 (errorMessage returns '' for 403 —
  // never render the section body with a null report).
  if (!report) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <AlertTriangle className="w-10 h-10 mx-auto text-[var(--danger)]" />
        <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">Report unavailable</h2>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          {error || 'You do not have permission to view this report, or it no longer exists.'}
        </p>
        <button onClick={() => navigate('/reports')} className="mt-6 btn-outline text-sm">
          <ArrowLeft className="w-4 h-4 inline mr-1.5 -mt-0.5" /> Back to Reports
        </button>
      </div>
    )
  }

  const st = reportStatusMeta(report.status)
  const sections = report.sections || []
  const isDraft = report.status === 'draft' || report.status === 'rejected'
  const isPending = report.status === 'pending_approval'
  const isApproved = report.status === 'approved'
  const isGenerated = report.kind === 'generated'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            onClick={() => navigate('/reports')}
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0"
            aria-label="Back to reports"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`badge ${st.badge}`}>{st.label}</span>
              <span className="badge badge-info">v{report.version}</span>
              <span className="badge badge-info">{isGenerated ? 'Generated' : 'Upload'}</span>
              {isGenerated && report.regeneration_count > 0 && (
                <span className="badge badge-warn">
                  Regenerated ×{report.regeneration_count}
                </span>
              )}
            </div>
            <h1 className="mt-2 text-xl font-bold text-[var(--text-primary)] tracking-tight break-words">
              {report.title}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-muted)] mono">
              {report.case_number} — {report.case_title}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button onClick={download} className="btn-outline text-sm">
            <Download className="w-4 h-4 inline mr-1.5 -mt-0.5" />
            Download PDF
          </button>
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

      {/* Workflow actions (admin only) */}
      {isAdmin && isGenerated && (isDraft || isPending || isApproved) && (
        <div className="card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Report Workflow Actions
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              className="input flex-1"
              placeholder={
                report.status === 'rejected'
                  ? 'Reason for rejection is recorded; add a note for the next draft…'
                  : 'Optional note (approval / rejection reason)…'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-label="Workflow note"
            />
            <div className="flex flex-wrap gap-2">
              {isDraft && (
                <button
                  className="btn-primary text-sm py-2.5"
                  disabled={busy}
                  onClick={() => transition('submit', 'Report submitted for admin approval.')}
                >
                  Submit for Approval
                </button>
              )}
              {isPending && (
                <>
                  <button
                    className="btn-primary text-sm py-2.5"
                    disabled={busy}
                    onClick={() => transition('approve', 'Report approved.')}
                  >
                    Approve
                  </button>
                  <button
                    className="btn-danger text-sm py-2.5"
                    disabled={busy || !note.trim()}
                    onClick={() => transition('reject', 'Report rejected — back to draft.')}
                    title={note.trim() ? '' : 'A reason is required to reject'}
                  >
                    Reject
                  </button>
                </>
              )}
              {isApproved && (
                <button
                  className="btn-primary text-sm py-2.5"
                  disabled={busy}
                  onClick={() => transition('release', 'Report released to the assigned investigator.')}
                >
                  Release Report
                </button>
              )}
            </div>
          </div>
          <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
            {isDraft && 'Draft → Submit for approval → Approve → Release. Regenerating a draft refreshes its content in place.'}
            {isPending && 'Pending approval: verify all 15 sections against saved outputs before approving. Rejection requires a reason and returns the report to draft.'}
            {isApproved && 'Approved but not yet visible to the investigator — Release makes it available for download and feedback.'}
          </p>
        </div>
      )}

      {/* Meta strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Generated</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)] mono">{fmt(report.generated_at || report.created_at)}</p>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">File</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)] mono truncate" title={report.original_filename || ''}>
            {fmtSize(report.file_size)}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">SHA-256</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)] mono truncate" title={report.sha256 || ''}>
            {report.sha256 ? `${report.sha256.slice(0, 16)}…` : '—'}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Sections</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{sections.length} / 15</p>
        </div>
      </div>

      {/* Report content */}
      {sections.length === 0 ? (
        <div className="card py-14 text-center">
          <FileText className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
          <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
            {isGenerated
              ? 'This report has no stored section content.'
              : 'Uploaded report — preview not available. Download the PDF to view it.'}
          </p>
          {!isGenerated && (
            <button onClick={download} className="mt-4 btn-primary text-sm">
              <Download className="w-4 h-4 inline mr-1.5 -mt-0.5" /> Download PDF
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((s) => {
            const open = openSections.has(s.id)
            return (
              <div key={s.id} className="card overflow-hidden !p-0">
                <button
                  onClick={() => toggleSection(s.id)}
                  className="w-full flex items-center gap-3 px-4 sm:px-5 py-3.5 text-left hover:bg-[var(--bg-elevated)] transition-colors"
                  aria-expanded={open}
                >
                  {open ? (
                    <ChevronDown className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  )}
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {s.title}
                  </span>
                  <span className="ml-auto text-[10px] text-[var(--text-muted)] shrink-0">
                    {(s.blocks || []).length} block{(s.blocks || []).length !== 1 ? 's' : ''}
                  </span>
                </button>
                {open && (
                  <div className="px-4 sm:px-5 pb-5 pt-1 border-t border-[var(--border)]">
                    <BlockList blocks={s.blocks} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Footer note */}
      <p className="text-[11px] text-[var(--text-muted)] flex items-start gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          This report is generated from saved system outputs only. Missing data is marked
          "Not Available", "Not Executed" or "Not Applicable". AI-generated content (section 12)
          is an automated suggestion and is never presented as a verified finding. The stored PDF
          hash ({report.sha256 ? `${report.sha256.slice(0, 16)}…` : '—'}) guarantees the file has
          not been altered since generation.
        </span>
      </p>
    </div>
  )
}
