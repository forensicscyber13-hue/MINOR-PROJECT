export default function Refund() {
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <nav className="topbar">
        <div className="flex items-center justify-between px-6 py-3">
          <button onClick={() => window.history.back()} className="btn-ghost mr-2">
            Back
          </button>
          <span className="font-semibold text-[var(--text-secondary)]">Refund Policy</span>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" /> API Online
          </div>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto p-6">
        <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Refund Policy</h1>
        <p className="text-[var(--text-muted)] text-sm mb-8">
          Last updated: December 2026
        </p>

        <div className="prose prose-slate max-w-none text-[var(--text-secondary)] space-y-6">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">1. Free Trial &amp; Demo</h2>
          <p>
            EvidenceFusion AI provides a free demo with seeded default accounts. No payment is required to evaluate the platform.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">2. Paid Subscriptions</h2>
          <p>
            If you subscribe to a paid plan, fees are non-refundable once the service has been provisioned, except as required by law.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">3. Cancellation</h2>
          <p>
            You may cancel your subscription at any time. Cancellation takes effect at the end of your current billing period.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">4. Refund Requests</h2>
          <p>
            If you believe you were charged in error, contact us at billing@evidencefusion.ai within 14 days of the charge. We will review your request and respond within 5 business days.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">5. Data Deletion</h2>
          <p>
            Upon cancellation or account deletion, your personal data will be anonymized per our Privacy Policy. Evidence files remain subject to applicable retention laws.
          </p>

          <h2 className="text-lg font-bold text-[var(--text-primary)]">6. Contact Us</h2>
          <p>
            For refund inquiries, contact billing@evidencefusion.ai.
          </p>
        </div>
      </div>
    </div>
  )
}