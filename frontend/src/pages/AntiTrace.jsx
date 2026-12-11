import { useState, useEffect } from 'react'
import { ShieldAlert, FolderOpen, RefreshCw, AlertTriangle } from 'lucide-react'
import { antiTraceAPI, casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'

export default function AntiTrace() {
  const [cases, setCases] = useState([])
  const [caseId, setCaseId] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [loadedCase, setLoadedCase] = useState('')

  // Load real cases first — a hardcoded case id 404s on any workspace that
  // has no cases yet, which surfaced as a bare "Verification failed".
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
        /* the verify below surfaces a usable error */
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [])

  const verify = async (id) => {
    if (!id) {
      setResults([])
      setError('')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await antiTraceAPI.verifyCase(id)
      setResults(res.data.results || [])
      setLoadedCase(id)
    } catch (e) {
      setResults([])
      setError(errMessage(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { verify(caseId) }, [caseId])

  const errMessage = (e) => errorMessage(e, 'Verification failed')
  const noCases = !loading && cases.length === 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            AntiTrace — Integrity Verification
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            SHA-256/SHA-512 integrity checks and metadata anomaly detection.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 lg:w-auto shrink-0">
          <div className="lg:w-72">
            <label
              htmlFor="at-case"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
            >
              Target Case
            </label>
            <div className="relative">
              <FolderOpen className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
              <select
                id="at-case"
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
          <button
            onClick={() => verify(caseId)}
            disabled={loading || !caseId}
            className="btn-outline shrink-0"
          >
            <RefreshCw size={18} /> Re-verify All
          </button>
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

      {noCases && (
        <div className="card p-10 text-center">
          <ShieldAlert className="w-9 h-9 mx-auto text-[var(--text-muted)] mb-3" />
          <h3 className="text-base font-semibold text-[var(--text-primary)]">No cases yet</h3>
          <p className="text-sm text-[var(--text-muted)] mt-1.5 max-w-md mx-auto">
            Create a case and ingest evidence first. AntiTrace will then re-compute
            every stored hash and compare it against the value recorded at ingest.
          </p>
        </div>
      )}

      {!noCases && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Evidence Integrity Results</h3>
            <span className="text-xs text-[var(--text-muted)]">
              {loadedCase ? `Case ${loadedCase}` : 'Select a case'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th className="table-header">Evidence</th>
                  <th className="table-header">Stored SHA-256</th>
                  <th className="table-header">Computed SHA-256</th>
                  <th className="table-header">Integrity</th>
                  <th className="table-header">Anomalies</th>
                  <th className="table-header">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <>
                    {[0, 1, 2].map((i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="table-cell" colSpan={6}>
                          <div className="h-4 rounded bg-[var(--surface-2)]" />
                        </td>
                      </tr>
                    ))}
                  </>
                ) : results.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-cell text-center text-[var(--text-muted)] py-10">
                      No evidence in this case yet. Ingest a file to verify its integrity.
                    </td>
                  </tr>
                ) : (
                  results.map((r) => (
                    <tr key={r.evidence_id}>
                      <td className="table-cell font-mono text-xs text-[var(--text-primary)]">{r.original_filename}</td>
                      <td className="table-cell font-mono text-xs text-[var(--text-muted)] truncate max-w-[150px]">{r.stored_sha256?.slice(0, 12)}…</td>
                      <td className="table-cell font-mono text-xs text-[var(--text-muted)] truncate max-w-[150px]">{r.computed_sha256?.slice(0, 12)}…</td>
                      <td className="table-cell">
                        <span className={`badge ${r.integrity_valid ? 'badge-valid' : 'badge-invalid'}`}>
                          {r.integrity_valid ? 'VALID' : 'INVALID'}
                        </span>
                      </td>
                      <td className="table-cell text-xs">{r.anomaly_detected ? 'YES' : 'No'}</td>
                      <td className="table-cell text-xs">{r.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card">
        <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Forensic Principle</h3>
        <p className="text-sm text-[var(--text-muted)] leading-relaxed">
          AntiTrace re-computes cryptographic hashes of the stored working copy and compares them to the
          hashes recorded at ingest. Any mismatch indicates tampering or corruption. Metadata anomalies
          (e.g., impossible timestamps) are flagged for investigator review — they are indicators, not proof.
        </p>
      </div>
    </div>
  )
}
