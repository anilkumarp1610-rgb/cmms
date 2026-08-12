import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  ChevronRight,
  Factory,
  FileText,
  Gauge,
  MapPin,
  PackageSearch,
  Puzzle,
  SlidersHorizontal,
  Wrench,
} from 'lucide-react'

const setupLinks = [
  { to: '/masters/cells', label: 'Cell Master', description: 'Production cells by sub-department.', icon: Factory, done: true },
  { to: '/masters/equipment-types', label: 'Equipment Type', description: 'Equipment type classifications.', icon: Wrench, done: true },
  { to: '/masters/criticality', label: 'Criticality Master', description: 'Equipment criticality matrix parameters.', icon: AlertTriangle, done: true },
  { to: '/masters/equipment-groups', label: 'Equipment Group', description: 'Equipment group classifications.', icon: Boxes, done: true },
  { to: '/masters/equipment-subunits', label: 'Equipment SubUnits', description: 'Sub-units by equipment type.', icon: Puzzle, done: true },
  { to: '/masters/locations', label: 'Location Master', description: 'Physical locations, referenced by Equipment Master.', icon: MapPin, done: true },
  { to: '/masters/equipment-parameters', label: 'Equip. Parameters', description: 'Monitored equipment parameters.', icon: Gauge, done: true },
  { to: '/masters/document-categories', label: 'DMS Config', description: 'Categories used for equipment document uploads.', icon: FileText, done: true },
  { to: '/masters/equipment-parameter-config', label: 'Equip. Param. Config.', description: 'Parameter configuration per equipment.', icon: SlidersHorizontal, done: true },
  { to: '/masters/equipment-spares-config', label: 'Spares Config.', description: 'Spare part mapping per equipment.', icon: PackageSearch, done: true },
]

export default function EquipSetupPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link to="/masters/equipment" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft size={14} />
          Back to Equipment
        </Link>
        <h1 className="text-2xl font-semibold">Equipment Setup</h1>
        <p className="text-sm text-slate-500">Manage the lookup masters used by the Equipment form.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {setupLinks.map(({ to, label, description, icon: Icon, done }) =>
          done ? (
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
          ) : (
            <div
              key={to}
              className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 opacity-60"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-slate-100 p-2 text-slate-400">
                  <Icon size={20} />
                </div>
                <div>
                  <p className="font-medium text-slate-500">{label}</p>
                  <p className="text-sm text-slate-400">{description}</p>
                </div>
              </div>
              <span className="rounded-full bg-slate-200 px-2 py-1 text-xs font-medium text-slate-500">Coming soon</span>
            </div>
          )
        )}
      </div>
    </div>
  )
}
