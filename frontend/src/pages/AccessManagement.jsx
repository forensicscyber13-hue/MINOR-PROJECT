import { useState, useEffect, useCallback } from 'react'
import {
  KeyRound, History, ArrowLeftRight, RefreshCw, Search, AlertTriangle,
  CheckCircle2, Users, ShieldCheck, Inbox, UserCheck, X,
} from 'lucide-react'
import {
  casesAPI, adminUsersAPI, submissionsAPI, assignmentsAPI,
} from '../services/api'
import { errorMessage } from '../utils/errors'
import { statusMeta } from '../utils/caseStatus'

/* =========================================================================
   Case Assignment & Access Management — Administrator only.

   The single dashboard from which the Administrator controls EVERY case
   permission: grant, revoke, re-assign and transfer access, and review the
   complete assignment history. Nothing here is hardcoded — access exists
   only where the Administrator has explicitly granted it, and the backend
   re-checks every action (only an Admin can call these endpoints).
   ========================================================================= */

const ACTION_LABELS = {
  assigned: 'Case assigned',
  granted: 'Access granted',
  revoked: 'Access revoked',
  transferred: 'Case transferred',
  modified: 'Assignment modified',
}

const ACTION_BADGES = {
  assigned: 'badge-valid',
  granted: 'badge-info',
  revoked: 'badge-warn',
  transferred: 'badge-info',
  modified: 'badge-info',
}

