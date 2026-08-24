import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Filter, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import { useSortableData } from '../hooks/useSortableData'
import SortableHeader from '../components/SortableHeader'

const STATUS_OPTIONS = ['Planned', 'Assigned', 'Rescheduled and Assigned', 'ReAssigned', 'Rescheduled and ReAssigned', 'Resolved', 'Closed']

type Cell = { id: number; cell_name?: string }
type EquipmentType = { id: number; equipment_type_name?: string }
type Equipment = { id: number; equipment_name?: string; equipment_type_id?: number }
type MaintenanceType = { id: number; maintenance_type_name?: string }
type Shift = { id: number; shift_name?: string }
type RootCause = { id: number; root_cause_name?: string }

type Assignment = {
  id: number
  reference_no?: string
  assign_date?: string
  assign_to_employee_id?: number
  assign_to_employee_name?: string
  assign_desc?: string
  status?: string
  cell_id?: number
  equipment_id?: number
  equipment_name?: string
  maintenance_type_id?: number
  maintenance_type_name?: string
  pre_alert_date?: string
  attended_date?: string
  completed_date?: string
  closed_date?: string
  observation_desc?: string
  start_date?: string; start_time?: string; start_shift_id?: number
  end_date?: string; end_time?: string; end_shift_id?: number
  down_time?: number
  root_cause_id?: number
  rc_desc?: string
  corrective_action_desc?: string
}

