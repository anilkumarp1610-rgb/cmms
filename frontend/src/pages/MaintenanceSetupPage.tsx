import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ChevronRight, ClipboardList, Search, Settings2 } from 'lucide-react'

const setupLinks = [
  { to: '/masters/fault-structure', label: 'Fault Structure', description: 'Failure areas used to classify breakdowns.', icon: AlertTriangle },
  { to: '/masters/failure-types', label: 'Failure Type', description: 'Failure types by failure area.', icon: Search },
  { to: '/masters/root-causes', label: 'Root Cause', description: 'Root cause categories.', icon: ClipboardList },
  { to: '/masters/rc-methods', label: 'RC Cause Method', description: 'Root cause analysis methods (Why-Why, Fishbone, etc.).', icon: Settings2 },
  { to: '/masters/maintenance-types', label: 'Maint. Type', description: 'Maintenance types (Daily, Preventive, Predictive, etc.).', icon: Settings2 },
]

export default function MaintenanceSetupPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link to="/masters/breakdowns" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft size={14} />
          Back to Breakdown Entry
        </Link>
        <h1 className="text-2xl font-semibold">Maintenance Setup</h1>
        <p className="text-sm text-slate-500">Manage the lookup masters used by Breakdown Entry and Preventive Maintenance.</p>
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
