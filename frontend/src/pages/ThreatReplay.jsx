import { useState, useEffect, lazy, Suspense } from 'react'
import { Activity, AlertTriangle, FolderOpen, RefreshCw } from 'lucide-react'
import { threatReplayAPI, casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'

// plotly.js is ~4.7 MB. The chart only renders when the timeline actually has
// events, so load it on demand instead of with the page chunk — cases with an
// empty timeline (the seeded default) never pay for it.
const Plot = lazy(() => import('react-plotly.js'))

export default function ThreatReplay() {
  const [cases, setCases] = useState([])
  const [caseId, setCaseId] = useState('')
  const [timeline, setTimeline] = useState({ total_events: 0, events: [] })
  const [mitre, setMitre] = useState({ techniques: {} })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [newEvent, setNewEvent] = useState({
    evidence_id: '', timestamp: '', event_type: '', source: '', description: '',
    mitre_technique: '', mitre_tactic: '', confidence: 1,
  })

  // Load real cases first — the timeline is meaningless without one, and a
  // hardcoded case id 404s on any workspace that has no cases yet.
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
        /* the load below surfaces a usable error */
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [])

  const load = async (id) => {
    if (!id) {
      setTimeline({ total_events: 0, events: [] })
      setMitre({ techniques: {} })
      setError('')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [tl, mt] = await Promise.all([
        threatReplayAPI.timeline(id),
        threatReplayAPI.mitre(id),
      ])
      setTimeline(tl.data)
      setMitre(mt.data)
    } catch (e) {
      setTimeline({ total_events: 0, events: [] })
      setMitre({ techniques: {} })
      const detail = e.response?.data?.detail
      setError(typeof detail === 'string' ? detail : 'Failed to load timeline')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load(caseId) }, [caseId])

  const addEvent = async (e) => {
    e.preventDefault()
    if (!caseId) return
    setError('')
    try {
      await threatReplayAPI.addEvent({
        ...newEvent,
        // empty string would fail Pydantic's Optional[int] (422) — send null
        evidence_id:
          newEvent.evidence_id === '' || newEvent.evidence_id == null
            ? null
            : Number(newEvent.evidence_id),
        case_id: Number(caseId),
        confidence: Number(newEvent.confidence) || 1,
      })
      setNewEvent({ ...newEvent, evidence_id: '', timestamp: '', event_type: '', source: '', description: '', mitre_technique: '', mitre_tactic: '', confidence: 1 })
      load(caseId)
    } catch (err) {
      setError(errorMessage(err, 'Failed to add event'))
    }
  }

  const techniques = Object.values(mitre.techniques || {})
  const totalEvents = timeline.total_events || 0
  const noCases = !loading && cases.length === 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            ThreatReplay — Timeline Reconstruction
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            Reconstruct incident timelines and map to MITRE ATT&amp;CK.
          </p>
        </div>

        <div className="lg:w-72 shrink-0">
          <label
            htmlFor="tr-case"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
          >
            Target Case
          </label>
          <div className="relative">
            <FolderOpen className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <select
              id="tr-case"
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

      {noCases && (
        <div className="card p-10 text-center">
          <FolderOpen className="w-9 h-9 mx-auto text-[var(--text-muted)] mb-3" />
          <h3 className="text-base font-semibold text-[var(--text-primary)]">No cases yet</h3>
          <p className="text-sm text-[var(--text-muted)] mt-1.5 max-w-md mx-auto">
            Create a case first, then come back to reconstruct its incident timeline
            and map events to MITRE ATT&amp;CK.
          </p>
        </div>
      )}

      {!noCases && (
        <>
          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Total Events</p>
              <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{totalEvents}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">MITRE Techniques</p>
              <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{techniques.length}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Case ID</p>
              <p className="text-2xl font-bold text-[var(--text-primary)] mt-1 font-mono">{caseId || '—'}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Tactics Covered</p>
              <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">
                {[...new Set(techniques.map((t) => t.tactic))].length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Add event panel */}
            <div className="lg:col-span-1">
              <div className="card h-full">
                <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
                  <Activity size={18} className="text-[var(--accent)]" /> Add Timeline Event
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
                  <button type="submit" className="btn-primary w-full" disabled={!caseId}>
                    Add Event
                  </button>
                </form>
              </div>
            </div>

            {/* Timeline chart */}
            <div className="lg:col-span-2">
              <div className="card overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border)]">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">Event Timeline</h3>
                </div>
                <div className="p-4">
                  {loading ? (
                    <div className="space-y-3 animate-pulse" aria-hidden="true">
                      <div className="h-4 w-40 rounded bg-[var(--surface-2)]" />
                      <div className="h-56 rounded-lg bg-[var(--surface-2)]" />
                    </div>
                  ) : totalEvents === 0 ? (
                    <div className="text-[var(--text-muted)] text-center py-12">
                      <Activity className="w-8 h-8 mx-auto mb-3 opacity-50" />
                      No timeline events yet. Add events from the panel on the left.
                    </div>
                  ) : (
                    <Suspense
                      fallback={
                        <div className="space-y-3 animate-pulse" aria-hidden="true">
                          <div className="h-4 w-40 rounded bg-[var(--surface-2)]" />
                          <div className="h-56 rounded-lg bg-[var(--surface-2)]" />
                        </div>
                      }
                    >
                      <Plot
                        data={[{ x: timeline.events.map((e) => e.timestamp), y: timeline.events.map((e, i) => i + 1), type: 'scatter', mode: 'lines+markers+text', text: timeline.events.map((e) => e.event_type), textposition: 'top center', line: { color: '#38bdf8' }, marker: { size: 8 } }]}
                        layout={{ title: 'Incident Timeline', paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)', font: { color: '#cbd5e1', family: 'Inter' }, xaxis: { title: 'Timestamp', gridcolor: '#334155' }, yaxis: { title: 'Event #', gridcolor: '#334155', tickmode: 'array', tickvals: timeline.events.map((e, i) => i + 1), ticktext: timeline.events.map((e) => e.event_type) }, height: 300, margin: { t: 40, b: 40, l: 80, r: 40 } }}
                        useResizeHandler={true}
                      />
                    </Suspense>
                  )}
                </div>
              </div>
            </div>

            {/* MITRE table */}
            <div className="lg:col-span-3">
              <div className="card overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border)]">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">MITRE ATT&amp;CK Mapping</h3>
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
                      {loading ? (
                        <tr><td colSpan={4} className="table-cell text-center text-[var(--text-muted)]">Loading mappings…</td></tr>
                      ) : techniques.length === 0 ? (
                        <tr><td colSpan={4} className="table-cell text-center text-[var(--text-muted)]">No MITRE mappings yet.</td></tr>
                      ) : (
                        techniques.map((t) => (
                          <tr key={t.technique}>
                            <td className="table-cell font-mono text-xs text-[var(--accent)]">{t.technique}</td>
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
        </>
      )}
    </div>
  )
}
