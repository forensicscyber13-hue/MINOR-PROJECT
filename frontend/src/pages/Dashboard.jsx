import { useEffect, useState } from 'react'
import { File, ShieldAlert, Activity, Network, Users, AlertCircle } from 'lucide-react'
import { casesAPI, evidenceAPI, antiTraceAPI, threatReplayAPI } from '../services/api'

const StatCard = ({ title, value, icon: Icon, color, subtitle }) => (
  <div className="card">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{title}</p>
        <p className="text-3xl font-bold text-slate-100 mt-1">{value}</p>
        <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
      </div>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  </div>
)

export default function Dashboard() {
  const [stats, setStats] = useState({ cases: 0, evidence: 0, alerts: 0, events: 0 })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      try {
        const casesRes = await casesAPI.list()
        const cases = casesRes.data || []

        // Aggregate evidence, timeline events and integrity alerts per case
        const perCase = await Promise.all(
          cases.map(async (c) => {
            const [ev, tl, verify] = await Promise.all([
              evidenceAPI.list(c.id).catch(() => ({ data: [] })),
              threatReplayAPI.timeline(c.id).catch(() => ({ data: { total_events: 0 } })),
              antiTraceAPI.verifyCase(c.id).catch(() => ({ data: null })),
            ])
            const evidenceCount = Array.isArray(ev.data) ? ev.data.length : 0
            const eventCount = tl.data?.total_events || 0
            const v = verify.data
            const rows = Array.isArray(v?.results) ? v.results : []
            const alerts = rows.filter(
              (r) => r.integrity_valid === false || r.anomaly_detected === true
            ).length
            return { evidenceCount, eventCount, alerts }
          })
        )

        setStats({
          cases: cases.length,
          evidence: perCase.reduce((s, x) => s + x.evidenceCount, 0),
          alerts: perCase.reduce((s, x) => s + x.alerts, 0),
          events: perCase.reduce((s, x) => s + x.eventCount, 0),
        })
      } catch (e) {
        // dashboard degrades gracefully if no case selected
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  if (loading) return <div className="card">Loading dashboard...</div>

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100 mb-2">Dashboard</h1>
        <p className="text-slate-400">Overview of active investigations and forensic findings.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Active Cases" value={stats.cases} icon={File} color="bg-blue-500/20 text-blue-400" subtitle="Total investigations" />
        <StatCard title="Evidence Items" value={stats.evidence} icon={ShieldAlert} color="bg-cyan-500/20 text-cyan-400" subtitle="Ingested working copies" />
        <StatCard title="Integrity Alerts" value={stats.alerts} icon={AlertCircle} color="bg-orange-500/20 text-orange-400" subtitle="Hash mismatches flagged" />
        <StatCard title="Timeline Events" value={stats.events} icon={Activity} color="bg-purple-500/20 text-purple-400" subtitle="Reconstructed events" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">Quick Actions</h3>
          <div className="space-y-2">
            <button className="btn-outline w-full text-left">Create New Case</button>
            <button className="btn-outline w-full text-left">Upload Evidence</button>
            <button className="btn-outline w-full text-left">Verify Integrity</button>
            <button className="btn-outline w-full text-left">View Timeline</button>
          </div>
        </div>
        <div className="card lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">Recent Activity</h3>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4 p-3 rounded-lg bg-slate-800/30 border border-slate-700/50">
                <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs text-slate-300">{i}</div>
                <div className="flex-1">
                  <div className="text-sm text-slate-200 font-medium">Evidence ingestion completed</div>
                  <div className="text-xs text-slate-500 mono">Case CASE-2026-001 • test_evidence.txt</div>
                </div>
                <span className="text-xs text-slate-500">just now</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
