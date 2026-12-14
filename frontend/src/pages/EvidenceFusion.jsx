import { useState, useEffect, useMemo, useRef } from 'react'
import { RefreshCw, Network, ZoomIn, ZoomOut, Maximize2, X } from 'lucide-react'
import cytoscape from 'cytoscape'
import api, { evidenceAPI, threatReplayAPI, casesAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { useTheme } from '../context/ThemeContext'

/* Node vocabulary drawn on the fusion graph: the ingested documents, the case
   study each document documents, the evidence items / findings / techniques
   parsed out of that text, and any timeline entities. */
const TYPE_LABEL = {
  file: 'Document',
  case: 'Case',
  evidence: 'Evidence',
  finding: 'Finding',
  technique: 'Technique',
  entity: 'Entity',
}
const TYPE_ORDER = ['file', 'case', 'evidence', 'finding', 'technique', 'entity']
const TYPE_DOT = {
  file: 'var(--accent)',
  case: '#f59e0b',
  evidence: 'var(--success)',
  finding: 'var(--purple, #a78bfa)',
  technique: '#60a5fa',
  entity: '#fb7185',
}
/* Hub types always keep their labels; so does any type small enough that its
   labels can be read without colliding. Everything else is revealed on hover. */
const HUB_TYPES = new Set(['file', 'case', 'entity'])
const TYPE_CAP = 18

/* One line, always: a cluster cell is ~149 px wide on screen and labels are
   drawn at a constant size, so anything longer wrapped into the neighbour. */
const shortLabel = (name) => {
  const base = String(name || '')
    .replace(/^FC-\d{4}-\d{3}_/, '')
    .replace(/\.[a-z0-9]+$/i, '')
  const words = base.replace(/[-_]+/g, ' ').split(/\s+/).filter(Boolean)
  const s = words.join(' ')
  const out = s.length <= 18 ? s : s.slice(0, 18).trimEnd() + '…'
  return out.charAt(0).toUpperCase() + out.slice(1)
}

/* Layout presets. Large graphs skip the entrance animation and iterate less so
   the first paint stays responsive. */
function layoutFor(name, count) {
  const big = count > 140
  if (name === 'concentric') {
    return {
      name: 'concentric',
      padding: 30,
      fit: false,
      animate: !big,
      animationDuration: 600,
      concentric: (n) => n.degree(),
      levelWidth: () => 2,
      minNodeSpacing: 44,
      avoidOverlap: true,
    }
  }
  return {
    name: 'breadthfirst',
    padding: 30,
    fit: false,
    animate: !big,
    animationDuration: 600,
    spacingFactor: 1.3,
    avoidOverlap: true,
  }
}

/* Ring radius per node type inside one document's cluster. The radii tighten
   as more types are switched on so the caption still clears the outer ring:
   the grid keeps every cell the same size on screen, so the budget is fixed. */
function ringFor(source) {
  const raw = Array.isArray(source) ? source : source.toArray()
  const dget = (n, k) => (typeof n.data === 'function' ? n.data(k) : n.data?.[k])
  const present = new Set(raw.map((n) => dget(n, 'type')))
  const layers = ['evidence', 'finding', 'technique', 'entity'].filter((t) =>
    present.has(t)
  ).length
  const k = layers <= 1 ? 1 : layers === 2 ? 0.85 : layers === 3 ? 0.72 : 0.65
  const evidence = 96 * k
  return {
    file: Math.max(34, Math.min(64, evidence - 24)),
    evidence,
    finding: 152 * k,
    technique: 208 * k,
    entity: 250 * k,
  }
}

/* Outermost ring the current node types occupy — the case caption has to sit
   below it, or the item dots land on top of the case number. */
function maxRingOf(source) {
  const r = ringFor(source)
  return Math.max(r.file, r.evidence, r.finding, r.technique, r.entity)
}

/* Deterministic cluster grid: every document gets a cell, its case study sits
   in the middle and the parsed nodes spread on concentric rings around it.
   Force layouts packed the ten clusters into a wide band, which forced a low
   fit zoom (tiny nodes) and made the topic labels collide; a grid sized to the
   canvas aspect keeps the cells far enough apart for the labels to breathe. */
function clusterPositions(source) {
  // Accepts either a cytoscape collection or the plain element list, so the
  // first layout can be computed before the instance exists.
  const raw = Array.isArray(source) ? source : source.toArray()
  const dget = (n, k) => (typeof n.data === 'function' ? n.data(k) : n.data?.[k])
  const nid = (n) => (typeof n.id === 'function' ? n.id() : n.data?.id)
  const groups = new Map()
  const free = []
  raw.forEach((n) => {
    const key = dget(n, 'doc') || dget(n, 'full') || ''
    if (key) {
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(n)
    } else {
      free.push(n)
    }
  })
  const keys = [...groups.keys()].sort()
  if (free.length) keys.push(' free')
  const total = keys.length
  if (!total) return {}

  const cols = Math.max(1, Math.ceil(Math.sqrt(total * 1.35)))
  const rows = Math.ceil(total / cols)

  const radii = ringFor(raw)
  const maxR = Math.max(
    radii.file,
    radii.evidence,
    radii.finding,
    radii.technique,
    radii.entity
  )
  const cell = 2 * (maxR + 58)

  const pos = {}
  keys.forEach((key, i) => {
    const cx = ((i % cols) - (cols - 1) / 2) * cell
    const cy0 = (Math.floor(i / cols) - (rows - 1) / 2) * cell
    const members = key === ' free' ? free : groups.get(key)
    if (!members || members.length === 0) return
    const hub =
      members.find((n) => dget(n, 'type') === 'case') ||
      members.find((n) => dget(n, 'type') === 'file') ||
      members[0]
    pos[nid(hub)] = { x: cx, y: cy0 }

    const byRadius = new Map()
    members.forEach((n) => {
      if (n === hub) return
      const r = radii[dget(n, 'type')] || radii.evidence
      if (!byRadius.has(r)) byRadius.set(r, [])
      byRadius.get(r).push(n)
    })
    byRadius.forEach((list, r) => {
      // The document exhibit hangs just above its case hub; the rest spread
      // evenly so neighbouring clusters never share a label column.
      const start = r === radii.file ? -Math.PI / 2 : 0
      list.forEach((n, j) => {
        const a = start + (2 * Math.PI * j) / list.length
        pos[nid(n)] = { x: cx + r * Math.cos(a), y: cy0 + r * Math.sin(a) }
      })
    })
  })
  return pos
}

/* Fit on node bodies only (labels are drawn at a constant screen size, so
   letting them into the box made the zoom drift every time text scaled). */
function fitContent(cy, animate) {
  try {
    const el = cy.container()
    if (!el) return
    const bb = cy.nodes().boundingBox({ includeLabels: false, includeOverlays: false })
    const w0 = Math.max(1, bb.w)
    const h0 = Math.max(1, bb.h)
    const pad = 58
    const w = Math.max(80, el.clientWidth - pad * 2)
    const h = Math.max(80, el.clientHeight - pad * 2)
    const z = Math.max(0.15, Math.min(3, Math.min(w / w0, h / h0)))
    const viewport = {
      zoom: z,
      pan: {
        x: el.clientWidth / 2 - (bb.x1 + w0 / 2) * z,
        y: el.clientHeight / 2 - (bb.y1 + h0 / 2) * z,
      },
    }
    if (animate) cy.animate({ viewport }, { duration: 250 })
    else {
      cy.zoom(viewport.zoom)
      cy.pan(viewport.pan)
    }
  } catch {
    /* container may be hidden */
  }
}

/* The Cluster view uses the deterministic grid; the other two stay on the
   stock force/tree layouts so the switcher still shows a real difference. */
function makeLayout(name, count, source) {
  if (name === 'cose') {
    const big = count > 140
    const pos = clusterPositions(source)
    return {
      name: 'preset',
      // Function form is what the preset layout documents; unknown nodes keep
      // wherever they already are instead of collapsing onto the origin.
      positions: (node) => pos[node.id()] || { x: node.position('x'), y: node.position('y') },
      fit: false,
      animate: !big,
      animationDuration: 600,
      padding: 30,
    }
  }
  return layoutFor(name, count)
}

const GRID_BG = {
  backgroundImage:
    'radial-gradient(circle at 1px 1px, var(--border) 1px, transparent 0)',
  backgroundSize: '22px 22px',
}

/* Merge the per-document parsed graphs into one namespaced element list and
   tie every document to the case study it documents. Ids from different files
   (find:0, tech:0, ev:Item 001) are prefixed with the document id so the ten
   trees never collide. */
function buildStructure(evList, contents) {
  const nodes = []
  const edges = []
  evList.forEach((ev, i) => {
    const graph = contents[i] && contents[i].graph
    if (!graph || !Array.isArray(graph.nodes) || graph.nodes.length === 0) return
    const ns = (raw) => `d${ev.id}|${raw}`
    const caseNode = graph.nodes.find((n) => n.type === 'case')
    graph.nodes.forEach((n) => {
      nodes.push({
        data: {
          id: ns(n.id),
          label: n.label,
          type: n.type,
          meta: n.meta || '',
          doc: ev.original_filename,
        },
        classes: n.type,
      })
    })
    ;(graph.edges || []).forEach((e, idx) => {
      if (!e.source || !e.target) return
      edges.push({
        data: {
          id: `g${ev.id}:${idx}`,
          source: ns(e.source),
          target: ns(e.target),
          label: e.label,
          kind: e.kind || 'structural',
        },
        classes: 'structural',
      })
    })
    if (caseNode) {
      edges.push({
        data: {
          id: `fc:${ev.id}`,
          source: `file:${ev.id}`,
          target: ns(caseNode.id),
          label: 'DOCUMENTS',
          kind: 'documents',
        },
        classes: 'structural',
      })
    }
  })
  return [...nodes, ...edges]
}

export default function EvidenceFusion() {
  const { theme } = useTheme()
  const [cases, setCases] = useState([])
  const [caseId, setCaseId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [correlations, setCorrelations] = useState([])
  const [entities, setEntities] = useState([])
  const [evidence, setEvidence] = useState([])
  const [baseElements, setBaseElements] = useState([])
  const [structure, setStructure] = useState([])
  const [visible, setVisible] = useState(
    () => new Set(['file', 'case', 'evidence', 'entity'])
  )
  const [layoutName, setLayoutName] = useState('cose')
  const [info, setInfo] = useState(null)    // pinned node/edge details
  const [hover, setHover] = useState(null) // hovered node/edge details
  const [zoomPct, setZoomPct] = useState(100)

  const containerRef = useRef(null)
  const cyInstance = useRef(null)
  const boundRef = useRef(null)    // DOM node the live instance is attached to
  const appliedRef = useRef(null)
  const rafRef = useRef(0)
  const tokenRef = useRef(0)
  // Where a case caption is drawn: below its cluster's outermost ring when the
  // grid layout is active, otherwise the normal offset under the node.
  const caseMarginRef = useRef(null)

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
    const token = ++tokenRef.current
    if (!id) {
      setBaseElements([])
      setStructure([])
      setEvidence([])
      setCorrelations([])
      setEntities([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    setStructure([])
    try {
      const [evRes, corrRes, tlRes] = await Promise.all([
        evidenceAPI.list(id),
        evidenceAPI.correlations(id).catch(() => ({ data: [] })),
        threatReplayAPI.timeline(id).catch(() => ({ data: { events: [] } })),
      ])
      if (token !== tokenRef.current) return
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

      const fileIds = new Set(evList.map((e) => `file:${e.id}`))
      const nodes = evList.map((e) => ({
        data: {
          id: `file:${e.id}`,
          label: shortLabel(e.original_filename),
          type: 'file',
          full: e.original_filename,
          sha256: e.sha256 || '',
          size: e.file_size,
          mime: e.mime_type || '',
        },
        classes: 'file',
      }))
      const edges = []
      corrList.forEach((c) => {
        const src = `file:${c.evidence_id}`
        const tgt = `file:${c.related_evidence_id}`
        if (!c.related_evidence_id || !fileIds.has(src) || !fileIds.has(tgt)) return
        edges.push({
          data: {
            id: `corr:${c.id}`,
            source: src,
            target: tgt,
            label: c.correlation_type,
            kind: 'correlation',
            strength: c.strength,
          },
          classes: 'correlation',
        })
      })
      // Link each event source entity to the evidence it was observed with
      events.forEach((e, idx) => {
        if (!e.source || !e.evidence_id) return
        const key = `src:${e.source.trim()}`
        if (!entityMap.has(key)) return
        if (!fileIds.has(`file:${e.evidence_id}`)) return
        edges.push({
          data: {
            id: `obs:${idx}`,
            source: `file:${e.evidence_id}`,
            target: key,
            label: e.event_type || 'observed_in',
            kind: 'observation',
          },
          classes: 'observation',
        })
      })

      setEvidence(evList)
      setCorrelations(corrList)
      setEntities([...entityMap.values()])
      setInfo(null)
      setHover(null)
      setBaseElements([...nodes, ...edges])
      setLoading(false)

      // Second pass: read each exhibit's parsed case structure (case → items →
      // findings → techniques) so the fusion view shows real relationships
      // instead of isolated nodes. Failures degrade to the plain view.
      const contents = await Promise.all(
        evList.map((e) =>
          api
            .get(`/evidence/${e.id}/content`, { timeout: 20000 })
            .then((r) => r.data)
            .catch(() => null)
        )
      )
      if (token !== tokenRef.current) return
      setStructure(buildStructure(evList, contents))
    } catch (e) {
      if (token !== tokenRef.current) return
      setError(errorMessage(e, 'Failed to build correlation graph'))
      setLoading(false)
    }
  }

  useEffect(() => {
    load(caseId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId])

  /* ---- label policy ---------------------------------------------------- */
  const counts = useMemo(() => {
    const c = {}
    for (const el of [...baseElements, ...structure]) {
      if (el.data.source) continue
      c[el.data.type] = (c[el.data.type] || 0) + 1
    }
    return c
  }, [baseElements, structure])

  const labelTypes = useMemo(() => {
    const present = TYPE_ORDER.filter((t) => counts[t] > 0 && visible.has(t))
    const readable = new Set(
      present.filter((t) => counts[t] <= TYPE_CAP || HUB_TYPES.has(t))
    )
    // Nothing is small enough to label cleanly → label everything instead of
    // drawing an unreadable field of anonymous dots.
    if (readable.size === 0) present.forEach((t) => readable.add(t))
    return readable
  }, [counts, visible])

  const elements = useMemo(() => {
    const all = [...baseElements, ...structure].map((el) =>
      el.data.source
        ? el
        : { ...el, data: { ...el.data, hideLabel: !labelTypes.has(el.data.type) } }
    )
    const keep = new Set(
      all.filter((n) => !n.data.source && visible.has(n.data.type)).map((n) => n.data.id)
    )
    return all.filter((el) =>
      el.data.source ? keep.has(el.data.source) && keep.has(el.data.target) : keep.has(el.data.id)
    )
  }, [baseElements, structure, visible, labelTypes])

  /* ---- cytoscape lifecycle --------------------------------------------- */
  // Destroy on theme change so colours are re-read from the live CSS vars.
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
      if (cyInstance.current) {
        cyInstance.current.destroy()
        cyInstance.current = null
      }
      boundRef.current = null
      appliedRef.current = null
    }
  }, [theme])

  const buildCy = () => {
    const css = getComputedStyle(document.documentElement)
    const accent = (css.getPropertyValue('--accent') || '#22d3ee').trim()
    const evidenceFill = (css.getPropertyValue('--success') || '#4ade80').trim()
    const findingFill = (css.getPropertyValue('--purple') || '#a78bfa').trim()
    const edgeColor = (css.getPropertyValue('--border') || '#334155').trim()
    const labelColor = (css.getPropertyValue('--text-secondary') || '#cbd5e1').trim()
    const panelColor = (css.getPropertyValue('--card-bg') || '#1e293b').trim()
    const danger = (css.getPropertyValue('--danger') || '#f87171').trim()

    const typeFill = {
      file: accent,
      case: '#f59e0b',
      evidence: evidenceFill,
      finding: findingFill,
      technique: '#60a5fa',
      entity: '#fb7185',
    }
    const typeShape = {
      file: 'round-rectangle',
      case: 'round-hexagon',
      evidence: 'ellipse',
      finding: 'round-diamond',
      technique: 'tag',
      entity: 'diamond',
    }
    const typeSize = {
      file: 42,
      case: 50,
      evidence: 28,
      finding: 30,
      technique: 28,
      entity: 32,
    }
    const kindColor = {
      documents: accent,
      collection: evidenceFill,
      support: findingFill,
      yield: findingFill,
      applied: '#60a5fa',
      produced: danger,
      correlation: accent,
      observation: edgeColor,
    }
    const edgeStroke = (ele) =>
      kindColor[ele.data('kind')] || kindColor[ele.data('label')] || edgeColor

    // Compact details for the hover / pinned info card.
    const describe = (ele) => {
      const d = ele.data()
      if (ele.isEdge()) {
        return {
          id: d.id,
          type: 'edge',
          kind: d.kind || 'correlation',
          label: d.label,
          strength: d.strength,
        }
      }
      return {
        id: d.id,
        type: d.type,
        label: d.label,
        full: d.full || '',
        meta: d.meta || '',
        doc: d.doc || '',
        sha256: d.sha256 || '',
        size: d.size,
        mime: d.mime || '',
        degree: ele.degree(),
        neighbors: ele.neighborhood('node').map((n) => n.data('label')),
      }
    }

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      zoom: 1,
      minZoom: 0.15,
      maxZoom: 3,
      wheelSensitivity: 0.2,
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'text-valign': 'bottom',
            'text-halign': 'center',
            'text-margin-y': 7,
            'text-wrap': 'wrap',
            'text-max-width': 120,
            'text-background-color': panelColor,
            'text-background-opacity': 0.88,
            'text-background-padding': 3,
            'text-border-width': 1,
            'text-border-color': edgeColor,
            'text-border-opacity': 0.6,
            color: labelColor,
            'font-size': 12,
            'font-family': 'JetBrains Mono, monospace',
            // Dense views hide the labels of everything but the hubs; the
            // info card reveals them again on hover.
            'text-opacity': (ele) => (ele.data('hideLabel') ? 0 : 1),
            shape: (ele) => typeShape[ele.data('type')] || 'round-rectangle',
            'background-color': (ele) => typeFill[ele.data('type')] || accent,
            width: (ele) =>
              (typeSize[ele.data('type')] || 36) +
              (['file', 'case'].includes(ele.data('type'))
                ? Math.min(ele.degree(), 10) * 2.4
                : 0),
            height: (ele) =>
              (typeSize[ele.data('type')] || 36) +
              (['file', 'case'].includes(ele.data('type'))
                ? Math.min(ele.degree(), 10) * 2.4
                : 0),
            'border-width': 2.5,
            'border-color': edgeColor,
            'overlay-padding': 6,
            'transition-property':
              'opacity, width, height, background-color, border-color',
            'transition-duration': 180,
          },
        },
        {
          selector: 'node.file, node.case',
          style: { 'border-width': 3 },
        },
        {
          // Document topics read better above the node: their case number sits
          // below the hub, so the two labels never stack on each other.
          selector: 'node.file',
          style: { 'text-valign': 'top' },
        },
        {
          selector: 'node:selected, node.hl',
          style: {
            'border-width': 4,
            'border-color': accent,
            'shadow-blur': 16,
            'shadow-color': accent,
            'shadow-opacity': 0.6,
            'shadow-offset-x': 0,
            'shadow-offset-y': 0,
          },
        },
        {
          selector: '.faded',
          style: { opacity: 0.13, 'text-opacity': 0.12 },
        },
        {
          selector: 'edge',
          style: {
            width: 1.6,
            'line-color': edgeColor,
            'target-arrow-color': edgeColor,
            'target-arrow-shape': 'triangle',
            'arrow-scale': 1.1,
            'curve-style': 'bezier',
            label: 'data(label)',
            'font-size': 10,
            color: labelColor,
            'text-rotation': 'autorotate',
            'text-background-color': panelColor,
            'text-background-opacity': 0.85,
            'text-background-padding': 2,
            'text-opacity': 0,
            'transition-property':
              'opacity, width, line-color, text-opacity',
            'transition-duration': 180,
          },
        },
        {
          selector: 'edge.structural',
          style: {
            'line-color': edgeStroke,
            'target-arrow-color': edgeStroke,
            color: edgeStroke,
            width: 1.5,
          },
        },
        {
          selector: 'edge.correlation',
          style: {
            'line-style': 'solid',
            // Strength (0-1) drives thickness — strong links stand out.
            width: (ele) => {
              const s = Number(ele.data('strength'))
              return Number.isFinite(s)
                ? Math.min(4.5, Math.max(1.6, 1.5 + s * 3))
                : 2
            },
            'line-color': edgeStroke,
            'target-arrow-color': edgeStroke,
            color: edgeStroke,
            'text-opacity': 1,
          },
        },
        {
          selector: 'edge.observation',
          style: {
            'line-style': 'dashed',
            'line-dash-pattern': [6, 4],
            width: 1.4,
            'target-arrow-shape': 'vee',
            'line-color': edgeColor,
            'target-arrow-color': edgeColor,
            'text-opacity': 0,
          },
        },
        {
          // Hovering any element reveals its label (and brightens the edge).
          selector: 'edge.hl',
          style: { 'text-opacity': 1, 'target-arrow-shape': 'triangle' },
        },
      ],
      layout: makeLayout(layoutName, elements.length, elements),
    })

    // Labels keep a constant screen size: text scales against the zoom so a
    // fitted 100-node view stays as readable as a 10-node one.
    const scaleText = () => {
      try {
        const z = cy.zoom() || 1
        const fs = Math.min(60, Math.max(5, 12 / z))
        const cm = caseMarginRef.current
        cy.batch(() => {
          cy.nodes().style({
            'font-size': fs,
            'text-max-width': fs * 10,
            'text-margin-y': fs * 0.6,
            'text-background-padding': fs * 0.25,
          })
          if (cm) cy.nodes('[type = "case"]').style('text-margin-y', cm)
          cy.nodes('[type = "file"]').style({
            'text-margin-y': fs * 1.1,
            // Document topics stay on one line inside their cell.
            'text-max-width': fs * 20,
          })
          cy.edges().style('font-size', fs * 0.85)
        })
      } catch {
        /* instance may already be gone */
      }
    }
    scaleText()

    // cose iterates asynchronously — refit once it settles so nothing is clipped.
    cy.on('layoutstop', () => {
      try {
        fitContent(cy, false)
        scaleText()
      } catch {
        /* container may be hidden */
      }
    })
    cy.ready(() => {
      try {
        fitContent(cy, false)
        scaleText()
      } catch {
        /* ignore */
      }
    })
    cy.on('zoom', () => {
      if (rafRef.current) return
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0
        scaleText()
      })
    })

    // Hover: light up the node's neighbourhood, fade everything else and
    // reveal the labels the density policy was hiding.
    cy.on('mouseover', 'node', (evt) => {
      const n = evt.target
      setHover(describe(n))
      n.addClass('hl')
      n.neighborhood().addClass('hl')
      cy.batch(() => {
        n.style('text-opacity', 1)
        n.neighborhood('node').style('text-opacity', 1)
      })
      cy.nodes().not(n).not(n.neighborhood()).addClass('faded')
      cy.edges().not(n.connectedEdges()).addClass('faded')
    })
    cy.on('mouseout', 'node', () => {
      setHover(null)
      cy.batch(() => {
        cy.elements().removeClass('hl faded')
        cy.nodes().removeStyle('text-opacity')
      })
    })
    cy.on('mouseover', 'edge', (evt) => {
      evt.target.addClass('hl')
      setHover(describe(evt.target))
    })
    cy.on('mouseout', 'edge', (evt) => {
      evt.target.removeClass('hl')
      setHover(null)
    })

    // Click pins the details card; clicking the canvas releases it.
    cy.on('tap', 'node', (evt) => {
      cy.nodes().removeStyle('text-opacity')
      evt.target.style('text-opacity', 1)
      setInfo(describe(evt.target))
    })
    cy.on('tap', 'edge', (evt) => setInfo(describe(evt.target)))
    cy.on('tap', (evt) => {
      if (evt.target === cy) {
        setInfo(null)
        cy.nodes().removeStyle('text-opacity')
      }
    })
    // Double-click a node to centre and zoom onto it.
    cy.on('dblclick', 'node', (evt) => {
      try {
        cy.animate(
          { center: { eles: evt.target }, zoom: 1.7 },
          { duration: 300 }
        )
      } catch {
        /* ignore */
      }
    })
    cy.on('zoom', () => setZoomPct(Math.round(cy.zoom() * 100)))

    return cy
  }

  // Create the instance once the container exists; afterwards only swap the
  // element set so the canvas (and the audit's canvas count) never blinks.
  // A loading state unmounts the container, so a changed DOM node forces a
  // clean rebuild instead of leaving the instance bound to a dead element.
  useEffect(() => {
    const container = containerRef.current
    if (!container || elements.length === 0) {
      if (!container && cyInstance.current) {
        cyInstance.current.destroy()
        cyInstance.current = null
        boundRef.current = null
        appliedRef.current = null
      }
      return
    }
    if (!cyInstance.current || boundRef.current !== container) {
      if (cyInstance.current) {
        cyInstance.current.destroy()
        cyInstance.current = null
      }
      cyInstance.current = buildCy()
      boundRef.current = container
      appliedRef.current = elements
      return
    }
    if (appliedRef.current === elements) return
    const cy = cyInstance.current
    try {
      cy.batch(() => {
        cy.elements().remove()
        cy.add(elements)
      })
      appliedRef.current = elements
      cy.layout(makeLayout(layoutName, elements.length, cy.nodes())).run()
    } catch {
      /* container may have been swapped out */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements, theme, loading])

  // Re-run the current layout when the user switches layout style.
  useEffect(() => {
    const cy = cyInstance.current
    if (!cy || elements.length === 0) return
    cy.layout(layoutFor(layoutName, elements.length)).run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutName])

  const fitGraph = () => {
    const cy = cyInstance.current
    if (!cy) return
    fitContent(cy, true)
  }

  // Zoom about the viewport centre (keeps the focused region in view).
  const zoomBy = (factor) => {
    const cy = cyInstance.current
    const container = cy?.container()
    if (!cy || !container) return
    const w = container.clientWidth
    const h = container.clientHeight
    const z1 = cy.zoom()
    const p1 = cy.pan()
    const z2 = Math.min(3, Math.max(0.15, z1 * factor))
    const mx = (w / 2 - p1.x) / z1
    const my = (h / 2 - p1.y) / z1
    try {
      cy.animate(
        { viewport: { zoom: z2, pan: { x: w / 2 - mx * z2, y: h / 2 - my * z2 } } },
        { duration: 150 }
      )
    } catch {
      /* ignore */
    }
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

  const toggleType = (t) => {
    setVisible((prev) => {
      const next = new Set(prev)
      if (next.has(t)) next.delete(t)
      else next.add(t)
      return next
    })
  }
  const resetTypes = () =>
    setVisible(new Set(TYPE_ORDER.filter((t) => counts[t] > 0)))

  const nodeCount = elements.filter((el) => !el.data.source).length
  const edgeCount = elements.length - nodeCount
  caseMarginRef.current =
    elements.length > 0 && layoutName === 'cose' ? maxRingOf(elements) - 18 : null
  const allOff = !loading && elements.length === 0 && Object.keys(counts).length > 0
  const activeInfo = info || hover
  const structureCounts = TYPE_ORDER
    .filter((t) => ['case', 'evidence', 'finding', 'technique'].includes(t))
    .map((t) => ({ t, n: counts[t] || 0 }))
    .filter((s) => s.n > 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            EvidenceFusion — Correlation &amp; Relationship Graph
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            Documents, parsed case structure, entities and hash correlations in one view.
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
          <div className="sm:w-40">
            <label
              htmlFor="fusion-layout"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
            >
              Layout
            </label>
            <div className="relative">
              <select
                id="fusion-layout"
                value={layoutName}
                onChange={(e) => setLayoutName(e.target.value)}
                disabled={elements.length === 0}
                className="w-full appearance-none bg-[var(--input-bg)] border border-[var(--border)] rounded-lg px-3 py-2.5 pr-9 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)] disabled:opacity-60"
              >
                <option value="cose">Cluster</option>
                <option value="concentric">Radial</option>
                <option value="breadthfirst">Hierarchy</option>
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
          <div className="card overflow-hidden !p-0 h-[520px] sm:h-[620px] flex flex-col">
            <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border)] shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">Relationship Graph</h3>
                  {elements.length > 0 && (
                    <span className="hidden sm:inline text-[11px] font-mono px-2 py-1 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border)] whitespace-nowrap">
                      {nodeCount} nodes · {edgeCount} edges
                    </span>
                  )}
                </div>
                <span className="hidden lg:inline text-[11px] text-[var(--text-muted)] shrink-0">
                  hover to trace · click to pin · double-click to zoom
                </span>
              </div>

              {/* Legend doubles as the node-type filter */}
              <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                {TYPE_ORDER.filter((t) => counts[t] > 0).map((t) => {
                  const on = visible.has(t)
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleType(t)}
                      className={`inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-2 py-1 rounded border transition-colors ${
                        on
                          ? 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                          : 'border-[var(--border)] text-[var(--text-muted)] opacity-50'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ background: TYPE_DOT[t], opacity: on ? 1 : 0.35 }}
                      />
                      {TYPE_LABEL[t]} · {counts[t]}
                    </button>
                  )
                })}
                {TYPE_ORDER.some((t) => counts[t] > 0 && !visible.has(t)) && (
                  <button
                    type="button"
                    onClick={resetTypes}
                    className="text-[10px] uppercase tracking-wider px-2 py-1 rounded border border-dashed border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
                  >
                    Show all
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 flex-1 min-h-0 relative">
              {loading ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
                  <RefreshCw className="w-6 h-6 animate-spin text-[var(--accent)]" />
                  <span className="text-sm">Building correlation graph…</span>
                </div>
              ) : allOff ? (
                <div className="w-full h-full flex flex-col items-center justify-center text-center px-6">
                  <span className="w-14 h-14 rounded-full bg-[var(--accent-soft)] flex items-center justify-center mb-4">
                    <Network className="w-7 h-7 text-[var(--accent)]" />
                  </span>
                  <p className="text-sm font-medium text-[var(--text-secondary)]">
                    Every node type is hidden
                  </p>
                  <button onClick={resetTypes} className="mt-4 btn-primary text-sm">
                    Show all types
                  </button>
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
                <div className="relative w-full h-full">
                  <div ref={containerRef} className="w-full h-full" style={GRID_BG} />

                  {/* Hover / pinned element details */}
                  {activeInfo && (
                    <div className="absolute left-3 top-3 z-10 w-60 max-h-[78%] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--card-bg)]/95 backdrop-blur p-3 shadow-xl">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span
                          className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                          style={
                            activeInfo.type === 'edge'
                              ? {
                                  color: 'var(--text-secondary)',
                                  background: 'var(--bg-elevated)',
                                }
                              : {
                                  color: TYPE_DOT[activeInfo.type] || 'var(--accent)',
                                  background: 'var(--bg-elevated)',
                                }
                          }
                        >
                          {activeInfo.type === 'edge'
                            ? activeInfo.kind === 'correlation'
                              ? 'Correlation'
                              : activeInfo.kind === 'observation'
                                ? 'Observation'
                                : 'Structure'
                            : TYPE_LABEL[activeInfo.type] || activeInfo.type}
                        </span>
                        {info && (
                          <button
                            onClick={() => {
                              setInfo(null)
                              if (cyInstance.current) {
                                cyInstance.current.nodes().removeStyle('text-opacity')
                              }
                            }}
                            aria-label="Close details"
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>

                      {activeInfo.type === 'edge' ? (
                        <>
                          <div className="text-xs font-mono text-[var(--text-primary)] break-all leading-snug uppercase">
                            {activeInfo.label}
                          </div>
                          {activeInfo.kind === 'correlation' && (
                            <div className="text-[11px] text-[var(--text-muted)] mt-1.5">
                              SHA-256 strength: {Number(activeInfo.strength ?? 0).toFixed(2)}
                            </div>
                          )}
                          <div className="text-[11px] text-[var(--text-muted)] mt-1">
                            {!info && 'click to pin'}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-xs font-mono text-[var(--text-primary)] break-all leading-snug">
                            {activeInfo.label}
                          </div>
                          {activeInfo.full && activeInfo.full !== activeInfo.label && (
                            <div className="text-[11px] font-mono text-[var(--text-muted)] mt-1 break-all">
                              {activeInfo.full}
                            </div>
                          )}
                          {activeInfo.meta && (
                            <p className="text-[11px] text-[var(--text-secondary)] mt-2 leading-relaxed break-words">
                              {activeInfo.meta}
                            </p>
                          )}
                          {activeInfo.doc && (
                            <div className="text-[11px] text-[var(--text-muted)] mt-1.5 break-all">
                              from {activeInfo.doc}
                            </div>
                          )}
                          {activeInfo.sha256 && (
                            <div className="mt-2 pt-2 border-t border-[var(--border)] space-y-1 text-[10px] font-mono text-[var(--text-muted)] break-all">
                              <div>SHA-256 {activeInfo.sha256}</div>
                              {activeInfo.size != null && (
                                <div>
                                  {(activeInfo.size / 1024).toFixed(1)} KB
                                  {activeInfo.mime ? ` · ${activeInfo.mime}` : ''}
                                </div>
                              )}
                            </div>
                          )}
                          <div className="text-[11px] text-[var(--text-muted)] mt-1.5">
                            {activeInfo.degree} connection{activeInfo.degree === 1 ? '' : 's'}
                            {!info && ' · click to pin'}
                          </div>
                          {activeInfo.neighbors.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-[var(--border)]">
                              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
                                Linked to
                              </div>
                              <div className="space-y-0.5">
                                {activeInfo.neighbors.slice(0, 6).map((nb, i) => (
                                  <div key={i} className="text-[11px] text-[var(--text-secondary)] font-mono break-all">
                                    • {String(nb).slice(0, 60)}
                                    {String(nb).length > 60 ? '…' : ''}
                                  </div>
                                ))}
                                {activeInfo.neighbors.length > 6 && (
                                  <div className="text-[11px] text-[var(--text-muted)]">
                                    +{activeInfo.neighbors.length - 6} more
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Zoom controls */}
                  <div className="absolute right-3 bottom-3 z-10 flex flex-col items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Zoom in"
                      onClick={() => zoomBy(1.3)}
                      className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--card-bg)]/95 text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] flex items-center justify-center transition-colors"
                    >
                      <ZoomIn size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label="Zoom out"
                      onClick={() => zoomBy(1 / 1.3)}
                      className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--card-bg)]/95 text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] flex items-center justify-center transition-colors"
                    >
                      <ZoomOut size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label="Fit graph"
                      onClick={fitGraph}
                      className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--card-bg)]/95 text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] flex items-center justify-center transition-colors"
                    >
                      <Maximize2 size={15} />
                    </button>
                    <span className="text-[10px] font-mono text-[var(--text-muted)] bg-[var(--card-bg)]/95 border border-[var(--border)] rounded px-1.5 py-0.5">
                      {zoomPct}%
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="lg:col-span-1">
          <div className="card h-[520px] sm:h-[620px] overflow-y-auto">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Graph Summary</h3>
            <div className="space-y-4">
              {structureCounts.some((s) => s.n > 0) && (
                <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
                  <div className="text-xs font-bold text-[var(--accent)] mb-2">
                    Parsed case structure
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {structureCounts.map((s) => (
                      <div key={s.t} className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: TYPE_DOT[s.t] }}
                        />
                        {TYPE_LABEL[s.t]} · {s.n}
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-2 leading-relaxed">
                    Read from each exhibit's own text — what the document says, not what
                    the system assumes.
                  </p>
                </div>
              )}

              {correlations.length === 0 && (
                <div className="text-xs text-[var(--text-muted)]">
                  No hash correlations recorded for this case yet. Run{' '}
                  <strong>Re-correlate</strong> to check the exhibits for identical
                  SHA-256 digests.
                </div>
              )}
              {correlations.map((c) => {
                const a = evidence.find((e) => e.id === c.evidence_id)
                const b = evidence.find((e) => e.id === c.related_evidence_id)
                return (
                  <div key={c.id} className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
                    <div className="text-xs font-bold text-[var(--accent)] mb-1">
                      {c.correlation_type}
                    </div>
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
                  <div className="text-xs font-bold mb-2" style={{ color: TYPE_DOT.entity }}>
                    Observed Entities
                  </div>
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
                <div className="text-xs text-[var(--text-muted)] py-4">
                  Hash links appear here as soon as two exhibits share a digest.
                </div>
              )}
            </div>
            <div className="mt-6 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
              <h4 className="text-xs font-semibold text-[var(--text-muted)] uppercase mb-2">
                Reading the graph
              </h4>
              <div className="space-y-1.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
                <div>
                  <span className="text-[var(--accent)]">━</span> Correlation — line width
                  is the SHA-256 strength
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">┄</span> Observation —
                  entity seen with an exhibit
                </div>
                <div>
                  <span className="text-[var(--success)]">━</span> Structure — collected /
                  supports / applied / yields, parsed from the document text
                </div>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] mt-2.5 leading-relaxed">
                Every edge is derived from a verified attribute or from the exhibit's own
                words. Nothing on this canvas is invented; it is a reading aid for the
                investigator, not a finding.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
