import { useState, useEffect, useRef } from 'react'
import { RefreshCw } from 'lucide-react'
import cytoscape from 'cytoscape'
import { evidenceAPI, threatReplayAPI } from '../services/api'

export default function EvidenceFusion() {
  const [caseId, setCaseId] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [correlations, setCorrelations] = useState([])
  const [entities, setEntities] = useState([])
  const [evidence, setEvidence] = useState([])
  const cyRef = useRef(null)
  const cyInstance = useRef(null)
  const [elements, setElements] = useState([])

  const load = async (id) => {
    setLoading(true)
    setError('')
    try {
      const [evRes, corrRes, tlRes] = await Promise.all([
        evidenceAPI.list(id),
        evidenceAPI.correlations(id).catch(() => ({ data: [] })),
        threatReplayAPI.timeline(id).catch(() => ({ data: { events: [] } })),
      ])
      const evList = evRes.data || []
      const corrList = corrRes.data || []
      const events = tlRes.data?.events || []

      // Entities come from observed event sources (IPs, filenames, hosts) — verified data only
      const entityMap = new Map()
      events.forEach((e) => {
        const src = (e.source || '').trim()
        if (!src) return
        const key = `src:${src}`
        if (!entityMap.has(key)) {
          entityMap.set(key, { id: key, label: src, type: 'entity' })
        }
      })

      setEvidence(evList)
      setCorrelations(corrList)
      setEntities([...entityMap.values()])

      const nodes = [
        ...evList.map((e) => ({
          data: { id: `ev:${e.id}`, label: e.original_filename, type: 'evidence' },
        })),
        ...[...entityMap.values()].map((en) => ({
          data: { id: en.id, label: en.label, type: 'entity' },
        })),
      ]

      const edges = []
      corrList.forEach((c) => {
        if (c.related_evidence_id) {
          edges.push({
            data: {
              id: `corr:${c.id}`,
              source: `ev:${c.evidence_id}`,
              target: `ev:${c.related_evidence_id}`,
              label: c.correlation_type,
            },
          })
        }
      })
      // Link each event source entity to the evidence it was observed with
      events.forEach((e, idx) => {
        if (!e.source || !e.evidence_id) return
        const key = `src:${e.source.trim()}`
        if (!entityMap.has(key)) return
        edges.push({
          data: {
            id: `obs:${idx}`,
            source: `ev:${e.evidence_id}`,
            target: key,
            label: e.event_type || 'observed_in',
          },
        })
      })

      setElements([...nodes, ...edges])
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to build correlation graph')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(caseId)
  }, [caseId])

  useEffect(() => {
    if (!cyRef.current) return
    if (cyInstance.current) cyInstance.current.destroy()
    if (elements.length === 0) return
    cyInstance.current = cytoscape({
      container: cyRef.current,
      elements,
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'text-valign': 'center',
            color: '#cbd5e1',
            'font-size': 10,
            'background-color': (ele) =>
              ele.data('type') === 'entity' ? '#0ea5e9' : '#475569',
            width: 45,
            height: 45,
          },
        },
        {
          selector: 'edge',
          style: {
            label: 'data(label)',
            'font-size': 8,
            color: '#94a3b8',
            width: 2,
            'line-color': '#334155',
            'target-arrow-color': '#334155',
            'target-arrow-shape': 'triangle',
          },
        },
      ],
      layout: { name: 'cose', padding: 20 },
    })
    return () => {
      if (cyInstance.current) cyInstance.current.destroy()
    }
  }, [elements])

  const recorrelate = async () => {
    setLoading(true)
    try {
      await evidenceAPI.correlate(caseId)
      await load(caseId)
    } catch (e) {
      setError(e.response?.data?.detail || 'Correlation failed')
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">EvidenceFusion — Correlation &amp; Relationship Graph</h1>
          <p className="text-slate-400">Entity identification, correlation, and relationship visualization.</p>
        </div>
        <button onClick={recorrelate} disabled={loading} className="btn-outline text-xs">
          <RefreshCw size={18} /> Re-correlate
        </button>
      </div>

      {error && <div className="p-3 rounded-lg bg-danger/10 border border-danger/50 text-danger text-sm">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Graph */}
        <div className="lg:col-span-2">
          <div className="card overflow-hidden h-[600px]">
            <div className="px-4 py-3 border-b border-slate-700/50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-300">Relationship Graph</h3>
              <div className="flex gap-2 text-xs">
                <span className="px-2 py-1 rounded bg-slate-700 text-xs">● Evidence</span>
                <span className="px-2 py-1 rounded bg-cyan-900/50 text-cyan-300">● Entity</span>
              </div>
            </div>
            <div className="p-4 h-full flex items-center justify-center relative">
              {loading ? (
                <div className="text-slate-500">Building correlation graph...</div>
              ) : elements.length === 0 ? (
                <div className="text-slate-500 text-sm text-center">
                  No correlations yet. Ingest evidence and run <strong>Re-correlate</strong> to build the graph.
                </div>
              ) : (
                <div ref={cyRef} className="w-full h-full" />
              )}
            </div>
          </div>
        </div>

        {/* Correlation details */}
        <div className="lg:col-span-1">
          <div className="card h-[600px] overflow-y-auto">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">Correlation Summary</h3>
            <div className="space-y-4">
              {correlations.length === 0 && (
                <div className="text-xs text-slate-500">
                  No verified correlations recorded for this case yet.
                </div>
              )}
              {correlations.map((c) => {
                const a = evidence.find((e) => e.id === c.evidence_id)
                const b = evidence.find((e) => e.id === c.related_evidence_id)
                return (
                  <div key={c.id} className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
                    <div className="text-xs font-bold text-cyan-400 mb-1">{c.correlation_type}</div>
                    <div className="text-xs text-slate-300 break-all">
                      {a?.original_filename || `evidence #${c.evidence_id}`}
                      {b && ` ↔ ${b.original_filename || `evidence #${c.related_evidence_id}`}`}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Strength: {c.strength}
                      {c.details ? ` — ${c.details}` : ''}
                    </div>
                  </div>
                )
              })}
              {entities.length > 0 && (
                <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
                  <div className="text-xs font-bold text-cyan-400 mb-2">Observed Entities</div>
                  <div className="space-y-1">
                    {entities.map((en) => (
                      <div key={en.id} className="text-xs text-slate-300 font-mono break-all">
                        • {en.label}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="mt-6 p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
              <h4 className="text-xs font-semibold text-slate-400 uppercase mb-2">Methodology</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Correlations are derived from verified evidence attributes (hashes, metadata, observed
                relationships). No fabricated links are presented. Graph is a visual aid for the investigator.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