const emptyFilters = { cell_id: '', equipment_type_id: '', equipment_id: '', maintenance_type_id: '', status: '' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

// PHP reference (My_Assignments.php) semantics: default view is "assigned to me" (any status);
// toggling "Show All" switches to every assignment EXCEPT status Planned (a not-yet-assigned
// entry isn't useful to browse in a team-wide view). Replicated exactly, not simplified.
export default function MyAssignmentsPage() {
  const currentEmployee = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('cmms-auth') || '{}') : {}
  const currentEmployeeId: number | undefined = currentEmployee.id

  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [showAll, setShowAll] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [editingEntry, setEditingEntry] = useState<Assignment | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState({
    status: 'Planned', attended_date: '', completed_date: '', closed_date: '', observation_desc: '',
    start_date: '', start_time: '', start_shift_id: '', end_date: '', end_time: '', end_shift_id: '',
    down_time: '', root_cause_id: '', rc_desc: '', corrective_action_desc: '',
  })
  const [saving, setSaving] = useState(false)

  const [cells, setCells] = useState<Cell[]>([])
  const [equipmentTypes, setEquipmentTypes] = useState<EquipmentType[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [maintenanceTypes, setMaintenanceTypes] = useState<MaintenanceType[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [rootCauses, setRootCauses] = useState<RootCause[]>([])
  const [filterDialogOpen, setFilterDialogOpen] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [draftFilters, setDraftFilters] = useState(emptyFilters)

  const loadLookups = async () => {
    try {
      const [cellsRes, typesRes, equipmentRes, maintRes, shiftRes, rcRes] = await Promise.all([
        apiFetch('/api/masters/cells'),
        apiFetch('/api/masters/equipment-types'),
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/maintenance-types'),
        apiFetch('/api/masters/shifts'),
        apiFetch('/api/masters/root-causes'),
      ])
      setCells(await cellsRes.json())
      setEquipmentTypes(await typesRes.json())
      setEquipment(await equipmentRes.json())
      setMaintenanceTypes(await maintRes.json())
      setShifts(await shiftRes.json())
      setRootCauses(await rcRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (!showAll && currentEmployeeId) params.set('assign_to_employee_id', String(currentEmployeeId))
      if (filters.cell_id) params.set('cell_id', filters.cell_id)
      if (filters.equipment_type_id) params.set('equipment_type_id', filters.equipment_type_id)
      if (filters.equipment_id) params.set('equipment_id', filters.equipment_id)
      if (filters.maintenance_type_id) params.set('maintenance_type_id', filters.maintenance_type_id)
      if (filters.status) params.set('status', filters.status)
      const res = await apiFetch(`/api/masters/equipment-scheduling?${params.toString()}`)
      const data: Assignment[] = await res.json()
      setAssignments(showAll ? data.filter((a) => a.status !== 'Planned') : data)
    } catch (error) {
      setAssignments([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLookups()
  }, [])

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAll, filters])

  const filteredEquipmentOptions = draftFilters.equipment_type_id
    ? equipment.filter((e) => String(e.equipment_type_id) === draftFilters.equipment_type_id)
    : equipment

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

  const filteredAssignments = assignments.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.reference_no, item.equipment_name, item.assign_desc, item.maintenance_type_name, item.assign_to_employee_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { sorted, sortKey, sortDirection, toggleSort } = useSortableData(filteredAssignments)
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sorted, 25)

  const openUpdate = (entry: Assignment) => {
    setEditingEntry(entry)
    setForm({
      status: entry.status || 'Planned',
      attended_date: entry.attended_date ? entry.attended_date.slice(0, 10) : '',
      completed_date: entry.completed_date ? entry.completed_date.slice(0, 10) : '',
      closed_date: entry.closed_date ? entry.closed_date.slice(0, 10) : '',
      observation_desc: entry.observation_desc || '',
      start_date: entry.start_date ? entry.start_date.slice(0, 10) : '',
      start_time: entry.start_time || '',
      start_shift_id: entry.start_shift_id ? String(entry.start_shift_id) : '',
      end_date: entry.end_date ? entry.end_date.slice(0, 10) : '',
      end_time: entry.end_time || '',
      end_shift_id: entry.end_shift_id ? String(entry.end_shift_id) : '',
      down_time: entry.down_time !== undefined && entry.down_time !== null ? String(entry.down_time) : '',
      root_cause_id: entry.root_cause_id ? String(entry.root_cause_id) : '',
      rc_desc: entry.rc_desc || '',
      corrective_action_desc: entry.corrective_action_desc || '',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingEntry) return
    setSaving(true)
    setMessage('')

    try {
      // The scheduling PUT endpoint replaces the whole record, so fetch the full current row
      // first rather than sending only the fields this lightweight dialog exposes - the same
      // "fetch full, submit full" safeguard used everywhere else a partial dialog sits on top of
      // a full-payload endpoint.
      const fullRes = await apiFetch(`/api/masters/equipment-scheduling/${editingEntry.id}`)
      const full = await fullRes.json()
      const payload = {
        ...full,
        status: form.status,
        attended_date: form.attended_date || null,
        completed_date: form.completed_date || null,
        closed_date: form.closed_date || null,
        observation_desc: form.observation_desc,
        start_date: form.start_date || null,
        start_time: form.start_time || null,
        start_shift_id: form.start_shift_id ? Number(form.start_shift_id) : null,
        end_date: form.end_date || null,
        end_time: form.end_time || null,
        end_shift_id: form.end_shift_id ? Number(form.end_shift_id) : null,
        down_time: form.down_time ? Number(form.down_time) : null,
        root_cause_id: form.root_cause_id ? Number(form.root_cause_id) : null,
        rc_desc: form.rc_desc,
        corrective_action_desc: form.corrective_action_desc,
      }

      const response = await apiFetch(`/api/masters/equipment-scheduling/${editingEntry.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to update assignment')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">My Assignments</h1>
          <p className="text-sm text-slate-500">Equipment scheduling assignments assigned to you.</p>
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
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            Show All (excludes Planned)
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search by reference no, equipment, or description"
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
                  <SortableHeader label="Reference No" active={sortKey === 'reference_no'} direction={sortDirection} onClick={() => toggleSort('reference_no')} />
                  <SortableHeader label="Equipment" active={sortKey === 'equipment_name'} direction={sortDirection} onClick={() => toggleSort('equipment_name')} />
                  <th className="px-3 py-2">Maint. Type</th>
                  <SortableHeader label="Assign Date" active={sortKey === 'assign_date'} direction={sortDirection} onClick={() => toggleSort('assign_date')} />
                  <SortableHeader label="Assigned To" active={sortKey === 'assign_to_employee_name'} direction={sortDirection} onClick={() => toggleSort('assign_to_employee_name')} />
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
                    <td className="px-3 py-2">{item.assign_date ? item.assign_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{item.assign_to_employee_name || '-'}</td>
                    <td className="px-3 py-2">{item.status || '-'}</td>
                    <td className="px-3 py-2">
                      <button onClick={() => openUpdate(item)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                        Update Status
                      </button>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No assignments found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      </div>

      <Dialog open={filterDialogOpen} onOpenChange={setFilterDialogOpen}>
        <DialogContent>
          <form onSubmit={applyFilters}>
            <DialogHeader>
              <DialogTitle>Filter Assignments</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Field label="Cell">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.cell_id} onChange={(e) => setDraftFilters({ ...draftFilters, cell_id: e.target.value })}>
                  <option value="">All Cells</option>
                  {cells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                </select>
              </Field>
              <Field label="Equipment Type">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.equipment_type_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, equipment_type_id: e.target.value, equipment_id: '' })}
                >
                  <option value="">All Types</option>
                  {equipmentTypes.map((t) => <option key={t.id} value={t.id}>{t.equipment_type_name}</option>)}
                </select>
              </Field>
              <Field label="Equipment">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.equipment_id} onChange={(e) => setDraftFilters({ ...draftFilters, equipment_id: e.target.value })}>
                  <option value="">All Equipment</option>
                  {filteredEquipmentOptions.map((e) => <option key={e.id} value={e.id}>{e.equipment_name}</option>)}
                </select>
              </Field>
              <Field label="Maintenance Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.maintenance_type_id} onChange={(e) => setDraftFilters({ ...draftFilters, maintenance_type_id: e.target.value })}>
                  <option value="">All Maintenance Types</option>
                  {maintenanceTypes.map((m) => <option key={m.id} value={m.id}>{m.maintenance_type_name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.status} onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })}>
                  <option value="">All Statuses</option>
                  {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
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
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Update — {editingEntry?.reference_no}</DialogTitle>
            </DialogHeader>
            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Status</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Status">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                      {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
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
                </div>
                <div className="mt-3">
                  <Field label="Observation">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.observation_desc} onChange={(e) => setForm({ ...form, observation_desc: e.target.value })} />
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
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Root Cause &amp; Corrective Action</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Root Cause">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.root_cause_id} onChange={(e) => setForm({ ...form, root_cause_id: e.target.value })}>
                      <option value="">Select Root Cause</option>
                      {rootCauses.map((r) => <option key={r.id} value={r.id}>{r.root_cause_name}</option>)}
                    </select>
                  </Field>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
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
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
