import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { useNavigate } from 'react-router-dom'
import { ListChecks, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'

type Equipment = { id: number; equipment_name?: string }
type MaintenanceType = { id: number; maintenance_type_name?: string }
type Frequency = { id: number; name?: string }
type Employee = { id: number; employee_name?: string }

type PMSchedule = {
  id: number
  reference_no?: string
  equipment_id?: number; equipment_name?: string
  maintenance_type_id?: number; maintenance_type_name?: string
  frequency_id?: number; frequency_name?: string
  year?: number
  occurrence_count?: number
  start_date?: string
  end_date?: string
  description?: string
  breakdown_id?: number
  assign_to_employee_id?: number; assign_to_employee_name?: string
  detail_count?: number
}

const emptyForm = {
  equipment_id: '', maintenance_type_id: '', frequency_id: '', year: String(new Date().getFullYear()),
  occurrence_count: '1', start_date: '', end_date: '', description: '', breakdown_id: '', assign_to_employee_id: '',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function PMSchedulingPage() {
  const navigate = useNavigate()
  const [schedules, setSchedules] = useState<PMSchedule[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [maintenanceTypes, setMaintenanceTypes] = useState<MaintenanceType[]>([])
  const [frequencies, setFrequencies] = useState<Frequency[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const loadLookups = async () => {
    try {
      const [equipRes, mtRes, freqRes, empRes] = await Promise.all([
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/maintenance-types'),
        apiFetch('/api/masters/frequencies'),
        apiFetch('/api/masters/employees'),
      ])
      setEquipment(await equipRes.json())
      setMaintenanceTypes(await mtRes.json())
      setFrequencies(await freqRes.json())
      setEmployees(await empRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const loadSchedules = async (search: string) => {
    setLoading(true)
    try {
      const qs = search ? `?search=${encodeURIComponent(search)}` : ''
      const res = await apiFetch(`/api/masters/pm-schedule-headers${qs}`)
      setSchedules(await res.json())
    } catch (error) {
      setSchedules([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLookups()
    loadSchedules('')
  }, [])

  useEffect(() => {
    const handle = setTimeout(() => loadSchedules(searchTerm), 300)
    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleEdit = (item: PMSchedule) => {
    setEditingId(item.id)
    setForm({
      equipment_id: item.equipment_id ? String(item.equipment_id) : '',
      maintenance_type_id: item.maintenance_type_id ? String(item.maintenance_type_id) : '',
      frequency_id: item.frequency_id ? String(item.frequency_id) : '',
      year: item.year ? String(item.year) : String(new Date().getFullYear()),
      occurrence_count: item.occurrence_count ? String(item.occurrence_count) : '1',
      start_date: item.start_date ? item.start_date.slice(0, 10) : '',
      end_date: item.end_date ? item.end_date.slice(0, 10) : '',
      description: item.description || '',
      breakdown_id: item.breakdown_id ? String(item.breakdown_id) : '',
      assign_to_employee_id: item.assign_to_employee_id ? String(item.assign_to_employee_id) : '',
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
      frequency_id: form.frequency_id ? Number(form.frequency_id) : null,
      year: form.year ? Number(form.year) : new Date().getFullYear(),
      occurrence_count: form.occurrence_count ? Number(form.occurrence_count) : 1,
      breakdown_id: form.breakdown_id ? Number(form.breakdown_id) : null,
      assign_to_employee_id: form.assign_to_employee_id ? Number(form.assign_to_employee_id) : null,
    }

    const url = editingId ? `/api/masters/pm-schedule-headers/${editingId}` : '/api/masters/pm-schedule-headers'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save PM schedule')
        return
      }
      setDialogOpen(false)
      loadSchedules(searchTerm)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/pm-schedule-headers/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete PM schedule')
        return
      }
      setMessage('PM schedule deleted')
      loadSchedules(searchTerm)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(schedules, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">PM Scheduling</h1>
          <p className="text-sm text-slate-500">Define a recurring maintenance schedule — occurrences are generated automatically from the frequency.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Schedule
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search by reference no or description"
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
                  <th className="px-3 py-2">Reference No</th>
                  <th className="px-3 py-2">Equipment</th>
                  <th className="px-3 py-2">Maint. Type</th>
                  <th className="px-3 py-2">Frequency</th>
                  <th className="px-3 py-2">Start / End</th>
                  <th className="px-3 py-2">Items</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.reference_no || '-'}</td>
                    <td className="px-3 py-2">{item.equipment_name || '-'}</td>
                    <td className="px-3 py-2">{item.maintenance_type_name || '-'}</td>
                    <td className="px-3 py-2">{item.frequency_name || '-'}</td>
                    <td className="px-3 py-2">{item.start_date?.slice(0, 10)} – {item.end_date?.slice(0, 10)}</td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => navigate(`/masters/pm-scheduling/items?header_id=${item.id}`)}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                      >
                        {item.detail_count ?? 0}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                        <button
                          onClick={() => navigate(`/masters/pm-scheduling/items?header_id=${item.id}`)}
                          className="rounded bg-slate-100 p-2"
                          title="View occurrences"
                        >
                          <ListChecks size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No PM schedules found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit PM Schedule' : 'New PM Schedule'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Equipment">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value })}>
                  <option value="">Select Equipment</option>
                  {equipment.map((e) => <option key={e.id} value={e.id}>{e.equipment_name}</option>)}
                </select>
              </Field>
              <Field label="Maintenance Type">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.maintenance_type_id} onChange={(e) => setForm({ ...form, maintenance_type_id: e.target.value })}>
                  <option value="">Select Type</option>
                  {maintenanceTypes.map((m) => <option key={m.id} value={m.id}>{m.maintenance_type_name}</option>)}
                </select>
              </Field>
              <Field label="Frequency">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.frequency_id} onChange={(e) => setForm({ ...form, frequency_id: e.target.value })}>
                  <option value="">Select Frequency</option>
                  {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Year">
                <input type="number" required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
              </Field>
              <Field label="Number of Occurrences">
                <input type="number" min={1} required disabled={Boolean(editingId)} className="w-full rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-50" value={form.occurrence_count} onChange={(e) => setForm({ ...form, occurrence_count: e.target.value })} />
              </Field>
              <Field label="Assigned To (optional)">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.assign_to_employee_id} onChange={(e) => setForm({ ...form, assign_to_employee_id: e.target.value })}>
                  <option value="">Select Employee</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                </select>
              </Field>
              <Field label="Start Date">
                <input type="date" required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </Field>
              <Field label="End Date">
                <input type="date" required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
              </Field>
              <Field label="Related Breakdown ID (optional)">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.breakdown_id} onChange={(e) => setForm({ ...form, breakdown_id: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Description">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </Field>
              </div>
            </div>
            {editingId ? <p className="mt-3 text-xs text-slate-400">Editing only updates the schedule's own fields — it doesn't regenerate its occurrences. Manage those from the Items screen.</p> : null}
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Schedule'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
