import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { CalendarCheck, Filter, LayoutDashboard, Pencil, Plus, Search, Settings, Table2, Trash2, UserCircle2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import LorrDashboard from '../components/LorrDashboard'
import LorrScheduleManager from '../components/LorrScheduleManager'

type Category = { id: number; name?: string }
type Frequency = { id: number; name?: string }
type Employee = { id: number; employee_name?: string }
type Department = { id: number; department_name?: string }
type SubDepartment = { id: number; sub_department_name?: string; department_id?: number }
type Status = { id: number; status_name?: string }

type LorrEntry = {
  id: number
  reference_no?: string
  reference_number?: number
  details_of_acts_rules?: string
  category_id?: number; category_name?: string
  role_for_compliance?: string
  frequency_id?: number; frequency_name?: string
  frequency_interval?: number
  next_compliance_date?: string
  complied_date?: string
  schedule_compliance?: boolean
  responsible_employee_id?: number; responsible_employee_name?: string
  cds_id?: string
  record_name?: string
  location?: string
  retention?: string
  department_id?: number; department_name?: string
  sub_department_id?: number; sub_department_name?: string
  hod?: string
  status_id?: number; status_name?: string
  due_in_days?: number
}

type LorrNcrTask = {
  id: number
  task_reference_no?: string
  task_name?: string
  ncr_reference_no?: string
  lorr_reference_no?: string
  lorr_record_name?: string
  task_expected_completion_date?: string
  task_status?: number
}

const lorrTaskStatusLabel = (status?: number) => (status === 2 ? 'Closed' : 'Open')

function DueBadge({ dueInDays }: { dueInDays?: number }) {
  if (dueInDays === undefined || dueInDays === null) return null
  const overdue = dueInDays < 0
  const dueSoon = dueInDays >= 0 && dueInDays <= 7
  const label = overdue ? `Overdue ${Math.abs(dueInDays)}d` : `Due in ${dueInDays}d`
  const cls = overdue ? 'bg-red-100 text-red-700' : dueSoon ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
  return <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-medium ${cls}`}>{label}</span>
}

const emptyForm = {
  details_of_acts_rules: '', category_id: '', role_for_compliance: '', frequency_id: '', frequency_interval: '',
  next_compliance_date: '', complied_date: '', schedule_compliance: false, responsible_employee_id: '',
  cds_id: '', record_name: '', location: '', retention: '', department_id: '', sub_department_id: '', hod: '', status_id: '',
}

const emptyFilters = {
  category_id: '', frequency_id: '', department_id: '', sub_department_id: '', status_id: '',
  schedule_compliance: '', date_from: '', date_to: '',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function LorrRegisterPage() {
  const currentEmployee = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('cmms-auth') || '{}') : {}
  const currentEmployeeId: number | undefined = currentEmployee.id

  const [activeTab, setActiveTab] = useState<'dashboard' | 'grid' | 'my-tasks'>('grid')
  const [myEntries, setMyEntries] = useState<LorrEntry[]>([])
  const [myNcrTasks, setMyNcrTasks] = useState<LorrNcrTask[]>([])
  const [myTasksLoading, setMyTasksLoading] = useState(false)
  const [scheduleEntity, setScheduleEntity] = useState<LorrEntry | null>(null)

  const [entries, setEntries] = useState<LorrEntry[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [frequencies, setFrequencies] = useState<Frequency[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [statuses, setStatuses] = useState<Status[]>([])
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
      const [catRes, freqRes, empRes, deptRes, subDeptRes, statRes] = await Promise.all([
        apiFetch('/api/masters/lorr-categories'),
        apiFetch('/api/masters/lorr-frequencies'),
        apiFetch('/api/masters/employees'),
        apiFetch('/api/masters/departments'),
        apiFetch('/api/masters/subdepartments'),
        apiFetch('/api/masters/statuses'),
      ])
      setCategories(await catRes.json())
      setFrequencies(await freqRes.json())
      setEmployees(await empRes.json())
      setDepartments(await deptRes.json())
      setSubDepartments(await subDeptRes.json())
      setStatuses(await statRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const buildQuery = (search: string, f: typeof filters) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (f.category_id) params.set('category_id', f.category_id)
    if (f.frequency_id) params.set('frequency_id', f.frequency_id)
    if (f.department_id) params.set('department_id', f.department_id)
    if (f.sub_department_id) params.set('sub_department_id', f.sub_department_id)
    if (f.status_id) params.set('status_id', f.status_id)
    if (f.schedule_compliance) params.set('schedule_compliance', f.schedule_compliance)
    if (f.date_from) params.set('date_from', f.date_from)
    if (f.date_to) params.set('date_to', f.date_to)
    const qs = params.toString()
    return qs ? `?${qs}` : ''
  }

  const loadEntries = async (search: string, f: typeof filters) => {
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/lorr-register${buildQuery(search, f)}`)
      setEntries(await res.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  const loadMyEntries = async () => {
    setMyTasksLoading(true)
    try {
      const [entriesRes, tasksRes] = await Promise.all([
        currentEmployeeId ? apiFetch(`/api/masters/lorr-register?responsible_employee_id=${currentEmployeeId}`) : Promise.resolve(null),
        apiFetch('/api/masters/lorr-ncr-tasks/my-tasks'),
      ])
      setMyEntries(entriesRes ? await entriesRes.json() : [])
      setMyNcrTasks(await tasksRes.json())
    } catch (error) {
      setMyEntries([])
      setMyNcrTasks([])
    } finally {
      setMyTasksLoading(false)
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

  useEffect(() => {
    if (activeTab === 'my-tasks') loadMyEntries()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleEdit = (item: LorrEntry) => {
    setEditingId(item.id)
    setForm({
      details_of_acts_rules: item.details_of_acts_rules || '',
      category_id: item.category_id ? String(item.category_id) : '',
      role_for_compliance: item.role_for_compliance || '',
      frequency_id: item.frequency_id ? String(item.frequency_id) : '',
      frequency_interval: item.frequency_interval !== undefined && item.frequency_interval !== null ? String(item.frequency_interval) : '',
      next_compliance_date: item.next_compliance_date ? item.next_compliance_date.slice(0, 10) : '',
      complied_date: item.complied_date ? item.complied_date.slice(0, 10) : '',
      schedule_compliance: Boolean(item.schedule_compliance),
      responsible_employee_id: item.responsible_employee_id ? String(item.responsible_employee_id) : '',
      cds_id: item.cds_id || '',
      record_name: item.record_name || '',
      location: item.location || '',
      retention: item.retention || '',
      department_id: item.department_id ? String(item.department_id) : '',
      sub_department_id: item.sub_department_id ? String(item.sub_department_id) : '',
      hod: item.hod || '',
      status_id: item.status_id ? String(item.status_id) : '',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      category_id: form.category_id ? Number(form.category_id) : null,
      frequency_id: form.frequency_id ? Number(form.frequency_id) : null,
      frequency_interval: form.frequency_interval ? Number(form.frequency_interval) : null,
      responsible_employee_id: form.responsible_employee_id ? Number(form.responsible_employee_id) : null,
      department_id: form.department_id ? Number(form.department_id) : null,
      sub_department_id: form.sub_department_id ? Number(form.sub_department_id) : null,
      status_id: form.status_id ? Number(form.status_id) : null,
    }

    const url = editingId ? `/api/masters/lorr-register/${editingId}` : '/api/masters/lorr-register'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save LORR register entry')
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
      const response = await apiFetch(`/api/masters/lorr-register/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete LORR register entry')
        return
      }
      setMessage('LORR register entry deleted')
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
          <h1 className="text-2xl font-semibold">LORR Register</h1>
          <p className="text-sm text-slate-500">Legal & Other Requirements register — Acts/Rules, renewal frequency, and compliance tracking.</p>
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
          <Link to="/masters/lorr/setup" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Settings size={16} />
            Setup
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
          My LORR Tasks
        </button>
      </div>

      {activeTab === 'dashboard' ? (
        <LorrDashboard />
      ) : activeTab === 'my-tasks' ? (
        <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700"><UserCircle2 size={16} /> LORR Entries Assigned to Me</h2>
          {myTasksLoading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : myEntries.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="px-3 py-2">Reference No</th>
                    <th className="px-3 py-2">Record Name</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Next Compliance</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {myEntries.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="px-3 py-2">{item.reference_no || '-'}</td>
                      <td className="px-3 py-2">{item.record_name || '-'}</td>
                      <td className="px-3 py-2">{item.category_name || '-'}</td>
                      <td className="px-3 py-2">{item.next_compliance_date ? item.next_compliance_date.slice(0, 10) : '-'}<DueBadge dueInDays={item.due_in_days} /></td>
                      <td className="px-3 py-2">{item.status_name || '-'}</td>
                      <td className="px-3 py-2">
                        <button onClick={() => setScheduleEntity(item)} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1.5 text-xs font-medium text-slate-700">
                          <CalendarCheck size={13} /> Schedule / Comply
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No LORR entries currently assigned to you.</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700"><CalendarCheck size={16} /> My LORR NCR Tasks</h2>
          {myTasksLoading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : myNcrTasks.length ? (
            <div className="space-y-2">
              {myNcrTasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {t.task_reference_no} — {t.task_name}
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        t.task_status === 2 ? 'bg-slate-200 text-slate-700' : 'bg-amber-100 text-amber-700'
                      }`}>{lorrTaskStatusLabel(t.task_status)}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      NCR {t.ncr_reference_no || '-'} · LORR {t.lorr_record_name || t.lorr_reference_no || '-'} {t.task_expected_completion_date ? `· Due ${t.task_expected_completion_date.slice(0, 10)}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No NCR tasks assigned to you.</p>
          )}
        </div>
        </div>
      ) : (
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search by reference no, record name, or act/rule details"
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
                  <th className="px-3 py-2">Record Name</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Department</th>
                  <th className="px-3 py-2">Next Compliance</th>
                  <th className="px-3 py-2">Responsible</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.reference_no || '-'}</td>
                    <td className="px-3 py-2">{item.record_name || '-'}</td>
                    <td className="px-3 py-2">{item.category_name || '-'}</td>
                    <td className="px-3 py-2">{item.department_name || '-'}</td>
                    <td className="px-3 py-2">{item.next_compliance_date ? item.next_compliance_date.slice(0, 10) : '-'}<DueBadge dueInDays={item.due_in_days} /></td>
                    <td className="px-3 py-2">{item.responsible_employee_name || '-'}</td>
                    <td className="px-3 py-2">{item.status_name || '-'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => setScheduleEntity(item)} className="rounded bg-slate-100 p-2" title="Schedule / Record Compliance"><CalendarCheck size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={8} className="px-3 py-4 text-slate-500">No LORR register entries found.</td></tr>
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
              <DialogTitle>Filter LORR Register</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.category_id} onChange={(e) => setDraftFilters({ ...draftFilters, category_id: e.target.value })}>
                  <option value="">All Categories</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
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
              <Field label="Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.status_id} onChange={(e) => setDraftFilters({ ...draftFilters, status_id: e.target.value })}>
                  <option value="">All Statuses</option>
                  {statuses.map((s) => <option key={s.id} value={s.id}>{s.status_name}</option>)}
                </select>
              </Field>
              <Field label="Schedule Compliance">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.schedule_compliance} onChange={(e) => setDraftFilters({ ...draftFilters, schedule_compliance: e.target.value })}>
                  <option value="">All</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </Field>
              <Field label="Next Compliance From">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.date_from} onChange={(e) => setDraftFilters({ ...draftFilters, date_from: e.target.value })} />
              </Field>
              <Field label="Next Compliance To">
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
              <DialogTitle>{editingId ? 'Edit LORR Entry' : 'New LORR Entry'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Requirement</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="sm:col-span-2 lg:col-span-3">
                    <Field label="Details of Acts / Rules">
                      <textarea required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.details_of_acts_rules} onChange={(e) => setForm({ ...form, details_of_acts_rules: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Category">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                      <option value="">Select Category</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </Field>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <Field label="Role for Compliance">
                      <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.role_for_compliance} onChange={(e) => setForm({ ...form, role_for_compliance: e.target.value })} />
                    </Field>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Compliance Schedule</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Frequency">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.frequency_id} onChange={(e) => setForm({ ...form, frequency_id: e.target.value })}>
                      <option value="">Select Frequency</option>
                      {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Frequency Interval">
                    <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.frequency_interval} onChange={(e) => setForm({ ...form, frequency_interval: e.target.value })} />
                  </Field>
                  <label className="flex items-end gap-2 pb-2 text-sm">
                    <input type="checkbox" checked={form.schedule_compliance} onChange={(e) => setForm({ ...form, schedule_compliance: e.target.checked })} />
                    Schedule Compliance
                  </label>
                  <Field label="Next Compliance Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.next_compliance_date} onChange={(e) => setForm({ ...form, next_compliance_date: e.target.value })} />
                  </Field>
                  <Field label="Complied Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.complied_date} onChange={(e) => setForm({ ...form, complied_date: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Ownership</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Department">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value, sub_department_id: '' })}>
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
                  <Field label="Responsible Employee">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.responsible_employee_id} onChange={(e) => setForm({ ...form, responsible_employee_id: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="CDS ID (optional)">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.cds_id} onChange={(e) => setForm({ ...form, cds_id: e.target.value })} />
                  </Field>
                  <Field label="HOD (optional)">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.hod} onChange={(e) => setForm({ ...form, hod: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Record Keeping</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Record Name">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.record_name} onChange={(e) => setForm({ ...form, record_name: e.target.value })} />
                  </Field>
                  <Field label="Location">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                  </Field>
                  <Field label="Retention">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.retention} onChange={(e) => setForm({ ...form, retention: e.target.value })} />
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

      <LorrScheduleManager
        open={Boolean(scheduleEntity)}
        onOpenChange={(open) => { if (!open) setScheduleEntity(null) }}
        lorrId={scheduleEntity?.id ?? null}
        referenceNumber={scheduleEntity?.reference_number ?? null}
        lorrLabel={scheduleEntity?.record_name || scheduleEntity?.reference_no || ''}
        nextComplianceDate={scheduleEntity?.next_compliance_date ?? null}
        employees={employees}
        onSaved={() => { loadEntries(searchTerm, filters); loadMyEntries() }}
      />
    </div>
  )
}
