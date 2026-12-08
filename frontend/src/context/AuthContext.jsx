import { createContext, useContext, useState, useEffect } from 'react'
import { authAPI } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const u = localStorage.getItem('user')
    const t = localStorage.getItem('token')
    let parsed = null
    if (u) {
      try { parsed = JSON.parse(u) } catch { parsed = null }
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
            localStorage.setItem('user', JSON.stringify(fresh))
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

  const login = (token, userData) => {
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(userData))
    setUser(userData)
  }

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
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
