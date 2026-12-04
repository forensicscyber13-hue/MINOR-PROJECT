import { useNavigate, useLocation } from 'react-router-dom'

export default function NavLink({ to, icon: Icon, label, active }) {
  const nav = useNavigate()
  const location = useLocation()
  const isActive = active || location.pathname === to

  return (
    <button
      onClick={() => nav(to)}
      className={`flex items-center gap-3 w-full px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 ${
        isActive
          ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)] border-r-2 border-[var(--nav-active-border)]'
          : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
      }`}
    >
      <Icon className="w-5 h-5" />
      <span>{label}</span>
    </button>
  )
}