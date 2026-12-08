import { useState, useEffect, useRef, useCallback } from 'react'
import {
  X,
  FileText,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  Hash,
  Network,
  ScrollText,
  LayoutList,
  Tag,
} from 'lucide-react'
import cytoscape from 'cytoscape'
import { evidenceAPI } from '../services/api'

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutList },
  { id: 'document', label: 'Full Document', icon: ScrollText },
  { id: 'graph', label: 'Relationship Graph', icon: Network },
  { id: 'raw', label: 'Raw Extracted Text', icon: FileText },
]

const TYPE_LABEL = {
  case: 'Case',
  evidence: 'Evidence',
  finding: 'Finding',
  technique: 'Technique',
}

function Stat({ label, value, accent }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2.5 min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] truncate">
        {label}
      </p>
      <p
        className={`text-sm font-semibold mt-0.5 truncate ${
          accent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
        }`}
        title={String(value)}
      >
        {value}
      </p>
    </div>
  )
}

function GraphView({ graph }) {
  const containerRef = useRef(null)
  const cyRef = useRef(null)
  const [selected, setSelected] = useState(null)

  const elements = useRef([])
  if (!elements.current.length && graph?.nodes) {
    elements.current = [
      ...graph.nodes.map((n) => ({
        data: { id: n.id, label: n.label, type: n.type, meta: n.meta || '' },
      })),
      ...graph.edges.map((e, i) => ({
        data: { id: `e${i}`, source: e.source, target: e.target, label: e.label },
      })),
    ]
  }

  useEffect(() => {
    if (!containerRef.current || !graph?.nodes?.length) return

    const css = getComputedStyle(document.documentElement)
    const accent = (css.getPropertyValue('--accent') || '#22d3ee').trim()
    const panel = (css.getPropertyValue('--card-bg') || '#1e293b').trim()
    const border = (css.getPropertyValue('--border') || '#334155').trim()
    const label = (css.getPropertyValue('--text-secondary') || '#cbd5e1').trim()
    const surface = (css.getPropertyValue('--bg-elevated') || '#334155').trim()
    const danger = (css.getPropertyValue('--danger') || '#f87171').trim()
    const success = (css.getPropertyValue('--success') || '#4ade80').trim()
    const violet = (css.getPropertyValue('--purple') || '#a78bfa').trim()

    const colorFor = (t) =>
      t === 'case'
        ? accent
        : t === 'evidence'
          ? success
          : t === 'finding'
            ? violet
            : surface

    const cy = cytoscape({
      container: containerRef.current,
      elements: elements.current,
      zoom: 1,
      minZoom: 0.15,
      maxZoom: 3,
      wheelSensitivity: 0.2,
      layout: { name: 'cose', animate: false, idealEdgeLength: 90, nodeRepulsion: 420000 },
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'text-valign': 'bottom',
            'text-halign': 'center',
            'text-margin-y': 5,
            'text-wrap': 'wrap',
            'text-max-width': 104,
            'text-background-color': panel,
            'text-background-opacity': 0.9,
            'text-background-padding': 3,
            'text-border-width': 1,
            'text-border-color': border,
            'text-border-opacity': 0.6,
            color: label,
            'font-size': 9.5,
            'font-family': 'JetBrains Mono, monospace',
            'background-color': (ele) => colorFor(ele.data('type')),
            'border-width': 2,
            'border-color': border,
            width: 38,
            height: 38,
            'overlay-padding': 5,
          },
        },
        {
          selector: 'node[type = "case"]',
          style: { width: 54, height: 54, 'border-width': 3, 'border-color': accent },
        },
        {
          selector: 'node:selected',
          style: { 'border-width': 3, 'border-color': accent },
        },
        {
          selector: 'edge',
          style: {
            label: 'data(label)',
            'font-size': 8,
            color: label,
            'text-rotation': 'autorotate',
            'text-background-color': panel,
            'text-background-opacity': 0.85,
            'text-background-padding': 2,
            width: 1.6,
            'curve-style': 'bezier',
            'line-color': border,
            'target-arrow-color': border,
            'target-arrow-shape': 'triangle',
            'arrow-scale': 1,
          },
        },
        {
          selector: 'edge[kind = "support"]',
          style: { 'line-color': success, 'target-arrow-color': success },
        },
        {
          selector: 'edge[kind = "produced"]',
          style: { 'line-color': danger, 'target-arrow-color': danger, 'line-style': 'dashed' },
        },
      ],
    })

    cy.on('tap', 'node', (evt) => {
      const d = evt.target.data()
      setSelected({ id: d.id, label: d.label, type: d.type, meta: d.meta })
    })
    cy.on('tap', (evt) => {
      if (evt.target === cy) setSelected(null)
    })

    cyRef.current = cy
    const ro = new ResizeObserver(() => cy.resize())
    ro.observe(containerRef.current)

    return () => {
      ro.disconnect()
      cy.destroy()
      cyRef.current = null
    }
  }, [graph])

  const fit = () => cyRef.current?.fit(undefined, 24)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex flex-wrap gap-1.5">
          {['case', 'evidence', 'finding', 'technique'].map((t) => {
            // Count from the node list itself so the legend can never drift
            // from what is actually drawn on the canvas.
            const n = (graph.nodes || []).filter((x) => x.type === t).length
            return (
              <span
                key={t}
                className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-2 py-1 rounded border border-[var(--border)] text-[var(--text-muted)]"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    background:
                      t === 'case'
                        ? 'var(--accent)'
                        : t === 'evidence'
                          ? 'var(--success)'
                          : t === 'finding'
                            ? 'var(--purple, #a78bfa)'
                            : 'var(--bg-elevated)',
                  }}
                />
                {TYPE_LABEL[t]} · {n}
              </span>
            )
          })}
        </div>
        <button type="button" onClick={fit} className="btn-outline text-xs py-1.5">
          Fit view
        </button>
      </div>

      <div
        ref={containerRef}
        className="w-full h-[420px] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)]"
        role="img"
        aria-label={`Relationship graph with ${graph.counts?.nodes ?? 0} nodes and ${
          graph.counts?.edges ?? 0
        } edges`}
      />

      {selected && (
        <div className="rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-[var(--accent)] font-semibold">
            {TYPE_LABEL[selected.type] || selected.type} · {selected.id}
          </p>
          <p className="text-sm text-[var(--text-primary)] mt-1 break-words">
            {selected.label}
          </p>
          {selected.meta && (
            <p className="text-xs text-[var(--text-muted)] mt-1 break-words leading-relaxed">
              {selected.meta}
            </p>
          )}
        </div>
      )}

      <p className="text-[11px] text-[var(--text-muted)]">
        {graph.counts?.nodes ?? 0} nodes · {graph.counts?.edges ?? 0} edges — derived
        entirely from this document. Click a node for detail.
      </p>
    </div>
  )
}

