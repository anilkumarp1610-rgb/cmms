import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronRight, ClipboardCheck, ListChecks } from 'lucide-react'

const setupLinks = [
  { to: '/masters/checking-methods', label: 'Checking Method', description: 'Methods used to check a checklist item (Visual, Measurement, etc.).', icon: ClipboardCheck },
  { to: '/masters/activity-classes', label: 'Activity Class', description: 'Classifies checklist items (Daily Maintenance, Preventive, etc.).', icon: ListChecks },
]

// Frequency (Daily..5 Yearly) is a fully-seeded reference table with no CRUD screen in the old
// app either - it just backs a dropdown, same as Status Config. Not surfaced here on purpose.

export default function ChecklistSetupPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link to="/masters/checklists" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft size={14} />
          Back to Checklists
        </Link>
        <h1 className="text-2xl font-semibold">Checklist Setup</h1>
        <p className="text-sm text-slate-500">Manage the lookup masters used by checklist items.</p>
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
