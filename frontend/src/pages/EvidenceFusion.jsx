import { useState, useEffect, useRef } from 'react'
import { RefreshCw, Network } from 'lucide-react'
import cytoscape from 'cytoscape'
import { evidenceAPI, threatReplayAPI, casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { useTheme } from '../context/ThemeContext'

export default function EvidenceFusion() {
  const { theme } = useTheme()
  const [cases, setCases] = useState([])
  const [caseId, setCaseId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [correlations, setCorrelations] = useState([])
  const [entities, setEntities] = useState([])
  const [evidence, setEvidence] = useState([])
  const cyRef = useRef(null)
  const cyInstance = useRef(null)
  const [elements, setElements] = useState([])

  // Load available cases so the graph is built against a real selection.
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
        /* handled by the graph load below */
      }
    })()
    return () => { alive = false }
  }, [])

  const load = async (id) => {
    if (!id) {
      setElements([])
      setEvidence([])
      setCorrelations([])
      setEntities([])
      setLoading(false)
      return
    }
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

      // Entities come from observed event sources (IPs, filenames, hosts) — verified data only.
      // Skip any source that is just an evidence filename we already show as a node,
      // otherwise the same string appears twice on the graph.
      const evidenceNames = new Set(
        evList.map((e) => String(e.original_filename || '').trim().toLowerCase())
      )
      const entityMap = new Map()
      events.forEach((e) => {
        const src = (e.source || '').trim()
        if (!src) return
        if (evidenceNames.has(src.toLowerCase())) return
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
      setError(errorMessage(e, 'Failed to build correlation graph'))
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

    // Read the live theme so the graph adapts when the user switches themes.
    const css = getComputedStyle(document.documentElement)
    const accent = (css.getPropertyValue('--accent') || '#22d3ee').trim()
    const evidenceColor = (css.getPropertyValue('--bg-elevated') || '#334155').trim()
    const edgeColor = (css.getPropertyValue('--border') || '#334155').trim()
    const labelColor = (css.getPropertyValue('--text-secondary') || '#cbd5e1').trim()
    const panelColor = (css.getPropertyValue('--card-bg') || '#1e293b').trim()

    const cy = cytoscape({
      container: cyRef.current,
      elements,
      // Keep the whole graph visible and interactive.
      zoom: 1,
      minZoom: 0.2,
      maxZoom: 3,
      wheelSensitivity: 0.2,
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'text-valign': 'bottom',
            'text-halign': 'center',
            'text-margin-y': 6,
            'text-wrap': 'wrap',
            'text-max-width': 110,
            'text-background-color': panelColor,
            'text-background-opacity': 0.85,
            'text-background-padding': 3,
            'text-border-width': 1,
            'text-border-color': edgeColor,
            'text-border-opacity': 0.6,
            color: labelColor,
            'font-size': 10,
            'font-family': 'JetBrains Mono, monospace',
            'background-color': (ele) =>
              ele.data('type') === 'entity' ? accent : evidenceColor,
            'border-width': 2,
            'border-color': (ele) =>
              ele.data('type') === 'entity' ? accent : edgeColor,
            width: 46,
            height: 46,
            'overlay-padding': 6,
          },
        },
        {
          selector: 'node:selected',
          style: {
            'border-width': 3,
            'border-color': accent,
          },
        },
        {
          selector: 'edge',
          style: {
            label: 'data(label)',
            'font-size': 8,
            color: labelColor,
            'text-rotation': 'autorotate',
            'text-background-color': panelColor,
            'text-background-opacity': 0.8,
            'text-background-padding': 2,
            width: 2,
            'curve-style': 'bezier',
            'line-color': edgeColor,
            'target-arrow-color': edgeColor,
            'target-arrow-shape': 'triangle',
            'arrow-scale': 1.1,
          },
        },
      ],
      layout: { name: 'cose', padding: 28, fit: true, idealEdgeLength: 90 },
    })

    // cose iterates asynchronously — refit once it settles so nothing is clipped.
    cy.on('layoutstop', () => {
      try { cy.fit(undefined, 32) } catch { /* container may be hidden */ }
    })
    cy.ready(() => {
      try { cy.fit(undefined, 32) } catch { /* ignore */ }
    })

    cyInstance.current = cy
    return () => {
      if (cyInstance.current) {
        cyInstance.current.destroy()
        cyInstance.current = null
      }
    }
    // `theme` re-reads the CSS variables so the graph recolors on theme switch.
  }, [elements, theme])

  const fitGraph = () => {
    const cy = cyInstance.current
    if (!cy) return
    try {
      cy.animate({ zoom: 1, center: { eles: cy.elements() } }, { duration: 250 })
    } catch { /* ignore */ }
  }

  const recorrelate = async () => {
    setLoading(true)
    try {
      await evidenceAPI.correlate(caseId)
      await load(caseId)
    } catch (e) {
      setError(errorMessage(e, 'Correlation failed'))
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            EvidenceFusion — Correlation &amp; Relationship Graph
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            Entity identification, correlation, and relationship visualization.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
          <div className="sm:w-64">
            <label
              htmlFor="fusion-case"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
            >
              Target Case
            </label>
            <div className="relative">
              <select
                id="fusion-case"
                value={caseId}
                onChange={(e) => setCaseId(e.target.value)}
                disabled={cases.length === 0}
                className="w-full appearance-none bg-[var(--input-bg)] border border-[var(--border)] rounded-lg px-3 py-2.5 pr-9 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-60"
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
          <div className="flex gap-2">
            <button
              onClick={fitGraph}
              disabled={elements.length === 0}
              className="btn-outline text-xs flex-1 sm:flex-none mt-0 sm:mt-[26px] py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Fit view
            </button>
            <button
              onClick={recorrelate}
              disabled={loading || !caseId}
              className="btn-outline text-xs flex-1 sm:flex-none mt-0 sm:mt-[26px] py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw size={16} className={`inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
              Re-correlate
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Graph */}
        <div className="lg:col-span-2">
          <div className="card overflow-hidden !p-0 h-[520px] sm:h-[600px] flex flex-col">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Relationship Graph</h3>
              <div className="flex gap-2 text-[11px] shrink-0">
                <span className="px-2 py-1 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border)]">
                  ● Evidence
                </span>
                <span className="px-2 py-1 rounded bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--border)]">
                  ● Entity
                </span>
              </div>
            </div>
            <div className="p-4 flex-1 min-h-0 relative">
              {loading ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
                  <RefreshCw className="w-6 h-6 animate-spin text-[var(--accent)]" />
                  <span className="text-sm">Building correlation graph…</span>
                </div>
              ) : elements.length === 0 ? (
                <div className="w-full h-full flex flex-col items-center justify-center text-center px-6">
                  <span className="w-14 h-14 rounded-full bg-[var(--accent-soft)] flex items-center justify-center mb-4">
                    <Network className="w-7 h-7 text-[var(--accent)]" />
                  </span>
                  <p className="text-sm font-medium text-[var(--text-secondary)]">
                    No graph data for this case yet
                  </p>
                  <p className="mt-1.5 text-xs text-[var(--text-muted)] max-w-sm">
                    Ingest evidence and run <strong>Re-correlate</strong> to derive
                    relationships from verified evidence attributes.
                  </p>
                  <button onClick={recorrelate} className="mt-4 btn-primary text-sm">
                    Run Re-correlate
                  </button>
                </div>
              ) : (
                <div ref={cyRef} className="w-full h-full" />
              )}
            </div>
          </div>
        </div>

        {/* Correlation details */}
        <div className="lg:col-span-1">
          <div className="card h-[520px] sm:h-[600px] overflow-y-auto">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Correlation Summary</h3>
            <div className="space-y-4">
              {correlations.length === 0 && (
                <div className="text-xs text-[var(--text-muted)]">
                  No verified correlations recorded for this case yet.
                </div>
              )}
              {correlations.map((c) => {
                const a = evidence.find((e) => e.id === c.evidence_id)
                const b = evidence.find((e) => e.id === c.related_evidence_id)
                return (
                  <div key={c.id} className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
                    <div className="text-xs font-bold text-[var(--accent)] mb-1">{c.correlation_type}</div>
                    <div className="text-xs text-[var(--text-secondary)] break-all">
                      {a?.original_filename || `evidence #${c.evidence_id}`}
                      {b && ` ↔ ${b.original_filename || `evidence #${c.related_evidence_id}`}`}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] mt-1">
                      Strength: {c.strength}
                      {c.details ? ` — ${c.details}` : ''}
                    </div>
                  </div>
                )
              })}
              {entities.length > 0 && (
                <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
                  <div className="text-xs font-bold text-[var(--accent)] mb-2">Observed Entities</div>
                  <div className="space-y-1">
                    {entities.map((en) => (
                      <div key={en.id} className="text-xs text-[var(--text-secondary)] font-mono break-all">
                        • {en.label}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {correlations.length === 0 && entities.length === 0 && !loading && (
                <div className="text-xs text-[var(--text-muted)] py-6 text-center">
                  Nothing to summarize yet.
                </div>
              )}
            </div>
            <div className="mt-6 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
              <h4 className="text-xs font-semibold text-[var(--text-muted)] uppercase mb-2">Methodology</h4>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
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
