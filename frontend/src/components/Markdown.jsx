import React from 'react'

// Minimal markdown renderer for AI-generated summaries.
// Supports: headings (#..######), bold (**), italic (*), inline code (`),
// unordered/ordered lists, and horizontal rules (---). Avoids dangerouslySetInnerHTML.
function inline(text, keyPrefix) {
  const parts = []
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g
  let last = 0
  let m
  let i = 0
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    const tok = m[0]
    const k = `${keyPrefix}-${i++}`
    if (tok.startsWith('**')) {
      parts.push(
        <strong key={k} className="text-slate-100 font-semibold">{tok.slice(2, -2)}</strong>
      )
    } else if (tok.startsWith('`')) {
      parts.push(
        <code key={k} className="px-1 py-0.5 rounded bg-[var(--bg-elevated)] text-accent text-[0.9em] break-all">
          {tok.slice(1, -1)}
        </code>
      )
    } else {
      parts.push(<em key={k} className="text-slate-200 italic">{tok.slice(1, -1)}</em>)
    }
    last = m.index + tok.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

export default function Markdown({ text }) {
  if (!text) return null

  const lines = String(text).split(/\r?\n/)
  const blocks = []
  let list = []

  const flushList = () => {
    if (!list.length) return
    const items = list
    list = []
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="list-disc pl-5 space-y-1 mb-2">
        {items.map((it, i) => (
          <li key={i}>{inline(it, `li-${blocks.length}-${i}`)}</li>
        ))}
      </ul>
    )
  }

  lines.forEach((raw) => {
    const line = raw.trim()
    if (!line) {
      flushList()
      return
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushList()
      blocks.push(<hr key={`hr-${blocks.length}`} className="border-slate-700 my-3" />)
      return
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/)
    if (h) {
      flushList()
      const cls = h[1].length <= 2 ? 'text-base' : 'text-sm'
      blocks.push(
        <p key={`h-${blocks.length}`} className={`font-bold text-accent mt-3 mb-1 ${cls}`}>
          {inline(h[2], `h-${blocks.length}`)}
        </p>
      )
      return
    }
    const li = line.match(/^[-*+]\s+(.*)$/) || line.match(/^\d+[.)]\s+(.*)$/)
    if (li) {
      list.push(li[1])
      return
    }
    flushList()
    blocks.push(
      <p key={`p-${blocks.length}`} className="mb-2">{inline(line, `p-${blocks.length}`)}</p>
    )
  })
  flushList()

  return <div className="text-sm text-slate-300 leading-relaxed break-words">{blocks}</div>
}
