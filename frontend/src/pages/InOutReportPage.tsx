import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Search } from 'lucide-react'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'

type InOutRow = {
  id: number
  transaction_date?: string
  transaction_type_name?: string
  item_name?: string
  item_code?: string
  qty?: number
}

export default function InOutReportPage() {
  const [rows, setRows] = useState<InOutRow[]>([])
  const [loading, setLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredRows = rows.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.transaction_type_name, item.item_name, item.item_code].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredRows, 25)

  useEffect(() => {
    setLoading(true)
    apiFetch('/api/masters/material-reports/inout')
      .then((res) => res.json())
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'Materials', to: '/masters/materials' }, { label: 'Setup', to: '/masters/materials/setup' }, { label: 'InOut Report' }]} />
        <h1 className="text-2xl font-semibold">InOut Report</h1>
        <p className="text-sm text-slate-500">Ledger of all material inward/outward transactions.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search transaction"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Qty</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{row.transaction_date ? row.transaction_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{row.transaction_type_name || '-'}</td>
                    <td className="px-3 py-2">{row.item_name || '-'} {row.item_code ? <span className="text-xs text-slate-400">({row.item_code})</span> : null}</td>
                    <td className="px-3 py-2">{row.qty ?? '-'}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} className="px-3 py-4 text-slate-500">No transactions found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      </div>
    </div>
  )
}
