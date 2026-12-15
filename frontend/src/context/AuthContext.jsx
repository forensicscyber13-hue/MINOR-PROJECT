import { createContext, useContext, useState, useEffect } from 'react'
import { authAPI } from '../services/api'
import { getToken, getUserJson, setSession, clearSession } from '../utils/session'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = getToken() // pins this tab to the browser-default session
    const raw = getUserJson()
    let parsed = null
    if (raw) {
      try { parsed = JSON.parse(raw) } catch { parsed = null }
    }

    // A stale session (e.g. written by an older build) can hold a token with an
    // empty user object. Re-fetch the profile so the UI never falls back to a
    // placeholder name while a valid token exists.
    const needsRefresh = !!t && (!parsed || !parsed.username)
    if (needsRefresh) {
      authAPI
        .me()
        .then((res) => {
          const fresh = res.data || {}
          if (fresh && fresh.username) {
            setSession(t, JSON.stringify(fresh))
            setUser(fresh)
          } else {
            setUser(parsed || null)
          }
        })
        .catch(() => {
          // Token is invalid or the API is unreachable — keep whatever we had.
          setUser(parsed || null)
        })
        .finally(() => setLoading(false))
      return
    }

    if (parsed && parsed.username) setUser(parsed)
    setLoading(false)
  }, [])

  // NOTE: no cross-tab logout broadcast — a second tab must be able to hold a
  // different account at the same time (that is the whole point of per-tab
  // sessions). Each tab's session ends on its own logout or 401.

  const login = (token, userData) => {
    setSession(token, JSON.stringify(userData))
    setUser(userData)
  }

  const logout = () => {
    clearSession() // this tab + the browser default when it is ours
    setUser(null)
    window.location.href = '/login'
  }

  const value = { user, loading, setUser, login, logout }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
