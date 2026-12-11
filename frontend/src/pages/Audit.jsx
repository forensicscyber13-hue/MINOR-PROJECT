import { useState, useEffect } from 'react'
import { Settings, RefreshCw } from 'lucide-react'
import { auditAPI } from '../services/api'
import { errorMessage } from '../utils/errors'

export default function Audit() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await auditAPI.list()
      setLogs(res.data || [])
    } catch (e) {
      setError(errorMessage(e, 'Failed to load audit log'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Audit Log — Chain of Custody</h1>
          <p className="text-slate-400">Immutable record of all actions on cases and evidence.</p>
        </div>
        <button onClick={load} disabled={loading} className="btn-outline text-xs"><RefreshCw size={18} /> Refresh</button>
      </div>

      {error && <div className="p-3 rounded-lg bg-danger/10 border border-danger/50 text-danger text-sm">{error}</div>}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="table-header">Time</th>
                <th className="table-header">User</th>
                <th className="table-header">Action</th>
                <th className="table-header">Resource</th>
                <th className="table-header">Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="table-cell text-center">Loading audit log...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={5} className="table-cell text-center text-slate-500">No audit entries yet.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="table-cell font-mono text-xs text-slate-400">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="table-cell text-xs">{l.user_id ?? 'system'}</td>
                    <td className="table-cell text-xs font-medium text-accent">{l.action}</td>
                    <td className="table-cell text-xs">{l.resource_type ?? '—'}</td>
                    <td className="table-cell text-xs text-slate-300">{l.details ?? '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3 className="text-sm font-semibold text-slate-300 mb-3">Purpose</h3>
        <p className="text-sm text-slate-400">
          Every upload, verification, correlation, and case action is recorded with a timestamp and user
          identity. This supports chain-of-custody requirements and is admissible as part of the investigation
          record. Logs are append-only in production deployments.
        </p>
      </div>
    </div>
  )
}
