import { Link } from 'react-router-dom'
import { ArrowLeft, Award, ChevronRight, FileText, LayoutGrid, MapPin, ShieldCheck, Tag, Users2 } from 'lucide-react'

const setupLinks = [
  { to: '/masters/grades', label: 'Grades', description: 'Employee grade levels by plant.', icon: ShieldCheck },
  { to: '/masters/designations', label: 'Designations', description: 'Job designations by plant.', icon: Tag },
  { to: '/masters/categories', label: 'Categories', description: 'Employee categories by plant.', icon: LayoutGrid },
  { to: '/masters/cells', label: 'Cells', description: 'Production cells by sub-department.', icon: Users2 },
  { to: '/masters/skills', label: 'Skills', description: 'Employee skills by plant.', icon: Award },
  { to: '/masters/stations', label: 'Stations', description: 'Work stations for employee assignment.', icon: MapPin },
  { to: '/masters/document-categories', label: 'DMS Config', description: 'Categories used for employee document uploads.', icon: FileText },
]

export default function EmployeeSetupPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link to="/masters/employees" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft size={14} />
          Back to Employees
        </Link>
        <h1 className="text-2xl font-semibold">Employee Setup</h1>
        <p className="text-sm text-slate-500">Manage the lookup masters used by the Employee form.</p>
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
