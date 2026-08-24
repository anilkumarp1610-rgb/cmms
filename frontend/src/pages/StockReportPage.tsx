import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Search } from 'lucide-react'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'

type StockRow = {
  id: number
  item_name?: string
  item_code?: string
  item_type_name?: string
  uom_name?: string
  min_stock_qty?: number
  max_stock_qty?: number
  reorder_level?: number
  current_qty?: number
}

export default function StockReportPage() {
  const [rows, setRows] = useState<StockRow[]>([])
  const [loading, setLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(rows, 25)

  const loadData = async (search: string) => {
    setLoading(true)
    try {
      const query = search ? `?search=${encodeURIComponent(search)}` : ''
      const res = await apiFetch(`/api/masters/material-reports/stock${query}`)
      setRows(await res.json())
    } catch (error) {
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData('')
  }, [])

  useEffect(() => {
    const handle = setTimeout(() => loadData(searchTerm), 300)
    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm])

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'Materials', to: '/masters/materials' }, { label: 'Setup', to: '/masters/materials/setup' }, { label: 'Stock Report' }]} />
        <h1 className="text-2xl font-semibold">Stock Report</h1>
        <p className="text-sm text-slate-500">Current stock levels computed from material transactions.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search by item name or code"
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
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">UOM</th>
                  <th className="px-3 py-2">Current Qty</th>
                  <th className="px-3 py-2">ReOrder Level</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((row) => {
                  const low = (row.reorder_level ?? 0) > 0 && (row.current_qty ?? 0) <= (row.reorder_level ?? 0)
                  return (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="px-3 py-2">{row.item_code || '-'}</td>
                      <td className="px-3 py-2">{row.item_name || '-'}</td>
                      <td className="px-3 py-2">{row.item_type_name || '-'}</td>
                      <td className="px-3 py-2">{row.uom_name || '-'}</td>
                      <td className="px-3 py-2">{row.current_qty ?? 0}</td>
                      <td className="px-3 py-2">{row.reorder_level ?? 0}</td>
                      <td className="px-3 py-2">
                        {low ? (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600">Low Stock</span>
                        ) : (
                          <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-600">OK</span>
                        )}
                      </td>
                    </tr>
                  )
                }) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No materials found.</td></tr>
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
