import { useState, useEffect } from 'react'
import { ShieldCheck, Cookie } from 'lucide-react'

const CONSENT_KEY = 'evidencefusion-cookie-consent'
const ANALYTICS_KEY = 'evidencefusion-cookie-analytics'

/**
 * Cookie banner.
 *
 * - The outer wrapper is `pointer-events-none`, so the banner never blocks
 *   the page behind it (previously the full-screen overlay swallowed every
 *   click, e.g. the Sign In button, until the visitor found "Accept").
 * - While visible it adds `cookie-pending` to <html>: on small screens the
 *   card occupies the bottom ~300px, so centered auth forms shift to the
 *   top (see index.css) instead of trapping their submit button underneath.
 * - "Manage settings" opens real choices: essential cookies are always on,
 *   analytics are opt-in (off by default) — no dark patterns.
 */
export default function CookieConsent() {
  const [shown, setShown] = useState(() => {
    if (typeof localStorage === 'undefined') return false
    return localStorage.getItem(CONSENT_KEY) !== 'true'
  })
  const [view, setView] = useState('banner') // 'banner' | 'settings'
  const [analytics, setAnalytics] = useState(false)

  useEffect(() => {
    const root = document.documentElement
    if (shown) root.classList.add('cookie-pending')
    else root.classList.remove('cookie-pending')
    return () => root.classList.remove('cookie-pending')
  }, [shown])

  const finish = (allowAnalytics) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CONSENT_KEY, 'true')
      localStorage.setItem(ANALYTICS_KEY, allowAnalytics ? 'true' : 'false')
    }
    setShown(false)
  }

  if (!shown) return null

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-end justify-center pb-4 pt-4 sm:pb-10 sm:pt-0 lg:pb-16">
      <div className="pointer-events-auto relative w-full max-w-md mx-4 sm:mx-24">
        <div className="relative rounded-2xl bg-[var(--card-bg)] p-6 shadow-2xl border border-[var(--border)] ring-1 ring-black/5">
          <div className="flex gap-3 sm:flex-col sm:items-start">
            <ShieldCheck className="mt-0.5 h-5 w-5 text-[var(--accent)]" />
            <div className="flex-1 space-y-2 sm:space-y-0 sm:pl-4">
              <h3 className="text-lg font-semibold text-[var(--text-primary)] leading-tight">
                {view === 'banner' ? 'We use cookies to improve your experience' : 'Cookie settings'}
              </h3>
              {view === 'banner' ? (
                <p className="text-sm text-[var(--text-muted)]">
                  We use essential cookies to keep your session secure and optional analytics cookies to improve our platform. For details, see our{' '}
                  <a href="/privacy" className="text-[var(--accent)] underline underline-offset-2 hover:text-[var(--text-secondary)]">
                    Privacy Policy
                  </a>
                  .
                </p>
              ) : (
                <div className="space-y-3 text-sm">
                  <label className="flex items-start gap-2.5 cursor-not-allowed">
                    <input type="checkbox" checked disabled className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]" />
                    <span>
                      <span className="font-medium text-[var(--text-primary)]">Essential</span>{' '}
                      <span className="text-[var(--text-muted)]">— required for login and security (always on).</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={analytics}
                      onChange={(e) => setAnalytics(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]"
                    />
                    <span>
                      <span className="font-medium text-[var(--text-primary)]">Analytics</span>{' '}
                      <span className="text-[var(--text-muted)]">— anonymous usage stats to improve the platform.</span>
                    </span>
                  </label>
                </div>
              )}
            </div>
          </div>

          {view === 'banner' ? (
            <div className="mt-5 sm:flex sm:flex-row-reverse sm:items-center sm:justify-end sm:pl-4">
              <button
                type="button"
                onClick={() => finish(true)}
                className="inline-flex w-full justify-center rounded-lg bg-[var(--accent)] px-4 py-2 text-[var(--bg)] text-sm font-semibold shadow-sm hover:[background-color:var(--accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:mt-0 sm:w-auto sm:text-sm"
              >
                Accept
              </button>
              <button
                type="button"
                onClick={() => setView('settings')}
                className="mt-3 inline-flex w-full justify-center rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-[var(--text-secondary)] text-sm font-semibold shadow-sm hover:bg-[var(--bg-elevated)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:mt-0 sm:w-auto"
              >
                Manage settings
              </button>
            </div>
          ) : (
            <div className="mt-5 sm:flex sm:flex-row-reverse sm:items-center sm:justify-end sm:pl-4">
              <button
                type="button"
                onClick={() => finish(analytics)}
                className="inline-flex w-full justify-center rounded-lg bg-[var(--accent)] px-4 py-2 text-[var(--bg)] text-sm font-semibold shadow-sm hover:[background-color:var(--accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:mt-0 sm:w-auto sm:text-sm"
              >
                <Cookie className="w-4 h-4 mr-1.5 -mt-0.5" />
                Save preferences
              </button>
              <button
                type="button"
                onClick={() => setView('banner')}
                className="mt-3 inline-flex w-full justify-center rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-[var(--text-secondary)] text-sm font-semibold shadow-sm hover:bg-[var(--bg-elevated)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:mt-0 sm:w-auto"
              >
                Back
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
