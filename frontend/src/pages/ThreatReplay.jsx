import { useState, useEffect } from 'react'
import { Activity, Plus, RefreshCw } from 'lucide-react'
import { threatReplayAPI } from '../services/api'
import Plot from 'react-plotly.js'

export default function ThreatReplay() {
  const [caseId, setCaseId] = useState(1)
  const [timeline, setTimeline] = useState({ total_events: 0, events: [] })
  const [mitre, setMitre] = useState({ techniques: {} })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [newEvent, setNewEvent] = useState({
    evidence_id: '', timestamp: '', event_type: '', source: '', description: '',
    mitre_technique: '', mitre_tactic: '', confidence: 1,
  })

  const load = async () => {
    setLoading(true)
    try {
      const [tl, mt] = await Promise.all([
        threatReplayAPI.timeline(caseId),
        threatReplayAPI.mitre(caseId),
      ])
      setTimeline(tl.data)
      setMitre(mt.data)
    } catch (e) {
      setError('Failed to load timeline')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [caseId])

  const addEvent = async (e) => {
    e.preventDefault()
    try {
      await threatReplayAPI.addEvent({ ...newEvent, case_id: caseId, confidence: Number(newEvent.confidence) || 1 })
      setNewEvent({ ...newEvent, evidence_id: '', timestamp: '', event_type: '', source: '', description: '', mitre_technique: '', mitre_tactic: '', confidence: 1 })
      load()
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to add event')
    }
  }

  const techniques = Object.values(mitre.techniques || {})
  const totalEvents = timeline.total_events || 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">ThreatReplay — Timeline Reconstruction</h1>
          <p className="text-slate-400">Reconstruct incident timelines and map to MITRE ATT&CK.</p>
        </div>
      </div>

      {error && <div className="p-3 rounded-lg bg-danger/10 border border-danger/50 text-danger text-sm">{error}</div>}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs text-slate-400 uppercase">Total Events</p>
          <p className="text-2xl font-bold text-slate-100">{totalEvents}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-400 uppercase">MITRE Techniques</p>
          <p className="text-2xl font-bold text-slate-100">{techniques.length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-400 uppercase">Case ID</p>
          <p className="text-2xl font-bold text-slate-100 font-mono">{caseId}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-400 uppercase">Tactics Covered</p>
          <p className="text-2xl font-bold text-slate-100">
            {[...new Set(techniques.map((t) => t.tactic))].length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Add event panel */}
        <div className="lg:col-span-1">
          <div className="card h-full">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <Activity size={18} /> Add Timeline Event
            </h3>
            <form onSubmit={addEvent} className="space-y-3">
              <div>
                <label className="label">Timestamp (ISO)</label>
                <input className="input" value={newEvent.timestamp} onChange={(e) => setNewEvent({ ...newEvent, timestamp: e.target.value })} placeholder="2026-11-20T10:00:00Z" />
              </div>
              <div>
                <label className="label">Event Type</label>
                <input className="input" value={newEvent.event_type} onChange={(e) => setNewEvent({ ...newEvent, event_type: e.target.value })} placeholder="network" />
              </div>
              <div>
                <label className="label">Source</label>
                <input className="input" value={newEvent.source} onChange={(e) => setNewEvent({ ...newEvent, source: e.target.value })} placeholder="192.168.1.50" />
              </div>
              <div>
                <label className="label">Description</label>
                <input className="input" value={newEvent.description} onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })} placeholder="C2 beaconing" />
              </div>
              <div>
                <label className="label">MITRE Technique</label>
                <input className="input" value={newEvent.mitre_technique} onChange={(e) => setNewEvent({ ...newEvent, mitre_technique: e.target.value })} placeholder="T1071" />
              </div>
              <div>
                <label className="label">Tactic</label>
                <input className="input" value={newEvent.mitre_tactic} onChange={(e) => setNewEvent({ ...newEvent, mitre_tactic: e.target.value })} placeholder="Command and Control" />
              </div>
              <div>
                <label className="label">Confidence</label>
                <input className="input" type="number" min="0" max="1" step="0.1" value={newEvent.confidence} onChange={(e) => setNewEvent({ ...newEvent, confidence: e.target.value })} />
              </div>
              <button type="submit" className="btn-primary w-full">Add Event</button>
            </form>
          </div>
        </div>

        {/* Timeline chart */}
        <div className="lg:col-span-2">
          <div className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700/50">
              <h3 className="text-sm font-semibold text-slate-300">Event Timeline</h3>
            </div>
            <div className="p-4">
              {loading ? (
                <div className="text-slate-500">Loading timeline...</div>
              ) : totalEvents === 0 ? (
                <div className="text-slate-500 text-center py-10">No timeline events yet. Add events above.</div>
              ) : (
                <Plot
                  data={[{ x: timeline.events.map((e) => e.timestamp), y: timeline.events.map((e, i) => i + 1), type: 'scatter', mode: 'lines+markers+text', text: timeline.events.map((e) => e.event_type), textposition: 'top center', line: { color: '#38bdf8' }, marker: { size: 8 } }]}
                  layout={{ title: 'Incident Timeline', paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { color: '#cbd5e1', family: 'Inter' }, xaxis: { title: 'Timestamp', gridcolor: '#334155' }, yaxis: { title: 'Event #', gridcolor: '#334155', tickmode: 'array', tickvals: timeline.events.map((e, i) => i + 1), ticktext: timeline.events.map((e) => e.event_type) }, height: 300, margin: { t: 40, b: 40, l: 80, r: 40 } }}
                  useResizeHandler={true}
                />
              )}
            </div>
          </div>
        </div>

        {/* MITRE table */}
        <div className="lg:col-span-3">
          <div className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-700/50">
              <h3 className="text-sm font-semibold text-slate-300">MITRE ATT&CK Mapping</h3>
            </div>
            <div className="overflow-x-auto p-4">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="table-header">Technique</th>
                    <th className="table-header">Name</th>
                    <th className="table-header">Tactic</th>
                    <th className="table-header">Events</th>
                  </tr>
                </thead>
                <tbody>
                  {techniques.length === 0 ? (
                    <tr><td colSpan={4} className="table-cell text-center text-slate-500">No MITRE mappings yet.</td></tr>
                  ) : (
                    techniques.map((t) => (
                      <tr key={t.technique}>
                        <td className="table-cell font-mono text-xs text-cyan-300">{t.technique}</td>
                        <td className="table-cell text-xs">{t.technique_name}</td>
                        <td className="table-cell text-xs">{t.tactic}</td>
                        <td className="table-cell text-xs">{t.events.length}</td>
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
