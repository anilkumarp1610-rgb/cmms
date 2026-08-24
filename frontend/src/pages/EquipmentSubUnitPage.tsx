import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'

type EquipmentType = { id: number; equipment_type_name?: string }
type SubUnit = { id: number; sub_unit_name?: string; equipment_type_id?: number; equipment_type_name?: string; status?: string }

const emptyForm = { sub_unit_name: '', equipment_type_id: '', status: 'Active' }

export default function EquipmentSubUnitPage() {
  const [subUnits, setSubUnits] = useState<SubUnit[]>([])
  const [types, setTypes] = useState<EquipmentType[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredSubUnits = subUnits.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.sub_unit_name, item.equipment_type_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredSubUnits, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [subUnitsRes, typesRes] = await Promise.all([
        apiFetch('/api/masters/equipment-subunits'),
        apiFetch('/api/masters/equipment-types'),
      ])
      const [subUnitsData, typesData] = await Promise.all([subUnitsRes.json(), typesRes.json()])
      setSubUnits(subUnitsData)
      setTypes(typesData)
    } catch (error) {
      setSubUnits([])
      setTypes([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      equipment_type_id: form.equipment_type_id ? Number(form.equipment_type_id) : null,
    }

    const url = editingId ? `/api/masters/equipment-subunits/${editingId}` : '/api/masters/equipment-subunits'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save equipment sub-unit')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (subUnit: SubUnit) => {
    setEditingId(subUnit.id)
    setForm({
      sub_unit_name: subUnit.sub_unit_name || '',
      equipment_type_id: subUnit.equipment_type_id ? String(subUnit.equipment_type_id) : '',
      status: subUnit.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/equipment-subunits/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete equipment sub-unit')
        return
      }
      setMessage('Equipment sub-unit deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Equipment', to: '/masters/equipment' }, { label: 'Setup', to: '/masters/equipment/setup' }, { label: 'Equipment SubUnits' }]} />
          <h1 className="text-2xl font-semibold">Equipment SubUnits</h1>
          <p className="text-sm text-slate-500">Manage equipment sub-units by equipment type.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Sub-Unit
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search sub-unit"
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
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Equipment Type</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((subUnit) => (
                  <tr key={subUnit.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{subUnit.sub_unit_name || '-'}</td>
                    <td className="px-3 py-2">{subUnit.equipment_type_name || '-'}</td>
                    <td className="px-3 py-2">{subUnit.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(subUnit)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(subUnit.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} className="px-3 py-4 text-slate-500">No equipment sub-units found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Sub-Unit' : 'New Sub-Unit'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_type_id} onChange={(e) => setForm({ ...form, equipment_type_id: e.target.value })}>
                <option value="">Select Equipment Type</option>
                {types.map((type) => <option key={type.id} value={type.id}>{type.equipment_type_name}</option>)}
              </select>
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Sub-Unit Name" value={form.sub_unit_name} onChange={(e) => setForm({ ...form, sub_unit_name: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Sub-Unit'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
