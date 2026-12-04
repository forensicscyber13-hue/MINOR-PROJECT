import { useState } from 'react'
import { Mail, Phone, MapPin, Send } from 'lucide-react'
import FormInput from '../components/FormInput'

export default function Contact() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' })
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState('') // 'success' | 'error'

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setStatus('')
    try {
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1500))
      setStatus('success')
      setForm({ name: '', email: '', subject: '', message: '' })
    } catch {
      setStatus('error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <nav className="topbar">
        <div className="flex items-center justify-between px-6 py-3">
          <button onClick={() => window.history.back()} className="btn-ghost mr-2">
            Back
          </button>
          <span className="font-semibold text-[var(--text-secondary)]">Contact Us</span>
          <div className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" /> API Online
          </div>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto p-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Get in Touch</h1>
            <p className="text-[var(--text-muted)] mb-6">
              Have questions about EvidenceFusion AI? We'd love to hear from you.
            </p>

            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <Mail className="w-5 h-5 text-[var(--accent)] mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">Email</p>
                  <p className="text-xs text-[var(--text-muted)]">support@evidencefusion.ai</p>
                  <p className="text-xs text-[var(--text-muted)]">privacy@evidencefusion.ai</p>
                  <p className="text-xs text-[var(--text-muted)]">legal@evidencefusion.ai</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <Phone className="w-5 h-5 text-[var(--accent)] mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">Phone</p>
                  <p className="text-xs text-[var(--text-muted)]">+1 (555) 010-2030</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <MapPin className="w-5 h-5 text-[var(--accent)] mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">Address</p>
                  <p className="text-xs text-[var(--text-muted)]">EvidenceFusion AI Inc.<br className="hidden sm:block" />Digital Forensics Division<br className="hidden sm:block" />San Francisco, CA 94105</p>
                </div>
              </div>
            </div>

            <div className="mt-8 rounded-lg bg-[var(--card-bg)] p-4 border border-[var(--border)]">
              <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-2">Business Details</p>
              <p className="text-sm text-[var(--text-secondary)]">
                EvidenceFusion AI Inc.<br />
                Digital Forensics Platform<br />
                Established 2026
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--card-bg)] p-8 shadow-2xl border border-[var(--border)]">
            <h2 className="text-lg font-bold text-[var(--text-primary)] mb-6">Send us a message</h2>
            {status === 'success' && (
              <div className="mb-6 rounded-lg bg-[var(--success-soft)] border border-[var(--success)]/40 p-4 text-xs text-[var(--success)]">
                Message sent successfully. We'll get back to you soon.
              </div>
            )}
            {status === 'error' && (
              <div className="mb-6 rounded-lg bg-[var(--danger-soft)] border border-[var(--danger)]/40 p-4 text-xs text-[var(--danger)]">
                Failed to send message. Please try again.
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormInput
                  label="Full Name"
                  name="name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                  placeholder="Jane Doe"
                />
                <FormInput
                  label="Email"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                  placeholder="jane@example.com"
                />
              </div>
              <FormInput
                label="Subject"
                name="subject"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                required
                placeholder="How can we help?"
              />
              <label className="label">Message</label>
              <textarea
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                required
                className="input h-32"
                placeholder="Describe your inquiry..."
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full btn-primary disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" /> {loading ? 'Sending…' : 'Send Message'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}