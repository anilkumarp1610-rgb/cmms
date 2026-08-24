import { Link } from 'react-router-dom'
import { BookOpen, Building2, ChevronRight, DollarSign, MessageSquareText, Route as RouteIcon, Wallet } from 'lucide-react'

const moduleLinks = [
  { to: '/masters/cost-centers', label: 'Cost Center', description: 'Cost centers used to track spend by department or area.', icon: Wallet },
  { to: '/masters/expense-categories', label: 'Expense Category', description: 'Categorizes purchase expenses.', icon: Building2 },
  { to: '/masters/purchase-accounts', label: 'Purchase Account', description: 'Ledger accounts that purchases post against.', icon: BookOpen },
  { to: '/masters/reasons', label: 'Reason', description: 'Standard reasons for raising a PR/PO.', icon: MessageSquareText },
  { to: '/masters/prpo-routes', label: 'Route', description: 'Approval routing by employee.', icon: RouteIcon },
  { to: '/masters/currency-rates', label: 'Currency Exg. Rate', description: 'Exchange rates used to value purchases in foreign currency.', icon: DollarSign },
]

export default function PrpoModulePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">PR-PO Module</h1>
        <p className="text-sm text-slate-500">Manage purchase requisition &amp; purchase order reference masters.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {moduleLinks.map(({ to, label, description, icon: Icon }) => (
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
