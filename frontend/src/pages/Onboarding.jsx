import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield, FileText, ShieldAlert, Activity, Network, BarChart3, CheckCircle, ArrowRight } from 'lucide-react'
import { authAPI } from '../services/api'

const STEPS = [
  { id: 'welcome', title: 'Welcome', icon: Shield, desc: 'Secure digital forensics platform' },
  { id: 'cases', title: 'Cases', icon: FileText, desc: 'Manage forensic investigation cases' },
  { id: 'evidence', title: 'Evidence', icon: ShieldAlert, desc: 'Ingest evidence as working copies' },
  { id: 'threat', title: 'ThreatReplay', icon: Activity, desc: 'Reconstruct incident timelines' },
  { id: 'fusion', title: 'EvidenceFusion', icon: Network, desc: 'Correlate & visualize relationships' },
  { id: 'done', title: 'Ready', icon: CheckCircle, desc: 'Start your investigation' },
]

export default function Onboarding() {
  const navigate = useNavigate()
  const [stepIndex, setStepIndex] = useState(0)
  const [loading, setLoading] = useState(false)

  const current = STEPS[stepIndex]
  const isLast = stepIndex === STEPS.length - 1

  const handleNext = async () => {
    if (isLast) {
      setLoading(true)
      try {
        // Mark onboarding complete (could be stored in preferences)
        localStorage.setItem('evidencefusion-onboarded', 'true')
        navigate('/dashboard', { replace: true })
      } finally {
        setLoading(false)
      }
    } else {
      setStepIndex((i) => i + 1)
    }
  }

  return (
    <div className="auth-page min-h-screen bg-[var(--bg)] flex items-center justify-center px-4">
      <div className="w-full max-w-2xl">
        {/* Progress */}
        <div className="mb-8">
          <div className="flex items-center gap-4 text-[var(--text-muted)] text-xs mb-2">
            {STEPS.map((s, i) => (
              <div key={s.id} className="flex items-center gap-1">
                {i < stepIndex && <CheckCircle className="w-3 h-3 text-[var(--accent)]" />}
                {i === stepIndex && <div className="w-3 h-3 rounded-full bg-[var(--accent)]" />}
                {i > stepIndex && <div className="w-3 h-3 rounded-full bg-[var(--border)]" />}
                {i < STEPS.length - 1 && <div className="w-px bg-[var(--border)] mx-1" />}
                <span>{s.title}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--card-bg)] p-8 shadow-2xl border border-[var(--border)]">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center border border-[var(--border)]">
              {current.icon && <current.icon className="w-5 h-5 text-[var(--accent)]" />}
            </div>
            <div>
              <h1 className="text-lg font-bold text-[var(--text-primary)]">{current.title}</h1>
              <p className="text-xs text-[var(--text-muted)]">{current.desc}</p>
            </div>
          </div>

          {/* Step Content */}
          {current.id === 'welcome' && (
            <div className="text-center py-4">
              <p className="text-[var(--text-secondary)]">
                EvidenceFusion AI helps digital forensic investigators collect, analyze, and correlate digital evidence while maintaining chain of custody and integrity.
              </p>
            </div>
          )}
          {current.id === 'cases' && (
            <div className="text-center py-4">
              <p className="text-[var(--text-secondary)]">
                Create cases to organize your investigations. Each case holds evidence, timeline events, and correlations.
              </p>
            </div>
          )}
          {current.id === 'evidence' && (
            <div className="text-center py-4">
              <p className="text-[var(--text-secondary)]">
                Upload files as working copies. Originals are never modified. SHA-256/SHA-512 hashes are computed for integrity verification.
              </p>
            </div>
          )}
          {current.id === 'threat' && (
            <div className="text-center py-4">
              <p className="text-[var(--text-secondary)]">
                Reconstruct incident timelines and map events to MITRE ATT&CK techniques.
              </p>
            </div>
          )}
          {current.id === 'fusion' && (
            <div className="text-center py-4">
              <p className="text-[var(--text-secondary)]">
                Build relationship graphs between evidence and entities using verified correlations.
              </p>
            </div>
          )}
          {current.id === 'done' && (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-[var(--success-soft)] flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-8 h-8 text-[var(--success)]" />
              </div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">You're all set!</h3>
              <p className="text-[var(--text-muted)] mt-2">
                Start investigating with your first case.
              </p>
            </div>
          )}

          <div className="mt-8 flex justify-between">
            {!isLast && (
              <button onClick={handleNext} disabled={loading} className="btn-primary">
                {loading ? 'Loading…' : 'Next'} <ArrowRight className="w-4 h-4 ml-2" />
              </button>
            )}
            {isLast && (
              <button onClick={handleNext} disabled={loading} className="btn-primary">
                {loading ? 'Loading…' : 'Start Investigating'}
              </button>
            )}
            {stepIndex > 0 && (
              <button
                onClick={() => setStepIndex((i) => i - 1)}
                className="btn-outline"
              >
                Back
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}