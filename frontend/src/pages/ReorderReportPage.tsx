import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api'
import { AlertTriangle, FileText, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'

type LowStockItem = {
  id: number
  item_name?: string
  item_code?: string
  uom_id?: number
  uom_name?: string
  min_stock_qty?: number
  max_stock_qty?: number
  reorder_level_qty?: number
  current_qty?: number
  suggested_vendor_id?: number
  suggested_vendor_name?: string
  suggested_vendor_price?: number
}

type Lookup = { id: number; [key: string]: unknown }

const today = new Date().toISOString().slice(0, 10)

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

// Qty to Order defaults straight to Item Master's own ReOrder_Level_Qty (client request,
// 2026-08-23) - no shortfall/Max_Stock_Qty calculation, since that field is exactly what the
// item's owner already configured as "how much to reorder."
const suggestedQty = (item: LowStockItem) => item.reorder_level_qty || item.min_stock_qty || 1

// Reorder / Low Stock report (client request, 2026-08-23): items at or below their configured
// Min/Reorder threshold, with the cheapest active vendor mapping surfaced, and a "Create PR"
// action that raises a Purchase Requisition directly (feeds the existing PR-PO Transactions
// module — /api/masters/prpo-transactions/requisitions).
export default function ReorderReportPage() {
  const [items, setItems] = useState<LowStockItem[]>([])
  const [loading, setLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [qtyOverrides, setQtyOverrides] = useState<Record<number, string>>({})

  const [costCenters, setCostCenters] = useState<Lookup[]>([])
  const [expenseCategories, setExpenseCategories] = useState<Lookup[]>([])
  const [prDialogOpen, setPrDialogOpen] = useState(false)
  const [prForm, setPrForm] = useState({ pr_number: '', pr_date: today, cost_center_id: '', expense_category_id: '' })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const loadItems = async (search: string) => {
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/material-reports/low-stock${search ? `?search=${encodeURIComponent(search)}` : ''}`)
      setItems(await res.json())
    } catch (error) {
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadItems('')
    Promise.all([apiFetch('/api/masters/cost-centers'), apiFetch('/api/masters/expense-categories')])
      .then(async ([ccRes, ecRes]) => {
        setCostCenters(await ccRes.json())
        setExpenseCategories(await ecRes.json())
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const handle = setTimeout(() => loadItems(searchTerm), 300)
    return () => clearTimeout(handle)
  }, [searchTerm])

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(items, 25)

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const selectedItems = useMemo(() => items.filter((i) => selected.has(i.id)), [items, selected])

  const openPrDialog = () => {
    setPrForm({ pr_number: `PR-${Date.now()}`, pr_date: today, cost_center_id: '', expense_category_id: '' })
    setMessage('')
    setPrDialogOpen(true)
  }

  const handleCreatePr = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')
    if (!prForm.cost_center_id || !prForm.expense_category_id) {
      setMessage('Cost Center and Expense Category are required')
      return
    }
    const lineItems = selectedItems.map((item) => ({
      item_id: item.id,
      uom_id: item.uom_id,
      quantity: Number(qtyOverrides[item.id]) || suggestedQty(item),
      pr_amount: item.suggested_vendor_price || 0,
    }))
    if (!lineItems.length) {
      setMessage('Select at least one item')
      return
    }
    setSaving(true)
    try {
      const response = await apiFetch('/api/masters/prpo-transactions/requisitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...prForm,
          cost_center_id: Number(prForm.cost_center_id),
          expense_category_id: Number(prForm.expense_category_id),
          line_items: lineItems,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to create purchase requisition')
        return
      }
      setPrDialogOpen(false)
      setSelected(new Set())
      setQtyOverrides({})
      setMessage('Purchase Requisition created — see PR-PO Transactions.')
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Materials', to: '/masters/materials' }, { label: 'Reorder Report' }]} />
          <h1 className="text-2xl font-semibold">Reorder Report</h1>
          <p className="text-sm text-slate-500">Items at or below their configured Min/Reorder stock level.</p>
        </div>
        <button
          onClick={openPrDialog}
          disabled={!selected.size}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          <FileText size={16} />
          Create PR {selected.size ? `(${selected.size})` : ''}
        </button>
      </div>

      {message ? <p className="text-sm text-blue-600">{message}</p> : null}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search item name or code"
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
                  <th className="px-3 py-2"></th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Current Stock</th>
                  <th className="px-3 py-2">Min Stock</th>
                  <th className="px-3 py-2">Reorder Level</th>
                  <th className="px-3 py-2">Suggested Vendor</th>
                  <th className="px-3 py-2">Qty to Order</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">
                      <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggleSelect(item.id)} />
                    </td>
                    <td className="px-3 py-2">
                      {item.item_name} <span className="text-xs text-slate-400">({item.item_code})</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`flex items-center gap-1 ${(item.current_qty ?? 0) <= 0 ? 'font-medium text-red-600' : ''}`}>
                        {(item.current_qty ?? 0) <= 0 ? <AlertTriangle size={12} /> : null}
                        {item.current_qty ?? 0} {item.uom_name}
                      </span>
                    </td>
                    <td className="px-3 py-2">{item.min_stock_qty ?? '-'}</td>
                    <td className="px-3 py-2">{item.reorder_level_qty ?? '-'}</td>
                    <td className="px-3 py-2">
                      {item.suggested_vendor_name ? (
                        <span>{item.suggested_vendor_name} {item.suggested_vendor_price ? <span className="text-xs text-slate-400">(₹{item.suggested_vendor_price})</span> : null}</span>
                      ) : (
                        <span className="text-xs text-slate-400">No vendor mapped</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        className="w-20 rounded-lg border border-slate-200 px-2 py-1"
                        value={qtyOverrides[item.id] ?? suggestedQty(item)}
                        onChange={(e) => setQtyOverrides((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      />
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No items below their reorder threshold.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      </div>

      <Dialog open={prDialogOpen} onOpenChange={setPrDialogOpen}>
        <DialogContent>
          <form onSubmit={handleCreatePr}>
            <DialogHeader>
              <DialogTitle>Create Purchase Requisition ({selectedItems.length} items)</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Field label="PR Number">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.pr_number} onChange={(e) => setPrForm({ ...prForm, pr_number: e.target.value })} />
              </Field>
              <Field label="PR Date">
                <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.pr_date} onChange={(e) => setPrForm({ ...prForm, pr_date: e.target.value })} />
              </Field>
              <Field label="Cost Center">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.cost_center_id} onChange={(e) => setPrForm({ ...prForm, cost_center_id: e.target.value })}>
                  <option value="">Select</option>
                  {costCenters.map((c) => <option key={c.id} value={c.id}>{String(c.cost_center_name)}</option>)}
                </select>
              </Field>
              <Field label="Expense Category">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.expense_category_id} onChange={(e) => setPrForm({ ...prForm, expense_category_id: e.target.value })}>
                  <option value="">Select</option>
                  {expenseCategories.map((c) => <option key={c.id} value={c.id}>{String(c.expense_category_name)}</option>)}
                </select>
              </Field>
              <div className="rounded-lg border border-slate-100 p-2 text-xs text-slate-500">
                {selectedItems.map((item) => (
                  <div key={item.id} className="flex justify-between py-0.5">
                    <span>{item.item_name}</span>
                    <span>{Number(qtyOverrides[item.id]) || suggestedQty(item)} {item.uom_name}</span>
                  </div>
                ))}
              </div>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setPrDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                {saving ? 'Creating...' : 'Create PR'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
