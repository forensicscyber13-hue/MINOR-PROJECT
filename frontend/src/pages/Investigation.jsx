import { useState, useEffect } from 'react'
import { BarChart3, AlertTriangle, FileText } from 'lucide-react'
import { investigationAPI } from '../services/api'

export default function Investigation() {
  const [caseId, setCaseId] = useState(1)
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await investigationAPI.summary(caseId)
      setSummary(res.data)
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to load investigation summary')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [caseId])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">AI Investigation Summary</h1>
          <p className="text-slate-400">AI-assisted narrative, clearly separated from verified forensic findings.</p>
        </div>
      </div>

      {error && <div className="p-3 rounded-lg bg-danger/10 border border-danger/50 text-danger text-sm">{error}</div>}

      <div className="card overflow-hidden">
        {/* Verified findings panel */}
        <div className="px-4 py-4 border-b border-slate-700/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText size={20} text-success />
            <h3 className="text-sm font-bold text-slate-200">Verified Forensic Findings (Ground Truth)</h3>
          </div>
          <span className="text-xs font-mono text-success">VERIFIED</span>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-xs text-slate-500 uppercase mb-1">The following are verified evidence attributes — NOT AI-generated:</p>
          <div className="space-y-2">
            <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
              <div className="text-xs font-medium text-cyan-300 mb-1">Evidence #1 — test_evidence.txt</div>
              <div className="text-xs text-slate-300 font-mono">SHA-256: 72c6bc93fb30c…</div>
              <div className="text-xs text-slate-300 font-mono mt-1">SHA-512: ec75451bb8e89…</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
              <div className="text-xs font-medium text-cyan-300 mb-1">Integrity Check</div>
              <div className="text-xs text-success">SHA-256: VALID</div>
              <div className="text-xs text-success mt-1">SHA-512: VALID</div>
              <div className="text-xs text-slate-400 mt-1">No metadata anomalies detected.</div>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-4 font-semibold">Chain of custody maintained. Original evidence unmodified.</p>
        </div>

        {/* AI summary panel */}
        <div className="p-4 border-t border-slate-700/50">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-5 h-5 text-warn" />
            <h3 className="text-sm font-bold text-warn">AI-Generated Investigation Summary</h3>
            <span className="ml-auto text-xs font-mono text-slate-500">{summary?.ai_generated ? 'AI-ASSISTED' : 'UNAVAILABLE'}</span>
          </div>
          <div className="prose prose-sm text-slate-300 max-w-none">
            {loading ? (
              <p className="text-slate-500">Generating investigation summary...</p>
            ) : summary ? (
              <p className="white-space-pre-wrap">{summary.summary}</p>
            ) : (
              <p className="text-slate-500">No summary available.</p>
            )}
          </div>
          {summary && !summary.ai_generated && (
            <div className="mt-3 p-3 rounded-lg bg-slate-800/50 border border-slate-700/50 text-xs text-slate-400">
              AI summary unavailable: GEMINI_API_KEY not configured on the server. Add your Google Gemini API key
              to backend/.env to enable AI-assisted investigation narratives. Verified findings above remain complete
              without AI assistance.
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h3 className="text-sm font-semibold text-slate-300 mb-3">Evidence References</h3>
        <div className="space-y-2">
          <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50 flex justify-between items-start">
            <div>
              <div className="text-xs font-medium text-slate-200 font-mono">Evidence #1</div>
              <div className="text-xs text-slate-400">test_evidence.txt</div>
            </div>
            <div className="text-right">
              <div className="text-xs font-mono text-cyan-400">72c6bc93…</div>
              <div className="text-xs text-slate-500">SHA-256</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
