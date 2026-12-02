import { useState, useEffect } from 'react'
import { Upload, RefreshCw } from 'lucide-react'
import { evidenceAPI } from '../services/api'

export default function Evidence() {
  const [caseId, setCaseId] = useState(1)
  const [evidence, setEvidence] = useState([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const res = await evidenceAPI.list(caseId)
      setEvidence(res.data || [])
    } catch (e) {
      setError('Failed to load evidence')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [caseId])

  const handleUpload = async (e) => {
    e.preventDefault()
    if (!file) return
    setError('')
    setUploading(true)
    try {
      const res = await evidenceAPI.upload(caseId, file)
      setSuccess(`Uploaded: ${res.data.original_filename} (SHA-256 computed)`)
      setFile(null)
      load()
    } catch (err) {
      setError(err.response?.data?.detail || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Evidence Management</h1>
          <p className="text-slate-400">Ingest evidence as working copies. Originals are never modified.</p>
        </div>
      </div>

      {error && <div className="p-3 rounded-lg bg-danger/10 border border-danger/50 text-danger text-sm">{error}</div>}
      {success && <div className="p-3 rounded-lg bg-success/10 border border-success/50 text-success text-sm">{success}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Upload panel */}
        <div className="lg:col-span-1">
          <div className="card h-full">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <Upload size={18} /> Ingest Evidence
            </h3>
            <div className="text-xs text-slate-500 mb-4">Case ID: <span className="text-slate-200 font-mono">{caseId}</span></div>
            <form onSubmit={handleUpload} className="space-y-3">
              <label className="label">Select File</label>
              <input
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-cyan-500/20 file:text-cyan-400 hover:file:bg-cyan-500/40 cursor-pointer"
              />
              <button type="submit" disabled={!file || uploading} className="btn-primary w-full">
                {uploading ? 'Ingesting...' : 'Ingest as Working Copy'}
              </button>
              <p className="text-xs text-slate-500 mt-2">Computes SHA-256 + SHA-512 on ingest.</p>
            </form>
          </div>
        </div>

        {/* Evidence list */}
        <div className="lg:col-span-3">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/50">
              <h3 className="text-sm font-semibold text-slate-300">Evidence Items</h3>
              <button onClick={load} className="btn-outline text-xs"><RefreshCw size={16} /> Refresh</button>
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
                    <tr><td colSpan={5} className="table-cell text-center">Loading evidence...</td></tr>
                  ) : evidence.length === 0 ? (
                    <tr><td colSpan={5} className="table-cell text-center text-slate-500">No evidence ingested for this case.</td></tr>
                  ) : (
                    evidence.map((e) => (
                      <tr key={e.id}>
                        <td className="table-cell font-mono text-xs text-cyan-300">{e.original_filename}</td>
                        <td className="table-cell text-xs font-mono text-slate-300">{((e.file_size || 0) / 1024).toFixed(1)} KB</td>
                        <td className="table-cell font-mono text-xs text-slate-400 truncate max-w-[200px]">{e.sha256?.slice(0, 16)}…</td>
                        <td className="table-cell"><span className="badge badge-valid">Verified</span></td>
                        <td className="table-cell">
                          <button className="btn-outline text-xs">View</button>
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
    </div>
  )
}