export default function DocumentViewer({ evidenceId, filename, onClose }) {
  const [state, setState] = useState({ loading: true, error: '', data: null })
  const [tab, setTab] = useState('overview')
  const panelRef = useRef(null)
  const closeRef = useRef(null)

  const load = useCallback(async () => {
    setState({ loading: true, error: '', data: null })
    try {
      const res = await evidenceAPI.content(evidenceId)
      setState({ loading: false, error: '', data: res.data })
    } catch (err) {
      const detail = err.response?.data?.detail
      setState({
        loading: false,
        error:
          typeof detail === 'string'
            ? detail
            : 'Could not read this exhibit. Check your connection and try again.',
        data: null,
      })
    }
  }, [evidenceId])

  useEffect(() => { load() }, [load])

  // Escape closes; focus moves into the dialog on open.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const { loading, error, data } = state
  const cs = data?.case_study
  const graph = data?.graph
  const sections = cs?.sections || []

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/70 backdrop-blur-sm px-3 sm:px-6 py-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Exhibit contents: ${filename}`}
        className="w-full max-w-5xl rounded-2xl border border-[var(--border)] bg-[var(--card-bg)] shadow-2xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--border)] bg-[var(--card-bg)] rounded-t-2xl">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
              Exhibit contents
            </div>
            <h2 className="text-base font-semibold text-[var(--text-primary)] mt-1 break-all">
              {cs?.title || filename}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-[var(--text-muted)]">
              <span className="font-mono break-all">{filename}</span>
              {data?.sha256 && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Hash className="w-3 h-3" />
                  {data.sha256.slice(0, 16)}…
                </span>
              )}
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close document viewer"
            className="shrink-0 p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center gap-3 py-20">
            <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
            <p className="text-sm text-[var(--text-muted)]">
              Extracting and parsing exhibit contents…
            </p>
          </div>
        )}

        {!loading && error && (
          <div className="p-6">
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]"
            >
              <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <div className="flex gap-2 mt-4">
              <button type="button" onClick={load} className="btn-outline text-sm">
                Try again
              </button>
              <button type="button" onClick={onClose} className="btn-outline text-sm">
                Close
              </button>
            </div>
          </div>
        )}

        {!loading && !error && data && (
          <>
            {/* Status strip */}
            <div className="px-5 pt-4">
              {data.extracted && !data.is_case_study && (
                <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 text-xs text-[var(--text-muted)]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--text-muted)]" />
                  <span>
                    Text was extracted successfully, but this file does not follow the
                    forensic case-study structure, so the section view and relationship
                    graph are unavailable. The raw text below is the complete extracted
                    content.
                  </span>
                </div>
              )}
              {data.error && (
                <div className="mb-3 flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--danger)]" />
                  <span>{data.error}</span>
                </div>
              )}

              {cs && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-4">
                  <Stat label="Case ID" value={cs.case_id || '—'} accent />
                  <Stat label="Category" value={cs.category || '—'} />
                  <Stat label="Sections" value={`${sections.length} / 13`} />
                  <Stat label="Evidence Items" value={cs.evidence_items?.length ?? 0} />
                  <Stat label="Findings" value={cs.findings?.length ?? 0} />
                  <Stat label="Status" value={cs.status || '—'} />
                </div>
              )}
            </div>

            {/* Tabs */}
            <div className="px-5 border-b border-[var(--border)]">
              <div className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Exhibit views">
                {TABS.map((t) => {
                  const disabled =
                    (t.id === 'overview' || t.id === 'document' || t.id === 'graph') && !cs
                  const Icon = t.icon
                  return (
                    <button
                      key={t.id}
                      role="tab"
                      type="button"
                      aria-selected={tab === t.id}
                      disabled={disabled}
                      onClick={() => setTab(t.id)}
                      className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 -mb-px transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        tab === t.id
                          ? 'border-[var(--accent)] text-[var(--accent)]'
                          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="px-5 py-5">
              {/* ---- Overview ---- */}
              {tab === 'overview' && cs && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--border)]">
                      <Tag className="w-3 h-3" /> {cs.case_id}
                    </span>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border)]">
                      {cs.category}
                    </span>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border)]">
                      {cs.word_count?.toLocaleString()} words
                    </span>
                    {cs.status && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-[var(--success-soft)] text-[var(--success)] border border-[var(--border)]">
                        <ShieldCheck className="w-3 h-3" /> {cs.status}
                      </span>
                    )}
                  </div>

                  {/* Forensic findings */}
                  <section>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2.5 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                      Forensic Findings
                      <span className="text-[11px] font-normal text-[var(--text-muted)]">
                        ({cs.findings?.length ?? 0})
                      </span>
                    </h3>
                    <ol className="space-y-2.5">
                      {(cs.findings || []).map((f, i) => (
                        <li
                          key={i}
                          className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 text-[13px] leading-relaxed text-[var(--text-secondary)]"
                        >
                          <span className="font-mono text-[11px] text-[var(--accent)] mr-2">
                            F{i + 1}
                          </span>
                          {f}
                        </li>
                      ))}
                    </ol>
                  </section>

                  {/* Evidence collected */}
                  {(cs.evidence_items || []).length > 0 && (
                    <section>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2.5 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" />
                        Evidence Collected
                        <span className="text-[11px] font-normal text-[var(--text-muted)]">
                          ({cs.evidence_items.length})
                        </span>
                      </h3>
                      <ul className="grid sm:grid-cols-2 gap-2">
                        {cs.evidence_items.map((it) => (
                          <li
                            key={it.ref}
                            className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
                          >
                            <p className="font-mono text-[11px] font-semibold text-[var(--success)]">
                              {it.ref}
                            </p>
                            <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed break-words">
                              {it.description}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Conclusion */}
                  {cs.conclusion && (
                    <section>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2.5 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--purple, #a78bfa)]" />
                        Conclusion
                      </h3>
                      <div className="rounded-lg border-l-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3.5 text-[13px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
                        {cs.conclusion}
                      </div>
                    </section>
                  )}

                  {/* Tools */}
                  {(cs.tools || []).length > 0 && (
                    <section>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-2.5">
                        Tools and Techniques Used
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {cs.tools.map((t, i) => (
                          <span
                            key={i}
                            className="text-[11px] px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)] break-words max-w-full"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* ---- Full document ---- */}
              {tab === 'document' && cs && (
                <div className="space-y-5 max-h-[58vh] overflow-y-auto pr-1">
                  {sections.map((s) => (
                    <section key={s.heading} id={`sec-${s.heading.replace(/\s+/g, '-')}`}>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)] pb-1.5 mb-2.5 border-b border-[var(--border)]">
                        {s.heading}
                      </h3>
                      <div className="space-y-2.5">
                        {s.paragraphs.map((p, i) => (
                          <p
                            key={i}
                            className="text-[13px] leading-relaxed text-[var(--text-secondary)] break-words"
                          >
                            {p}
                          </p>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}

              {/* ---- Graph ---- */}
              {tab === 'graph' && graph && <GraphView graph={graph} />}
              {tab === 'graph' && !graph && (
                <p className="text-sm text-[var(--text-muted)] py-10 text-center">
                  No relationship graph could be derived from this document.
                </p>
              )}

              {/* ---- Raw ---- */}
              {tab === 'raw' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-[11px] text-[var(--text-muted)]">
                    <span>
                      {data.text_length?.toLocaleString()} characters extracted via{' '}
                      <span className="font-mono">{data.extractor}</span>
                    </span>
                    {data.truncated && <span>Display truncated for readability</span>}
                  </div>
                  <pre className="max-h-[58vh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3.5 text-[12px] leading-relaxed text-[var(--text-secondary)] font-mono">
                    {data.text || 'No text could be extracted from this file.'}
                  </pre>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
