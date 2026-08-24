import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { FileCheck2, FileText, Plus, Settings, Trash2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'

type Lookup = { id: number; [key: string]: unknown }

type LineItem = {
  item_id?: number
  uom_id?: number
  quantity?: number
  pr_amount?: number
  pr_line_id?: number
  item_name?: string
  uom_name?: string
}

type Requisition = {
  id: number
  pr_number?: string
  pr_date?: string
  equipment_name?: string
  department_name?: string
  cost_center_name?: string
  expense_category_name?: string
  pr_value?: number
  currency_symbol?: string
  status?: string
  status_area?: string
  line_items?: LineItem[]
}

type PurchaseOrder = {
  id: number
  pr_header_id?: number
  pr_number?: string
  po_number?: string
  po_date?: string
  vendor_name?: string
  working_status?: string
  po_value?: number
  currency_symbol?: string
  line_items?: LineItem[]
}

const emptyPrForm = {
  pr_number: '', pr_date: '', cost_center_id: '', expense_category_id: '', department_id: '',
  sub_department_id: '', cell_id: '', equipment_id: '', sub_equipment_id: '', purchase_account_id: '',
  reason_id: '', route_id: '', pr_value: '', currency_id: '', pr_value_as_per_currency: '',
}

const emptyPoForm = {
  pr_header_id: '', po_number: '', po_date: '', vendor_id: '', vendor_contact_number: '',
  working_status: 'Pending', po_value: '', currency_id: '', cost_saving: 'No', action_for_cost_saving: '',
  saving_amount: '', po_not_share: 'No',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function PrpoTransactionsPage() {
  const [tab, setTab] = useState<'pr' | 'po'>('pr')

  const [requisitions, setRequisitions] = useState<Requisition[]>([])
  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [approvedPrs, setApprovedPrs] = useState<Requisition[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [costCenters, setCostCenters] = useState<Lookup[]>([])
  const [expenseCategories, setExpenseCategories] = useState<Lookup[]>([])
  const [departments, setDepartments] = useState<Lookup[]>([])
  const [subDepartments, setSubDepartments] = useState<Lookup[]>([])
  const [cells, setCells] = useState<Lookup[]>([])
  const [equipment, setEquipment] = useState<Lookup[]>([])
  const [subEquipment, setSubEquipment] = useState<Lookup[]>([])
  const [purchaseAccounts, setPurchaseAccounts] = useState<Lookup[]>([])
  const [reasons, setReasons] = useState<Lookup[]>([])
  const [routes, setRoutes] = useState<Lookup[]>([])
  const [currencies, setCurrencies] = useState<Lookup[]>([])
  const [items, setItems] = useState<Lookup[]>([])
  const [uoms, setUoms] = useState<Lookup[]>([])
  const [vendors, setVendors] = useState<Lookup[]>([])

  const [prDialogOpen, setPrDialogOpen] = useState(false)
  const [prForm, setPrForm] = useState(emptyPrForm)
  const [prLines, setPrLines] = useState<LineItem[]>([{}])

  const [poDialogOpen, setPoDialogOpen] = useState(false)
  const [poForm, setPoForm] = useState(emptyPoForm)
  const [poLines, setPoLines] = useState<LineItem[]>([])

  const loadLookups = async () => {
    try {
      const [ccRes, ecRes, depRes, subDepRes, cellRes, eqRes, subEqRes, paRes, reasonRes, routeRes, curRes, itemRes, uomRes, vendorRes] = await Promise.all([
        apiFetch('/api/masters/cost-centers'),
        apiFetch('/api/masters/expense-categories'),
        apiFetch('/api/masters/departments'),
        apiFetch('/api/masters/subdepartments'),
        apiFetch('/api/masters/cells'),
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/equipment-subunits'),
        apiFetch('/api/masters/purchase-accounts'),
        apiFetch('/api/masters/reasons'),
        apiFetch('/api/masters/prpo-routes'),
        apiFetch('/api/masters/currencies'),
        apiFetch('/api/masters/materials'),
        apiFetch('/api/masters/uom'),
        apiFetch('/api/masters/vendors'),
      ])
      setCostCenters(await ccRes.json())
      setExpenseCategories(await ecRes.json())
      setDepartments(await depRes.json())
      setSubDepartments(await subDepRes.json())
      setCells(await cellRes.json())
      setEquipment(await eqRes.json())
      setSubEquipment(await subEqRes.json())
      setPurchaseAccounts(await paRes.json())
      setReasons(await reasonRes.json())
      setRoutes(await routeRes.json())
      setCurrencies(await curRes.json())
      setItems(await itemRes.json())
      setUoms(await uomRes.json())
      setVendors(await vendorRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const loadRequisitions = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/prpo-transactions/requisitions')
      setRequisitions(await res.json())
    } catch (error) {
      setRequisitions([])
    } finally {
      setLoading(false)
    }
  }

  const loadOrders = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/prpo-transactions/orders')
      setOrders(await res.json())
    } catch (error) {
      setOrders([])
    } finally {
      setLoading(false)
    }
  }

  const loadApprovedPrs = async () => {
    try {
      const res = await apiFetch('/api/masters/prpo-transactions/requisitions/approved')
      setApprovedPrs(await res.json())
    } catch (error) {
      setApprovedPrs([])
    }
  }

  useEffect(() => {
    loadLookups()
    loadRequisitions()
    loadOrders()
  }, [])

  const filteredSubDepartments = useMemo(
    () => (prForm.department_id ? subDepartments.filter((s) => String(s.department_id) === prForm.department_id) : subDepartments),
    [subDepartments, prForm.department_id]
  )
  const filteredCells = useMemo(
    () => (prForm.sub_department_id ? cells.filter((c) => String(c.sub_department_id) === prForm.sub_department_id) : cells),
    [cells, prForm.sub_department_id]
  )
  const filteredEquipment = useMemo(
    () => (prForm.cell_id ? equipment.filter((e) => String(e.cell_id) === prForm.cell_id) : equipment),
    [equipment, prForm.cell_id]
  )

  const uomNameFor = (uomId?: number) => uoms.find((u) => u.id === uomId)?.uom_name as string | undefined

  // Requisitions -----------------------------------------------------------------------------

  const openCreatePr = () => {
    setPrForm(emptyPrForm)
    setPrLines([{}])
    setMessage('')
    setPrDialogOpen(true)
  }

  const updatePrLine = (index: number, patch: Partial<LineItem>) => {
    setPrLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }
  const addPrLine = () => setPrLines((prev) => [...prev, {}])
  const removePrLine = (index: number) => setPrLines((prev) => prev.filter((_, i) => i !== index))

  const handlePrSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const validLines = prLines.filter((l) => l.item_id && l.uom_id && l.quantity)
    if (!validLines.length) {
      setMessage('At least one complete line item (Item, UOM, Quantity) is required')
      return
    }

    const payload = {
      ...prForm,
      cost_center_id: prForm.cost_center_id ? Number(prForm.cost_center_id) : null,
      expense_category_id: prForm.expense_category_id ? Number(prForm.expense_category_id) : null,
      department_id: prForm.department_id ? Number(prForm.department_id) : null,
      sub_department_id: prForm.sub_department_id ? Number(prForm.sub_department_id) : null,
      cell_id: prForm.cell_id ? Number(prForm.cell_id) : null,
      equipment_id: prForm.equipment_id ? Number(prForm.equipment_id) : null,
      sub_equipment_id: prForm.sub_equipment_id ? Number(prForm.sub_equipment_id) : null,
      purchase_account_id: prForm.purchase_account_id ? Number(prForm.purchase_account_id) : null,
      reason_id: prForm.reason_id ? Number(prForm.reason_id) : null,
      route_id: prForm.route_id ? Number(prForm.route_id) : null,
      pr_value: prForm.pr_value ? Number(prForm.pr_value) : 0,
      currency_id: prForm.currency_id ? Number(prForm.currency_id) : null,
      pr_value_as_per_currency: prForm.pr_value_as_per_currency ? Number(prForm.pr_value_as_per_currency) : 0,
      line_items: validLines.map((l) => ({ item_id: Number(l.item_id), uom_id: Number(l.uom_id), quantity: Number(l.quantity), pr_amount: Number(l.pr_amount) || 0 })),
    }

    try {
      const response = await apiFetch('/api/masters/prpo-transactions/requisitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to create purchase requisition')
        return
      }
      setPrDialogOpen(false)
      loadRequisitions()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handlePrApprove = async (id: number) => {
    try {
      await apiFetch(`/api/masters/prpo-transactions/requisitions/${id}/approve`, { method: 'PUT' })
      loadRequisitions()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handlePrReject = async (id: number) => {
    try {
      await apiFetch(`/api/masters/prpo-transactions/requisitions/${id}/reject`, { method: 'PUT' })
      loadRequisitions()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handlePrDelete = async (id: number) => {
    try {
      await apiFetch(`/api/masters/prpo-transactions/requisitions/${id}`, { method: 'DELETE' })
      loadRequisitions()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  // Orders -------------------------------------------------------------------------------------

  const openCreatePo = async () => {
    setPoForm(emptyPoForm)
    setPoLines([])
    setMessage('')
    await loadApprovedPrs()
    setPoDialogOpen(true)
  }

  const handlePoPrSelect = async (prHeaderId: string) => {
    setPoForm((prev) => ({ ...prev, pr_header_id: prHeaderId }))
    if (!prHeaderId) {
      setPoLines([])
      return
    }
    try {
      const res = await apiFetch(`/api/masters/prpo-transactions/requisitions/${prHeaderId}`)
      const data = await res.json()
      setPoLines((data.line_items || []).map((l: LineItem) => ({ ...l, pr_line_id: l.id })))
    } catch (error) {
      setPoLines([])
    }
  }

  const updatePoLine = (index: number, patch: Partial<LineItem>) => {
    setPoLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  const handlePoSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    if (!poForm.pr_header_id || !poLines.length) {
      setMessage('Select an approved PR with line items first')
      return
    }

    const payload = {
      ...poForm,
      pr_header_id: Number(poForm.pr_header_id),
      vendor_id: poForm.vendor_id ? Number(poForm.vendor_id) : null,
      po_value: poForm.po_value ? Number(poForm.po_value) : 0,
      currency_id: poForm.currency_id ? Number(poForm.currency_id) : null,
      saving_amount: poForm.saving_amount ? Number(poForm.saving_amount) : 0,
      line_items: poLines.map((l) => ({
        pr_line_id: l.pr_line_id, item_id: Number(l.item_id), uom_id: Number(l.uom_id),
        quantity: Number(l.quantity) || 0, pr_amount: Number(l.pr_amount) || 0,
      })),
    }

    try {
      const response = await apiFetch('/api/masters/prpo-transactions/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to create purchase order')
        return
      }
      setPoDialogOpen(false)
      loadOrders()
      loadRequisitions()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handlePoDelete = async (id: number) => {
    try {
      await apiFetch(`/api/masters/prpo-transactions/orders/${id}`, { method: 'DELETE' })
      loadOrders()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const prPagination = usePagination(requisitions, 25)
  const poPagination = usePagination(orders, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">PR-PO Transactions</h1>
          <p className="text-sm text-slate-500">Raise Purchase Requisitions, approve them, and convert into Purchase Orders.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/masters/prpo" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Settings size={16} />
            Setup
          </Link>
          <button
            onClick={tab === 'pr' ? openCreatePr : openCreatePo}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            <Plus size={16} />
            {tab === 'pr' ? 'New Requisition' : 'New Purchase Order'}
          </button>
        </div>
      </div>

      <div className="flex w-fit gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
        <button
          onClick={() => setTab('pr')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${
            tab === 'pr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <FileText size={15} />
          Requisitions
        </button>
        <button
          onClick={() => setTab('po')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${
            tab === 'po' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <FileCheck2 size={15} />
          Purchase Orders
        </button>
      </div>

      {message ? <p className="text-sm text-blue-600">{message}</p> : null}

      {tab === 'pr' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {loading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="px-3 py-2">PR Number</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Equipment</th>
                    <th className="px-3 py-2">Cost Center</th>
                    <th className="px-3 py-2">Value</th>
                    <th className="px-3 py-2">Status Area</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {prPagination.pageItems.length ? prPagination.pageItems.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="px-3 py-2">{item.pr_number || '-'}</td>
                      <td className="px-3 py-2">{item.pr_date ? item.pr_date.slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2">{item.equipment_name || '-'}</td>
                      <td className="px-3 py-2">{item.cost_center_name || '-'}</td>
                      <td className="px-3 py-2">{item.currency_symbol || ''} {item.pr_value ?? '-'}</td>
                      <td className="px-3 py-2">{item.status_area || '-'}</td>
                      <td className="px-3 py-2">{item.status || 'Pending'}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          {!item.status ? (
                            <>
                              <button onClick={() => handlePrApprove(item.id)} className="rounded bg-green-50 px-2 py-1 text-xs font-medium text-green-700">Approve</button>
                              <button onClick={() => handlePrReject(item.id)} className="rounded bg-red-50 px-2 py-1 text-xs font-medium text-red-600">Reject</button>
                            </>
                          ) : null}
                          <button onClick={() => handlePrDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={8} className="px-3 py-4 text-slate-500">No purchase requisitions found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={prPagination.page} totalPages={prPagination.totalPages} total={prPagination.total} pageSize={prPagination.pageSize} onPageChange={prPagination.setPage} onPageSizeChange={prPagination.setPageSize} />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {loading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="px-3 py-2">PO Number</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">PR Number</th>
                    <th className="px-3 py-2">Vendor</th>
                    <th className="px-3 py-2">Value</th>
                    <th className="px-3 py-2">Working Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {poPagination.pageItems.length ? poPagination.pageItems.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="px-3 py-2">{item.po_number || '-'}</td>
                      <td className="px-3 py-2">{item.po_date ? item.po_date.slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2">{item.pr_number || '-'}</td>
                      <td className="px-3 py-2">{item.vendor_name || '-'}</td>
                      <td className="px-3 py-2">{item.currency_symbol || ''} {item.po_value ?? '-'}</td>
                      <td className="px-3 py-2">{item.working_status || '-'}</td>
                      <td className="px-3 py-2">
                        <button onClick={() => handlePoDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No purchase orders found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={poPagination.page} totalPages={poPagination.totalPages} total={poPagination.total} pageSize={poPagination.pageSize} onPageChange={poPagination.setPage} onPageSizeChange={poPagination.setPageSize} />
        </div>
      )}

      {/* New Requisition dialog */}
      <Dialog open={prDialogOpen} onOpenChange={setPrDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handlePrSubmit}>
            <DialogHeader>
              <DialogTitle>New Purchase Requisition</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-3 gap-3">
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
              <Field label="Department">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.department_id} onChange={(e) => setPrForm({ ...prForm, department_id: e.target.value, sub_department_id: '', cell_id: '', equipment_id: '' })}>
                  <option value="">Select</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{String(d.department_name)}</option>)}
                </select>
              </Field>
              <Field label="Sub Department">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.sub_department_id} onChange={(e) => setPrForm({ ...prForm, sub_department_id: e.target.value, cell_id: '', equipment_id: '' })}>
                  <option value="">Select</option>
                  {filteredSubDepartments.map((s) => <option key={s.id} value={s.id}>{String(s.sub_department_name)}</option>)}
                </select>
              </Field>
              <Field label="Cell">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.cell_id} onChange={(e) => setPrForm({ ...prForm, cell_id: e.target.value, equipment_id: '' })}>
                  <option value="">Select</option>
                  {filteredCells.map((c) => <option key={c.id} value={c.id}>{String(c.cell_name)}</option>)}
                </select>
              </Field>
              <Field label="Equipment">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.equipment_id} onChange={(e) => setPrForm({ ...prForm, equipment_id: e.target.value })}>
                  <option value="">Select</option>
                  {filteredEquipment.map((e) => <option key={e.id} value={e.id}>{String(e.equipment_name)}</option>)}
                </select>
              </Field>
              <Field label="Sub Equipment">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.sub_equipment_id} onChange={(e) => setPrForm({ ...prForm, sub_equipment_id: e.target.value })}>
                  <option value="">Select</option>
                  {subEquipment.map((s) => <option key={s.id} value={s.id}>{String(s.sub_unit_name)}</option>)}
                </select>
              </Field>
              <Field label="Purchase Account">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.purchase_account_id} onChange={(e) => setPrForm({ ...prForm, purchase_account_id: e.target.value })}>
                  <option value="">Select</option>
                  {purchaseAccounts.map((p) => <option key={p.id} value={p.id}>{String(p.purchase_account_name)}</option>)}
                </select>
              </Field>
              <Field label="Reason">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.reason_id} onChange={(e) => setPrForm({ ...prForm, reason_id: e.target.value })}>
                  <option value="">Select</option>
                  {reasons.map((r) => <option key={r.id} value={r.id}>{String(r.reason_name)}</option>)}
                </select>
              </Field>
              <Field label="Route">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.route_id} onChange={(e) => setPrForm({ ...prForm, route_id: e.target.value })}>
                  <option value="">Select</option>
                  {routes.map((r) => <option key={r.id} value={r.id}>{String(r.employee_name)}</option>)}
                </select>
              </Field>
              <Field label="Currency">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.currency_id} onChange={(e) => setPrForm({ ...prForm, currency_id: e.target.value })}>
                  <option value="">Select</option>
                  {currencies.map((c) => <option key={c.id} value={c.id}>{String(c.currency)} ({String(c.symbol)})</option>)}
                </select>
              </Field>
              <Field label="PR Value">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.pr_value} onChange={(e) => setPrForm({ ...prForm, pr_value: e.target.value })} />
              </Field>
              <Field label="PR Value (Currency)">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={prForm.pr_value_as_per_currency} onChange={(e) => setPrForm({ ...prForm, pr_value_as_per_currency: e.target.value })} />
              </Field>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-medium text-slate-700">Line Items</p>
                <button type="button" onClick={addPrLine} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700">
                  <Plus size={12} /> Add Item
                </button>
              </div>
              <div className="space-y-2">
                {prLines.map((line, index) => (
                  <div key={index} className="grid grid-cols-[2fr_1.2fr_0.8fr_1fr_auto] items-end gap-2">
                    <Field label="Item">
                      <select className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.item_id || ''} onChange={(e) => updatePrLine(index, { item_id: Number(e.target.value) || undefined })}>
                        <option value="">Select Item</option>
                        {items.map((i) => <option key={i.id} value={i.id}>{String(i.item_name)}</option>)}
                      </select>
                    </Field>
                    <Field label="UOM">
                      <select className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.uom_id || ''} onChange={(e) => updatePrLine(index, { uom_id: Number(e.target.value) || undefined })}>
                        <option value="">Select</option>
                        {uoms.map((u) => <option key={u.id} value={u.id}>{String(u.uom_name)}</option>)}
                      </select>
                    </Field>
                    <Field label="Qty">
                      <input type="number" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.quantity || ''} onChange={(e) => updatePrLine(index, { quantity: Number(e.target.value) || undefined })} />
                    </Field>
                    <Field label="Amount">
                      <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.pr_amount || ''} onChange={(e) => updatePrLine(index, { pr_amount: Number(e.target.value) || undefined })} />
                    </Field>
                    <button type="button" onClick={() => removePrLine(index)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 disabled:opacity-30" disabled={prLines.length === 1}>
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setPrDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Create</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Purchase Order dialog */}
      <Dialog open={poDialogOpen} onOpenChange={setPoDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handlePoSubmit}>
            <DialogHeader>
              <DialogTitle>New Purchase Order</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Approved Requisition">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.pr_header_id} onChange={(e) => handlePoPrSelect(e.target.value)}>
                  <option value="">Select PR</option>
                  {approvedPrs.map((pr) => <option key={pr.id} value={pr.id}>{pr.pr_number}</option>)}
                </select>
              </Field>
              <Field label="PO Number">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.po_number} onChange={(e) => setPoForm({ ...poForm, po_number: e.target.value })} />
              </Field>
              <Field label="PO Date">
                <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.po_date} onChange={(e) => setPoForm({ ...poForm, po_date: e.target.value })} />
              </Field>
              <Field label="Vendor">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.vendor_id} onChange={(e) => setPoForm({ ...poForm, vendor_id: e.target.value })}>
                  <option value="">Select</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{String(v.vendor_name)}</option>)}
                </select>
              </Field>
              <Field label="Vendor Contact Number">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.vendor_contact_number} onChange={(e) => setPoForm({ ...poForm, vendor_contact_number: e.target.value })} />
              </Field>
              <Field label="Working Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.working_status} onChange={(e) => setPoForm({ ...poForm, working_status: e.target.value })}>
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </Field>
              <Field label="Currency">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.currency_id} onChange={(e) => setPoForm({ ...poForm, currency_id: e.target.value })}>
                  <option value="">Select</option>
                  {currencies.map((c) => <option key={c.id} value={c.id}>{String(c.currency)} ({String(c.symbol)})</option>)}
                </select>
              </Field>
              <Field label="PO Value">
                <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.po_value} onChange={(e) => setPoForm({ ...poForm, po_value: e.target.value })} />
              </Field>
              <Field label="Cost Saving?">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.cost_saving} onChange={(e) => setPoForm({ ...poForm, cost_saving: e.target.value })}>
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                </select>
              </Field>
              {poForm.cost_saving === 'Yes' ? (
                <>
                  <Field label="Action for Cost Saving">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.action_for_cost_saving} onChange={(e) => setPoForm({ ...poForm, action_for_cost_saving: e.target.value })} />
                  </Field>
                  <Field label="Saving Amount">
                    <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={poForm.saving_amount} onChange={(e) => setPoForm({ ...poForm, saving_amount: e.target.value })} />
                  </Field>
                </>
              ) : null}
            </div>

            {poLines.length ? (
              <div className="mt-4">
                <p className="mb-2 text-sm font-medium text-slate-700">Line Items (from selected PR)</p>
                <div className="space-y-2">
                  {poLines.map((line, index) => (
                    <div key={index} className="grid grid-cols-[2fr_1fr_0.8fr_1fr] items-end gap-2">
                      <Field label="Item">
                        <input disabled className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm" value={line.item_name || ''} />
                      </Field>
                      <Field label="UOM">
                        <input disabled className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm" value={line.uom_name || uomNameFor(line.uom_id) || ''} />
                      </Field>
                      <Field label="Qty">
                        <input type="number" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.quantity || ''} onChange={(e) => updatePoLine(index, { quantity: Number(e.target.value) || undefined })} />
                      </Field>
                      <Field label="Amount">
                        <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.pr_amount || ''} onChange={(e) => updatePoLine(index, { pr_amount: Number(e.target.value) || undefined })} />
                      </Field>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setPoDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Create</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
