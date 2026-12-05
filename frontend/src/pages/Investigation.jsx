import { useState, useEffect } from 'react'
import { BarChart3, AlertTriangle, FileText, RefreshCw, Sparkles, FolderOpen } from 'lucide-react'
import { investigationAPI, casesAPI } from '../services/api'
import Markdown from '../components/Markdown'

export default function Investigation() {
  const [cases, setCases] = useState([])
  const [caseId, setCaseId] = useState('')
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Load real cases so the summary is requested for a selected case.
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
        /* the summary load below surfaces a usable error */
      }
    })()
    return () => { alive = false }
  }, [])

  const load = async (id) => {
    if (!id) {
      setSummary(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await investigationAPI.summary(id)
      setSummary(res.data)
    } catch (e) {
      setSummary(null)
      const detail = e.response?.data?.detail
      setError(
        typeof detail === 'string'
          ? detail
          : 'Failed to load investigation summary. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load(caseId) }, [caseId])

  const references = summary?.references || []
  const verified = summary?.verified_findings || []

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            AI Investigation Summary
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            AI-assisted narrative, clearly separated from verified forensic findings.
          </p>
        </div>

        <div className="lg:w-72 shrink-0">
          <label
            htmlFor="inv-case"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
          >
            Target Case
          </label>
          <div className="relative">
            <FolderOpen className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <select
              id="inv-case"
              value={caseId}
              onChange={(e) => setCaseId(e.target.value)}
              disabled={cases.length === 0}
              className="w-full appearance-none bg-[var(--input-bg)] border border-[var(--border)] rounded-lg pl-9 pr-9 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-60"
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

      <div className="card overflow-hidden !p-0">
        {/* ---- Verified findings panel (ground truth) ---- */}
        <div className="px-4 sm:px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-[var(--success)] shrink-0" />
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
              Verified Forensic Findings (Ground Truth)
            </h3>
          </div>
          <span className="text-xs font-mono text-[var(--success)] shrink-0">VERIFIED</span>
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          <p className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
            The following are verified evidence attributes — NOT AI-generated:
          </p>

          <div className="space-y-2">
            {loading ? (
              <div className="space-y-2">
                {[0, 1].map((i) => (
                  <div key={i} className="h-16 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
                ))}
              </div>
            ) : references.length === 0 ? (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-5 text-center">
                <p className="text-xs text-[var(--text-muted)]">
                  No evidence ingested for this case yet.
                </p>
              </div>
            ) : (
              references.map((ref) => (
                <div
                  key={ref.id}
                  className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]"
                >
                  <div className="text-xs font-medium text-[var(--accent)] mb-1">
                    Evidence #{ref.id} — {ref.filename}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] font-mono break-all">
                    SHA-256: {ref.sha256}
                  </div>
                  {ref.sha512 && (
                    <div className="text-xs text-[var(--text-secondary)] font-mono mt-1 break-all">
                      SHA-512: {ref.sha512}
                    </div>
                  )}
                </div>
              ))
            )}

            {!loading && verified.length > 0 && (
              <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
                <div className="text-xs font-medium text-[var(--accent)] mb-2">Verified Findings</div>
                <ul className="space-y-1">
                  {verified.map((f, i) => (
                    <li key={i} className="text-xs text-[var(--text-secondary)] font-mono break-all">
                      • {f}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <p className="text-[11px] text-[var(--text-muted)] pt-2 font-semibold">
            Chain of custody maintained. Original evidence unmodified.
          </p>
        </div>

        {/* ---- AI summary panel ---- */}
        <div className="p-4 sm:p-5 border-t border-[var(--border)]">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="w-5 h-5 text-[var(--warn)] shrink-0" />
            <h3 className="text-sm font-bold text-[var(--warn)]">AI-Generated Investigation Summary</h3>
            <span className="ml-auto text-xs font-mono text-[var(--text-muted)] shrink-0">
              {summary?.ai_generated ? 'AI-ASSISTED' : loading ? 'WORKING' : 'UNAVAILABLE'}
            </span>
          </div>

          <div className="prose prose-sm max-w-none">
            {loading ? (
              <div className="flex items-center gap-2 text-[var(--text-muted)] text-sm">
                <RefreshCw className="w-4 h-4 animate-spin text-[var(--accent)]" />
                Generating investigation summary…
              </div>
            ) : summary?.summary ? (
              <Markdown text={summary.summary} />
            ) : error ? (
              <p className="text-sm text-[var(--text-muted)]">
                Summary could not be generated for this case.
              </p>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No summary available.</p>
            )}
          </div>

          {summary && !summary.ai_generated && (
            <div className="mt-3 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] text-xs text-[var(--text-muted)] leading-relaxed">
              AI narrative unavailable: GEMINI_API_KEY is not configured on the server. Add your
              Google Gemini API key to the backend environment to enable AI-assisted investigation
              narratives. The verified findings above remain complete without AI assistance.
            </div>
          )}
        </div>
      </div>

      {/* ---- Evidence references ---- */}
      <div className="card">
        <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Evidence References</h3>
        {loading ? (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-14 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
            ))}
          </div>
        ) : references.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-6 text-center">
            <BarChart3 className="w-7 h-7 mx-auto text-[var(--text-muted)] opacity-50" />
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              No evidence references yet — ingest evidence for this case first.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {references.map((ref) => (
              <div
                key={ref.id}
                className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)] font-mono">
                    Evidence #{ref.id}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] break-all">{ref.filename}</div>
                </div>
                <div className="sm:text-right min-w-0">
                  <div className="text-xs font-mono text-[var(--accent)] break-all">{ref.sha256}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">SHA-256</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
