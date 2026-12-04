import { useState, useEffect } from 'react'
import { ShieldCheck, Info } from 'lucide-react'

export default function CookieConsent() {
  const [shown, setShown] = useState(() => {
    if (typeof localStorage === 'undefined') return false
    return localStorage.getItem('evidencefusion-cookie-consent') !== 'true'
  })

  useEffect(() => {
    if (!shown) document.body.style.overflow = ''
    else document.body.style.overflow = ''
  }, [shown])

  const accept = () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('evidencefusion-cookie-consent', 'true')
    }
    setShown(false)
  }

  if (!shown) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center pb-8 pt-4 sm:pb-12 sm:pt-0 lg:pb-20">
      <div className="relative w-full max-w-md mx-4 sm:mx-24">
        <div className="relative rounded-2xl bg-[var(--card-bg)] p-6 shadow-2xl border border-[var(--border)] ring-1 ring-black/5">
          <div className="flex gap-3 sm:flex-col sm:items-start">
            <ShieldCheck className="mt-0.5 h-5 w-5 text-[var(--accent)]" />
            <div className="flex-1 space-y-2 sm:space-y-0 sm:pl-4">
              <h3 className="text-lg font-semibold text-[var(--text-primary)] leading-tight">
                We use cookies to improve your experience
              </h3>
              <p className="text-sm text-[var(--text-muted)]">
                We use essential cookies to keep your session secure and optional analytics cookies to improve our platform. For details, see our <a href="/privacy" className="text-[var(--accent)] underline underline-offset-2 hover:text-[var(--text-secondary)]">Privacy Policy</a>.
              </p>
            </div>
          </div>
          <div className="mt-5 sm:flex sm:flex-row-reverse sm:items-center sm:justify-end sm:pl-4">
            <button
              type="button"
              onClick={accept}
              className="inline-flex w-full justify-center rounded-lg bg-[var(--accent)] px-4 py-2 text-[var(--bg)] text-sm font-semibold shadow-sm hover:[background-color:var(--accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:mt-0 sm:w-auto sm:text-sm"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={accept}
              className="mt-3 inline-flex w-full justify-center rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-[var(--text-secondary)] text-sm font-semibold shadow-sm hover:bg-[var(--bg-elevated)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:mt-0 sm:w-auto"
            >
              Manage settings
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}