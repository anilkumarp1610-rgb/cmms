import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { Filter, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'

type Cell = { id: number; cell_name?: string }
type Equipment = { id: number; equipment_name?: string }
type Frequency = { id: number; name?: string }
type MaintenanceType = { id: number; maintenance_type_name?: string }
type Employee = { id: number; employee_name?: string }
type Shift = { id: number; shift_name?: string }
type RootCause = { id: number; root_cause_name?: string }
type Week = { id: number; name?: string; year?: number; sunday_date?: string; month_name?: string }

type ScheduleEntry = {
  id: number
  reference_no?: string
  assign_date?: string
  assign_to_employee_id?: number; assign_to_employee_name?: string
  assign_desc?: string
  status?: string
  priority?: number
  maintenance_type_id?: number; maintenance_type_name?: string
  frequency_id?: number; frequency_name?: string
  cell_id?: number; cell_name?: string
  equipment_id?: number; equipment_name?: string
  year?: string
  week_id?: number; week_name?: string
  class_group?: string
  observation_desc?: string
  start_date?: string; start_time?: string; start_shift_id?: number; start_shift_name?: string
  end_date?: string; end_time?: string; end_shift_id?: number; end_shift_name?: string
  down_time?: number
  root_cause_id?: number; root_cause_name?: string
  rc_desc?: string
  corrective_action_desc?: string
  pre_alert_date?: string
  attended_date?: string
  completed_date?: string
  closed_date?: string
  checklist_reqd?: boolean
  checklist_updated?: boolean
}

const STATUS_OPTIONS = ['Planned', 'Assigned', 'Rescheduled and Assigned', 'ReAssigned', 'Rescheduled and ReAssigned', 'Resolved', 'Closed']

const emptyForm = {
  cell_id: '', equipment_id: '', frequency_id: '', maintenance_type_id: '', status: 'Planned',
  assign_date: '', year: '', week_id: '', class_group: '', priority: '',
  assign_to_employee_id: '', assign_desc: '',
  pre_alert_date: '', attended_date: '', completed_date: '', closed_date: '',
  checklist_reqd: false, checklist_updated: false,
  observation_desc: '', start_date: '', start_time: '', start_shift_id: '',
  end_date: '', end_time: '', end_shift_id: '', down_time: '',
  root_cause_id: '', rc_desc: '', corrective_action_desc: '',
}

const emptyFilters = {
  year: '', week_id: '', cell_id: '', equipment_id: '', frequency_id: '', maintenance_type_id: '',
  status: '', assign_to_employee_id: '', date_from: '', date_to: '',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function EquipmentSchedulingPage() {
  const [entries, setEntries] = useState<ScheduleEntry[]>([])
  const [cells, setCells] = useState<Cell[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [frequencies, setFrequencies] = useState<Frequency[]>([])
  const [maintenanceTypes, setMaintenanceTypes] = useState<MaintenanceType[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [rootCauses, setRootCauses] = useState<RootCause[]>([])
  const [years, setYears] = useState<number[]>([])
  const [weeks, setWeeks] = useState<Week[]>([])
  const [filterWeeks, setFilterWeeks] = useState<Week[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const [filterDialogOpen, setFilterDialogOpen] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [draftFilters, setDraftFilters] = useState(emptyFilters)

  const loadLookups = async () => {
    try {
      const [cellRes, equipRes, freqRes, mtRes, empRes, shiftRes, rcRes, yearRes] = await Promise.all([
        apiFetch('/api/masters/cells'),
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/frequencies'),
        apiFetch('/api/masters/maintenance-types'),
        apiFetch('/api/masters/employees'),
        apiFetch('/api/masters/shifts'),
        apiFetch('/api/masters/root-causes'),
        apiFetch('/api/masters/calendar-weeks/years'),
      ])
      setCells(await cellRes.json())
      setEquipment(await equipRes.json())
      setFrequencies(await freqRes.json())
      setMaintenanceTypes(await mtRes.json())
      setEmployees(await empRes.json())
      setShifts(await shiftRes.json())
      setRootCauses(await rcRes.json())
      setYears(await yearRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const buildQuery = (search: string, f: typeof filters) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    Object.entries(f).forEach(([k, v]) => { if (v) params.set(k, v) })
    const qs = params.toString()
    return qs ? `?${qs}` : ''
  }

  const loadEntries = async (search: string, f: typeof filters) => {
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/equipment-scheduling${buildQuery(search, f)}`)
      setEntries(await res.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLookups()
    loadEntries('', emptyFilters)
  }, [])

  useEffect(() => {
    const handle = setTimeout(() => loadEntries(searchTerm, filters), 300)
    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, filters])

  const loadWeeksForYear = async (year: string, setter: (w: Week[]) => void) => {
    if (!year) { setter([]); return }
    try {
      const res = await apiFetch(`/api/masters/calendar-weeks?year=${year}`)
      setter(await res.json())
    } catch (error) {
      setter([])
    }
  }

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setWeeks([])
    setMessage('')
    setDialogOpen(true)
  }

  const handleEdit = async (item: ScheduleEntry) => {
    setEditingId(item.id)
    if (item.year) await loadWeeksForYear(item.year, setWeeks)
    setForm({
      cell_id: item.cell_id ? String(item.cell_id) : '',
      equipment_id: item.equipment_id ? String(item.equipment_id) : '',
      frequency_id: item.frequency_id ? String(item.frequency_id) : '',
      maintenance_type_id: item.maintenance_type_id ? String(item.maintenance_type_id) : '',
      status: item.status || 'Planned',
      assign_date: item.assign_date ? item.assign_date.slice(0, 10) : '',
      year: item.year || '',
      week_id: item.week_id ? String(item.week_id) : '',
      class_group: item.class_group || '',
      priority: item.priority !== undefined && item.priority !== null ? String(item.priority) : '',
      assign_to_employee_id: item.assign_to_employee_id ? String(item.assign_to_employee_id) : '',
      assign_desc: item.assign_desc || '',
      pre_alert_date: item.pre_alert_date ? item.pre_alert_date.slice(0, 10) : '',
      attended_date: item.attended_date ? item.attended_date.slice(0, 10) : '',
      completed_date: item.completed_date ? item.completed_date.slice(0, 10) : '',
      closed_date: item.closed_date ? item.closed_date.slice(0, 10) : '',
      checklist_reqd: Boolean(item.checklist_reqd),
      checklist_updated: Boolean(item.checklist_updated),
      observation_desc: item.observation_desc || '',
      start_date: item.start_date ? item.start_date.slice(0, 10) : '',
      start_time: item.start_time || '',
      start_shift_id: item.start_shift_id ? String(item.start_shift_id) : '',
      end_date: item.end_date ? item.end_date.slice(0, 10) : '',
      end_time: item.end_time || '',
      end_shift_id: item.end_shift_id ? String(item.end_shift_id) : '',
      down_time: item.down_time !== undefined && item.down_time !== null ? String(item.down_time) : '',
      root_cause_id: item.root_cause_id ? String(item.root_cause_id) : '',
      rc_desc: item.rc_desc || '',
      corrective_action_desc: item.corrective_action_desc || '',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleYearChange = async (year: string) => {
    setForm({ ...form, year, week_id: '' })
    await loadWeeksForYear(year, setWeeks)
  }

  const handleWeekChange = (weekId: string) => {
    const week = weeks.find((w) => String(w.id) === weekId)
    setForm({ ...form, week_id: weekId, assign_date: week?.sunday_date ? week.sunday_date.slice(0, 10) : form.assign_date })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      cell_id: form.cell_id ? Number(form.cell_id) : null,
      equipment_id: form.equipment_id ? Number(form.equipment_id) : null,
      frequency_id: form.frequency_id ? Number(form.frequency_id) : null,
      maintenance_type_id: form.maintenance_type_id ? Number(form.maintenance_type_id) : null,
      week_id: form.week_id ? Number(form.week_id) : null,
      priority: form.priority ? Number(form.priority) : null,
      assign_to_employee_id: form.assign_to_employee_id ? Number(form.assign_to_employee_id) : null,
      start_shift_id: form.start_shift_id ? Number(form.start_shift_id) : null,
      end_shift_id: form.end_shift_id ? Number(form.end_shift_id) : null,
      down_time: form.down_time ? Number(form.down_time) : null,
      root_cause_id: form.root_cause_id ? Number(form.root_cause_id) : null,
    }

    const url = editingId ? `/api/masters/equipment-scheduling/${editingId}` : '/api/masters/equipment-scheduling'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save scheduling entry')
        return
      }
      setDialogOpen(false)
      loadEntries(searchTerm, filters)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/equipment-scheduling/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete scheduling entry')
        return
      }
      setMessage('Scheduling entry deleted')
      loadEntries(searchTerm, filters)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const activeFilterCount = Object.values(filters).filter(Boolean).length

  const openFilters = () => {
    setDraftFilters(filters)
    if (filters.year) loadWeeksForYear(filters.year, setFilterWeeks)
    setFilterDialogOpen(true)
  }

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault()
    setFilters(draftFilters)
    setFilterDialogOpen(false)
  }

  const clearFilters = () => {
    setDraftFilters(emptyFilters)
    setFilters(emptyFilters)
    setFilterDialogOpen(false)
  }

  const { page, setPage, totalPages, pageItems, total, pageSize } = usePagination(entries, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Equipment Scheduling</h1>
          <p className="text-sm text-slate-500">Week-based maintenance assignment schedule — planning through completion.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={openFilters} className="relative flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Filter size={16} />
            Filter
            {activeFilterCount ? (
              <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs text-white">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
          <Link to="/masters/scheduling-calendar" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            Calendar
          </Link>
          <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            <Plus size={16} />
            New Entry
          </button>
        </div>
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
                  <th className="px-3 py-2">Week</th>
                  <th className="px-3 py-2">Assign Date</th>
                  <th className="px-3 py-2">Assigned To</th>
                  <th className="px-3 py-2">Status</th>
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
                    <td className="px-3 py-2">{item.week_name || '-'}</td>
                    <td className="px-3 py-2">{item.assign_date ? item.assign_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{item.assign_to_employee_name || '-'}</td>
                    <td className="px-3 py-2">{item.status || '-'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={9} className="px-3 py-4 text-slate-500">No scheduling entries found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={filterDialogOpen} onOpenChange={setFilterDialogOpen}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={applyFilters}>
            <DialogHeader>
              <DialogTitle>Filter Equipment Scheduling</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Year">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.year} onChange={(e) => { setDraftFilters({ ...draftFilters, year: e.target.value, week_id: '' }); loadWeeksForYear(e.target.value, setFilterWeeks) }}>
                  <option value="">All Years</option>
                  {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </Field>
              <Field label="Week">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.week_id} onChange={(e) => setDraftFilters({ ...draftFilters, week_id: e.target.value })}>
                  <option value="">All Weeks</option>
                  {filterWeeks.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </Field>
              <Field label="Cell">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.cell_id} onChange={(e) => setDraftFilters({ ...draftFilters, cell_id: e.target.value })}>
                  <option value="">All Cells</option>
                  {cells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                </select>
              </Field>
              <Field label="Equipment">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.equipment_id} onChange={(e) => setDraftFilters({ ...draftFilters, equipment_id: e.target.value })}>
                  <option value="">All Equipment</option>
                  {equipment.map((e) => <option key={e.id} value={e.id}>{e.equipment_name}</option>)}
                </select>
              </Field>
              <Field label="Frequency">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.frequency_id} onChange={(e) => setDraftFilters({ ...draftFilters, frequency_id: e.target.value })}>
                  <option value="">All Frequencies</option>
                  {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Maintenance Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.maintenance_type_id} onChange={(e) => setDraftFilters({ ...draftFilters, maintenance_type_id: e.target.value })}>
                  <option value="">All Types</option>
                  {maintenanceTypes.map((m) => <option key={m.id} value={m.id}>{m.maintenance_type_name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.status} onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })}>
                  <option value="">All Statuses</option>
                  {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Assigned To">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.assign_to_employee_id} onChange={(e) => setDraftFilters({ ...draftFilters, assign_to_employee_id: e.target.value })}>
                  <option value="">All Employees</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                </select>
              </Field>
              <Field label="Assign Date From">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.date_from} onChange={(e) => setDraftFilters({ ...draftFilters, date_from: e.target.value })} />
              </Field>
              <Field label="Assign Date To">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.date_to} onChange={(e) => setDraftFilters({ ...draftFilters, date_to: e.target.value })} />
              </Field>
            </div>
            <DialogFooter>
              <button type="button" onClick={clearFilters} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Clear</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Apply</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Scheduling Entry' : 'New Scheduling Entry'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Scheduling</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Cell">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.cell_id} onChange={(e) => setForm({ ...form, cell_id: e.target.value })}>
                      <option value="">Select Cell</option>
                      {cells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                    </select>
                  </Field>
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
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.year} onChange={(e) => handleYearChange(e.target.value)}>
                      <option value="">Select Year</option>
                      {years.map((y) => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </Field>
                  <Field label="Week">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.week_id} onChange={(e) => handleWeekChange(e.target.value)}>
                      <option value="">Select Week</option>
                      {weeks.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.month_name})</option>)}
                    </select>
                  </Field>
                  <Field label="Assign Date">
                    <input type="date" required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.assign_date} onChange={(e) => setForm({ ...form, assign_date: e.target.value })} />
                  </Field>
                  <Field label="Status">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                      {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </Field>
                  <Field label="Priority">
                    <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
                  </Field>
                  <Field label="Class Group">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.class_group} onChange={(e) => setForm({ ...form, class_group: e.target.value })}>
                      <option value="">Select</option>
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="M">M</option>
                    </select>
                  </Field>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Assignment</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Assigned To">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.assign_to_employee_id} onChange={(e) => setForm({ ...form, assign_to_employee_id: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Pre-Alert Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.pre_alert_date} onChange={(e) => setForm({ ...form, pre_alert_date: e.target.value })} />
                  </Field>
                  <Field label="Attended Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.attended_date} onChange={(e) => setForm({ ...form, attended_date: e.target.value })} />
                  </Field>
                  <Field label="Completed Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.completed_date} onChange={(e) => setForm({ ...form, completed_date: e.target.value })} />
                  </Field>
                  <Field label="Closed Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.closed_date} onChange={(e) => setForm({ ...form, closed_date: e.target.value })} />
                  </Field>
                  <div className="flex items-end gap-4 pb-2">
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={form.checklist_reqd} onChange={(e) => setForm({ ...form, checklist_reqd: e.target.checked })} />
                      Checklist Required
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={form.checklist_updated} onChange={(e) => setForm({ ...form, checklist_updated: e.target.checked })} />
                      Checklist Updated
                    </label>
                  </div>
                </div>
                <div className="mt-3">
                  <Field label="Assignment Description">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.assign_desc} onChange={(e) => setForm({ ...form, assign_desc: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Execution Details</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Start Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
                  </Field>
                  <Field label="Start Time">
                    <input type="time" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
                  </Field>
                  <Field label="Start Shift">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.start_shift_id} onChange={(e) => setForm({ ...form, start_shift_id: e.target.value })}>
                      <option value="">Select Shift</option>
                      {shifts.map((s) => <option key={s.id} value={s.id}>{s.shift_name}</option>)}
                    </select>
                  </Field>
                  <Field label="End Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
                  </Field>
                  <Field label="End Time">
                    <input type="time" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
                  </Field>
                  <Field label="End Shift">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.end_shift_id} onChange={(e) => setForm({ ...form, end_shift_id: e.target.value })}>
                      <option value="">Select Shift</option>
                      {shifts.map((s) => <option key={s.id} value={s.id}>{s.shift_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Down Time (mins)">
                    <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.down_time} onChange={(e) => setForm({ ...form, down_time: e.target.value })} />
                  </Field>
                </div>
                <div className="mt-3">
                  <Field label="Observation Description">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.observation_desc} onChange={(e) => setForm({ ...form, observation_desc: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Root Cause &amp; Corrective Action</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Root Cause">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.root_cause_id} onChange={(e) => setForm({ ...form, root_cause_id: e.target.value })}>
                      <option value="">Select Root Cause</option>
                      {rootCauses.map((r) => <option key={r.id} value={r.id}>{r.root_cause_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Root Cause Description">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.rc_desc} onChange={(e) => setForm({ ...form, rc_desc: e.target.value })} />
                  </Field>
                  <Field label="Corrective Action Description">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.corrective_action_desc} onChange={(e) => setForm({ ...form, corrective_action_desc: e.target.value })} />
                  </Field>
                </div>
              </div>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Entry'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
