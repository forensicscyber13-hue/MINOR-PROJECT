import { useState, useEffect, useRef } from 'react'
import { useTheme, THEMES } from '../context/ThemeContext'
import { Palette, Check } from 'lucide-react'

export default function ThemeSwitcher() {
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const btnRef = useRef(null)
  const current = THEMES.find((t) => t.id === theme)

  // Close on outside click or Escape so the menu can never trap the user.
  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        btnRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={btnRef}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] transition-colors"
        aria-label={`Select theme. Current theme: ${current?.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Palette className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
        <span className="hidden md:inline">{current?.label}</span>
        <span className="md:hidden" aria-hidden="true">{current?.icon}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Themes"
          className="absolute right-0 mt-2 w-52 rounded-xl border border-[var(--border)] bg-[var(--card-bg)] p-1.5 shadow-2xl z-50"
        >
          <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Theme
          </p>
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="menuitemradio"
              aria-checked={theme === t.id}
              onClick={() => { setTheme(t.id); setOpen(false); btnRef.current?.focus() }}
              className={`flex w-full items-center gap-2.5 px-2.5 py-2 text-sm rounded-lg transition-colors ${
                theme === t.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span aria-hidden="true">{t.icon}</span>
              <span>{t.label}</span>
              {theme === t.id && <Check className="w-3.5 h-3.5 ml-auto" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
