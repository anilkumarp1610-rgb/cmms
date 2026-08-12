import { ArrowLeft, ChevronRight, Repeat, Tag } from 'lucide-react'
import { Link } from 'react-router-dom'

const setupLinks = [
  { to: '/masters/lorr-categories', label: 'LORR Category', description: 'Categories used to classify legal & other requirements.', icon: Tag },
  { to: '/masters/lorr-frequencies', label: 'LORR Frequency', description: 'Renewal frequencies used on the LORR Register.', icon: Repeat },
]

export default function LorrSetupPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link to="/masters/lorr-register" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft size={14} />
          Back to LORR Register
        </Link>
        <h1 className="text-2xl font-semibold">LORR Setup</h1>
        <p className="text-sm text-slate-500">Manage the reference masters used by the LORR Register.</p>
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
