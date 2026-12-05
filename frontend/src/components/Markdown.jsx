import React from 'react'

// Minimal markdown renderer for AI-generated summaries.
// Supports: headings (#..######), bold (**), italic (*), inline code (`),
// unordered/ordered lists, horizontal rules (---), and multi-line paragraphs /
// list items (lazy continuation). Avoids dangerouslySetInnerHTML.

function inline(text, keyPrefix) {
  const parts = []
  const regex = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g
  let last = 0
  let m
  let i = 0
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    const tok = m[0]
    const k = `${keyPrefix}-${i++}`
    if (tok.startsWith('**')) {
      parts.push(
        <strong key={k} className="text-[var(--text-primary)] font-semibold">
          {tok.slice(2, -2)}
        </strong>
      )
    } else if (tok.startsWith('`')) {
      parts.push(
        <code
          key={k}
          className="px-1 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--accent)] text-[0.9em] break-all"
        >
          {tok.slice(1, -1)}
        </code>
      )
    } else {
      parts.push(
        <em key={k} className="text-[var(--text-secondary)] italic">
          {tok.slice(1, -1)}
        </em>
      )
    }
    last = m.index + tok.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

// Join a wrapped continuation onto the text before it. A trailing hyphen is a
// soft break inside a word ("evid-"/"ence" -> "evidence"); otherwise use a
// space so wrapped prose reads naturally.
function joinWrapped(prev, next) {
  if (!prev) return next
  if (!next) return prev
  if (/-[A-Za-z]$/.test(prev)) return prev.slice(0, -1) + next
  return `${prev} ${next}`
}

export default function Markdown({ text }) {
  if (!text) return null

  const lines = String(text).replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  let list = [] // current list items (strings, may span several source lines)
  let ordered = false
  let para = [] // current paragraph lines

  const flushList = () => {
    if (!list.length) return
    const items = list
    const isOrdered = ordered
    list = []
    const key = blocks.length
    blocks.push(
      isOrdered ? (
        <ol key={`ol-${key}`} className="list-decimal pl-5 space-y-1 mb-2">
          {items.map((it, i) => (
            <li key={i}>{inline(it, `ol-${key}-${i}`)}</li>
          ))}
        </ol>
      ) : (
        <ul key={`ul-${key}`} className="list-disc pl-5 space-y-1 mb-2">
          {items.map((it, i) => (
            <li key={i}>{inline(it, `ul-${key}-${i}`)}</li>
          ))}
        </ul>
      )
    )
  }

  const flushPara = () => {
    if (!para.length) return
    const content = para.join(' ')
    para = []
    blocks.push(
      <p key={`p-${blocks.length}`} className="mb-2">
        {inline(content, `p-${blocks.length}`)}
      </p>
    )
  }

  const flushAll = () => {
    flushPara()
    flushList()
  }

  lines.forEach((raw) => {
    const line = raw.trim()

    // Blank line separates blocks.
    if (!line) {
      flushAll()
      return
    }

    // Horizontal rule.
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushAll()
      blocks.push(<hr key={`hr-${blocks.length}`} className="border-[var(--border)] my-3" />)
      return
    }

    // Heading.
    const h = line.match(/^(#{1,6})\s+(.*)$/)
    if (h) {
      flushAll()
      const cls = h[1].length <= 2 ? 'text-base' : 'text-sm'
      blocks.push(
        <p key={`h-${blocks.length}`} className={`font-bold text-[var(--accent)] mt-3 mb-1 ${cls}`}>
          {inline(h[2], `h-${blocks.length}`)}
        </p>
      )
      return
    }

    // Unordered list item.
    const ul = line.match(/^[-*+]\s+(.*)$/)
    if (ul) {
      flushPara()
      if (list.length && !ordered) {
        // Same list continues.
        list.push(ul[1])
      } else {
        flushList()
        ordered = false
        list = [ul[1]]
      }
      return
    }

    // Ordered list item.
    const ol = line.match(/^\d+[.)]\s+(.*)$/)
    if (ol) {
      flushPara()
      if (list.length && ordered) {
        list.push(ol[1])
      } else {
        flushList()
        ordered = true
        list = [ol[1]]
      }
      return
    }

    // Plain line: lazy continuation of the open list item, otherwise a
    // paragraph line. This is what keeps hard-wrapped AI output from being
    // chopped into fragments mid-sentence.
    if (list.length) {
      list[list.length - 1] = joinWrapped(list[list.length - 1], line)
      return
    }
    para.push(line)
  })

  flushAll()

  return (
    <div className="text-sm text-[var(--text-secondary)] leading-relaxed break-words">
      {blocks}
    </div>
  )
}
