import { useState, useEffect, useCallback } from 'react'
import {
  Users,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
} from 'lucide-react'
import { adminUsersAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { useAuth } from '../context/AuthContext'

const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString() : '—')

export default function Investigators() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminUsersAPI.list()
      setUsers(Array.isArray(res.data) ? res.data : [])
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Could not load accounts.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const patch = async (u, data, label) => {
    setBusyId(u.id)
    setError('')
    setSuccess('')
    try {
      await adminUsersAPI.update(u.id, data)
      setSuccess(`${u.username}: ${label}.`)
      load()
    } catch (e) {
      const detail = e.response?.data?.detail
      setError(typeof detail === 'string' ? detail : errorMessage(e, 'Update failed.'))
    } finally {
      setBusyId(null)
    }
  }

  const filtered = users.filter((u) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    )
  })

  const admins = users.filter((u) => u.role === 'admin' && u.is_active).length
  const investigators = users.filter((u) => u.role === 'investigator').length

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Investigator Management
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            Two roles exist: <span className="text-[var(--text-primary)]">Administrator</span> and
            <span className="text-[var(--text-primary)]"> Investigator</span>. Activate, deactivate
            or move accounts between them — every change is written to the audit log.
          </p>
        </div>
        <button onClick={load} className="btn-outline text-sm" disabled={loading}>
          <RefreshCw className={`w-4 h-4 inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div role="status" className="flex items-start gap-2.5 rounded-lg border border-[var(--success)] bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card card-hover">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Administrators
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[var(--accent)]">
            {loading ? '–' : admins}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">Full forensic workspace</p>
        </div>
        <div className="card card-hover">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Investigators
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[var(--info)]">
            {loading ? '–' : investigators}
          </p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">Submit &amp; track cases</p>
        </div>
        <div className="card card-hover">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Viewer Role
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[var(--text-muted)]">Removed</p>
          <p className="mt-1.5 text-xs text-[var(--text-muted)]">No longer exists anywhere</p>
        </div>
      </div>

      <div className="card overflow-hidden !p-0">
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              className="input w-full !pl-9"
              placeholder="Search by username, email or role…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search accounts"
            />
          </div>
          <span className="hidden sm:block text-xs text-[var(--text-muted)] shrink-0">
            {filtered.length} of {users.length}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="table-header">User</th>
                <th className="table-header">Role</th>
                <th className="table-header">Status</th>
                <th className="table-header">Cases Owned</th>
                <th className="table-header">Joined</th>
                <th className="table-header w-56">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="table-cell text-center py-10">
                    <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)] mr-2 -mt-1" />
                    Loading accounts…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-cell">
                    <div className="py-14 text-center">
                      <Users className="w-9 h-9 mx-auto text-[var(--text-muted)] opacity-50" />
                      <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                        No accounts match your search
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const isSelf = me && u.id === me.id
                  const busy = busyId === u.id
                  return (
                    <tr key={u.id} className="hover:bg-[var(--bg-elevated)] transition-colors">
                      <td className="table-cell">
                        <span className="block text-[var(--text-primary)]">
                          {u.username}
                          {isSelf && (
                            <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">(you)</span>
                          )}
                        </span>
                        <span className="block text-[11px] text-[var(--text-muted)] mono truncate max-w-[220px]">
                          {u.email}
                        </span>
                      </td>
                      <td className="table-cell">
                        <span
                          className={`badge ${u.role === 'admin' ? 'badge-valid' : 'badge-info'}`}
                        >
                          {u.role === 'admin' ? (
                            <ShieldCheck className="w-3 h-3 inline mr-1 -mt-0.5" />
                          ) : (
                            <Users className="w-3 h-3 inline mr-1 -mt-0.5" />
                          )}
                          {u.role}
                        </span>
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${u.is_active ? 'badge-valid' : 'badge-invalid'}`}>
                          {u.is_active ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className="table-cell text-xs text-[var(--text-secondary)]">
                        <FolderOpen className="w-3 h-3 inline mr-1 -mt-0.5 text-[var(--text-muted)]" />
                        {u.cases_owned ?? 0}
                      </td>
                      <td className="table-cell font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {fmt(u.created_at)}
                      </td>
                      <td className="table-cell">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            className="btn-outline text-xs py-1.5 px-2.5"
                            disabled={busy || isSelf}
                            title={
                              isSelf
                                ? 'You cannot change your own account here'
                                : u.is_active
                                  ? 'Deactivate this account'
                                  : 'Reactivate this account'
                            }
                            onClick={() =>
                              patch(
                                u,
                                { is_active: !u.is_active },
                                u.is_active ? 'deactivated' : 'activated'
                              )
                            }
                          >
                            {u.is_active ? (
                              <>
                                <UserX className="w-3 h-3 inline mr-1 -mt-0.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3 h-3 inline mr-1 -mt-0.5" />
                                Activate
                              </>
                            )}
                          </button>
                          {!isSelf && (
                            <button
                              className="btn-outline text-xs py-1.5 px-2.5"
                              disabled={busy}
                              title={
                                u.role === 'admin'
                                  ? 'Move to investigator role'
                                  : 'Promote to administrator'
                              }
                              onClick={() =>
                                patch(
                                  u,
                                  { role: u.role === 'admin' ? 'investigator' : 'admin' },
                                  `role -> ${u.role === 'admin' ? 'investigator' : 'admin'}`
                                )
                              }
                            >
                              {u.role === 'admin' ? 'Demote' : 'Promote'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
