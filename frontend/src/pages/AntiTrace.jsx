import { useState, useEffect } from 'react'
import { ShieldAlert, RefreshCw } from 'lucide-react'
import { antiTraceAPI } from '../services/api'

export default function AntiTrace() {
  const [caseId, setCaseId] = useState(1)
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const verify = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await antiTraceAPI.verifyCase(caseId)
      setResults(res.data.results || [])
    } catch (e) {
      setError(errMessage(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { verify() }, [caseId])

  const errMessage = (e) => e.response?.data?.detail || 'Verification failed'

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">AntiTrace — Integrity Verification</h1>
          <p className="text-slate-400">SHA-256/SHA-512 integrity checks and metadata anomaly detection.</p>
        </div>
        <button onClick={verify} disabled={loading} className="btn-outline">
          <RefreshCw size={18} /> Re-verify All
        </button>
      </div>

      {error && <div className="p-3 rounded-lg bg-danger/10 border border-danger/50 text-danger text-sm">{error}</div>}

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/50">
          <h3 className="text-sm font-semibold text-slate-300">Evidence Integrity Results</h3>
          <span className="text-xs text-slate-500">Case {caseId}</span>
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
                <tr><td colSpan={6} className="table-cell text-center">Verifying integrity...</td></tr>
              ) : results.length === 0 ? (
                <tr><td colSpan={6} className="table-cell text-center text-slate-500">No evidence to verify.</td></tr>
              ) : (
                results.map((r) => (
                  <tr key={r.evidence_id}>
                    <td className="table-cell font-mono text-xs text-slate-200">{r.original_filename}</td>
                    <td className="table-cell font-mono text-xs text-slate-400 truncate max-w-[150px]">{r.stored_sha256?.slice(0, 12)}…</td>
                    <td className="table-cell font-mono text-xs text-slate-400 truncate max-w-[150px]">{r.computed_sha256?.slice(0, 12)}…</td>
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

      <div className="card">
        <h3 className="text-sm font-semibold text-slate-300 mb-3">Forensic Principle</h3>
        <p className="text-sm text-slate-400">
          AntiTrace re-computes cryptographic hashes of the stored working copy and compares them to the
          hashes recorded at ingest. Any mismatch indicates tampering or corruption. Metadata anomalies
          (e.g., impossible timestamps) are flagged for investigator review — they are indicators, not proof.
        </p>
      </div>
    </div>
  )
}
