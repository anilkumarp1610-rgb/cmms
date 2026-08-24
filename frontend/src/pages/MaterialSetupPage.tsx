import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, BarChart3, Boxes, ChevronRight, ClipboardCheck, Layers, MapPin, Palette, Ruler, Tag, Shapes } from 'lucide-react'
import Breadcrumbs from '../components/Breadcrumbs'

const masterLinks = [
  { to: '/masters/item-colours', label: 'Colour', description: 'Material colour classifications.', icon: Palette },
  { to: '/masters/item-classes', label: 'Class', description: 'Material class classifications.', icon: Layers },
  { to: '/masters/item-groups', label: 'Group', description: 'Material groups by class.', icon: Boxes },
  { to: '/masters/item-types', label: 'Type', description: 'Material types by class and group.', icon: Shapes },
  { to: '/masters/item-categories', label: 'Category', description: 'Material category classifications.', icon: Tag },
  { to: '/masters/material-uom', label: 'UOM', description: 'Units of measurement.', icon: Ruler },
  { to: '/masters/transaction-types', label: 'Transaction Type', description: 'Material transaction types by plant.', icon: Tag },
  { to: '/masters/storage-locations', label: 'Storage Location', description: 'Material storage locations by plant.', icon: MapPin },
]

const inOutLinks = [
  { to: '/masters/material-inward', label: 'Material Inward', description: 'Record incoming material against a vendor.', icon: ArrowLeft },
  { to: '/masters/material-outward', label: 'Material Outward', description: 'Issue material against already-approved spares requests.', icon: ArrowRight },
  { to: '/masters/spares-approval', label: 'Spares Approval', description: 'Review and approve/reject spares requests.', icon: ClipboardCheck },
]

const reportLinks = [
  { to: '/masters/stock-report', label: 'Stock Report', description: 'Current stock levels computed from transactions.', icon: BarChart3 },
  { to: '/masters/inout-report', label: 'InOut Report', description: 'Ledger of all material inward/outward transactions.', icon: BarChart3 },
  { to: '/masters/reorder-report', label: 'Reorder Report', description: 'Items at or below their Min/Reorder level, with a Create PR action.', icon: AlertTriangle },
]

function LinkGrid({ links }: { links: typeof masterLinks }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {links.map(({ to, label, description, icon: Icon }) => (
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
  )
}

export default function MaterialSetupPage() {
  return (
    <div className="space-y-8">
      <div>
        <Breadcrumbs items={[{ label: 'Materials', to: '/masters/materials' }, { label: 'Setup' }]} />
        <h1 className="text-2xl font-semibold">Material Setup</h1>
        <p className="text-sm text-slate-500">Manage the lookup masters used by the Material form, plus Material In/Out workflows.</p>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Masters</h2>
        <LinkGrid links={masterLinks} />
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Material InOut</h2>
        <LinkGrid links={inOutLinks} />
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Material Report</h2>
        <LinkGrid links={reportLinks} />
      </div>
    </div>
  )
}
