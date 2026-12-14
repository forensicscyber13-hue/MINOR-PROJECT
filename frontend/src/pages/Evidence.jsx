import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react'
import {
  Upload,
  RefreshCw,
  FileUp,
  File as FileIcon,
  ShieldCheck,
  Copy,
  Check,
  FolderOpen,
  AlertTriangle,
  Inbox,
} from 'lucide-react'
import { evidenceAPI, casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { Loading } from '../components/Loading'

// The viewer pulls in cytoscape (~450 KB) — load it only when the user
// actually opens a document, not with the evidence list itself.
const DocumentViewer = lazy(() => import('../components/DocumentViewer'))

const formatSize = (bytes) => {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

const CopyHash = ({ value }) => {
  const [copied, setCopied] = useState(false)
  if (!value) return <span className="text-[var(--text-muted)]">—</span>

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // Clipboard can be blocked; fall back to a temporary textarea.
      const ta = document.createElement('textarea')
      ta.value = value
      document.body.appendChild(ta)
      ta.select()
      try { document.execCommand('copy') } catch { /* ignore */ }
      document.body.removeChild(ta)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <button
      type="button"
      onClick={copy}
      title={value}
      className="group inline-flex items-center gap-1.5 max-w-[220px] font-mono text-xs text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
    >
      <span className="truncate">{value.slice(0, 16)}…</span>
      {copied ? (
        <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
      ) : (
        <Copy className="w-3.5 h-3.5 shrink-0 opacity-50 group-hover:opacity-100" />
      )}
    </button>
  )
}

export default function Evidence() {
  const [cases, setCases] = useState([])
  const [caseId, setCaseId] = useState('')
  const [evidence, setEvidence] = useState([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [viewing, setViewing] = useState(null)
  const inputRef = useRef(null)
  const dragDepth = useRef(0)

  // Load available cases so the analyst picks a real one instead of a magic id.
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const res = await casesAPI.list()
        const list = Array.isArray(res.data) ? res.data : []
        if (!alive) return
        setCases(list)
        setCaseId((prev) => prev || (list[0] ? String(list[0].id) : ''))
      } catch {
        if (!alive) return
        setError('Could not load cases. Check your connection and try again.')
      }
    })()
    return () => { alive = false }
  }, [])

  const load = useCallback(async () => {
    if (!caseId) {
      setEvidence([])
      return
    }
    setLoading(true)
    try {
      const res = await evidenceAPI.list(caseId)
      setEvidence(Array.isArray(res.data) ? res.data : [])
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Failed to load evidence for this case.'))
    } finally {
      setLoading(false)
    }
  }, [caseId])

  useEffect(() => { load() }, [load])

  const pickFile = (f) => {
    if (!f) return
    setError('')
    setSuccess('')
    setFile(f)
  }

  const onDrop = (e) => {
    e.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    const f = e.dataTransfer?.files?.[0]
    if (f) pickFile(f)
  }

  const handleUpload = async (e) => {
    e.preventDefault()
    if (!file) {
      setError('Choose a file to ingest first.')
      return
    }
    if (!caseId) {
      setError('Create a case before ingesting evidence.')
      return
    }
    setError('')
    setSuccess('')
    setUploading(true)
    try {
      const res = await evidenceAPI.upload(caseId, file)
      setSuccess(
        `Ingested ${res.data.original_filename} as a working copy — SHA-256 and SHA-512 computed.`
      )
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      load()
    } catch (err) {
      const detail = err.response?.data?.detail
      setError(
        typeof detail === 'string' ? detail : 'Upload failed. Please try again.'
      )
    } finally {
      setUploading(false)
    }
  }

  const activeCase = cases.find((c) => String(c.id) === String(caseId))

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Evidence Management
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            Ingest evidence as working copies. Originals are never modified.
          </p>
        </div>

        {/* Case selector */}
        <div className="sm:w-72">
          <label
            htmlFor="evidence-case"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
          >
            Target Case
          </label>
          <div className="relative">
            <FolderOpen className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <select
              id="evidence-case"
              value={caseId}
              onChange={(e) => setCaseId(e.target.value)}
              disabled={cases.length === 0}
              className="w-full appearance-none bg-[var(--input-bg)] border border-[var(--border)] rounded-lg pl-9 pr-9 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {cases.length === 0 && <option value="">No cases yet</option>}
              {cases.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.case_number} — {c.title}
                </option>
              ))}
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none text-[10px]">
              ▾
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]"
        >
          <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-[var(--success)] bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]"
        >
          <ShieldCheck className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* ---- Upload panel ---- */}
        <div className="lg:col-span-1">
          <div className="card h-full flex flex-col">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-2">
              <Upload className="w-4 h-4 text-[var(--accent)]" /> Ingest Evidence
            </h3>
            <p className="text-xs text-[var(--text-muted)] mb-4">
              {activeCase ? (
                <>
                  Case{' '}
                  <span className="mono text-[var(--text-secondary)]">
                    {activeCase.case_number}
                  </span>
                </>
              ) : (
                'Select a case above to begin.'
              )}
            </p>

            <form onSubmit={handleUpload} className="flex flex-col flex-1 gap-3">
              {/* Dropzone */}
              <div
                onDragEnter={(e) => {
                  e.preventDefault()
                  dragDepth.current += 1
                  setDragging(true)
                }}
                onDragOver={(e) => e.preventDefault()}
                onDragLeave={(e) => {
                  e.preventDefault()
                  dragDepth.current = Math.max(0, dragDepth.current - 1)
                  if (dragDepth.current === 0) setDragging(false)
                }}
                onDrop={onDrop}
                onClick={() => inputRef.current?.click()}
                role="button"
                tabIndex={0}
                aria-label="Choose or drop a file to ingest"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    inputRef.current?.click()
                  }
                }}
                className={`flex-1 min-h-[168px] flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center cursor-pointer transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:ring-offset-2 focus:ring-offset-[var(--card-bg)] ${
                  dragging
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] scale-[1.01]'
                    : file
                      ? 'border-[var(--success)] bg-[var(--success-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
                }`}
              >
                {file ? (
                  <>
                    <FileIcon className="w-8 h-8 text-[var(--success)]" />
                    <span className="text-sm font-medium text-[var(--text-primary)] break-all leading-snug">
                      {file.name}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] mono">
                      {formatSize(file.size)}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] underline">
                      Click to choose a different file
                    </span>
                  </>
                ) : (
                  <>
                    <span className="w-12 h-12 rounded-full bg-[var(--accent-soft)] flex items-center justify-center">
                      <FileUp className="w-6 h-6 text-[var(--accent)]" />
                    </span>
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      Drop a file here
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      or click to browse
                    </span>
                  </>
                )}
              </div>

              <input
                ref={inputRef}
                type="file"
                className="sr-only"
                aria-hidden="true"
                tabIndex={-1}
                onChange={(e) => pickFile(e.target.files?.[0] || null)}
              />

              <button
                type="submit"
                disabled={!file || uploading || !caseId}
                className="btn-primary w-full py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {uploading ? (
                  <>
                    <RefreshCw className="w-4 h-4 inline animate-spin mr-2 -mt-0.5" />
                    Computing hashes…
                  </>
                ) : (
                  'Ingest as Working Copy'
                )}
              </button>

              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                Computes SHA-256 + SHA-512 on ingest. The source file is never
                altered — only a working copy is stored.
              </p>

              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                  Case study documents
                </p>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Upload a forensic case-study <span className="font-mono">.docx</span>,{' '}
                  <span className="font-mono">.pdf</span> or{' '}
                  <span className="font-mono">.txt</span> file and press{' '}
                  <span className="text-[var(--text-secondary)]">View</span> to read its
                  structured sections, forensic findings, conclusion and a relationship
                  graph derived from the document itself.
                </p>
              </div>
            </form>
          </div>
        </div>

        {/* ---- Evidence list ---- */}
        <div className="lg:col-span-3">
          <div className="card overflow-hidden !p-0">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border)]">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Evidence Items
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  {evidence.length} item{evidence.length === 1 ? '' : 's'} · integrity
                  verified at ingest ·{' '}
                  <span className="text-[var(--text-secondary)]">View</span> opens the
                  extracted contents
                </p>
              </div>
              <button onClick={load} className="btn-outline text-xs py-2" disabled={loading}>
                <RefreshCw className={`w-3.5 h-3.5 inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr>
                    <th className="table-header">Filename</th>
                    <th className="table-header">Size</th>
                    <th className="table-header">SHA-256</th>
                    <th className="table-header">Integrity</th>
                    <th className="table-header w-24">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="table-cell text-center py-10">
                        <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)] mr-2 -mt-1" />
                        Loading evidence…
                      </td>
                    </tr>
                  ) : evidence.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="table-cell">
                        <div className="py-14 text-center">
                          <Inbox className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
                          <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                            No evidence ingested yet
                          </p>
                          <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                            Drop a file into the ingest panel to create the first
                            working copy for this case.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    evidence.map((e) => (
                      <tr key={e.id} className="hover:bg-[var(--bg-elevated)] transition-colors">
                        <td className="table-cell">
                          <span className="flex items-center gap-2 min-w-0">
                            <FileIcon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span className="font-mono text-xs text-[var(--accent)] truncate max-w-[200px]">
                              {e.original_filename}
                            </span>
                          </span>
                        </td>
                        <td className="table-cell text-xs font-mono text-[var(--text-secondary)] whitespace-nowrap">
                          {formatSize(e.file_size)}
                        </td>
                        <td className="table-cell">
                          <CopyHash value={e.sha256} />
                        </td>
                        <td className="table-cell">
                          <span className="badge badge-valid">Verified</span>
                        </td>
                        <td className="table-cell">
                          <button
                            type="button"
                            onClick={() => setViewing(e)}
                            className="btn-outline text-xs py-1.5"
                            aria-label={`Open contents of ${e.original_filename}`}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {viewing && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center">
              <Loading message="Opening document…" />
            </div>
          }
        >
          <DocumentViewer
            evidenceId={viewing.id}
            filename={viewing.original_filename}
            onClose={() => setViewing(null)}
          />
        </Suspense>
      )}
    </div>
  )
}
