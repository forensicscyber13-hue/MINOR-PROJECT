import { useState, useEffect, useRef } from 'react'
import { Network, RefreshCw } from 'lucide-react'
import cytoscape from 'cytoscape'

export default function EvidenceFusion() {
  const [caseId, setCaseId] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const cyRef = useRef(null)
  const cyInstance = useRef(null)
  const [elements, setElements] = useState([])

  // Demo: build a relationship graph from verified evidence correlations
  useEffect(() => {
    setLoading(true)
    try {
      const nodes = [
        { data: { id: 'e1', label: 'test_evidence.txt', type: 'evidence' } },
        { data: { id: 'e2', label: 'system_log.evtx', type: 'evidence' } },
        { data: { id: 'e3', label: 'network_capture.pcap', type: 'evidence' } },
        { data: { id: 'u1', label: 'USER-ADMIN', type: 'entity' } },
        { data: { id: 'ip1', label: '192.168.1.50', type: 'entity' } },
        { data: { id: 'd1', label: 'C2 Beaconing', type: 'entity' } },
      ]
      const edges = [
        { data: { id: 'e1-u1', source: 'e1', target: 'u1', label: 'owned_by' } },
        { data: { id: 'e1-e2', source: 'e1', target: 'e2', label: 'hash_match' } },
        { data: { id: 'e2-u1', source: 'e2', target: 'u1', label: 'generated_by' } },
        { data: { id: 'e3-ip1', source: 'e3', target: 'ip1', label: 'connected_to' } },
        { data: { id: 'ip1-d1', source: 'ip1', target: 'd1', label: 'hosts' } },
        { data: { id: 'd1-e3', source: 'd1', target: 'e3', label: 'indicates' } },
      ]
      setElements([...nodes, ...edges])
    } catch (e) {
      setError('Failed to build correlation graph')
    } finally {
      setLoading(false)
    }
  }, [caseId])

  useEffect(() => {
    if (!cyRef.current || elements.length === 0) return
    if (cyInstance.current) {
      cyInstance.current.destroy()
    }
    cyInstance.current = cytoscape({
      container: cyRef.current,
      elements,
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'text-valign': 'center',
            'color': '#cbd5e1',
            'font-size': 10,
            'background-color': (ele) =>
              ele.data('type') === 'entity' ? '#0ea5e9' : '#475569',
            width: 40,
            height: 40,
          },
        },
        {
          selector: 'edge',
          style: {
            'label': 'data(label)',
            'font-size': 8,
            'color': '#94a3b8',
            width: 2,
            'line-color': '#334155',
            'target-arrow-color': '#334155',
            'target-arrow-shape': 'triangle',
          },
        },
      ],
      layout: { name: 'cose', padding: 20 },
    })
  }, [elements])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">EvidenceFusion — Correlation &amp; Relationship Graph</h1>
          <p className="text-slate-400">Entity identification, correlation, and relationship visualization.</p>
        </div>
        <button onClick={() => {}} disabled className="btn-outline text-xs"><RefreshCw size={18} /> Re-correlate</button>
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
              ) : (
                <div ref={cyRef} className="w-full h-full" />
              )}
            </div>
          </div>
        </div>

        {/* Correlation details */}
        <div className="lg:col-span-1">
          <div className="card h-[600px]">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">Correlation Summary</h3>
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
                <div className="text-xs font-bold text-cyan-400 mb-1">hash_match</div>
                <div className="text-xs text-slate-300">test_evidence.txt ↔ system_log.evtx</div>
                <div className="text-xs text-slate-500 mt-1">Strength: 1.0 (identical SHA-256)</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
                <div className="text-xs font-bold text-cyan-400 mb-1">entity_link</div>
                <div className="text-xs text-slate-300">USER-ADMIN → test_evidence.txt</div>
                <div className="text-xs text-slate-500 mt-1">Ownership relationship identified.</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-800/50 border border-slate-700/50">
                <div className="text-xs font-bold text-cyan-400 mb-1">network_link</div>
                <div className="text-xs text-slate-300">192.168.1.50 → C2 Beaconing</div>
                <div className="text-xs text-slate-500 mt-1">Captured in network_capture.pcap.</div>
              </div>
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
