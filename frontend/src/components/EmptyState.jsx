import { Shield, FileText, Activity, Network, Settings } from 'lucide-react'

const ICONS = {
  default: Shield,
  cases: FileText,
  evidence: Shield,
  antiTrace: Shield,
  threatReplay: Activity,
  evidenceFusion: Network,
  investigation: Settings,
  audit: Settings,
}

export default function EmptyState({ type = 'default', title, subtitle, action, actionLabel }) {
  const Icon = ICONS[type] || ICONS.default

  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="w-16 h-16 mb-4 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center border border-[var(--border)]/50">
        <Icon className="w-7 h-7 text-[var(--text-muted)]" />
      </div>
      <h3 className="text-lg font-semibold text-[var(--text-primary)]">{title || 'No data available'}</h3>
      {subtitle && (
        <p className="text-[var(--text-muted)] max-w-md mt-2">{subtitle}</p>
      )}
      {action && actionLabel && (
        <button
          onClick={action}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2 text-[var(--bg)] text-sm font-semibold shadow-sm hover:[background-color:var(--accent-hover)] transition-all"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}