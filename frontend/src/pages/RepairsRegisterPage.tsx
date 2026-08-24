import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Plus, Send, PackageCheck, Trash2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'

type Lookup = { id: number; [key: string]: unknown }

type LineItem = {
  id?: number
  item_no?: string
  item_description?: string
  hsn_code?: string
  out_quantity?: number
  in_quantity?: number
  uom_id?: number
  uom_name?: string
  price_per_quantity?: number
  is_in_warranty?: boolean
  warranty_expire_date?: string
}

type RepairEntry = {
  id: number
  challan_ref_no?: string
  equipment_id?: number
  equipment_name?: string
  challan_type_id?: number
  challan_type_name?: string
  smrc_job_date?: string
  challan_status?: string
  supplier_name?: string
  line_items?: LineItem[]
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

const emptyCreateForm = { equipment_id: '', challan_type_id: '', smrc_job_id: '', smrc_job_date: '', supplier_job_no: '', problem_desc: '', action_taken: '' }
const emptyChallanForm = { challan_no: '', challan_date: '', challan_out_no: '', challan_out_date: '', expected_date_return: '', date_of_send: '', supplier_id: '', sender_by: '' }
const emptyInwardForm = { received_by: '', inspected_by: '', challan_inward_number: '', remarks: '', challan_inward_date: '', handed_to_finance: false, handed_to_finance_by: '' }

export default function RepairsRegisterPage() {
  const [entries, setEntries] = useState<RepairEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [equipment, setEquipment] = useState<Lookup[]>([])
  const [challanTypes, setChallanTypes] = useState<Lookup[]>([])
  const [vendors, setVendors] = useState<Lookup[]>([])
  const [employees, setEmployees] = useState<Lookup[]>([])
  const [uoms, setUoms] = useState<Lookup[]>([])

  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState(emptyCreateForm)
  const [createLines, setCreateLines] = useState<LineItem[]>([{}])

  const [challanTarget, setChallanTarget] = useState<RepairEntry | null>(null)
  const [challanForm, setChallanForm] = useState(emptyChallanForm)

  const [inwardTarget, setInwardTarget] = useState<RepairEntry | null>(null)
  const [inwardForm, setInwardForm] = useState(emptyInwardForm)
  const [inwardLines, setInwardLines] = useState<LineItem[]>([])

  const loadEntries = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/repairs-register')
      setEntries(await res.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEntries()
    Promise.all([
      apiFetch('/api/masters/equipment'),
      apiFetch('/api/masters/repairs-register/challan-types'),
      apiFetch('/api/masters/vendors'),
      apiFetch('/api/masters/employees'),
      apiFetch('/api/masters/uom'),
    ]).then(async ([eqRes, ctRes, vRes, empRes, uomRes]) => {
      setEquipment(await eqRes.json())
      setChallanTypes(await ctRes.json())
      setVendors(await vRes.json())
      setEmployees(await empRes.json())
      setUoms(await uomRes.json())
    }).catch(() => {})
  }, [])

  // Create -----------------------------------------------------------------------------------

  const openCreate = () => {
    setCreateForm(emptyCreateForm)
    setCreateLines([{}])
    setMessage('')
    setCreateOpen(true)
  }

  const updateCreateLine = (index: number, patch: Partial<LineItem>) => {
    setCreateLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }
  const addCreateLine = () => setCreateLines((prev) => [...prev, {}])
  const removeCreateLine = (index: number) => setCreateLines((prev) => prev.filter((_, i) => i !== index))

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')
    const validLines = createLines.filter((l) => l.item_description && l.uom_id && l.out_quantity)
    if (!validLines.length) {
      setMessage('At least one complete line item (Description, UOM, Out Qty) is required')
      return
    }
    try {
      const response = await apiFetch('/api/masters/repairs-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...createForm,
          equipment_id: Number(createForm.equipment_id),
          challan_type_id: Number(createForm.challan_type_id),
          line_items: validLines,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to create repair entry')
        return
      }
      setCreateOpen(false)
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  // Challan (stage 2) --------------------------------------------------------------------------

  const openChallan = (entry: RepairEntry) => {
    setChallanTarget(entry)
    setChallanForm(emptyChallanForm)
    setMessage('')
  }

  const handleChallanSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!challanTarget) return
    setMessage('')
    try {
      const response = await apiFetch(`/api/masters/repairs-register/${challanTarget.id}/challan`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...challanForm, supplier_id: Number(challanForm.supplier_id), sender_by: challanForm.sender_by ? Number(challanForm.sender_by) : null }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save challan')
        return
      }
      setChallanTarget(null)
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  // Inward (stage 3) ----------------------------------------------------------------------------

  const openInward = async (entry: RepairEntry) => {
    setInwardTarget(entry)
    setInwardForm(emptyInwardForm)
    setMessage('')
    try {
      const res = await apiFetch(`/api/masters/repairs-register/${entry.id}`)
      const data = await res.json()
      setInwardLines((data.line_items || []).map((l: LineItem) => ({ ...l, in_quantity: l.in_quantity ?? l.out_quantity })))
    } catch (error) {
      setInwardLines([])
    }
  }

  const updateInwardLine = (index: number, patch: Partial<LineItem>) => {
    setInwardLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  const handleInwardSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inwardTarget) return
    setMessage('')
    try {
      const response = await apiFetch(`/api/masters/repairs-register/${inwardTarget.id}/inward`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...inwardForm,
          received_by: inwardForm.received_by ? Number(inwardForm.received_by) : null,
          inspected_by: inwardForm.inspected_by ? Number(inwardForm.inspected_by) : null,
          handed_to_finance_by: inwardForm.handed_to_finance_by ? Number(inwardForm.handed_to_finance_by) : null,
          line_items: inwardLines,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save inward challan')
        return
      }
      setInwardTarget(null)
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/masters/repairs-register/${id}`, { method: 'DELETE' })
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(entries, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Maintenance' }, { label: 'Repairs Register' }]} />
          <h1 className="text-2xl font-semibold">Repairs Register</h1>
          <p className="text-sm text-slate-500">Track items sent out for repair — challan out, and inward on return.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Repair Entry
        </button>
      </div>

      {message ? <p className="text-sm text-blue-600">{message}</p> : null}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Ref</th>
                  <th className="px-3 py-2">Equipment</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Job Date</th>
                  <th className="px-3 py-2">Supplier</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{entry.challan_ref_no || '-'}</td>
                    <td className="px-3 py-2">{entry.equipment_name || '-'}</td>
                    <td className="px-3 py-2">{entry.challan_type_name || '-'}</td>
                    <td className="px-3 py-2">{entry.smrc_job_date ? entry.smrc_job_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{entry.supplier_name || '-'}</td>
                    <td className="px-3 py-2">{entry.challan_status || '-'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        {entry.challan_status === 'New Repaire Entry' ? (
                          <button onClick={() => openChallan(entry)} className="flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700" title="Send Challan"><Send size={12} />Challan</button>
                        ) : null}
                        {entry.challan_status === 'Challan Created' || entry.challan_status === 'Material Pending' ? (
                          <button onClick={() => openInward(entry)} className="flex items-center gap-1 rounded bg-green-50 px-2 py-1 text-xs font-medium text-green-700" title="Inward"><PackageCheck size={12} />Inward</button>
                        ) : null}
                        <button onClick={() => handleDelete(entry.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No repair entries found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      </div>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <form onSubmit={handleCreateSubmit}>
            <DialogHeader>
              <DialogTitle>New Repair Entry</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Equipment">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={createForm.equipment_id} onChange={(e) => setCreateForm({ ...createForm, equipment_id: e.target.value })}>
                  <option value="">Select Equipment</option>
                  {equipment.map((eq) => <option key={eq.id} value={eq.id}>{String(eq.equipment_name)}</option>)}
                </select>
              </Field>
              <Field label="Challan Type">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={createForm.challan_type_id} onChange={(e) => setCreateForm({ ...createForm, challan_type_id: e.target.value })}>
                  <option value="">Select Type</option>
                  {challanTypes.map((c) => <option key={c.id} value={c.id}>{String(c.challan_type_name)}</option>)}
                </select>
              </Field>
              <Field label="Job Id">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={createForm.smrc_job_id} onChange={(e) => setCreateForm({ ...createForm, smrc_job_id: e.target.value })} />
              </Field>
              <Field label="Job Date">
                <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={createForm.smrc_job_date} onChange={(e) => setCreateForm({ ...createForm, smrc_job_date: e.target.value })} />
              </Field>
              <Field label="Supplier Job No">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={createForm.supplier_job_no} onChange={(e) => setCreateForm({ ...createForm, supplier_job_no: e.target.value })} />
              </Field>
              <div />
              <div className="col-span-2">
                <Field label="Problem Description">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={createForm.problem_desc} onChange={(e) => setCreateForm({ ...createForm, problem_desc: e.target.value })} />
                </Field>
              </div>
              <div className="col-span-2">
                <Field label="Action Taken">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={createForm.action_taken} onChange={(e) => setCreateForm({ ...createForm, action_taken: e.target.value })} />
                </Field>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-medium text-slate-700">Items Sent for Repair</p>
                <button type="button" onClick={addCreateLine} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700">
                  <Plus size={12} /> Add Item
                </button>
              </div>
              <div className="space-y-2">
                {createLines.map((line, index) => (
                  <div key={index} className="grid grid-cols-[1fr_1.5fr_0.8fr_0.7fr_0.9fr_auto] items-end gap-2">
                    <Field label="Item No">
                      <input className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.item_no || ''} onChange={(e) => updateCreateLine(index, { item_no: e.target.value })} />
                    </Field>
                    <Field label="Description">
                      <input className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.item_description || ''} onChange={(e) => updateCreateLine(index, { item_description: e.target.value })} />
                    </Field>
                    <Field label="UOM">
                      <select className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.uom_id || ''} onChange={(e) => updateCreateLine(index, { uom_id: Number(e.target.value) || undefined })}>
                        <option value="">Select</option>
                        {uoms.map((u) => <option key={u.id} value={u.id}>{String(u.uom_name)}</option>)}
                      </select>
                    </Field>
                    <Field label="Out Qty">
                      <input type="number" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.out_quantity || ''} onChange={(e) => updateCreateLine(index, { out_quantity: Number(e.target.value) || undefined })} />
                    </Field>
                    <Field label="Price/Qty">
                      <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.price_per_quantity || ''} onChange={(e) => updateCreateLine(index, { price_per_quantity: Number(e.target.value) || undefined })} />
                    </Field>
                    <button type="button" onClick={() => removeCreateLine(index)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 disabled:opacity-30" disabled={createLines.length === 1}>
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Create</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Challan dialog */}
      <Dialog open={Boolean(challanTarget)} onOpenChange={(open) => { if (!open) setChallanTarget(null) }}>
        <DialogContent>
          <form onSubmit={handleChallanSubmit}>
            <DialogHeader>
              <DialogTitle>Send Challan — {challanTarget?.challan_ref_no}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Supplier / Vendor">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={challanForm.supplier_id} onChange={(e) => setChallanForm({ ...challanForm, supplier_id: e.target.value })}>
                  <option value="">Select Vendor</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{String(v.vendor_name)}</option>)}
                </select>
              </Field>
              <Field label="Sent By">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={challanForm.sender_by} onChange={(e) => setChallanForm({ ...challanForm, sender_by: e.target.value })}>
                  <option value="">Select Employee</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{String(e.employee_name)}</option>)}
                </select>
              </Field>
              <Field label="Challan No">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={challanForm.challan_no} onChange={(e) => setChallanForm({ ...challanForm, challan_no: e.target.value })} />
              </Field>
              <Field label="Challan Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={challanForm.challan_date} onChange={(e) => setChallanForm({ ...challanForm, challan_date: e.target.value })} />
              </Field>
              <Field label="Challan Out No">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={challanForm.challan_out_no} onChange={(e) => setChallanForm({ ...challanForm, challan_out_no: e.target.value })} />
              </Field>
              <Field label="Challan Out Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={challanForm.challan_out_date} onChange={(e) => setChallanForm({ ...challanForm, challan_out_date: e.target.value })} />
              </Field>
              <Field label="Date of Send">
                <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={challanForm.date_of_send} onChange={(e) => setChallanForm({ ...challanForm, date_of_send: e.target.value })} />
              </Field>
              <Field label="Expected Return Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={challanForm.expected_date_return} onChange={(e) => setChallanForm({ ...challanForm, expected_date_return: e.target.value })} />
              </Field>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setChallanTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save Challan</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Inward dialog */}
      <Dialog open={Boolean(inwardTarget)} onOpenChange={(open) => { if (!open) setInwardTarget(null) }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <form onSubmit={handleInwardSubmit}>
            <DialogHeader>
              <DialogTitle>Inward — {inwardTarget?.challan_ref_no}</DialogTitle>
            </DialogHeader>

            <div className="mb-4">
              <p className="mb-2 text-sm font-medium text-slate-700">Items Returned</p>
              <div className="space-y-2">
                {inwardLines.map((line, index) => (
                  <div key={line.id ?? index} className="grid grid-cols-[1.6fr_0.7fr_0.7fr_0.7fr_1fr] items-end gap-2 rounded-lg border border-slate-100 p-2">
                    <div className="text-sm text-slate-700">{line.item_description} <span className="text-xs text-slate-400">(Out: {line.out_quantity})</span></div>
                    <Field label="In Qty">
                      <input type="number" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" value={line.in_quantity ?? ''} onChange={(e) => updateInwardLine(index, { in_quantity: Number(e.target.value) || undefined })} />
                    </Field>
                    <label className="flex items-center gap-1.5 text-xs text-slate-600">
                      <input type="checkbox" checked={Boolean(line.is_in_warranty)} onChange={(e) => updateInwardLine(index, { is_in_warranty: e.target.checked })} />
                      In Warranty
                    </label>
                    <Field label="Warranty Expiry">
                      <input type="date" disabled={!line.is_in_warranty} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm disabled:bg-slate-50" value={line.warranty_expire_date ? line.warranty_expire_date.slice(0, 10) : ''} onChange={(e) => updateInwardLine(index, { warranty_expire_date: e.target.value })} />
                    </Field>
                    <div />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Received By">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={inwardForm.received_by} onChange={(e) => setInwardForm({ ...inwardForm, received_by: e.target.value })}>
                  <option value="">Select Employee</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{String(e.employee_name)}</option>)}
                </select>
              </Field>
              <Field label="Inspected By">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={inwardForm.inspected_by} onChange={(e) => setInwardForm({ ...inwardForm, inspected_by: e.target.value })}>
                  <option value="">Select Employee</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{String(e.employee_name)}</option>)}
                </select>
              </Field>
              <Field label="Inward Number">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={inwardForm.challan_inward_number} onChange={(e) => setInwardForm({ ...inwardForm, challan_inward_number: e.target.value })} />
              </Field>
              <Field label="Inward Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={inwardForm.challan_inward_date} onChange={(e) => setInwardForm({ ...inwardForm, challan_inward_date: e.target.value })} />
              </Field>
              <div className="col-span-2">
                <Field label="Remarks">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={inwardForm.remarks} onChange={(e) => setInwardForm({ ...inwardForm, remarks: e.target.value })} />
                </Field>
              </div>
              <label className="col-span-2 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={inwardForm.handed_to_finance} onChange={(e) => setInwardForm({ ...inwardForm, handed_to_finance: e.target.checked })} />
                Handed over to Finance
              </label>
              {inwardForm.handed_to_finance ? (
                <Field label="Handed Over To">
                  <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={inwardForm.handed_to_finance_by} onChange={(e) => setInwardForm({ ...inwardForm, handed_to_finance_by: e.target.value })}>
                    <option value="">Select Employee</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{String(e.employee_name)}</option>)}
                  </select>
                </Field>
              ) : null}
            </div>

            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setInwardTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white">Save Inward</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
