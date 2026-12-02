import { useState, useEffect } from 'react'
import { File, Plus, Search, RefreshCw } from 'lucide-react'
import { casesAPI } from '../services/api'

export default function Cases() {
  const [cases, setCases] = useState([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ case_number: '', title: '', description: '' })
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await casesAPI.list()
      setCases(res.data || [])
    } catch (e) {
      setError('Failed to load cases')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await casesAPI.create(form)
      setOpen(false)
      setForm({ case_number: '', title: '', description: '' })
      load()
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to create case')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Cases</h1>
          <p className="text-slate-400">Manage forensic investigation cases.</p>
        </div>
        <button onClick={() => setOpen(true)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> New Case
        </button>
      </div>

      {error && <div className="p-3 rounded-lg bg-danger/10 border border-danger/50 text-danger text-sm">{error}</div>}

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-700/50">
          <Search className="w-4 h-4 text-slate-500" />
          <input className="input w-64" placeholder="Search cases..." />
          <button className="ml-auto btn-outline text-xs">
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="table-header">Case Number</th>
                <th className="table-header">Title</th>
                <th className="table-header">Status</th>
                <th className="table-header">Owner</th>
                <th className="table-header">Created</th>
                <th className="table-header w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="table-cell text-center">Loading cases...</td></tr>
              ) : cases.length === 0 ? (
                <tr><td colSpan={6} className="table-cell text-center text-slate-500">No cases found. Create your first case.</td></tr>
              ) : (
                cases.map((c) => (
                  <tr key={c.id}>
                    <td className="table-cell font-mono text-xs text-cyan-300">{c.case_number}</td>
                    <td className="table-cell">{c.title}</td>
                    <td className="table-cell">
                      <span className={`badge ${c.status === 'open' ? 'badge-valid' : 'badge-info'}`}>{c.status}</span>
                    </td>
                    <td className="table-cell text-xs">{c.owner_id}</td>
                    <td className="table-cell font-mono text-xs text-slate-500">{new Date(c.created_at).toLocaleString()}</td>
                    <td className="table-cell">
                      <button className="btn-outline text-xs">Open</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create case modal */}
      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur flex items-center justify-center p-4">
          <div className="card w-full max-w-md bg-forensic-panel">
            <h3 className="text-lg font-bold text-slate-100 mb-4">Create Case</h3>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="label">Case Number</label>
                <input className="input" value={form.case_number} onChange={(e) => setForm({ ...form, case_number: e.target.value })} placeholder="CASE-2026-001" />
              </div>
              <div>
                <label className="label">Title</label>
                <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Forensic Investigation" />
              </div>
              <div>
                <label className="label">Description</label>
                <textarea className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setOpen(false)} className="btn-outline">Cancel</button>
                <button type="submit" className="btn-primary">Create Case</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
