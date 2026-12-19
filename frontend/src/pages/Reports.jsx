import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FileCheck2,
  RefreshCw,
  Search,
  Upload,
  Download,
  AlertTriangle,
  CheckCircle2,
  X,
  FileText,
  MessageSquareText,
  Sparkles,
  Clock,
  ChevronRight,
} from 'lucide-react'
import { reportsAPI, casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'
import { reportStatusMeta } from '../utils/caseStatus'

const formatSize = (bytes) => {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export default function Reports() {
  const { user } = useAuth()
  const isAdmin = (user?.role || '') === 'admin'
  const navigate = useNavigate()

  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Upload modal (admin)
  const [open, setOpen] = useState(false)
  const [cases, setCases] = useState([])
  const [form, setForm] = useState({ case_id: '', title: '', notes: '' })
  const [file, setFile] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)

  // Generate modal (admin)
  const [genOpen, setGenOpen] = useState(false)
  const [genCase, setGenCase] = useState('')
  const [genError, setGenError] = useState('')
  const [generating, setGenerating] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = isAdmin ? await reportsAPI.all() : await reportsAPI.mine()
      setReports(Array.isArray(res.data) ? res.data : [])
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Could not load reports.'))
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => { load() }, [load])

  const openUpload = async () => {
    setOpen(true)
    setFieldErrors({})
    setSuccess('')
    try {
      const res = await casesAPI.list()
      const all = Array.isArray(res.data) ? res.data : []
      setCases(all.filter((c) => !['rejected'].includes(c.status)))
    } catch {
      setCases([])
    }
  }

  const openGenerate = async () => {
    setGenOpen(true)
    setGenError('')
    setSuccess('')
    try {
      const res = await casesAPI.list()
      const all = Array.isArray(res.data) ? res.data : []
      setCases(all.filter((c) => !['rejected'].includes(c.status)))
    } catch {
      setCases([])
    }
  }

  const handleGenerate = async (e) => {
    e.preventDefault()
    setGenError('')
    if (!genCase) {
      setGenError('Select the case to generate a report for.')
      return
    }
    setGenerating(true)
    setError('')
    try {
      const res = await reportsAPI.generate(Number(genCase))
      setGenOpen(false)
      setGenCase('')
      setSuccess('Draft report generated from saved outputs.')
      navigate(`/reports/${res.data.id}`)
    } catch (err) {
      const detail = err.response?.data?.detail
      setGenError(typeof detail === 'string' ? detail : errorMessage(err, 'Generation failed.'))
    } finally {
      setGenerating(false)
    }
  }

  const handleUpload = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.case_id) errs.case_id = 'Select the case this report belongs to.'
    if (!form.title.trim()) errs.title = 'Report title is required.'
    if (!file) errs.file = 'Choose the report file to upload.'
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return

    setUploading(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('title', form.title.trim())
      fd.append('notes', form.notes.trim())
      await reportsAPI.upload(form.case_id, fd)
      setOpen(false)
      setForm({ case_id: '', title: '', notes: '' })
      setFile(null)
      setSuccess('Report uploaded and released — the case parties were notified.')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Report upload failed.'))
    } finally {
      setUploading(false)
    }
  }

  const download = async (r) => {
    setError('')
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
    } catch (err) {
      setError(errorMessage(err, 'Download failed — the stored file may be gone.'))
    }
  }

  const filtered = reports.filter((r) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      String(r.title || '').toLowerCase().includes(q) ||
      String(r.case_number || '').toLowerCase().includes(q) ||
      String(r.original_filename || '').toLowerCase().includes(q) ||
      String(r.case_title || '').toLowerCase().includes(q) ||
      String(r.status || '').toLowerCase().includes(q)
    )
  })

  const openReport = (r) => {
    // The list endpoint carries metadata only — the preview page fetches
    // its own sections, so any generated report can be opened.
    if (r.kind === 'generated') {
      navigate(`/reports/${r.id}`)
    } else {
      download(r)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            {isAdmin ? 'Investigation Reports' : 'My Reports'}
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            {isAdmin
              ? 'Generate 15-section reports from saved outputs, manage the approval workflow, or upload external files.'
              : 'Reports the Administrator released for your assigned cases. Preview and download them here.'}
          </p>
        </div>
        <div className="flex gap-2.5">
          <button onClick={load} className="btn-outline text-sm" disabled={loading}>
            <RefreshCw className={`w-4 h-4 inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {isAdmin && (
            <>
              <button onClick={openGenerate} className="btn-primary text-sm">
                <Sparkles className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                Generate Report
              </button>
              <button onClick={openUpload} className="btn-outline text-sm">
                <Upload className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                Upload Report
              </button>
            </>
          )}
        </div>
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
              placeholder="Search by title, case number, status…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search reports"
            />
          </div>
          <span className="hidden sm:block text-xs text-[var(--text-muted)] shrink-0">
            {filtered.length} of {reports.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="table-header">Report</th>
                <th className="table-header">Case</th>
                <th className="table-header">Status</th>
                <th className="table-header">Version</th>
                <th className="table-header">Kind</th>
                {isAdmin && <th className="table-header">For</th>}
                <th className="table-header w-32">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="table-cell text-center py-10">
                    <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)] mr-2 -mt-1" />
                    Loading reports…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="table-cell">
                    <div className="py-14 text-center">
                      <FileCheck2 className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
                      <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                        {query ? 'No reports match your search' : 'No reports yet'}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                        {isAdmin
                          ? 'Generate a 15-section report from saved outputs, or upload an external file.'
                          : 'Reports released by the Administrator for cases assigned to you will appear here.'}
                      </p>
                      {isAdmin && !query && (
                        <div className="mt-4 flex justify-center gap-2.5">
                          <button onClick={openGenerate} className="btn-primary text-sm">
                            <Sparkles className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                            Generate Report
                          </button>
                          <button onClick={openUpload} className="btn-outline text-sm">
                            <Upload className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                            Upload Report
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const st = reportStatusMeta(r.status)
                  const isGenerated = r.kind === 'generated'
                  return (
                    <tr key={r.id} className="hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer" onClick={() => openReport(r)}>
                      <td className="table-cell max-w-[240px]">
                        <span className="flex items-center gap-1.5 text-[var(--text-primary)]">
                          <FileText className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span className="truncate">{r.title}</span>
                        </span>
                        <span className="block truncate text-[11px] text-[var(--text-muted)] mono mt-0.5">
                          {r.original_filename} · {formatSize(r.file_size)}
                        </span>
                      </td>
                      <td className="table-cell max-w-[200px]">
                        <span className="block truncate text-xs text-[var(--accent)] mono">
                          {r.case_number || `case #${r.case_id}`}
                        </span>
                        <span className="block truncate text-[11px] text-[var(--text-muted)]">
                          {r.case_title}
                        </span>
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${st.badge}`}>{st.label}</span>
                      </td>
                      <td className="table-cell">
                        <span className="badge badge-info">v{r.version}</span>
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${isGenerated ? 'badge-valid' : 'badge'}`}>
                          {isGenerated ? 'Generated' : 'Upload'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="table-cell text-xs text-[var(--text-muted)] whitespace-nowrap">
                          {r.owner_username || '—'}
                        </td>
                      )}
                      <td className="table-cell" onClick={(e) => e.stopPropagation()}>
                        <div className="flex gap-1.5">
                          {isGenerated && (
                            <button onClick={() => navigate(`/reports/${r.id}`)} className="btn-outline text-xs py-1.5">
                              <FileText className="w-3 h-3 inline mr-1 -mt-0.5" />
                              Preview
                            </button>
                          )}
                          <button onClick={() => download(r)} className="btn-outline text-xs py-1.5">
                            <Download className="w-3 h-3 inline mr-1 -mt-0.5" />
                            PDF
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

      {!isAdmin && reports.length > 0 && (
        <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
          <MessageSquareText className="w-3.5 h-3.5" />
          Found an issue with a report? Open the case and file feedback — your feedback is stored
          separately and never alters the report or the evidence.
        </p>
      )}

      {/* ---- Generate modal (admin) ---- */}
      {genOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !generating) setGenOpen(false)
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="gen-report-title" className="card w-full max-w-md">
            <div className="flex items-start justify-between gap-3">
              <h3 id="gen-report-title" className="text-lg font-bold text-[var(--text-primary)]">
                Generate 15-Section Report
              </h3>
              <button
                onClick={() => !generating && setGenOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 -mr-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
              Built from saved case data only — evidence hashes, analysis runs, chain of custody.
              Missing outputs render as "Not Executed" / "Not Available" / "Not Applicable".
            </p>
            <form onSubmit={handleGenerate} className="space-y-4" noValidate>
              <div>
                <label className="label" htmlFor="gen-case">
                  Case <span className="text-[var(--danger)]">*</span>
                </label>
                <select
                  id="gen-case"
                  className={`input w-full${genError ? ' border-[var(--danger)]' : ''}`}
                  value={genCase}
                  onChange={(e) => setGenCase(e.target.value)}
                >
                  <option value="">Select a case…</option>
                  {cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.case_number} — {c.title}
                    </option>
                  ))}
                </select>
                {genError && <p className="mt-1.5 text-xs text-[var(--danger)]">{genError}</p>}
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
                <button type="button" className="btn-outline py-2.5" onClick={() => setGenOpen(false)} disabled={generating}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary py-2.5" disabled={generating}>
                  {generating ? (
                    <>
                      <RefreshCw className="w-4 h-4 inline animate-spin mr-2 -mt-0.5" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                      Generate Draft
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---- Upload modal (admin) ---- */}
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !uploading) setOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-report-title"
            className="card w-full max-w-md max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 id="upload-report-title" className="text-lg font-bold text-[var(--text-primary)]">
                Upload External Report
              </h3>
              <button
                onClick={() => !uploading && setOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 -mr-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
              Allowed: PDF, DOC/DOCX, TXT, RTF, MD, XLSX, CSV, ZIP · max 500 MB. Uploading marks
              the case <span className="text-[var(--text-primary)]">Report Ready</span> and notifies
              the case participants.
            </p>

            <form onSubmit={handleUpload} className="space-y-4" noValidate>
              <div>
                <label className="label" htmlFor="rp-case">
                  Case <span className="text-[var(--danger)]">*</span>
                </label>
                <select
                  id="rp-case"
                  className={`input w-full${fieldErrors.case_id ? ' border-[var(--danger)]' : ''}`}
                  value={form.case_id}
                  onChange={(e) => setForm({ ...form, case_id: e.target.value })}
                >
                  <option value="">Select a case…</option>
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
                <label className="label" htmlFor="rp-title">
                  Report Title <span className="text-[var(--danger)]">*</span>
                </label>
                <input
                  id="rp-title"
                  className={`input w-full${fieldErrors.title ? ' border-[var(--danger)]' : ''}`}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Final Examination Report — FC-2026-0042"
                  maxLength={255}
                />
                {fieldErrors.title && (
                  <p className="mt-1.5 text-xs text-[var(--danger)]">{fieldErrors.title}</p>
                )}
              </div>

              <div>
                <label className="label" htmlFor="rp-notes">Notes</label>
                <textarea
                  id="rp-notes"
                  className="input w-full"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional summary of findings / revision reason…"
                />
              </div>

              <div>
                <span className="label">
                  Report File <span className="text-[var(--danger)]">*</span>
                </span>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className={`mt-1 w-full rounded-lg border border-dashed px-4 py-4 text-center transition-colors ${
                    fieldErrors.file
                      ? 'border-[var(--danger)] bg-[var(--danger-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Upload className="w-4 h-4 mx-auto text-[var(--text-muted)]" />
                  <span className="block mt-1.5 text-xs text-[var(--text-muted)]">
                    {file ? (
                      <span className="text-[var(--text-primary)] mono">{file.name}</span>
                    ) : (
                      'Choose a document…'
                    )}
                  </span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.doc,.docx,.txt,.rtf,.md,.xlsx,.csv,.zip"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] || null)
                    e.target.value = ''
                  }}
                />
                {fieldErrors.file && (
                  <p className="mt-1.5 text-xs text-[var(--danger)]">{fieldErrors.file}</p>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  className="btn-outline py-2.5"
                  onClick={() => setOpen(false)}
                  disabled={uploading}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary py-2.5" disabled={uploading}>
                  {uploading ? (
                    <>
                      <RefreshCw className="w-4 h-4 inline animate-spin mr-2 -mt-0.5" />
                      Uploading…
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                      Upload Report
                    </>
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
