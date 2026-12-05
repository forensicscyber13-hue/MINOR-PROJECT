import { Shield } from 'lucide-react'

export default function Team() {
  const members = [
    { name: 'Dr. Elena Rivera', role: 'Chief Forensic Analyst', bio: '15+ years in digital forensics and incident response.' },
    { name: 'Marcus Chen', role: 'Lead Security Engineer', bio: 'Specializes in malware analysis and threat hunting.' },
    { name: 'Sarah Okafor', role: 'AI & Ethics Lead', bio: 'Ensures AI-generated findings remain transparent and auditable.' },
    { name: 'James Kowalski', role: 'Platform Architect', bio: 'Designs secure, scalable forensic infrastructure.' },
  ]

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <nav className="topbar">
        <div className="flex items-center justify-between px-6 py-3">
          <button onClick={() => window.history.back()} className="btn-ghost mr-2">
            Back
          </button>
          <span className="font-semibold text-[var(--text-secondary)]">Our Team</span>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" /> API Online
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto p-6">
        <div className="flex items-center gap-2 mb-8">
          <div className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center">
            <Shield className="w-5 h-5 text-[var(--accent)]" />
          </div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Meet the Team</h1>
        </div>
        <p className="text-[var(--text-muted)] mb-8">
          The people behind EvidenceFusion AI — building transparent, ethical digital forensics tools.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {members.map((m) => (
            <div key={m.name} className="card p-6 text-center">
              <div className="w-16 h-16 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center mx-auto mb-4 border border-[var(--border)]">
                <span className="text-2xl">{m.name.charAt(0)}</span>
              </div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">{m.name}</h3>
              <p className="text-xs text-[var(--text-muted)] mb-3">{m.role}</p>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">{m.bio}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}