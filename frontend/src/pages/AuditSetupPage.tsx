import { ArrowLeft, Award, ChevronRight, GitBranch, Layers, ShieldCheck, Tag } from 'lucide-react'
import { Link } from 'react-router-dom'

const setupLinks = [
  { to: '/masters/audit-categories', label: 'Audit Category', description: 'Categories used to classify audits.', icon: Tag },
  { to: '/masters/audit-levels', label: 'Auditing Level', description: 'Levels at which audits are conducted (Department, Plant, etc.).', icon: Layers },
  { to: '/masters/audit-types', label: 'Audit Type', description: 'Types of audits conducted.', icon: ShieldCheck },
  { to: '/masters/auditing-authorities', label: 'External Auditing Authority', description: 'External bodies that conduct audits.', icon: Award },
  { to: '/masters/audit-reference-types', label: 'Audit Reference Type', description: 'Planned, Actual, or Revised — what a register date entry represents.', icon: GitBranch },
  { to: '/masters/audit-statuses', label: 'Audit Status', description: 'Status values used on Audit Register entries.', icon: Tag },
]

export default function AuditSetupPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link to="/masters/audit-register" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft size={14} />
          Back to Audit Register
        </Link>
        <h1 className="text-2xl font-semibold">Audit Setup</h1>
        <p className="text-sm text-slate-500">Manage the reference masters used by the Audit Register.</p>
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
