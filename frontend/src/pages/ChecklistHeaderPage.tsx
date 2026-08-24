import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ListChecks, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type Equipment = { id: number; equipment_name?: string }
type MaintenanceType = { id: number; maintenance_type_name?: string }
type ChecklistHeader = {
  id: number
  name?: string
  description?: string
  equipment_id?: number; equipment_name?: string
  maintenance_type_id?: number; maintenance_type_name?: string
  form_no?: string; record_type?: string; originator?: string
  rev_status?: string; rev_date?: string
  retention_period?: string; issue_date?: string
  status?: string
  item_count?: number
}

const emptyForm = {
  name: '', description: '', equipment_id: '', maintenance_type_id: '',
  form_no: '', record_type: '', originator: '', rev_status: '', rev_date: '',
  retention_period: '', issue_date: '', status: 'Active',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function ChecklistHeaderPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const scopedEquipmentId = searchParams.get('equipment_id')
  const [checklists, setChecklists] = useState<ChecklistHeader[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [maintenanceTypes, setMaintenanceTypes] = useState<MaintenanceType[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(checklists, 25)

  const loadLookups = async () => {
    try {
      const [equipRes, maintRes] = await Promise.all([
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/maintenance-types'),
      ])
      setEquipment(await equipRes.json())
      setMaintenanceTypes(await maintRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const loadChecklists = async (search: string) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      if (scopedEquipmentId) params.set('equipment_id', scopedEquipmentId)
      const qs = params.toString() ? `?${params.toString()}` : ''
      const res = await apiFetch(`/api/masters/checklist-headers${qs}`)
      setChecklists(await res.json())
    } catch (error) {
      setChecklists([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLookups()
    loadChecklists('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedEquipmentId])

  useEffect(() => {
    const handle = setTimeout(() => loadChecklists(searchTerm), 300)
    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm])

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, equipment_id: scopedEquipmentId || '' })
    setMessage('')
    setDialogOpen(true)
  }

  const handleEdit = (item: ChecklistHeader) => {
    setEditingId(item.id)
    setForm({
      name: item.name || '',
      description: item.description || '',
      equipment_id: item.equipment_id ? String(item.equipment_id) : '',
      maintenance_type_id: item.maintenance_type_id ? String(item.maintenance_type_id) : '',
      form_no: item.form_no || '',
      record_type: item.record_type || '',
      originator: item.originator || '',
      rev_status: item.rev_status || '',
      rev_date: item.rev_date ? item.rev_date.slice(0, 10) : '',
      retention_period: item.retention_period || '',
      issue_date: item.issue_date ? item.issue_date.slice(0, 10) : '',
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
      maintenance_type_id: form.maintenance_type_id ? Number(form.maintenance_type_id) : null,
    }

    const url = editingId ? `/api/masters/checklist-headers/${editingId}` : '/api/masters/checklist-headers'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save checklist')
        return
      }
      setDialogOpen(false)
      loadChecklists(searchTerm)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/checklist-headers/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete checklist')
        return
      }
      setMessage('Checklist deleted')
      loadChecklists(searchTerm)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {scopedEquipmentId ? (
            <Link to="/masters/equipment" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <ArrowLeft size={14} />
              Back to Equipment
            </Link>
          ) : null}
          <h1 className="text-2xl font-semibold">
            {scopedEquipmentId ? `Checklists — ${equipment.find((e) => String(e.id) === scopedEquipmentId)?.equipment_name || ''}` : 'Checklists'}
          </h1>
          <p className="text-sm text-slate-500">Define equipment checklists and their inspection items.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            <Plus size={16} />
            New Checklist
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search by checklist name or equipment"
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
                  <th className="px-3 py-2">Equipment</th>
                  <th className="px-3 py-2">Maint. Type</th>
                  <th className="px-3 py-2">Form No</th>
                  <th className="px-3 py-2">Items</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.name || '-'}</td>
                    <td className="px-3 py-2">{item.equipment_name || '-'}</td>
                    <td className="px-3 py-2">{item.maintenance_type_name || '-'}</td>
                    <td className="px-3 py-2">{item.form_no || '-'}</td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => navigate(`/masters/checklists/items?checklist_header_id=${item.id}`)}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                      >
                        {item.item_count ?? 0}
                      </button>
                    </td>
                    <td className="px-3 py-2">{item.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                        <button
                          onClick={() => navigate(`/masters/checklists/items?checklist_header_id=${item.id}`)}
                          className="rounded bg-slate-100 p-2"
                          title="Configure checklist items"
                        >
                          <ListChecks size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No checklists found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Checklist' : 'New Checklist'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Checklist Name">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Equipment">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value })}>
                  <option value="">Select Equipment</option>
                  {equipment.map((e) => <option key={e.id} value={e.id}>{e.equipment_name}</option>)}
                </select>
              </Field>
              <Field label="Checklist Description">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </Field>
              <Field label="Maintenance Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.maintenance_type_id} onChange={(e) => setForm({ ...form, maintenance_type_id: e.target.value })}>
                  <option value="">Select Maintenance Type</option>
                  {maintenanceTypes.map((m) => <option key={m.id} value={m.id}>{m.maintenance_type_name}</option>)}
                </select>
              </Field>
              <Field label="Form No">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.form_no} onChange={(e) => setForm({ ...form, form_no: e.target.value })} />
              </Field>
              <Field label="Record Type">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.record_type} onChange={(e) => setForm({ ...form, record_type: e.target.value })} />
              </Field>
              <Field label="Originator">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.originator} onChange={(e) => setForm({ ...form, originator: e.target.value })} />
              </Field>
              <Field label="Rev Status">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.rev_status} onChange={(e) => setForm({ ...form, rev_status: e.target.value })} />
              </Field>
              <Field label="Rev Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.rev_date} onChange={(e) => setForm({ ...form, rev_date: e.target.value })} />
              </Field>
              <Field label="Retention Period">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.retention_period} onChange={(e) => setForm({ ...form, retention_period: e.target.value })} />
              </Field>
              <Field label="Issue Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} />
              </Field>
              <Field label="Status">
                <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
              </Field>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Checklist'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