export default function AccessManagement() {
  const [cases, setCases] = useState([])
  const [users, setUsers] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [grantId, setGrantId] = useState('')
  const [transferFrom, setTransferFrom] = useState('')
  const [transferTo, setTransferTo] = useState('')
  const [histCase, setHistCase] = useState('')
  const [histInv, setHistInv] = useState('')

  const investigators = users.filter((u) => u.role === 'investigator' && u.is_active)
  const selected = cases.find((c) => c.id === selectedId) || null
  // Everyone who currently holds access: the primary assignee + shares.
  const holders = selected
    ? [...new Set([selected.assigned_to, ...(selected.shared_with_ids || [])].filter(Boolean))]
    : []
  const grantOptions = investigators.filter((u) => !holders.includes(u.id))
  const transferToOptions = investigators.filter(
    (u) => !holders.includes(u.id) || u.id === Number(transferFrom)
  )

  const load = useCallback(async () => {
    try {
      const [c, u, h] = await Promise.all([
        casesAPI.list(),
        adminUsersAPI.list(),
        assignmentsAPI.history().catch(() => ({ data: [] })),
      ])
      setCases(Array.isArray(c.data) ? c.data : [])
      setUsers(Array.isArray(u.data) ? u.data : [])
      setHistory(Array.isArray(h.data) ? h.data : [])
      setError('')
    } catch (e) {
      setError(errorMessage(e, 'Could not load assignment data.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const run = async (fn, okMsg) => {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await fn()
      await load()
      setSuccess(okMsg)
      return true
    } catch (e) {
      const detail = e.response?.data?.detail
      setError(typeof detail === 'string' ? detail : errorMessage(e, 'Action failed.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  const filtered = cases.filter((c) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      String(c.case_number || '').toLowerCase().includes(q) ||
      String(c.title || '').toLowerCase().includes(q) ||
      String(c.status || '').toLowerCase().includes(q) ||
      String(c.owner_username || '').toLowerCase().includes(q)
    )
  })

  const filteredHistory = history.filter((e) => {
    if (histCase && e.case_id !== Number(histCase)) return false
    if (histInv && e.investigator_id !== Number(histInv)) return false
    return true
  })

  const usernameOf = (id) => {
    const u = users.find((x) => x.id === id)
    return u ? u.username : `user #${id}`
  }

  const grant = async (mode) => {
    if (!selected || !grantId) return
    const uid = Number(grantId)
    const ok = await run(
      () => (mode === 'primary'
        ? submissionsAPI.assign(selected.id, uid)
        : submissionsAPI.share(selected.id, uid)),
      mode === 'primary'
        ? `${usernameOf(uid)} is now the primary investigator for ${selected.case_number}.`
        : `Access granted to ${usernameOf(uid)} for ${selected.case_number}.`
    )
    if (ok) setGrantId('')
  }

  const revoke = async (uid) => {
    if (!selected) return
    await run(
      () => submissionsAPI.unshare(selected.id, uid),
      `Access revoked for ${usernameOf(uid)} — every path closes immediately.`
    )
    setTransferFrom('')
    setTransferTo('')
  }

  const transfer = async () => {
    if (!selected || !transferFrom || !transferTo) return
    const ok = await run(
      () => assignmentsAPI.transfer({
        case_id: selected.id,
        from_user_id: Number(transferFrom),
        to_user_id: Number(transferTo),
      }),
      `Access to ${selected.case_number} transferred to ${usernameOf(Number(transferTo))}.`
    )
    if (ok) {
      setTransferFrom('')
      setTransferTo('')
    }
  }

  return (
    <div className="space-y-6">
      {/* ---- Header ---- */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Case Assignment &amp; Access Management
          </h1>
          <p className="text-[var(--text-muted)] mt-1">
            You control every case permission: grant, revoke, re-assign or transfer access at any
            time. Every case stays restricted until you explicitly grant it — each action is
            recorded in the assignment history below.
          </p>
        </div>
        <button onClick={load} className="btn-outline text-sm" disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 inline mr-1.5 -mt-0.5 ${loading ? 'animate-spin' : ''}`} />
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

      {/* ---- 1. Select a case ---- */}
      <div className="card overflow-hidden !p-0">
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] shrink-0">
            1 · Select a case
          </p>
          <div className="relative flex-1 max-w-sm ml-auto">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              className="input w-full !pl-9"
              placeholder="Search by case number, title or status…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search cases"
            />
          </div>
          <span className="hidden sm:block text-xs text-[var(--text-muted)] shrink-0">
            {filtered.length} of {cases.length}
          </span>
        </div>
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-[var(--bg)]">
              <tr>
                <th className="table-header">Case Number</th>
                <th className="table-header">Title</th>
                <th className="table-header">Status</th>
                <th className="table-header">Investigator Access</th>
                <th className="table-header w-24">Select</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="table-cell text-center py-10">
                    <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)] mr-2 -mt-1" />
                    Loading cases…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-cell">
                    <div className="py-10 text-center">
                      <Inbox className="w-8 h-8 mx-auto text-[var(--text-muted)] opacity-50" />
                      <p className="mt-2 text-sm text-[var(--text-secondary)]">
                        {query ? 'No cases match your search' : 'No cases yet'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const m = statusMeta(c.status)
                  const access = [...new Set([c.assigned_to, ...(c.shared_with_ids || [])].filter(Boolean))]
                  const isSel = c.id === selectedId
                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-[var(--bg-elevated)] transition-colors ${isSel ? 'bg-[var(--nav-active-bg)]' : ''}`}
                    >
                      <td className="table-cell font-mono text-xs text-[var(--accent)] whitespace-nowrap">
                        {c.case_number}
                      </td>
                      <td className="table-cell max-w-[260px]">
                        <span className="block truncate text-[var(--text-primary)]">{c.title}</span>
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${m.badge}`}>{m.label}</span>
                      </td>
                      <td className="table-cell text-xs text-[var(--text-muted)]">
                        {access.length === 0 ? (
                          <span className="badge badge-warn">Restricted — none</span>
                        ) : (
                          <span className="badge badge-valid">
                            {access.length} investigator{access.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </td>
                      <td className="table-cell">
                        <button
                          onClick={() => {
                            setSelectedId(isSel ? null : c.id)
                            setGrantId('')
                            setTransferFrom('')
                            setTransferTo('')
                          }}
                          className="btn-outline text-xs py-1.5"
                          aria-label={isSel ? 'Deselect case' : 'Select case'}
                        >
                          {isSel ? 'Selected' : 'Select'}
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---- 2. Manage access for the selected case ---- */}
      {selected && (
        <div className="card">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            <KeyRound className="w-3.5 h-3.5" /> 2 · Access for {selected.case_number}
            <span className="normal-case font-normal tracking-normal truncate">
              — {selected.title}
            </span>
          </p>

          {/* Current holders */}
          <div className="rounded-lg border border-[var(--border)] p-3.5 mb-4">
            <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Current access ({holders.length})
            </p>
            {holders.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No investigator can reach this case — it is visible to you alone until you grant
                access below.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {holders.map((uid) => (
                  <li
                    key={uid}
                    className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-xs text-[var(--text-primary)] mono truncate">
                        {usernameOf(uid)}
                      </span>
                      {selected.assigned_to === uid && (
                        <span className="badge badge-info">Primary</span>
                      )}
                    </span>
                    <button
                      className="btn-outline text-[11px] py-1 px-2"
                      disabled={busy}
                      onClick={() => revoke(uid)}
                      aria-label={`Revoke access for ${usernameOf(uid)}`}
                    >
                      Revoke
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Grant access */}
          <div className="rounded-lg border border-[var(--border)] p-3.5 mb-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] mb-2">
              <ShieldCheck className="w-3.5 h-3.5" /> Grant access to an investigator
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                className="input flex-1"
                value={grantId}
                onChange={(e) => setGrantId(e.target.value)}
                aria-label="Select investigator to grant"
              >
                <option value="">Select an investigator…</option>
                {grantOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.username} ({u.email})
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <button
                  className="btn-primary text-sm py-2.5"
                  disabled={busy || !grantId}
                  onClick={() => grant('share')}
                  aria-label="Grant access"
                >
                  <UserCheck className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                  Grant Access
                </button>
                <button
                  className="btn-outline text-sm py-2.5"
                  disabled={busy || !grantId}
                  onClick={() => grant('primary')}
                  aria-label="Assign as primary investigator"
                  title="Make this investigator the primary assignee of the case"
                >
                  Assign as Primary
                </button>
              </div>
            </div>
            {grantOptions.length === 0 && (
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                Every active investigator already has access to this case.
              </p>
            )}
          </div>

          {/* Transfer access */}
          <div className="rounded-lg border border-[var(--border)] p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] mb-2">
              <ArrowLeftRight className="w-3.5 h-3.5" /> Transfer access between investigators
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                className="input flex-1"
                value={transferFrom}
                onChange={(e) => {
                  setTransferFrom(e.target.value)
                  setTransferTo('')
                }}
                aria-label="Transfer from investigator"
                disabled={holders.length === 0}
              >
                <option value="">
                  {holders.length === 0 ? 'No current access to transfer' : 'From…'}
                </option>
                {holders.map((uid) => (
                  <option key={uid} value={uid}>
                    {usernameOf(uid)}
                  </option>
                ))}
              </select>
              <select
                className="input flex-1"
                value={transferTo}
                onChange={(e) => setTransferTo(e.target.value)}
                aria-label="Transfer to investigator"
                disabled={!transferFrom}
              >
                <option value="">{transferFrom ? 'To…' : 'Select “From” first'}</option>
                {transferToOptions
                  .filter((u) => u.id !== Number(transferFrom))
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.username} ({u.email})
                    </option>
                  ))}
              </select>
              <button
                className="btn-primary text-sm py-2.5"
                disabled={busy || !transferFrom || !transferTo}
                onClick={transfer}
                aria-label="Transfer access"
              >
                <ArrowLeftRight className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                Transfer
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[var(--text-muted)]">
              The losing investigator is blocked immediately; the grant moves to the selected
              investigator and both are notified.
            </p>
          </div>
        </div>
      )}

      {/* ---- 3. Complete assignment history ---- */}
      <div className="card overflow-hidden !p-0">
        <div className="flex flex-wrap items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] shrink-0">
            <History className="w-3.5 h-3.5" /> 3 · Assignment history
          </p>
          <select
            className="input !w-auto text-xs ml-auto"
            value={histCase}
            onChange={(e) => setHistCase(e.target.value)}
            aria-label="Filter history by case"
          >
            <option value="">All cases</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.case_number}
              </option>
            ))}
          </select>
          <select
            className="input !w-auto text-xs"
            value={histInv}
            onChange={(e) => setHistInv(e.target.value)}
            aria-label="Filter history by investigator"
          >
            <option value="">All investigators</option>
            {investigators.map((u) => (
              <option key={u.id} value={u.id}>
                {u.username}
              </option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-[var(--bg)]">
              <tr>
                <th className="table-header">When</th>
                <th className="table-header">Action</th>
                <th className="table-header">Case</th>
                <th className="table-header">Investigator</th>
                <th className="table-header">Administrator</th>
                <th className="table-header">Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="table-cell text-center py-10">
                    <RefreshCw className="w-5 h-5 inline animate-spin text-[var(--accent)] mr-2 -mt-1" />
                    Loading history…
                  </td>
                </tr>
              ) : filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-cell">
                    <div className="py-10 text-center">
                      <Users className="w-8 h-8 mx-auto text-[var(--text-muted)] opacity-50" />
                      <p className="mt-2 text-sm text-[var(--text-secondary)]">
                        No assignment actions recorded yet
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        Grants, revocations and transfers appear here the moment you perform them.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredHistory.map((e) => (
                  <tr key={e.id} className="hover:bg-[var(--bg-elevated)] transition-colors">
                    <td className="table-cell font-mono text-xs text-[var(--text-muted)] whitespace-nowrap">
                      {e.created_at ? new Date(e.created_at).toLocaleString() : '—'}
                    </td>
                    <td className="table-cell">
                      <span className={`badge ${ACTION_BADGES[e.action] || 'badge-info'}`}>
                        {ACTION_LABELS[e.action] || e.action}
                      </span>
                    </td>
                    <td className="table-cell font-mono text-xs text-[var(--accent)] whitespace-nowrap">
                      {e.case_number}
                    </td>
                    <td className="table-cell text-xs text-[var(--text-secondary)] mono">
                      {e.investigator_username}
                    </td>
                    <td className="table-cell text-xs text-[var(--text-secondary)] mono">
                      {e.admin_username}
                    </td>
                    <td className="table-cell text-xs text-[var(--text-muted)] max-w-[260px]">
                      <span className="block truncate">{e.note || '—'}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
