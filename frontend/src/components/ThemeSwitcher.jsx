import { useState } from 'react'
import { useTheme, THEMES } from '../context/ThemeContext'
import { Palette, Settings } from 'lucide-react'

export default function ThemeSwitcher() {
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const current = THEMES.find((t) => t.id === theme)

  return (
    <div className="relative inline-block">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--accent)] hover:text-[var(--bg)] transition-all"
        aria-label="Select theme"
      >
        <Palette className="w-4 h-4" />
        <span>{current?.label}</span>
        <Settings className="w-3 h-3 ml-1 opacity-50" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-48 bg-[var(--card-bg)] border border-[var(--border)] rounded-xl p-2 shadow-2xl z-50 animate-in fade-in slide-in-from-top-2">
          {THEMES.map((t) => (
            <button
              key={t.id}
              onClick={() => { setTheme(t.id); setOpen(false) }}
              className={`flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-all ${
                theme === t.id
                  ? 'bg-[var(--accent)] text-[var(--bg)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
              {theme === t.id && <span className="ml-auto text-[var(--bg)] bg-[var(--text-primary)] rounded-full px-2 py-0.5 text-[10px]">Active</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}