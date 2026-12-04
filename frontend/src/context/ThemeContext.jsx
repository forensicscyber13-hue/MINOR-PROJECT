import { createContext, useContext, useState, useEffect } from 'react'

const THEMES = [
  { id: 'forensic-dark', label: 'Forensic Dark', icon: '🛡️' },
  { id: 'ocean-deep', label: 'Ocean Deep', icon: '🌊' },
  { id: 'forest-guardian', label: 'Forest Guardian', icon: '🌲' },
  { id: 'midnight-violet', label: 'Midnight Violet', icon: '🌙' },
]

const ThemeContext = createContext(null)

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('evidencefusion-theme') || 'forensic-dark'
    }
    return 'forensic-dark'
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('evidencefusion-theme', theme)
    }
  }, [theme])

  const value = { theme, setTheme, themes: THEMES }
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider')
  return ctx
}

export { THEMES }