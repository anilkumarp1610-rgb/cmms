import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { Calendar, Check, Filter, LayoutDashboard, Lock, Package, Pencil, Plus, Search, SearchCheck, Settings, Table2, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import BreakdownMonitorDialog from '../components/BreakdownMonitorDialog'
import SparesRequestDialog from '../components/SparesRequestDialog'
import RcaAnalysisManager from '../components/RcaAnalysisManager'

type Equipment = { id: number; equipment_name?: string; cell_id?: number; equipment_type_id?: number }
type SubUnit = { id: number; sub_unit_name?: string; equipment_type_id?: number }
type FailureArea = { id: number; failure_area_name?: string }
type FailureType = { id: number; failure_type_name?: string; failure_area_id?: number }
type RootCause = { id: number; root_cause_name?: string }
type Employee = { id: number; employee_name?: string }
type Shift = { id: number; shift_name?: string }
type Status = { id: number; status_name?: string }

type Breakdown = {
  id: number
  memo_no?: number
  memo_date?: string
  equipment_name?: string
  equipment_id?: number
  equipment_sub_unit_name?: string
  failure_area_code?: string
  failure_type_code?: string
  nature_of_problem?: string
  down_time_mins?: number
  status_name?: string
  status_id?: number
  stage?: string
  reported_by_name?: string
  cell_name?: string
}

const emptyForm = {
  memo_date: '', equipment_id: '', equipment_sub_unit_id: '', fault_structure_id: '', fault_code: '', root_cause_catg_id: '',
  nature_of_problem: '', down_time: '', occurrence: '1', breakdown_flag: true, remarks: '',
  reported_by: '', reported_shift_supervisor: '', reported_date: '', reported_shift: '', status_id: '1',
  received_by: '', received_date: '', received_shift: '',
  attended_by: '', attended_shift: '', attended_date: '',
  handed_over_by: '', handed_over_shift: '', handed_over_date: '', handed_over_to: '', handed_over_supervisor: '',
  ica_flag: false, ica_desc: '', pca_flag: false, pca_desc: '', rc_desc: '', assigned_to: '', target_date: '',
}

const emptyFilters = { equipment_id: '', status_id: '', date_from: '', date_to: '' }

// The breakdown lifecycle is a strict sequence — each stage can only be entered once the
// previous one has been saved. Step 1 (creating the record) always unlocks Step 2; after that,
// the presence of the previous stage's "by" field in the last-saved data is what unlocks the next.
const LIFECYCLE_STEPS = [
  { id: 1, label: 'Create Breakdown' },
  { id: 2, label: 'Received By' },
  { id: 3, label: 'Attended By' },
  { id: 4, label: 'Handed Over' },
  { id: 5, label: 'Corrective Action' },
]

const computeFirstIncompleteStep = (f: typeof emptyForm, hasRecord: boolean) => {
  if (!hasRecord) return 1
  if (!f.received_by) return 2
  if (!f.attended_by) return 3
  if (!(f.handed_over_by && f.handed_over_to)) return 4
  return 5
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function BreakdownEntryPage() {
  const [breakdowns, setBreakdowns] = useState<Breakdown[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [subUnits, setSubUnits] = useState<SubUnit[]>([])
  const [scopedSubUnits, setScopedSubUnits] = useState<SubUnit[]>([])
  const [failureAreas, setFailureAreas] = useState<FailureArea[]>([])
  const [failureTypes, setFailureTypes] = useState<FailureType[]>([])
  const [rootCauses, setRootCauses] = useState<RootCause[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [statuses, setStatuses] = useState<Status[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [activeTab, setActiveTab] = useState<'dashboard' | 'grid'>('grid')
  const [monitorEntity, setMonitorEntity] = useState<Breakdown | null>(null)
  const [sparesEntity, setSparesEntity] = useState<Breakdown | null>(null)
  const [rcaEntity, setRcaEntity] = useState<Breakdown | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  // Snapshot of what's actually persisted on the server — lifecycle step gating is derived from
  // this, not from `form`, so merely typing into a step's fields can't unlock the next one.
  const [savedForm, setSavedForm] = useState<typeof emptyForm | null>(null)
  const [activeStep, setActiveStep] = useState(1)
  const [searchTerm, setSearchTerm] = useState('')

  const [filterDialogOpen, setFilterDialogOpen] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [draftFilters, setDraftFilters] = useState(emptyFilters)

  const loadLookups = async () => {
    try {
      const [equipRes, subUnitsRes, areasRes, typesRes, rootRes, empRes, shiftRes, statusRes] = await Promise.all([
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/equipment-subunits'),
        apiFetch('/api/masters/failure-areas'),
        apiFetch('/api/masters/failure-types'),
        apiFetch('/api/masters/root-causes'),
        apiFetch('/api/masters/employees'),
        apiFetch('/api/masters/shifts'),
        apiFetch('/api/masters/statuses'),
      ])
      setEquipment(await equipRes.json())
      setSubUnits(await subUnitsRes.json())
      setFailureAreas(await areasRes.json())
      setFailureTypes(await typesRes.json())
      setRootCauses(await rootRes.json())
      setEmployees(await empRes.json())
      setShifts(await shiftRes.json())
      setStatuses(await statusRes.json())
    } catch (error) {
      // lookups are non-critical for the initial grid render
    }
  }

  const buildQuery = (search: string, f: typeof filters) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (f.equipment_id) params.set('equipment_id', f.equipment_id)
    if (f.status_id) params.set('status_id', f.status_id)
    if (f.date_from) params.set('date_from', f.date_from)
    if (f.date_to) params.set('date_to', f.date_to)
    const qs = params.toString()
    return qs ? `?${qs}` : ''
  }

  const loadBreakdowns = async (search: string, f: typeof filters) => {
    setLoading(true)
    try {
      const res = await apiFetch(`/api/breakdowns${buildQuery(search, f)}`)
      setBreakdowns(await res.json())
    } catch (error) {
      setBreakdowns([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLookups()
    loadBreakdowns('', emptyFilters)
  }, [])

  useEffect(() => {
    const handle = setTimeout(() => loadBreakdowns(searchTerm, filters), 300)
    return () => clearTimeout(handle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, filters])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setSavedForm(null)
    setActiveStep(1)
    setMessage('')
    setDialogOpen(true)
  }

  const openEdit = async (item: Breakdown) => {
    try {
      const res = await apiFetch(`/api/breakdowns/${item.id}`)
      const full = await res.json()
      setEditingId(full.Break_Down_Id)
      const loaded = {
        memo_date: full.Break_Down_Date ? full.Break_Down_Date.slice(0, 10) : '',
        equipment_id: full.Equipment_Id ? String(full.Equipment_Id) : '',
        equipment_sub_unit_id: full.Equipment_Sub_Unit_Id ? String(full.Equipment_Sub_Unit_Id) : '',
        fault_structure_id: full.Fault_Structure_Id ? String(full.Fault_Structure_Id) : '',
        fault_code: full.Fault_Code ? String(full.Fault_Code) : '',
        root_cause_catg_id: full.Root_Cause_Catg_Id ? String(full.Root_Cause_Catg_Id) : '',
        nature_of_problem: full.Nature_Of_Problem || '',
        down_time: full.Down_Time !== undefined && full.Down_Time !== null ? String(full.Down_Time) : '',
        occurrence: full.Occurrence !== undefined && full.Occurrence !== null ? String(full.Occurrence) : '1',
        breakdown_flag: Boolean(full.Break_Down_Flag),
        remarks: full.Break_Down_Remarks || '',
        reported_by: full.Reported_By ? String(full.Reported_By) : '',
        reported_shift_supervisor: full.Reported_Shift_Supervisor ? String(full.Reported_Shift_Supervisor) : '',
        reported_date: full.Reported_Date ? full.Reported_Date.slice(0, 16) : '',
        reported_shift: full.Reported_Shift ? String(full.Reported_Shift) : '',
        status_id: full.Break_Down_Status ? String(full.Break_Down_Status) : '1',
        received_by: full.Received_By ? String(full.Received_By) : '',
        received_date: full.Received_Date ? full.Received_Date.slice(0, 16) : '',
        received_shift: full.Received_Shift ? String(full.Received_Shift) : '',
        attended_by: full.Attended_By ? String(full.Attended_By) : '',
        attended_shift: full.Attended_Shift ? String(full.Attended_Shift) : '',
        attended_date: full.Attended_Date ? full.Attended_Date.slice(0, 16) : '',
        handed_over_by: full.Handed_Over_By ? String(full.Handed_Over_By) : '',
        handed_over_shift: full.Handed_Over_Shift ? String(full.Handed_Over_Shift) : '',
        handed_over_date: full.Handed_Over_Date ? full.Handed_Over_Date.slice(0, 16) : '',
        handed_over_to: full.Handed_Over_To ? String(full.Handed_Over_To) : '',
        handed_over_supervisor: full.Handed_Over_Supervisor ? String(full.Handed_Over_Supervisor) : '',
        ica_flag: Boolean(full.ICA_Flag),
        ica_desc: full.ICA_Desc || '',
        pca_flag: Boolean(full.PCA_Flag),
        pca_desc: full.PCA_Desc || '',
        rc_desc: full.RC_Desc || '',
        assigned_to: full.Assigned_To ? String(full.Assigned_To) : '',
        target_date: full.Target_Date ? full.Target_Date.slice(0, 10) : '',
      }
      setForm(loaded)
      setSavedForm(loaded)
      setActiveStep(computeFirstIncompleteStep(loaded, true))
      setMessage('')
      setDialogOpen(true)
    } catch (error) {
      setMessage('Unable to load breakdown entry')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      equipment_id: form.equipment_id ? Number(form.equipment_id) : null,
      equipment_sub_unit_id: form.equipment_sub_unit_id ? Number(form.equipment_sub_unit_id) : null,
      fault_structure_id: form.fault_structure_id ? Number(form.fault_structure_id) : null,
      fault_code: form.fault_code ? Number(form.fault_code) : null,
      root_cause_catg_id: form.root_cause_catg_id ? Number(form.root_cause_catg_id) : null,
      down_time: form.down_time ? Number(form.down_time) : 0,
      occurrence: form.occurrence ? Number(form.occurrence) : 1,
      reported_by: form.reported_by ? Number(form.reported_by) : null,
      reported_shift_supervisor: form.reported_shift_supervisor ? Number(form.reported_shift_supervisor) : null,
      reported_shift: form.reported_shift ? Number(form.reported_shift) : null,
      status_id: form.status_id ? Number(form.status_id) : 1,
      received_by: form.received_by ? Number(form.received_by) : null,
      received_shift: form.received_shift ? Number(form.received_shift) : null,
      attended_by: form.attended_by ? Number(form.attended_by) : null,
      attended_shift: form.attended_shift ? Number(form.attended_shift) : null,
      handed_over_by: form.handed_over_by ? Number(form.handed_over_by) : null,
      handed_over_shift: form.handed_over_shift ? Number(form.handed_over_shift) : null,
      handed_over_to: form.handed_over_to ? Number(form.handed_over_to) : null,
      handed_over_supervisor: form.handed_over_supervisor ? Number(form.handed_over_supervisor) : null,
      assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
    }

    const isCreate = !editingId
    const url = editingId ? `/api/breakdowns/${editingId}` : '/api/breakdowns'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save breakdown entry')
        return
      }

      setSavedForm(form)
      loadBreakdowns(searchTerm, filters)

      if (isCreate) {
        const created = await response.json()
        setEditingId(created.id)
        setActiveStep(2)
        setMessage('Breakdown created. Continue with Received By.')
      } else {
        const next = computeFirstIncompleteStep(form, true)
        setActiveStep(next > activeStep ? next : activeStep)
        setMessage(activeStep < 5 ? 'Saved. Continue to the next step.' : 'Saved.')
      }
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/breakdowns/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete breakdown entry')
        return
      }
      setMessage('Breakdown entry deleted')
      loadBreakdowns(searchTerm, filters)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  // Breakdown_Entry.php's Get_Equipment_Subunit() scopes to the SPECIFIC equipment's own
  // configured sub-unit list (M_PP_Equipments.Equipment_SubUnits), not equipment-type matching —
  // the backend now does this lookup directly (equipmentSubUnits.js's ?equipment_id= filter).
  useEffect(() => {
    if (!form.equipment_id) {
      setScopedSubUnits(subUnits)
      return
    }
    let cancelled = false
    apiFetch(`/api/masters/equipment-subunits?equipment_id=${form.equipment_id}`)
      .then((res) => res.json())
      .then((data) => { if (!cancelled) setScopedSubUnits(data) })
      .catch(() => { if (!cancelled) setScopedSubUnits([]) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.equipment_id])

  const filteredFailureTypes = form.fault_structure_id
    ? failureTypes.filter((t) => String(t.failure_area_id) === form.fault_structure_id)
    : failureTypes

  const activeFilterCount = Object.values(filters).filter(Boolean).length

  const maxUnlockedStep = computeFirstIncompleteStep(savedForm ?? emptyForm, editingId !== null)

  const closeDialog = () => {
    setDialogOpen(false)
  }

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

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(breakdowns, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Breakdown Entry</h1>
          <p className="text-sm text-slate-500">Log and track equipment breakdowns from report through hand-over.</p>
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
            <Link to="/masters/maintenance/setup" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
              <Settings size={16} />
              Setup
            </Link>
            <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
              <Plus size={16} />
              New Breakdown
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
      </div>

      {activeTab === 'dashboard' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-slate-500">Dashboard content coming soon.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
            <Search size={16} className="text-slate-400" />
            <input
              className="w-full outline-none"
              placeholder="Search by equipment, memo no, or problem description"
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
                    <th className="px-3 py-2">Memo No</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Equipment</th>
                    <th className="px-3 py-2">Fault</th>
                    <th className="px-3 py-2">Down Time (min)</th>
                    <th className="px-3 py-2">Stage</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.length ? pageItems.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="px-3 py-2">{item.memo_no ?? '-'}</td>
                      <td className="px-3 py-2">{item.memo_date ? item.memo_date.slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2">{item.equipment_name || '-'}</td>
                      <td className="px-3 py-2">{item.failure_type_code || item.failure_area_code || '-'}</td>
                      <td className="px-3 py-2">{item.down_time_mins ?? '-'}</td>
                      <td className="px-3 py-2">{item.stage || '-'}</td>
                      <td className="px-3 py-2">{item.status_name || '-'}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <button onClick={() => openEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                          <button onClick={() => setMonitorEntity(item)} className="rounded bg-slate-100 p-2" title="Schedule Follow-up"><Calendar size={14} /></button>
                          <button onClick={() => setSparesEntity(item)} className="rounded bg-slate-100 p-2" title="Request Spares"><Package size={14} /></button>
                          <button onClick={() => setRcaEntity(item)} className="rounded bg-slate-100 p-2" title="Root Cause Analysis"><SearchCheck size={14} /></button>
                          <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={8} className="px-3 py-4 text-slate-500">No breakdown entries found.</td></tr>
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
        <DialogContent>
          <form onSubmit={applyFilters}>
            <DialogHeader>
              <DialogTitle>Filter Breakdown Entries</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Field label="Equipment">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.equipment_id} onChange={(e) => setDraftFilters({ ...draftFilters, equipment_id: e.target.value })}>
                  <option value="">All Equipment</option>
                  {equipment.map((e) => <option key={e.id} value={e.id}>{e.equipment_name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.status_id} onChange={(e) => setDraftFilters({ ...draftFilters, status_id: e.target.value })}>
                  <option value="">All Statuses</option>
                  {statuses.map((s) => <option key={s.id} value={s.id}>{s.status_name}</option>)}
                </select>
              </Field>
              <Field label="Date From">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.date_from} onChange={(e) => setDraftFilters({ ...draftFilters, date_from: e.target.value })} />
              </Field>
              <Field label="Date To">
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
              <DialogTitle>{editingId ? 'Edit Breakdown Entry' : 'New Breakdown Entry'}</DialogTitle>
            </DialogHeader>

            <div className="mb-4 flex flex-wrap gap-2">
              {LIFECYCLE_STEPS.map((step) => {
                const unlocked = step.id <= maxUnlockedStep
                const complete = step.id < maxUnlockedStep
                const active = step.id === activeStep
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={!unlocked}
                    title={unlocked ? step.label : 'Complete the previous step first'}
                    onClick={() => unlocked && setActiveStep(step.id)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : unlocked
                        ? 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        : 'cursor-not-allowed border-slate-100 text-slate-300'
                    }`}
                  >
                    {complete ? (
                      <Check size={12} className="text-green-600" />
                    ) : unlocked ? (
                      <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${active ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'}`}>{step.id}</span>
                    ) : (
                      <Lock size={12} />
                    )}
                    {step.label}
                  </button>
                )
              })}
            </div>

            <div className="space-y-5">
              <div className={activeStep === 1 ? 'space-y-5' : 'hidden'}>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Identification</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.memo_date} onChange={(e) => setForm({ ...form, memo_date: e.target.value })} />
                  </Field>
                  <Field label="Equipment">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value, equipment_sub_unit_id: '' })}>
                      <option value="">Select Equipment</option>
                      {equipment.map((e) => <option key={e.id} value={e.id}>{e.equipment_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Equipment Sub-Unit">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_sub_unit_id} onChange={(e) => setForm({ ...form, equipment_sub_unit_id: e.target.value })}>
                      <option value="">Select Sub-Unit</option>
                      {scopedSubUnits.map((s) => <option key={s.id} value={s.id}>{s.sub_unit_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Fault Structure">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.fault_structure_id} onChange={(e) => setForm({ ...form, fault_structure_id: e.target.value, fault_code: '' })}>
                      <option value="">Select Fault Structure</option>
                      {failureAreas.map((a) => <option key={a.id} value={a.id}>{a.failure_area_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Fault Code (Failure Type)">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.fault_code} onChange={(e) => setForm({ ...form, fault_code: e.target.value })}>
                      <option value="">Select Failure Type</option>
                      {filteredFailureTypes.map((t) => <option key={t.id} value={t.id}>{t.failure_type_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Root Cause Category">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.root_cause_catg_id} onChange={(e) => setForm({ ...form, root_cause_catg_id: e.target.value })}>
                      <option value="">Select Root Cause</option>
                      {rootCauses.map((r) => <option key={r.id} value={r.id}>{r.root_cause_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Down Time (minutes)">
                    <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.down_time} onChange={(e) => setForm({ ...form, down_time: e.target.value })} />
                  </Field>
                  <Field label="Occurrence">
                    <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.occurrence} onChange={(e) => setForm({ ...form, occurrence: e.target.value })} />
                  </Field>
                  <label className="flex items-end gap-2 pb-2 text-sm">
                    <input type="checkbox" checked={form.breakdown_flag} onChange={(e) => setForm({ ...form, breakdown_flag: e.target.checked })} />
                    Actual Breakdown
                  </label>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <Field label="Nature of Problem">
                    <textarea required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.nature_of_problem} onChange={(e) => setForm({ ...form, nature_of_problem: e.target.value })} />
                  </Field>
                  <Field label="Remarks">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Reporting</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Reported By">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reported_by} onChange={(e) => setForm({ ...form, reported_by: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Reported Shift Supervisor">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reported_shift_supervisor} onChange={(e) => setForm({ ...form, reported_shift_supervisor: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Reported Shift">
                    <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reported_shift} onChange={(e) => setForm({ ...form, reported_shift: e.target.value })}>
                      <option value="">Select Shift</option>
                      {shifts.map((s) => <option key={s.id} value={s.id}>{s.shift_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Reported Date/Time">
                    <input type="datetime-local" required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.reported_date} onChange={(e) => setForm({ ...form, reported_date: e.target.value })} />
                  </Field>
                  <Field label="Status">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.status_id} onChange={(e) => setForm({ ...form, status_id: e.target.value })}>
                      {statuses.map((s) => <option key={s.id} value={s.id}>{s.status_name}</option>)}
                    </select>
                  </Field>
                </div>
              </div>
              </div>

              <div className={activeStep === 2 ? '' : 'hidden'}>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Step 2 — Received By</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Received By">
                    <select required={activeStep === 2} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.received_by} onChange={(e) => setForm({ ...form, received_by: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Received Shift">
                    <select required={activeStep === 2} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.received_shift} onChange={(e) => setForm({ ...form, received_shift: e.target.value })}>
                      <option value="">Select Shift</option>
                      {shifts.map((s) => <option key={s.id} value={s.id}>{s.shift_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Received Date/Time">
                    <input type="datetime-local" required={activeStep === 2} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.received_date} onChange={(e) => setForm({ ...form, received_date: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div className={activeStep === 3 ? '' : 'hidden'}>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Step 3 — Attended By</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Attended By">
                    <select required={activeStep === 3} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.attended_by} onChange={(e) => setForm({ ...form, attended_by: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Attended Shift">
                    <select required={activeStep === 3} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.attended_shift} onChange={(e) => setForm({ ...form, attended_shift: e.target.value })}>
                      <option value="">Select Shift</option>
                      {shifts.map((s) => <option key={s.id} value={s.id}>{s.shift_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Attended Date/Time">
                    <input type="datetime-local" required={activeStep === 3} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.attended_date} onChange={(e) => setForm({ ...form, attended_date: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div className={activeStep === 4 ? '' : 'hidden'}>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Step 4 — Handed Over By &amp; Handed Over To</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Handed Over By">
                    <select required={activeStep === 4} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.handed_over_by} onChange={(e) => setForm({ ...form, handed_over_by: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Handed Over Shift">
                    <select required={activeStep === 4} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.handed_over_shift} onChange={(e) => setForm({ ...form, handed_over_shift: e.target.value })}>
                      <option value="">Select Shift</option>
                      {shifts.map((s) => <option key={s.id} value={s.id}>{s.shift_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Handed Over Date/Time">
                    <input type="datetime-local" required={activeStep === 4} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.handed_over_date} onChange={(e) => setForm({ ...form, handed_over_date: e.target.value })} />
                  </Field>
                  <Field label="Handed Over To">
                    <select required={activeStep === 4} className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.handed_over_to} onChange={(e) => setForm({ ...form, handed_over_to: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Handed Over Supervisor">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.handed_over_supervisor} onChange={(e) => setForm({ ...form, handed_over_supervisor: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                </div>
              </div>

              <div className={activeStep === 5 ? '' : 'hidden'}>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Step 5 — Corrective Action</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Assigned To">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}>
                      <option value="">Select Employee</option>
                      {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Target Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} />
                  </Field>
                  <div className="flex items-end gap-4 pb-2">
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={form.ica_flag} onChange={(e) => setForm({ ...form, ica_flag: e.target.checked })} />
                      ICA
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={form.pca_flag} onChange={(e) => setForm({ ...form, pca_flag: e.target.checked })} />
                      PCA
                    </label>
                  </div>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <Field label="ICA Description">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.ica_desc} onChange={(e) => setForm({ ...form, ica_desc: e.target.value })} />
                  </Field>
                  <Field label="PCA Description">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.pca_desc} onChange={(e) => setForm({ ...form, pca_desc: e.target.value })} />
                  </Field>
                  <Field label="Root Cause Description">
                    <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.rc_desc} onChange={(e) => setForm({ ...form, rc_desc: e.target.value })} />
                  </Field>
                </div>
              </div>
            </div>

            {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={closeDialog} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">{editingId ? 'Close' : 'Cancel'}</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
                {!editingId ? 'Create Breakdown' : activeStep < 5 ? 'Save & Continue' : 'Save'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <BreakdownMonitorDialog
        open={Boolean(monitorEntity)}
        onOpenChange={(open) => { if (!open) setMonitorEntity(null) }}
        breakdownId={monitorEntity?.id ?? null}
        equipmentId={monitorEntity?.equipment_id ?? null}
        cellId={equipment.find((e) => e.id === monitorEntity?.equipment_id)?.cell_id ?? null}
        equipmentLabel={monitorEntity?.equipment_name || ''}
      />

      <SparesRequestDialog
        open={Boolean(sparesEntity)}
        onOpenChange={(open) => { if (!open) setSparesEntity(null) }}
        breakdownId={sparesEntity?.id ?? null}
        equipmentId={sparesEntity?.equipment_id ?? null}
        equipmentLabel={sparesEntity?.equipment_name || ''}
      />

      <RcaAnalysisManager
        open={Boolean(rcaEntity)}
        onOpenChange={(open) => { if (!open) setRcaEntity(null) }}
        breakdownId={rcaEntity?.id ?? null}
        breakdownLabel={rcaEntity?.equipment_name || ''}
      />
    </div>
  )
}
