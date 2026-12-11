import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme, THEMES } from '../context/ThemeContext'
import { usersAPI } from '../services/api'
import { errorMessage } from '../utils/errors'
import { Settings as SettingsIcon, Shield, Key, FileText, Trash2, User, Lock, CheckCircle } from 'lucide-react'
import EmptyState from '../components/EmptyState'
import FormInput from '../components/FormInput'

const SETTINGS_SECTIONS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'api-keys', label: 'API Keys', icon: Key },
  { id: 'preferences', label: 'Preferences', icon: SettingsIcon },
  { id: 'data-deletion', label: 'Data & Privacy', icon: Shield },
]

export default function Settings() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const [activeSection, setActiveSection] = useState('profile')
  const [loading, setLoading] = useState(true)
  const [userData, setUserData] = useState(null)

  useEffect(() => {
    usersAPI.getMe()
      .then((res) => setUserData(res.data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="flex flex-col items-center justify-center min-h-[400px] py-20 text-center"><div className="w-8 h-8 border-4 border-[var(--bg-elevated)] border-t-[var(--accent)] rounded-full animate-spin mb-4" /><p className="text-[var(--text-muted)]">Loading settings…</p></div>

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Manage your profile, API keys, preferences and privacy.
        </p>
      </div>

      {/* Section tabs */}
      <div
        className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 border-b border-[var(--border)]"
        role="tablist"
        aria-label="Settings sections"
      >
        {SETTINGS_SECTIONS.map((s) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={activeSection === s.id}
            onClick={() => setActiveSection(s.id)}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-t-lg text-sm font-medium whitespace-nowrap transition-all duration-200 border-b-2 -mb-px ${
              activeSection === s.id
                ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--nav-active-bg)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <s.icon className="w-4 h-4 shrink-0" />
            <span>{s.label}</span>
          </button>
        ))}
      </div>

      <div>
        {activeSection === 'profile' && <ProfileSection user={userData} onUpdated={setUserData} />}
        {activeSection === 'api-keys' && <ApiKeysSection />}
        {activeSection === 'preferences' && <PreferencesSection theme={theme} setTheme={setTheme} />}
        {activeSection === 'data-deletion' && <DataDeletionSection user={user} />}
      </div>
    </div>
  )
}

// Profile Section
function ProfileSection({ user, onUpdated }) {
  const [form, setForm] = useState({ companyName: '', jobTitle: '', phone: '' })
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    if (user) {
      setForm({
        companyName: user.company_name || '',
        jobTitle: user.job_title || '',
        phone: user.phone || '',
      })
    }
  }, [user])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setStatus('')
    try {
      const res = await usersAPI.updateMe({
        company_name: form.companyName || undefined,
        job_title: form.jobTitle || undefined,
        phone: form.phone || undefined,
      })
      if (onUpdated) onUpdated(res.data)
      setStatus('Profile updated successfully.')
    } catch (err) {
      setStatus(errorMessage(err, 'Failed to update profile.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-bold text-[var(--text-primary)]">Profile</h2>
      <p className="text-[var(--text-muted)] mb-6">Manage your account information.</p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="card">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Personal Information</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormInput
                label="Username"
                name="username"
                value={user?.username || ''}
                onChange={() => {}}
                disabled
              />
              <FormInput
                label="Email"
                name="email"
                value={user?.email || ''}
                onChange={() => {}}
                disabled
              />
              <FormInput
                label="Role"
                name="role"
                value={user?.role || ''}
                onChange={() => {}}
                disabled
              />
              <FormInput
                label="Company / Organization"
                name="companyName"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              />
              <FormInput
                label="Job Title"
                name="jobTitle"
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
              />
              <FormInput
                label="Phone"
                type="tel"
                name="phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full btn-primary disabled:opacity-50 disabled:pointer-events-none"
              >
                {loading ? 'Saving…' : 'Save Changes'}
              </button>
              {status && (
                <p className={`mt-2 text-xs ${status.includes('successfully') ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                  {status}
                </p>
              )}
            </form>
          </div>
        </div>

        <div className="lg:col-span-1">
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Account</h3>
            <div className="space-y-3">
              <div className="text-xs text-[var(--text-muted)]">
                <p className="font-semibold text-[var(--text-primary)]">Username</p>
                <p>{user?.username}</p>
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                <p className="font-semibold text-[var(--text-primary)]">Email</p>
                <p>{user?.email}</p>
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                <p className="font-semibold text-[var(--text-primary)]">Role</p>
                <p>{user?.role}</p>
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                <p className="font-semibold text-[var(--text-primary)]">Verified</p>
                <p>{user?.is_verified ? 'Yes' : 'No'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// API Keys Section
function ApiKeysSection() {
  const [keys, setKeys] = useState([])
  const [loading, setLoading] = useState(true)
  const [newKeyName, setNewKeyName] = useState('')
  const [createdKey, setCreatedKey] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    usersAPI.listApiKeys()
      .then((res) => setKeys(res.data || []))
      .catch(() => setKeys([]))
      .finally(() => setLoading(false))
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await usersAPI.createApiKey({ name: newKeyName })
      setCreatedKey(res.data)
      // Refetch so the row carries its id from APIKeyOut (the creation
      // response historically had no id, which broke the delete button).
      const list = await usersAPI.listApiKeys()
      setKeys(Array.isArray(list.data) ? list.data : [])
      setNewKeyName('')
    } catch (err) {
      setError(errorMessage(err, 'Failed to create API key.'))
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this API key?')) return
    try {
      await usersAPI.deleteApiKey(id)
      setKeys(keys.filter((k) => k.id !== id))
    } catch (err) {
      setError(errorMessage(err, 'Failed to delete API key.'))
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-bold text-[var(--text-primary)]">API Keys</h2>
      <p className="text-[var(--text-muted)] mb-6">Manage your API keys for programmatic access to the EvidenceFusion AI API.</p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="card">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Create API Key</h3>
            {createdKey && (
              <div className="mb-4 rounded-lg bg-[var(--success-soft)] border border-[var(--success)] p-4">
                <p className="text-xs text-[var(--text-success)] font-mono mb-2 break-all">{createdKey.key}</p>
                <p className="text-[var(--text-muted)] text-xs">Copy this key now. It won't be shown again.</p>
              </div>
            )}
            <form onSubmit={handleCreate} className="space-y-3">
              <FormInput
                label="Key Name"
                name="name"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                required
                placeholder="e.g. Production API"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full btn-primary disabled:opacity-50 disabled:pointer-events-none"
              >
                {loading ? 'Creating…' : 'Create API Key'}
              </button>
              {error && <p className="text-xs text-[var(--danger)] mt-2">{error}</p>}
            </form>
          </div>

          <div className="card mt-6">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Existing Keys</h3>
            {loading ? (
              <div className="flex flex-col items-center justify-center py-10 text-center"><div className="w-8 h-8 border-4 border-[var(--bg-elevated)] border-t-[var(--accent)] rounded-full animate-spin mb-4" /><p className="text-[var(--text-muted)]">Loading keys…</p></div>
            ) : keys.length === 0 ? (
              <EmptyState type="default" title="No API keys" subtitle="Create your first API key above." />
            ) : (
              <div className="space-y-3">
                {keys.map((k) => (
                  <div key={k.id} className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">{k.name}</span>
                      <span className="text-[var(--text-muted)] text-[10px]">{k.is_active ? 'Active' : 'Inactive'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-[var(--text-secondary)] break-all">{k.key_prefix}…</span>
                      <button
                        onClick={() => handleDelete(k.id)}
                        className="text-xs text-[var(--danger)] hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-1">
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">About API Keys</h3>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              API keys allow you to access the EvidenceFusion AI API programmatically. Store your key securely — it is shown only once.
            </p>
            <div className="mt-4 p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)]">
              <p className="text-[var(--text-muted)] text-[10px] uppercase tracking-wider mb-2">Security</p>
              <p className="text-[var(--text-secondary)] text-xs">
                Never share your API key. If compromised, delete it immediately and create a new one.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// Preferences Section
function PreferencesSection({ theme, setTheme }) {
  const [form, setForm] = useState({ theme, language: 'en', emailNotifications: true })
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('')

  // Load what is actually stored server-side so the toggle reflects reality
  // (previously it was hardcoded to true and re-reset on every theme change).
  useEffect(() => {
    let alive = true
    usersAPI.getPreferences()
      .then((res) => {
        if (!alive || !res.data) return
        setForm((f) => ({
          ...f,
          language: res.data.language || f.language,
          emailNotifications: res.data.email_notifications !== false,
        }))
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  useEffect(() => {
    setForm((f) => ({ ...f, theme }))
  }, [theme])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setStatus('')
    try {
      // Backend schema uses snake_case — `emailNotifications` would be
      // silently ignored and the toggle would never persist.
      const res = await usersAPI.updatePreferences({
        theme: form.theme,
        language: form.language,
        email_notifications: form.emailNotifications,
      })
      setTheme(res.data.theme)
      setStatus('Preferences saved successfully.')
    } catch (err) {
      setStatus(errorMessage(err, 'Failed to save preferences.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-bold text-[var(--text-primary)]">Preferences</h2>
      <p className="text-[var(--text-muted)] mb-6">Customize your EvidenceFusion AI experience.</p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="card">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Theme</h3>
            <p className="text-[var(--text-muted)] text-xs mb-4">Choose the visual theme for the platform.</p>
            <div className="grid grid-cols-2 gap-3">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setForm((f) => ({ ...f, theme: t.id }))
                    setTheme(t.id)
                  }}
                  className={`flex items-center gap-2 p-3 rounded-lg border transition-all ${
                    form.theme === t.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] hover:border-[var(--border)]'
                  }`}
                >
                  <span>{t.icon}</span>
                  <span className="text-xs text-[var(--text-secondary)]">{t.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-1">
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Notifications</h3>
            <div className="space-y-4">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.emailNotifications}
                  onChange={(e) => setForm((f) => ({ ...f, emailNotifications: e.target.checked }))}
                  className="rounded bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--accent)] focus:ring-0"
                />
                <span className="text-[var(--text-secondary)] text-sm">Email notifications</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <button
        onClick={handleSubmit}
        disabled={loading}
        className="w-full btn-primary disabled:opacity-50 disabled:pointer-events-none"
      >
        {loading ? 'Saving…' : 'Save Preferences'}
      </button>
      {status && (
        <p className={`mt-2 text-xs ${status.includes('successfully') ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
          {status}
        </p>
      )}
    </div>
  )
}

// Data Deletion Section
function DataDeletionSection({ user }) {
  const navigate = useNavigate()
  return (
    <div className="space-y-6">
      <h2 className="text-lg font-bold text-[var(--text-primary)]">Data &amp; Privacy</h2>
      <p className="text-[var(--text-muted)] mb-6">Manage your data and privacy settings.</p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="card">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Delete Account</h3>
            <p className="text-[var(--text-muted)] text-sm mb-4">
              Permanently delete your account and anonymize your personal data. This action cannot be undone.
            </p>
            <button
              onClick={() => navigate('/delete-account')}
              className="w-full btn-danger"
            >
              Delete My Account
            </button>
          </div>

          <div className="card mt-6">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Data Deletion Requests</h3>
            <p className="text-[var(--text-muted)] text-sm mb-4">
              Submit a formal request to delete your data. We will review and process it according to our retention policies.
            </p>
            <button
              onClick={() => navigate('/data-deletion')}
              className="w-full btn-outline"
            >
              Submit Data Deletion Request
            </button>
          </div>
        </div>

        <div className="lg:col-span-1">
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-4">Account Status</h3>
            <div className="space-y-3 text-xs text-[var(--text-muted)]">
              <div className="flex justify-between">
                <span>Username</span>
                <span className="font-mono text-[var(--text-secondary)]">{user?.username}</span>
              </div>
              <div className="flex justify-between">
                <span>Email Verified</span>
                <span className="font-mono text-[var(--text-secondary)]">{user?.is_verified ? 'Yes' : 'No'}</span>
              </div>
              <div className="flex justify-between">
                <span>Role</span>
                <span className="font-mono text-[var(--text-secondary)]">{user?.role}</span>
              </div>
              <div className="flex justify-between">
                <span>Account Created</span>
                <span className="font-mono text-[var(--text-secondary)]">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}