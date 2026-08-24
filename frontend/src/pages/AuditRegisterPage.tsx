import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { CheckCircle2, ClipboardList, FileText, Filter, LayoutDashboard, ListChecks, Pencil, Plus, Search, Settings, Table2, Trash2, UserCircle2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import AuditExecutionManager from '../components/AuditExecutionManager'
import AuditDashboard from '../components/AuditDashboard'

type FindingTask = {
  id: number
  task_reference_no?: string
  task_name?: string
  ncr_reference_no?: string
  audit_number?: number
  audit_name?: string
  task_expected_completion_date?: string
  task_status?: number
}

const taskStatusLabel = (status?: number) => (status === 3 ? 'Closed' : status === 2 ? 'Resolved' : 'Open')

type ReferenceType = { id: number; name?: string }
type AuditType = { id: number; name?: string }
type Authority = { id: number; name?: string }
type Level = { id: number; name?: string }
type Category = { id: number; name?: string }
type Status = { id: number; name?: string }
type Employee = { id: number; employee_name?: string }

type AuditEntry = {
  id: number
  reference_no?: string
  audit_number?: number
  name?: string
  record_date?: string
  reference_date?: string
  reference_type_id?: number; reference_type_name?: string
  audit_type_id?: number; audit_type_name?: string
  authority_type?: string
  authority_id?: number; authority_name?: string
  level_id?: number; level_name?: string
  category_id?: number; category_name?: string
  status_id?: number; status_name?: string
  responsibility_employee_id?: number; responsibility_employee_name?: string
  auditor_comments?: string
  audited_by?: string
}

const emptyForm = {
  name: '', record_date: '', reference_date: '', reference_type_id: '', audit_type_id: '',
  authority_type: '', authority_id: '', level_id: '', category_id: '', status_id: '',
  responsibility_employee_id: '', auditor_comments: '', audited_by: '',
}

const emptyFilters = {
  audit_type_id: '', category_id: '', level_id: '', authority_id: '', status_id: '',
  reference_type_id: '', authority_type: '', date_from: '', date_to: '',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function AuditRegisterPage() {
  const currentEmployee = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('cmms-auth') || '{}') : {}
  const currentEmployeeId: number | undefined = currentEmployee.id

  const [myAudits, setMyAudits] = useState<AuditEntry[]>([])
  const [myTasks, setMyTasks] = useState<FindingTask[]>([])
  const [myTasksLoading, setMyTasksLoading] = useState(false)
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [referenceTypes, setReferenceTypes] = useState<ReferenceType[]>([])
  const [auditTypes, setAuditTypes] = useState<AuditType[]>([])
  const [authorities, setAuthorities] = useState<Authority[]>([])
  const [levels, setLevels] = useState<Level[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [statuses, setStatuses] = useState<Status[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [executionEntity, setExecutionEntity] = useState<AuditEntry | null>(null)
  const [activeTab, setActiveTab] = useState<'dashboard' | 'grid' | 'my-tasks'>('grid')
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const [filterDialogOpen, setFilterDialogOpen] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [draftFilters, setDraftFilters] = useState(emptyFilters)

  const loadLookups = async () => {
    try {
      const [rtRes, atRes, authRes, lvlRes, catRes, statRes, empRes] = await Promise.all([
        apiFetch('/api/masters/audit-reference-types'),
        apiFetch('/api/masters/audit-types'),
        apiFetch('/api/masters/auditing-authorities'),
        apiFetch('/api/masters/audit-levels'),
        apiFetch('/api/masters/audit-categories'),
        apiFetch('/api/masters/audit-statuses'),
        apiFetch('/api/masters/employees'),
      ])
      setReferenceTypes(await rtRes.json())
      setAuditTypes(await atRes.json())
      setAuthorities(await authRes.json())
      setLevels(await lvlRes.json())
      setCategories(await catRes.json())
      setStatuses(await statRes.json())
      setEmployees(await empRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const buildQuery = (search: string, f: typeof filters) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (f.audit_type_id) params.set('audit_type_id', f.audit_type_id)
    if (f.category_id) params.set('category_id', f.category_id)
    if (f.level_id) params.set('level_id', f.level_id)
    if (f.authority_id) params.set('authority_id', f.authority_id)
    if (f.status_id) params.set('status_id', f.status_id)
    if (f.reference_type_id) params.set('reference_type_id', f.reference_type_id)
    if (f.authority_type) params.set('authority_type', f.authority_type)
    if (f.date_from) params.set('date_from', f.date_from)
    if (f.date_to) params.set('date_to', f.date_to)
    const qs = params.toString()
    return qs ? `?${qs}` : ''
  }

  const loadEntries = async (search: string, f: typeof filters) => {
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/audit-register${buildQuery(search, f)}`)
      setEntries(await res.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  const loadMyTasks = async () => {
    if (!currentEmployeeId) return
    setMyTasksLoading(true)
    try {
      const [auditsRes, tasksRes] = await Promise.all([
        apiFetch(`/api/masters/audit-register?responsibility_employee_id=${currentEmployeeId}`),
        apiFetch('/api/masters/ncr-finding-tasks/my-tasks'),
      ])
      setMyAudits(await auditsRes.json())
      setMyTasks(await tasksRes.json())
    } catch (error) {
      setMyAudits([])
      setMyTasks([])
    } finally {
      setMyTasksLoading(false)
    }
  }

  useEffect(() => {
    loadLookups()
    loadEntries('', emptyFilters)
  }, [])

  useEffect(() => {
    if (activeTab === 'my-tasks') loadMyTasks()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab])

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

  const handleEdit = (item: AuditEntry) => {
    setEditingId(item.id)
    setForm({
      name: item.name || '',
      record_date: item.record_date ? item.record_date.slice(0, 10) : '',
      reference_date: item.reference_date ? item.reference_date.slice(0, 10) : '',
      reference_type_id: item.reference_type_id ? String(item.reference_type_id) : '',
      audit_type_id: item.audit_type_id ? String(item.audit_type_id) : '',
      authority_type: item.authority_type || '',
      authority_id: item.authority_id ? String(item.authority_id) : '',
      level_id: item.level_id ? String(item.level_id) : '',
      category_id: item.category_id ? String(item.category_id) : '',
      status_id: item.status_id ? String(item.status_id) : '',
      responsibility_employee_id: item.responsibility_employee_id ? String(item.responsibility_employee_id) : '',
      auditor_comments: item.auditor_comments || '',
      audited_by: item.audited_by || '',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      reference_type_id: form.reference_type_id ? Number(form.reference_type_id) : null,
      audit_type_id: form.audit_type_id ? Number(form.audit_type_id) : null,
      authority_id: form.authority_id ? Number(form.authority_id) : null,
      level_id: form.level_id ? Number(form.level_id) : null,
      category_id: form.category_id ? Number(form.category_id) : null,
      status_id: form.status_id ? Number(form.status_id) : null,
      responsibility_employee_id: form.responsibility_employee_id ? Number(form.responsibility_employee_id) : null,
    }

    const url = editingId ? `/api/masters/audit-register/${editingId}` : '/api/masters/audit-register'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save audit register entry')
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
      const response = await apiFetch(`/api/masters/audit-register/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete audit register entry')
        return
      }
      setMessage('Audit register entry deleted')
      loadEntries(searchTerm, filters)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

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
          <h1 className="text-2xl font-semibold">Audit Register</h1>
          <p className="text-sm text-slate-500">Log and track internal and external audits.</p>
        </div>
        {activeTab === 'grid' ? (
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
            <Link to="/masters/audit-setup" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
              <Settings size={16} />
              Setup
            </Link>
            <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
              <Plus size={16} />
              New Audit
            </button>
          </div>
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
        <button
          onClick={() => setActiveTab('my-tasks')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${
            activeTab === 'my-tasks' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <UserCircle2 size={15} />
          My Audit Tasks
        </button>
      </div>

      {activeTab === 'dashboard' ? (
        <AuditDashboard />
      ) : activeTab === 'my-tasks' ? (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700"><ListChecks size={16} /> Audits Assigned to Me</h2>
            {myTasksLoading ? (
              <p className="text-sm text-slate-500">Loading...</p>
            ) : myAudits.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="px-3 py-2">Reference No</th>
                      <th className="px-3 py-2">Audit Name</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Reference Date</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myAudits.map((item) => (
                      <tr key={item.id} className="border-b border-slate-100">
                        <td className="px-3 py-2">{item.reference_no || '-'}</td>
                        <td className="px-3 py-2">{item.name || '-'}</td>
                        <td className="px-3 py-2">{item.audit_type_name || '-'}</td>
                        <td className="px-3 py-2">{item.reference_date ? item.reference_date.slice(0, 10) : '-'}</td>
                        <td className="px-3 py-2">{item.status_name || '-'}</td>
                        <td className="px-3 py-2">
                          <button onClick={() => setExecutionEntity(item)} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1.5 text-xs font-medium text-slate-700">
                            <FileText size={13} /> NCR & Documents
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No audits currently assigned to you.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700"><ClipboardList size={16} /> My Corrective Action Tasks</h2>
            {myTasksLoading ? (
              <p className="text-sm text-slate-500">Loading...</p>
            ) : myTasks.length ? (
              <div className="space-y-2">
                {myTasks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {t.task_reference_no} — {t.task_name}
                        <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          t.task_status === 3 ? 'bg-slate-200 text-slate-700' : t.task_status === 2 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                        }`}>{taskStatusLabel(t.task_status)}</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        NCR {t.ncr_reference_no || '-'} · Audit {t.audit_name || '-'} {t.task_expected_completion_date ? `· Due ${t.task_expected_completion_date.slice(0, 10)}` : ''}
                      </p>
                    </div>
                    {t.task_status !== 3 ? <CheckCircle2 size={16} className="text-slate-300" /> : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No corrective action tasks assigned to you.</p>
            )}
          </div>
        </div>
      ) : (
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search by audit name or reference no"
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
                  <th className="px-3 py-2">Audit Name</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Level</th>
                  <th className="px-3 py-2">Authority</th>
                  <th className="px-3 py-2">Record Date</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.reference_no || '-'}</td>
                    <td className="px-3 py-2">{item.name || '-'}</td>
                    <td className="px-3 py-2">{item.audit_type_name || '-'}</td>
                    <td className="px-3 py-2">{item.category_name || '-'}</td>
                    <td className="px-3 py-2">{item.level_name || '-'}</td>
                    <td className="px-3 py-2">{item.authority_name || '-'}</td>
                    <td className="px-3 py-2">{item.record_date ? item.record_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{item.status_name || '-'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => setExecutionEntity(item)} className="rounded bg-slate-100 p-2" title="NCR & Documents"><FileText size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={9} className="px-3 py-4 text-slate-500">No audit register entries found.</td></tr>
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
              <DialogTitle>Filter Audit Register</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Audit Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.audit_type_id} onChange={(e) => setDraftFilters({ ...draftFilters, audit_type_id: e.target.value })}>
                  <option value="">All Types</option>
                  {auditTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
              <Field label="Audit Category">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.category_id} onChange={(e) => setDraftFilters({ ...draftFilters, category_id: e.target.value })}>
                  <option value="">All Categories</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Auditing Level">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.level_id} onChange={(e) => setDraftFilters({ ...draftFilters, level_id: e.target.value })}>
                  <option value="">All Levels</option>
                  {levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </Field>
              <Field label="Auditing Authority">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.authority_id} onChange={(e) => setDraftFilters({ ...draftFilters, authority_id: e.target.value })}>
                  <option value="">All Authorities</option>
                  {authorities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <Field label="Authority Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.authority_type} onChange={(e) => setDraftFilters({ ...draftFilters, authority_type: e.target.value })}>
                  <option value="">All</option>
                  <option value="INTERNAL">Internal</option>
                  <option value="EXTERNAL">External</option>
                </select>
              </Field>
              <Field label="Audit Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.status_id} onChange={(e) => setDraftFilters({ ...draftFilters, status_id: e.target.value })}>
                  <option value="">All Statuses</option>
                  {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Reference Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.reference_type_id} onChange={(e) => setDraftFilters({ ...draftFilters, reference_type_id: e.target.value })}>
                  <option value="">All</option>
                  {referenceTypes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </Field>
              <Field label="Record Date From">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.date_from} onChange={(e) => setDraftFilters({ ...draftFilters, date_from: e.target.value })} />
              </Field>
              <Field label="Record Date To">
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
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Audit Register Entry' : 'New Audit Register Entry'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Audit Name">
                  <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </Field>
              </div>
              <Field label="Audit Type">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.audit_type_id} onChange={(e) => setForm({ ...form, audit_type_id: e.target.value })}>
                  <option value="">Select Type</option>
                  {auditTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
              <Field label="Audit Category">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="">Select Category</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Auditing Level">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.level_id} onChange={(e) => setForm({ ...form, level_id: e.target.value })}>
                  <option value="">Select Level</option>
                  {levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </Field>
              <Field label="Authority Type">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.authority_type} onChange={(e) => setForm({ ...form, authority_type: e.target.value })}>
                  <option value="">Select</option>
                  <option value="INTERNAL">Internal</option>
                  <option value="EXTERNAL">External</option>
                </select>
              </Field>
              <Field label="Auditing Authority">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.authority_id} onChange={(e) => setForm({ ...form, authority_id: e.target.value })}>
                  <option value="">Select Authority</option>
                  {authorities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <Field label="Reference Type">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reference_type_id} onChange={(e) => setForm({ ...form, reference_type_id: e.target.value })}>
                  <option value="">Select Reference Type</option>
                  {referenceTypes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </Field>
              <Field label="Record Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.record_date} onChange={(e) => setForm({ ...form, record_date: e.target.value })} />
              </Field>
              <Field label="Reference Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reference_date} onChange={(e) => setForm({ ...form, reference_date: e.target.value })} />
              </Field>
              <Field label="Status">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.status_id} onChange={(e) => setForm({ ...form, status_id: e.target.value })}>
                  <option value="">Select Status</option>
                  {statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="Responsibility (Employee)">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.responsibility_employee_id} onChange={(e) => setForm({ ...form, responsibility_employee_id: e.target.value })}>
                  <option value="">Select Employee</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                </select>
              </Field>
              <Field label="Audited By (optional)">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.audited_by} onChange={(e) => setForm({ ...form, audited_by: e.target.value })} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Auditor Comments (optional)">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.auditor_comments} onChange={(e) => setForm({ ...form, auditor_comments: e.target.value })} />
                </Field>
              </div>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Audit'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AuditExecutionManager
        open={Boolean(executionEntity)}
        onOpenChange={(open) => { if (!open) setExecutionEntity(null) }}
        auditId={executionEntity?.id ?? null}
        auditNumber={executionEntity?.audit_number ?? null}
        auditLabel={executionEntity?.name || executionEntity?.reference_no || ''}
      />
    </div>
  )
}
