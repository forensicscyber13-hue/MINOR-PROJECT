export default function Terms() {
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <nav className="topbar">
        <div className="flex items-center justify-between px-6 py-3">
          <button onClick={() => window.history.back()} className="btn-ghost mr-2">
            Back
          </button>
          <span className="font-semibold text-[var(--text-secondary)]">Terms of Service</span>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" /> API Online
          </div>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto p-6">
        <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Terms of Service</h1>
        <p className="text-[var(--text-muted)] text-sm mb-8">
          Last updated: December 2026
        </p>

        <div className="prose prose-slate max-w-none text-[var(--text-secondary)] space-y-6">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">1. Acceptance of Terms</h2>
          <p>
            By accessing or using EvidenceFusion AI, you agree to be bound by these Terms of Service. If you do not agree, you may not use the platform.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">2. Use of the Platform</h2>
          <p>
            You may use the platform for lawful digital forensics investigations only. You must not upload illegal content, attempt to reverse-engineer the service, or interfere with the platform's operation.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">3. Evidence Handling</h2>
          <p>
            You are responsible for all evidence you upload. We store working copies and never modify originals. You retain all rights to your evidence.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">4. AI-Generated Content</h2>
          <p>
            AI investigation summaries are provided for informational purposes only. They are not verified forensic findings and are not admissible as evidence in legal proceedings without independent verification.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">5. Account Security</h2>
          <p>
            You are responsible for maintaining the confidentiality of your account credentials. Use strong passwords and enable all available security features.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">6. Termination</h2>
          <p>
            We may suspend or terminate accounts that violate these Terms. You may delete your account at any time through Settings.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">7. Limitation of Liability</h2>
          <p>
            To the fullest extent permitted by law, we are not liable for any indirect, incidental, or consequential damages arising from your use of the platform.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">8. Governing Law</h2>
          <p>
            These Terms are governed by the laws of the jurisdiction in which EvidenceFusion AI is operated.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">9. Contact Us</h2>
          <p>
            For questions about these Terms, contact us at legal@evidencefusion.ai.
          </p>
        </div>
      </div>
    </div>
  )
}