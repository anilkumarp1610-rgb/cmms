import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api'
import { FileText, LayoutDashboard, Pencil, Plus, RefreshCw, Search, Table2, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import SortableHeader from '../components/SortableHeader'
import { useSortableData } from '../hooks/useSortableData'
import AmcDashboard from '../components/AmcDashboard'
import AmcRenewDialog from '../components/AmcRenewDialog'
import AmcHistoryManager from '../components/AmcHistoryManager'

type Equipment = { id: number; equipment_name?: string }
type SubEquipment = { id: number; sub_unit_name?: string }
type Frequency = { id: number; name?: string }
type PurchaseOrder = { id: number; po_number?: string }

type AmcEntry = {
  id: number
  amc_name?: string
  amc_description?: string
  amc_date?: string
  equipment_id?: number; equipment_name?: string
  department_name?: string
  sub_equipment_id?: number; sub_equipment_name?: string
  frequency_id?: number; frequency_name?: string
  purchase_order_header_id?: number; po_number?: string
  valid_from_date?: string
  valid_to_date?: string
  last_renewal_date?: string
  next_renewal_date?: string
  amc_status?: string
  status?: string
}

const emptyForm = {
  amc_name: '', amc_description: '', amc_date: '', equipment_id: '', sub_equipment_id: '',
  frequency_id: '', purchase_order_header_id: '', valid_from_date: '', last_renewal_date: '', status: 'Active',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

// Renew is only offered once the contract is actually due: no Next_Renewal_Date yet (never
// renewed since creation - the "Plan" record still needs its first renewal) or that date has
// already passed. A contract that's still comfortably in its current cycle has nothing to renew.
const isRenewDue = (item: AmcEntry) => !item.next_renewal_date || new Date(item.next_renewal_date) < new Date()

export default function AmcRegisterPage() {
  const [entries, setEntries] = useState<AmcEntry[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [subEquipment, setSubEquipment] = useState<SubEquipment[]>([])
  const [frequencies, setFrequencies] = useState<Frequency[]>([])
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [renewEntity, setRenewEntity] = useState<AmcEntry | null>(null)
  const [historyEntity, setHistoryEntity] = useState<AmcEntry | null>(null)
  const [activeTab, setActiveTab] = useState<'dashboard' | 'grid'>('grid')
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const loadLookups = async () => {
    try {
      const [eqRes, subRes, freqRes, poRes] = await Promise.all([
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/equipment-subunits'),
        apiFetch('/api/masters/frequencies'),
        apiFetch('/api/masters/amc-register/purchase-orders'),
      ])
      setEquipment(await eqRes.json())
      setSubEquipment(await subRes.json())
      setFrequencies(await freqRes.json())
      setPurchaseOrders(await poRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const loadEntries = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/amc-register')
      setEntries(await res.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLookups()
    loadEntries()
  }, [])

  const filteredEntries = useMemo(() => {
    if (!searchTerm) return entries
    const term = searchTerm.toLowerCase()
    return entries.filter((e) =>
      (e.amc_name || '').toLowerCase().includes(term) ||
      (e.equipment_name || '').toLowerCase().includes(term) ||
      (e.department_name || '').toLowerCase().includes(term)
    )
  }, [entries, searchTerm])

  const { sorted: sortedEntries, sortKey, sortDirection, toggleSort } = useSortableData(filteredEntries)

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleEdit = (item: AmcEntry) => {
    setEditingId(item.id)
    setForm({
      amc_name: item.amc_name || '',
      amc_description: item.amc_description || '',
      amc_date: item.amc_date ? item.amc_date.slice(0, 10) : '',
      equipment_id: item.equipment_id ? String(item.equipment_id) : '',
      sub_equipment_id: item.sub_equipment_id ? String(item.sub_equipment_id) : '',
      frequency_id: item.frequency_id ? String(item.frequency_id) : '',
      purchase_order_header_id: item.purchase_order_header_id ? String(item.purchase_order_header_id) : '',
      valid_from_date: item.valid_from_date ? item.valid_from_date.slice(0, 10) : '',
      last_renewal_date: item.last_renewal_date ? item.last_renewal_date.slice(0, 10) : '',
      status: item.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      equipment_id: form.equipment_id ? Number(form.equipment_id) : null,
      sub_equipment_id: form.sub_equipment_id ? Number(form.sub_equipment_id) : null,
      frequency_id: form.frequency_id ? Number(form.frequency_id) : null,
      purchase_order_header_id: form.purchase_order_header_id ? Number(form.purchase_order_header_id) : null,
    }

    const url = editingId ? `/api/masters/amc-register/${editingId}` : '/api/masters/amc-register'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save AMC record')
        return
      }
      setDialogOpen(false)
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/amc-register/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete AMC record')
        return
      }
      setMessage('AMC record deleted')
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sortedEntries, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">AMC Register</h1>
          <p className="text-sm text-slate-500">Track Annual Maintenance Contracts and their renewal cycles.</p>
        </div>
        {activeTab === 'grid' ? (
          <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            <Plus size={16} />
            New AMC
          </button>
        ) : null}
      </div>

      <div className="flex w-fit gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${
            activeTab === 'dashboard' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <LayoutDashboard size={15} />
          Dashboard
        </button>
        <button
          onClick={() => setActiveTab('grid')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${
            activeTab === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Table2 size={15} />
          Grid Data
        </button>
      </div>

      {message ? <p className="text-sm text-blue-600">{message}</p> : null}

      {activeTab === 'dashboard' ? (
        <AmcDashboard />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
            <Search size={16} className="text-slate-400" />
            <input
              className="w-full outline-none"
              placeholder="Search by AMC name, equipment or department"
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
                    <SortableHeader label="AMC Name" active={sortKey === 'amc_name'} direction={sortDirection} onClick={() => toggleSort('amc_name')} />
                    <SortableHeader label="Equipment" active={sortKey === 'equipment_name'} direction={sortDirection} onClick={() => toggleSort('equipment_name')} />
                    <SortableHeader label="Department" active={sortKey === 'department_name'} direction={sortDirection} onClick={() => toggleSort('department_name')} />
                    <SortableHeader label="Frequency" active={sortKey === 'frequency_name'} direction={sortDirection} onClick={() => toggleSort('frequency_name')} />
                    <SortableHeader label="Valid From" active={sortKey === 'valid_from_date'} direction={sortDirection} onClick={() => toggleSort('valid_from_date')} />
                    <SortableHeader label="Next Renewal" active={sortKey === 'next_renewal_date'} direction={sortDirection} onClick={() => toggleSort('next_renewal_date')} />
                    <SortableHeader label="Contract Status" active={sortKey === 'amc_status'} direction={sortDirection} onClick={() => toggleSort('amc_status')} />
                    <th className="px-3 py-2">Active</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.length ? pageItems.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="px-3 py-2">{item.amc_name || '-'}</td>
                      <td className="px-3 py-2">{item.equipment_name || '-'}</td>
                      <td className="px-3 py-2">{item.department_name || '-'}</td>
                      <td className="px-3 py-2">{item.frequency_name || '-'}</td>
                      <td className="px-3 py-2">{item.valid_from_date ? item.valid_from_date.slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2">{item.next_renewal_date ? item.next_renewal_date.slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2">{item.amc_status || '-'}</td>
                      <td className="px-3 py-2">{item.status || '-'}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                          <button onClick={() => setHistoryEntity(item)} className="rounded bg-slate-100 p-2" title="Documents & Renewal History"><FileText size={14} /></button>
                          {isRenewDue(item) ? (
                            <button onClick={() => setRenewEntity(item)} className="rounded bg-slate-100 p-2" title="Renew"><RefreshCw size={14} /></button>
                          ) : null}
                          <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={9} className="px-3 py-4 text-slate-500">No AMC records found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit AMC' : 'New AMC'}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <Field label="AMC Name">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.amc_name} onChange={(e) => setForm({ ...form, amc_name: e.target.value })} />
              </Field>
              <Field label="AMC Date">
                <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.amc_date} onChange={(e) => setForm({ ...form, amc_date: e.target.value })} />
              </Field>
              <Field label="Equipment">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value })}>
                  <option value="">Select Equipment</option>
                  {equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.equipment_name}</option>)}
                </select>
              </Field>
              <Field label="Sub Equipment">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.sub_equipment_id} onChange={(e) => setForm({ ...form, sub_equipment_id: e.target.value })}>
                  <option value="">Select Sub Equipment</option>
                  {subEquipment.map((s) => <option key={s.id} value={s.id}>{s.sub_unit_name}</option>)}
                </select>
              </Field>
              <Field label="Frequency">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.frequency_id} onChange={(e) => setForm({ ...form, frequency_id: e.target.value })}>
                  <option value="">Select Frequency</option>
                  {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Purchase Order">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.purchase_order_header_id} onChange={(e) => setForm({ ...form, purchase_order_header_id: e.target.value })}>
                  <option value="">None</option>
                  {purchaseOrders.map((po) => <option key={po.id} value={po.id}>{po.po_number}</option>)}
                </select>
              </Field>
              <Field label="Valid From Date">
                <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.valid_from_date} onChange={(e) => setForm({ ...form, valid_from_date: e.target.value })} />
              </Field>
              <Field label="Last Renewal Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.last_renewal_date} onChange={(e) => setForm({ ...form, last_renewal_date: e.target.value })} />
              </Field>
              <div className="col-span-2">
                <Field label="Description">
                  <textarea rows={3} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.amc_description} onChange={(e) => setForm({ ...form, amc_description: e.target.value })} />
                </Field>
              </div>
              {editingId ? (
                <Field label="Status">
                  <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </Field>
              ) : null}
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
                {editingId ? 'Update' : 'Create'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AmcRenewDialog
        open={Boolean(renewEntity)}
        onOpenChange={(open) => { if (!open) setRenewEntity(null) }}
        amcId={renewEntity?.id ?? null}
        amcName={renewEntity?.amc_name || ''}
        currentFrequencyId={renewEntity?.frequency_id ?? null}
        frequencies={frequencies}
        onRenewed={loadEntries}
      />

      <AmcHistoryManager
        open={Boolean(historyEntity)}
        onOpenChange={(open) => { if (!open) setHistoryEntity(null) }}
        amcId={historyEntity?.id ?? null}
        amcLabel={historyEntity?.amc_name || ''}
      />
    </div>
  )
}
