import { Link } from 'react-router-dom'
import { ChevronRight, Clock, Target } from 'lucide-react'
import Breadcrumbs from '../components/Breadcrumbs'

const setupLinks = [
  { to: '/masters/kpi-targets', label: 'KPI Target Entry', description: 'Set MTTR / MTBF / Breakdown % targets per cell over a date range.', icon: Target },
  { to: '/masters/run-hours', label: 'Run Hours', description: 'Log daily running hours per cell, split by shift.', icon: Clock },
]

// KPI Dashboard is now the sole top-level nav entry for this area (2026-08-23, client request) —
// KPI Target Entry and Run Hours moved out of the sidebar and are reached only from here.
export default function KpiSetupPage() {
  return (
    <div className="space-y-8">
      <div>
        <Breadcrumbs items={[{ label: 'KPI Dashboard', to: '/kpi-dashboard' }, { label: 'Setup' }]} />
        <h1 className="text-2xl font-semibold">KPI Setup</h1>
        <p className="text-sm text-slate-500">The inputs behind the KPI Dashboard — daily Run Hours logging and per-cell KPI targets.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {setupLinks.map(({ to, label, description, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-300 hover:shadow-md"
          >
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                <Icon size={20} />
              </div>
              <div>
                <p className="font-medium text-slate-900">{label}</p>
                <p className="text-sm text-slate-500">{description}</p>
              </div>
            </div>
            <ChevronRight size={18} className="text-slate-400" />
          </Link>
        ))}
      </div>
    </div>
  )
}
