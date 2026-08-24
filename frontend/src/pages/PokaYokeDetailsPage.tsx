import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { CalendarClock, Filter, LayoutDashboard, Pencil, Plus, Search, Settings, Table2, Trash2, UserCircle2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'
import PokaYokeDashboard from '../components/PokaYokeDashboard'
import PokaYokeMyTasksPanel from '../components/PokaYokeMyTasksPanel'
import PokaYokeScheduleManager from '../components/PokaYokeScheduleManager'

type PokaYokeType = { id: number; name?: string }
type Department = { id: number; department_name?: string }
type SubDepartment = { id: number; sub_department_name?: string; department_id?: number }
type Cell = { id: number; cell_name?: string }
type Station = { id: number; station_name?: string }
type Frequency = { id: number; name?: string }
type Employee = { id: number; employee_name?: string }

type PokaYokeEntry = {
  id: number
  reference_no?: string
  department_id?: number; department_name?: string
  sub_department_id?: number; sub_department_name?: string
  cell_id?: number; cell_name?: string
  station_id?: number; station_name?: string
  type_id?: number; type_name?: string
  operation_number?: number
  operation_description?: string
  status?: string
  remark?: string
  frequency_id?: number; frequency_name?: string
  responsible_employee_id?: number; responsible_employee_name?: string
  reference_type_id?: number
}

const emptyForm = {
  department_id: '', sub_department_id: '', cell_id: '', station_id: '', type_id: '',
  operation_number: '', operation_description: '', status: 'Active', remark: '',
  frequency_id: '', responsible_employee_id: '', reference_type_id: '1',
}

const emptyFilters = {
  type_id: '', department_id: '', sub_department_id: '', cell_id: '', station_id: '', frequency_id: '', status: '',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function PokaYokeDetailsPage() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'grid' | 'my-tasks'>('grid')
  const [scheduleEntity, setScheduleEntity] = useState<PokaYokeEntry | null>(null)

  const [entries, setEntries] = useState<PokaYokeEntry[]>([])
  const [types, setTypes] = useState<PokaYokeType[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [cells, setCells] = useState<Cell[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [frequencies, setFrequencies] = useState<Frequency[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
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
      const [typeRes, deptRes, subDeptRes, cellRes, stationRes, freqRes, empRes] = await Promise.all([
        apiFetch('/api/masters/pokayoke-types'),
        apiFetch('/api/masters/departments'),
        apiFetch('/api/masters/subdepartments'),
        apiFetch('/api/masters/cells'),
        apiFetch('/api/masters/stations'),
        apiFetch('/api/masters/frequencies'),
        apiFetch('/api/masters/employees'),
      ])
      setTypes(await typeRes.json())
      setDepartments(await deptRes.json())
      setSubDepartments(await subDeptRes.json())
      setCells(await cellRes.json())
      setStations(await stationRes.json())
      setFrequencies(await freqRes.json())
      setEmployees(await empRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const buildQuery = (search: string, f: typeof filters) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (f.type_id) params.set('type_id', f.type_id)
    if (f.department_id) params.set('department_id', f.department_id)
    if (f.sub_department_id) params.set('sub_department_id', f.sub_department_id)
    if (f.cell_id) params.set('cell_id', f.cell_id)
    if (f.station_id) params.set('station_id', f.station_id)
    if (f.frequency_id) params.set('frequency_id', f.frequency_id)
    if (f.status) params.set('status', f.status)
    const qs = params.toString()
    return qs ? `?${qs}` : ''
  }

  const loadEntries = async (search: string, f: typeof filters) => {
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/pokayoke-details${buildQuery(search, f)}`)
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

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleEdit = (item: PokaYokeEntry) => {
    setEditingId(item.id)
    setForm({
      department_id: item.department_id ? String(item.department_id) : '',
      sub_department_id: item.sub_department_id ? String(item.sub_department_id) : '',
      cell_id: item.cell_id ? String(item.cell_id) : '',
      station_id: item.station_id ? String(item.station_id) : '',
      type_id: item.type_id ? String(item.type_id) : '',
      operation_number: item.operation_number !== undefined && item.operation_number !== null ? String(item.operation_number) : '',
      operation_description: item.operation_description || '',
      status: item.status || 'Active',
      remark: item.remark || '',
      frequency_id: item.frequency_id ? String(item.frequency_id) : '',
      responsible_employee_id: item.responsible_employee_id ? String(item.responsible_employee_id) : '',
      reference_type_id: item.reference_type_id ? String(item.reference_type_id) : '1',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      department_id: form.department_id ? Number(form.department_id) : null,
      sub_department_id: form.sub_department_id ? Number(form.sub_department_id) : null,
      cell_id: form.cell_id ? Number(form.cell_id) : null,
      station_id: form.station_id ? Number(form.station_id) : null,
      type_id: form.type_id ? Number(form.type_id) : null,
      operation_number: form.operation_number ? Number(form.operation_number) : null,
      frequency_id: form.frequency_id ? Number(form.frequency_id) : null,
      responsible_employee_id: form.responsible_employee_id ? Number(form.responsible_employee_id) : null,
      reference_type_id: form.reference_type_id ? Number(form.reference_type_id) : 1,
    }

    const url = editingId ? `/api/masters/pokayoke-details/${editingId}` : '/api/masters/pokayoke-details'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save PokaYoke entry')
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
      const response = await apiFetch(`/api/masters/pokayoke-details/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete PokaYoke entry')
        return
      }
      setMessage('PokaYoke entry deleted')
      loadEntries(searchTerm, filters)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const filteredSubDepartments = form.department_id
    ? subDepartments.filter((s) => String(s.department_id) === form.department_id)
    : subDepartments

  const filterFilteredSubDepartments = draftFilters.department_id
    ? subDepartments.filter((s) => String(s.department_id) === draftFilters.department_id)
    : subDepartments

  const activeFilterCount = Object.values(filters).filter(Boolean).length

  const openFilters = () => {
    setDraftFilters(filters)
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

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(entries, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">PokaYoke</h1>
          <p className="text-sm text-slate-500">Mistake-proofing register — Prevention/Detection controls by station and operation.</p>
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
          <Link to="/masters/pokayoke-types" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Settings size={16} />
            Types
          </Link>
          {activeTab === 'grid' ? (
            <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
              <Plus size={16} />
              New Entry
            </button>
          ) : null}
        </div>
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
          Register
        </button>
        <button
          onClick={() => setActiveTab('my-tasks')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${
            activeTab === 'my-tasks' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <UserCircle2 size={15} />
          My PokaYoke Tasks
        </button>
      </div>

      {activeTab === 'dashboard' ? (
        <PokaYokeDashboard />
      ) : activeTab === 'my-tasks' ? (
        <PokaYokeMyTasksPanel />
      ) : (
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search by reference no or operation description"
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
                  <th className="px-3 py-2">Operation</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Cell</th>
                  <th className="px-3 py-2">Station</th>
                  <th className="px-3 py-2">Frequency</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.reference_no || '-'}</td>
                    <td className="px-3 py-2 max-w-xs truncate" title={item.operation_description}>{item.operation_description || '-'}</td>
                    <td className="px-3 py-2">{item.type_name || '-'}</td>
                    <td className="px-3 py-2">{item.cell_name || '-'}</td>
                    <td className="px-3 py-2">{item.station_name || '-'}</td>
                    <td className="px-3 py-2">{item.frequency_name || '-'}</td>
                    <td className="px-3 py-2">{item.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => setScheduleEntity(item)} className="rounded bg-slate-100 p-2" title="Checklist & Schedule"><CalendarClock size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={8} className="px-3 py-4 text-slate-500">No PokaYoke entries found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>
      )}

      <Dialog open={filterDialogOpen} onOpenChange={setFilterDialogOpen}>
        <DialogContent className="max-w-2xl">
          <form onSubmit={applyFilters}>
            <DialogHeader>
              <DialogTitle>Filter PokaYoke</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.type_id} onChange={(e) => setDraftFilters({ ...draftFilters, type_id: e.target.value })}>
                  <option value="">All Types</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
              <Field label="Frequency">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.frequency_id} onChange={(e) => setDraftFilters({ ...draftFilters, frequency_id: e.target.value })}>
                  <option value="">All Frequencies</option>
                  {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Department">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.department_id} onChange={(e) => setDraftFilters({ ...draftFilters, department_id: e.target.value, sub_department_id: '' })}>
                  <option value="">All Departments</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.department_name}</option>)}
                </select>
              </Field>
              <Field label="Sub Department">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.sub_department_id} onChange={(e) => setDraftFilters({ ...draftFilters, sub_department_id: e.target.value })}>
                  <option value="">All Sub Departments</option>
                  {filterFilteredSubDepartments.map((s) => <option key={s.id} value={s.id}>{s.sub_department_name}</option>)}
                </select>
              </Field>
              <Field label="Cell">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.cell_id} onChange={(e) => setDraftFilters({ ...draftFilters, cell_id: e.target.value })}>
                  <option value="">All Cells</option>
                  {cells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                </select>
              </Field>
              <Field label="Station">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.station_id} onChange={(e) => setDraftFilters({ ...draftFilters, station_id: e.target.value })}>
                  <option value="">All Stations</option>
                  {stations.map((s) => <option key={s.id} value={s.id}>{s.station_name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.status} onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })}>
                  <option value="">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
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
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit PokaYoke Entry' : 'New PokaYoke Entry'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Operation Description">
                  <textarea required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.operation_description} onChange={(e) => setForm({ ...form, operation_description: e.target.value })} />
                </Field>
              </div>
              <Field label="Type">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.type_id} onChange={(e) => setForm({ ...form, type_id: e.target.value })}>
                  <option value="">Select Type</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
              <Field label="Operation Number">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.operation_number} onChange={(e) => setForm({ ...form, operation_number: e.target.value })} />
              </Field>
              <Field label="Monitoring Frequency">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.frequency_id} onChange={(e) => setForm({ ...form, frequency_id: e.target.value })}>
                  <option value="">Select Frequency</option>
                  {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Department">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value, sub_department_id: '' })}>
                  <option value="">Select Department</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.department_name}</option>)}
                </select>
              </Field>
              <Field label="Sub Department">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.sub_department_id} onChange={(e) => setForm({ ...form, sub_department_id: e.target.value })}>
                  <option value="">Select Sub Department</option>
                  {filteredSubDepartments.map((s) => <option key={s.id} value={s.id}>{s.sub_department_name}</option>)}
                </select>
              </Field>
              <Field label="Cell">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.cell_id} onChange={(e) => setForm({ ...form, cell_id: e.target.value })}>
                  <option value="">Select Cell</option>
                  {cells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                </select>
              </Field>
              <Field label="Station">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.station_id} onChange={(e) => setForm({ ...form, station_id: e.target.value })}>
                  <option value="">Select Station</option>
                  {stations.map((s) => <option key={s.id} value={s.id}>{s.station_name}</option>)}
                </select>
              </Field>
              <Field label="Responsible Employee">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.responsible_employee_id} onChange={(e) => setForm({ ...form, responsible_employee_id: e.target.value })}>
                  <option value="">Select Employee</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Remark (optional)">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} />
                </Field>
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

      <PokaYokeScheduleManager
        open={Boolean(scheduleEntity)}
        onOpenChange={(open) => { if (!open) setScheduleEntity(null) }}
        pokaYokeId={scheduleEntity?.id ?? null}
        pokaYokeLabel={scheduleEntity?.operation_description || scheduleEntity?.reference_no || ''}
        frequencies={frequencies}
        employees={employees}
      />
    </div>
  )
}
