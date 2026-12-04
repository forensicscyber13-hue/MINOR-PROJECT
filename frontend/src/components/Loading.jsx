import { Loader2 } from 'lucide-react'

export function Loading({ message = 'Loading…', className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 py-8 text-center ${className}`}>
      <Loader2 className="w-8 h-8 text-[var(--accent)] animate-spin" />
      <p className="text-sm text-[var(--text-muted)]">{message}</p>
    </div>
  )
}

export function PageLoading() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] py-20 text-center">
      <Loader2 className="w-10 h-10 text-[var(--accent)] animate-spin mb-3" />
      <p className="text-[var(--text-muted)]">Loading…</p>
    </div>
  )
}