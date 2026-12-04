export default function Privacy() {
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <nav className="topbar">
        <div className="flex items-center justify-between px-6 py-3">
          <button onClick={() => window.history.back()} className="btn-ghost mr-2">
            Back
          </button>
          <span className="font-semibold text-[var(--text-secondary)]">Privacy Policy</span>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" /> API Online
          </div>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto p-6">
        <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Privacy Policy</h1>
        <p className="text-[var(--text-muted)] text-sm mb-8">
          Last updated: December 2026
        </p>

        <div className="prose prose-slate max-w-none text-[var(--text-secondary)] space-y-6">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">1. Introduction</h2>
          <p>
            EvidenceFusion AI ("we," "our," or "us") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our digital forensics platform.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">2. Information We Collect</h2>
          <p>
            We collect information you provide directly to us, such as when you create an account, upload evidence, or contact support. This may include your name, email address, username, and company information.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">3. Evidence Data</h2>
          <p>
            Evidence files you upload are stored as working copies. We do not modify your original evidence. File hashes (SHA-256/SHA-512) are computed for integrity verification. We do not claim ownership of your evidence.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">4. How We Use Your Information</h2>
          <p>
            We use your information to provide and maintain the service, authenticate your account, investigate incidents, and comply with legal obligations. We do not sell your data.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">5. AI-Generated Content</h2>
          <p>
            AI investigation summaries are generated using Google Gemini on the server side. AI conclusions are clearly labeled and separated from verified forensic findings. AI output is not admissible as verified forensic evidence.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">6. Data Retention &amp; Deletion</h2>
          <p>
            You may request deletion of your account and associated data at any time through the "Delete Account" option in Settings. We will anonymize your personal data and mark evidence for review.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">7. Your Rights</h2>
          <p>
            You have the right to access, correct, delete, or export your personal data. Contact us at privacy@evidencefusion.ai to exercise these rights.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">8. Security</h2>
          <p>
            We implement industry-standard security measures including encryption in transit (TLS), JWT authentication, and integrity verification of evidence files.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">9. Changes to This Policy</h2>
          <p>
            We may update this Privacy Policy from time to time. We will notify you of any changes by posting the new policy on this page.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">10. Contact Us</h2>
          <p>
            If you have questions about this Privacy Policy, contact us at privacy@evidencefusion.ai.
          </p>
        </div>
      </div>
    </div>
  )
}