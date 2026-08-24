import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useNavigate } from 'react-router-dom'
import { FileText, Filter, LayoutDashboard, ListChecks, Pencil, Plus, Search, Settings, Table2, UploadCloud, Wrench } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import DocumentManager, { isAcceptedDocumentFile } from '../components/DocumentManager'
import SparesConfigManager from '../components/SparesConfigManager'
import StatusSwitch from '../components/StatusSwitch'
import EquipmentDashboard from '../components/EquipmentDashboard'
import { useDocumentCounts } from '../hooks/useDocumentCounts'
import { useCounts } from '../hooks/useCounts'
import { useSortableData } from '../hooks/useSortableData'
import SortableHeader from '../components/SortableHeader'

type Cell = { id: number; cell_name?: string }
type EquipmentType = { id: number; equipment_type_name?: string }
type EquipmentGroup = { id: number; equipment_group_name?: string }
type Location = { id: number; location_name?: string }
type Criticality = { id: number; criticality_name?: string }
type SubUnit = { id: number; sub_unit_name?: string; equipment_type_id?: number }
type DocumentCategory = { id: number; category_name?: string }

type Equipment = {
  id: number
  equipment_code?: string
  equipment_name?: string
  cell_id?: number
  cell_name?: string
  equipment_type_id?: number
  equipment_type_name?: string
  equipment_group_id?: number
  equipment_group_name?: string
  location_id?: number
  location_name?: string
  status?: string
  equipment_serial_number?: number
  equipment_serial_no?: string
  equipment_make?: string
  equipment_model?: string
  equipment_asset_code?: string
  is_oee?: boolean
  is_cp?: boolean
  manual_available?: boolean
  purchase_date?: string
  mfg_date?: string
  commissioning_date?: string
  warranty_exp_date?: string
  rate_per_hour?: number
  specifications?: string
  equipment_type_desc?: string
  length?: number
  width?: number
  height?: number
  area?: number
  weight?: string
  criticality_matrix_desc?: string
  sub_unit_ids?: number[]
  criticality_ids?: number[]
}

const emptyForm = {
  equipment_code: '', equipment_name: '', cell_id: '', equipment_type_id: '', equipment_group_id: '', location_id: '',
  equipment_serial_number: '', equipment_serial_no: '', equipment_make: '', equipment_model: '', equipment_asset_code: '',
  is_oee: false, is_cp: false, manual_available: false,
  purchase_date: '', mfg_date: '', commissioning_date: '', warranty_exp_date: '',
  rate_per_hour: '', specifications: '', equipment_type_desc: '',
  length: '', width: '', height: '', area: '', weight: '',
  criticality_matrix_desc: '', sub_unit_ids: [] as number[], criticality_ids: [] as number[],
  status: 'Active',
}

const emptyFilters = { cell_id: '', equipment_type_id: '', equipment_group_id: '', location_id: '', status: '' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function EquipmentPage() {
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<'dashboard' | 'grid'>('grid')
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [cells, setCells] = useState<Cell[]>([])
  const [types, setTypes] = useState<EquipmentType[]>([])
  const [groups, setGroups] = useState<EquipmentGroup[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [criticalities, setCriticalities] = useState<Criticality[]>([])
  const [subUnits, setSubUnits] = useState<SubUnit[]>([])
  const [documentCategories, setDocumentCategories] = useState<DocumentCategory[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)

  const [filterDialogOpen, setFilterDialogOpen] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [draftFilters, setDraftFilters] = useState(emptyFilters)
  const [searchTerm, setSearchTerm] = useState('')

  const [manualFile, setManualFile] = useState<File | null>(null)
  const [manualCategoryId, setManualCategoryId] = useState('')
  const [manualDragActive, setManualDragActive] = useState(false)
  const manualFileInputRef = useRef<HTMLInputElement>(null)

  const [docManagerEntity, setDocManagerEntity] = useState<Equipment | null>(null)
  const [sparesConfigEntity, setSparesConfigEntity] = useState<Equipment | null>(null)
  const docCounts = useDocumentCounts('equipment')
  const sparesCounts = useCounts('/api/masters/spares-config/counts')
  const checklistCounts = useCounts('/api/masters/checklist-headers/counts')

  const loadData = async () => {
    setLoading(true)
    try {
      const [equipRes, cellsRes, typesRes, groupsRes, locationsRes, criticalityRes, subUnitsRes, docCategoriesRes] = await Promise.all([
        apiFetch('/api/masters/equipment'),
        apiFetch('/api/masters/cells'),
        apiFetch('/api/masters/equipment-types'),
        apiFetch('/api/masters/equipment-groups'),
        apiFetch('/api/masters/locations'),
        apiFetch('/api/masters/criticality'),
        apiFetch('/api/masters/equipment-subunits'),
        apiFetch('/api/masters/document-categories?function_id=2&active_only=1'),
      ])
      setEquipment(await equipRes.json())
      setCells(await cellsRes.json())
      setTypes(await typesRes.json())
      setGroups(await groupsRes.json())
      setLocations(await locationsRes.json())
      setCriticalities(await criticalityRes.json())
      setSubUnits(await subUnitsRes.json())
      setDocumentCategories(await docCategoriesRes.json())
    } catch (error) {
      setEquipment([])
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
    setManualFile(null)
    setManualCategoryId('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    if (form.manual_available && manualFile && !manualCategoryId) {
      setMessage('Select a document category for the equipment manual')
      return
    }

    const payload = {
      ...form,
      cell_id: form.cell_id ? Number(form.cell_id) : null,
      equipment_type_id: form.equipment_type_id ? Number(form.equipment_type_id) : null,
      equipment_group_id: form.equipment_group_id ? Number(form.equipment_group_id) : null,
      location_id: form.location_id ? Number(form.location_id) : null,
      equipment_serial_number: form.equipment_serial_number ? Number(form.equipment_serial_number) : null,
      rate_per_hour: form.rate_per_hour ? Number(form.rate_per_hour) : 0,
      length: form.length ? Number(form.length) : 0,
      width: form.width ? Number(form.width) : 0,
      height: form.height ? Number(form.height) : 0,
      area: form.area ? Number(form.area) : 0,
    }

    const url = editingId ? `/api/masters/equipment/${editingId}` : '/api/masters/equipment'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save equipment')
        return
      }

      const saved = await response.json()

      if (form.manual_available && manualFile) {
        const manualForm = new FormData()
        manualForm.append('file', manualFile)
        manualForm.append('document_name', 'Equipment Manual')
        manualForm.append('category_id', manualCategoryId)
        manualForm.append('description', 'Uploaded via Equipment Master')
        const manualRes = await apiFetch(`/api/masters/documents/equipment/${saved.id}`, {
          method: 'POST',
          body: manualForm,
        })
        if (!manualRes.ok) {
          const data = await manualRes.json().catch(() => ({}))
          setMessage(`Equipment saved, but the manual upload failed: ${data.message || 'unknown error'}`)
          loadData()
          return
        }
      }

      setDialogOpen(false)
      setManualFile(null)
      setManualCategoryId('')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = async (item: Equipment) => {
    try {
      const res = await apiFetch(`/api/masters/equipment/${item.id}`)
      const full: Equipment = await res.json()
      setEditingId(full.id)
      setForm({
        equipment_code: full.equipment_code || '',
        equipment_name: full.equipment_name || '',
        cell_id: full.cell_id ? String(full.cell_id) : '',
        equipment_type_id: full.equipment_type_id ? String(full.equipment_type_id) : '',
        equipment_group_id: full.equipment_group_id ? String(full.equipment_group_id) : '',
        location_id: full.location_id ? String(full.location_id) : '',
        equipment_serial_number: full.equipment_serial_number !== undefined && full.equipment_serial_number !== null ? String(full.equipment_serial_number) : '',
        equipment_serial_no: full.equipment_serial_no || '',
        equipment_make: full.equipment_make || '',
        equipment_model: full.equipment_model || '',
        equipment_asset_code: full.equipment_asset_code || '',
        is_oee: Boolean(full.is_oee),
        is_cp: Boolean(full.is_cp),
        manual_available: Boolean(full.manual_available),
        purchase_date: full.purchase_date ? full.purchase_date.slice(0, 10) : '',
        mfg_date: full.mfg_date ? full.mfg_date.slice(0, 10) : '',
        commissioning_date: full.commissioning_date ? full.commissioning_date.slice(0, 10) : '',
        warranty_exp_date: full.warranty_exp_date ? full.warranty_exp_date.slice(0, 10) : '',
        rate_per_hour: full.rate_per_hour !== undefined ? String(full.rate_per_hour) : '',
        specifications: full.specifications || '',
        equipment_type_desc: full.equipment_type_desc || '',
        length: full.length !== undefined ? String(full.length) : '',
        width: full.width !== undefined ? String(full.width) : '',
        height: full.height !== undefined ? String(full.height) : '',
        area: full.area !== undefined ? String(full.area) : '',
        weight: full.weight || '',
        criticality_matrix_desc: full.criticality_matrix_desc || '',
        sub_unit_ids: full.sub_unit_ids || [],
        criticality_ids: full.criticality_ids || [],
        status: full.status || 'Active',
      })
      setMessage('')
      setManualFile(null)
      setManualCategoryId('')
      setDialogOpen(true)
    } catch (error) {
      setMessage('Unable to load equipment details')
    }
  }

  const toggleSubUnit = (id: number) => {
    setForm((prev) => ({
      ...prev,
      sub_unit_ids: prev.sub_unit_ids.includes(id) ? prev.sub_unit_ids.filter((x) => x !== id) : [...prev.sub_unit_ids, id],
    }))
  }

  const toggleCriticality = (id: number) => {
    setForm((prev) => ({
      ...prev,
      criticality_ids: prev.criticality_ids.includes(id) ? prev.criticality_ids.filter((x) => x !== id) : [...prev.criticality_ids, id],
    }))
  }

  const selectManualFile = (file: File | undefined | null) => {
    if (!file) return
    if (!isAcceptedDocumentFile(file)) {
      setMessage('Only PDF and Word (.doc/.docx) files are allowed for the manual')
      return
    }
    setMessage('')
    setManualFile(file)
  }

  const handleManualDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setManualDragActive(false)
    selectManualFile(e.dataTransfer.files?.[0])
  }

  const filteredSubUnits = form.equipment_type_id
    ? subUnits.filter((s) => String(s.equipment_type_id) === form.equipment_type_id)
    : subUnits

  const filteredEquipment = equipment.filter((item) => {
    if (filters.cell_id && String(item.cell_id) !== filters.cell_id) return false
    if (filters.equipment_type_id && String(item.equipment_type_id) !== filters.equipment_type_id) return false
    if (filters.equipment_group_id && String(item.equipment_group_id) !== filters.equipment_group_id) return false
    if (filters.location_id && String(item.location_id) !== filters.location_id) return false
    if (filters.status && (item.status || 'Active') !== filters.status) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.equipment_code, item.equipment_name, item.equipment_asset_code, item.cell_name, item.equipment_type_name, item.location_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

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

  const { sorted: sortedEquipment, sortKey, sortDirection, toggleSort } = useSortableData(filteredEquipment)
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sortedEquipment, 25)

  const handleToggleStatus = async (id: number, nextStatus: string) => {
    const prevStatus = equipment.find((e) => e.id === id)?.status || 'Active'
    setEquipment((prev) => prev.map((e) => (e.id === id ? { ...e, status: nextStatus } : e)))
    try {
      const response = await apiFetch(`/api/masters/equipment/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (!response.ok) {
        setEquipment((prev) => prev.map((e) => (e.id === id ? { ...e, status: prevStatus } : e)))
        setMessage('Unable to update status')
      }
    } catch (error) {
      setEquipment((prev) => prev.map((e) => (e.id === id ? { ...e, status: prevStatus } : e)))
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Equipment Master</h1>
          <p className="text-sm text-slate-500">Manage the main equipment register.</p>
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
            <Link to="/masters/equipment/setup" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
              <Settings size={16} />
              Setup
            </Link>
            <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
              <Plus size={16} />
              New Equipment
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
        <EquipmentDashboard />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
            <Search size={16} className="text-slate-400" />
            <input
              className="w-full outline-none"
              placeholder="Search equipment"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          {loading ? <p className="text-sm text-slate-500">Loading...</p> : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <SortableHeader label="Code" active={sortKey === 'equipment_code'} direction={sortDirection} onClick={() => toggleSort('equipment_code')} />
                    <SortableHeader label="Name" active={sortKey === 'equipment_name'} direction={sortDirection} onClick={() => toggleSort('equipment_name')} />
                    <SortableHeader label="Cell" active={sortKey === 'cell_name'} direction={sortDirection} onClick={() => toggleSort('cell_name')} />
                    <SortableHeader label="Type" active={sortKey === 'equipment_type_name'} direction={sortDirection} onClick={() => toggleSort('equipment_type_name')} />
                    <SortableHeader label="Location" active={sortKey === 'location_name'} direction={sortDirection} onClick={() => toggleSort('location_name')} />
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.length ? pageItems.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100">
                      <td className="px-3 py-2">{item.equipment_code || '-'}</td>
                      <td className="px-3 py-2">{item.equipment_name || '-'}</td>
                      <td className="px-3 py-2">{item.cell_name || '-'}</td>
                      <td className="px-3 py-2">{item.equipment_type_name || '-'}</td>
                      <td className="px-3 py-2">{item.location_name || '-'}</td>
                      <td className="px-3 py-2">
                        <StatusSwitch value={item.status || 'Active'} onChange={(value) => handleToggleStatus(item.id, value)} />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                          <button onClick={() => setDocManagerEntity(item)} className="relative rounded bg-slate-100 p-2" title="Configure documents">
                            <FileText size={14} />
                            {docCounts[item.id] ? (
                              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-medium text-white">
                                {docCounts[item.id]}
                              </span>
                            ) : null}
                          </button>
                          <button onClick={() => setSparesConfigEntity(item)} className="relative rounded bg-slate-100 p-2" title="Configure spares">
                            <Wrench size={14} />
                            {sparesCounts[item.id] ? (
                              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-medium text-white">
                                {sparesCounts[item.id]}
                              </span>
                            ) : null}
                          </button>
                          <button onClick={() => navigate(`/masters/checklists?equipment_id=${item.id}`)} className="relative rounded bg-slate-100 p-2" title="Checklists">
                            <ListChecks size={14} />
                            {checklistCounts[item.id] ? (
                              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-medium text-white">
                                {checklistCounts[item.id]}
                              </span>
                            ) : null}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )) : <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No equipment found.</td></tr>}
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
              <DialogTitle>Filter Equipment</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Field label="Cell">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.cell_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, cell_id: e.target.value })}
                >
                  <option value="">All Cells</option>
                  {cells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                </select>
              </Field>
              <Field label="Equipment Type">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.equipment_type_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, equipment_type_id: e.target.value })}
                >
                  <option value="">All Types</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.equipment_type_name}</option>)}
                </select>
              </Field>
              <Field label="Equipment Group">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.equipment_group_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, equipment_group_id: e.target.value })}
                >
                  <option value="">All Groups</option>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.equipment_group_name}</option>)}
                </select>
              </Field>
              <Field label="Location">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.location_id}
                  onChange={(e) => setDraftFilters({ ...draftFilters, location_id: e.target.value })}
                >
                  <option value="">All Locations</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.location_name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={draftFilters.status}
                  onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })}
                >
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
        <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Equipment' : 'New Equipment'}</DialogTitle>
            </DialogHeader>

            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Identification</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Equipment Code">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_code} onChange={(e) => setForm({ ...form, equipment_code: e.target.value })} />
                  </Field>
                  <Field label="Equipment Name">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_name} onChange={(e) => setForm({ ...form, equipment_name: e.target.value })} />
                  </Field>
                  <Field label="Asset Code">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_asset_code} onChange={(e) => setForm({ ...form, equipment_asset_code: e.target.value })} />
                  </Field>
                  <Field label="Serial Number">
                    <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_serial_number} onChange={(e) => setForm({ ...form, equipment_serial_number: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Classification</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Equipment Type">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_type_id} onChange={(e) => setForm({ ...form, equipment_type_id: e.target.value, sub_unit_ids: [] })}>
                      <option value="">Select Type</option>
                      {types.map((t) => <option key={t.id} value={t.id}>{t.equipment_type_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Equipment Group">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_group_id} onChange={(e) => setForm({ ...form, equipment_group_id: e.target.value })}>
                      <option value="">Select Group</option>
                      {groups.map((g) => <option key={g.id} value={g.id}>{g.equipment_group_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Cell">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.cell_id} onChange={(e) => setForm({ ...form, cell_id: e.target.value })}>
                      <option value="">Select Cell</option>
                      {cells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                    </select>
                  </Field>
                  <Field label="Location">
                    <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                      <option value="">Select Location</option>
                      {locations.map((l) => <option key={l.id} value={l.id}>{l.location_name}</option>)}
                    </select>
                  </Field>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <Field label="Type Description">
                      <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_type_desc} onChange={(e) => setForm({ ...form, equipment_type_desc: e.target.value })} />
                    </Field>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Dates</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Purchase Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} />
                  </Field>
                  <Field label="Mfg Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.mfg_date} onChange={(e) => setForm({ ...form, mfg_date: e.target.value })} />
                  </Field>
                  <Field label="Commissioning Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.commissioning_date} onChange={(e) => setForm({ ...form, commissioning_date: e.target.value })} />
                  </Field>
                  <Field label="Warranty Exp Date">
                    <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.warranty_exp_date} onChange={(e) => setForm({ ...form, warranty_exp_date: e.target.value })} />
                  </Field>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">Specifications</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Make">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_make} onChange={(e) => setForm({ ...form, equipment_make: e.target.value })} />
                  </Field>
                  <Field label="Model">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_model} onChange={(e) => setForm({ ...form, equipment_model: e.target.value })} />
                  </Field>
                  <Field label="Rate / Hour">
                    <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.rate_per_hour} onChange={(e) => setForm({ ...form, rate_per_hour: e.target.value })} />
                  </Field>
                  <Field label="Length">
                    <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.length} onChange={(e) => setForm({ ...form, length: e.target.value })} />
                  </Field>
                  <Field label="Width">
                    <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.width} onChange={(e) => setForm({ ...form, width: e.target.value })} />
                  </Field>
                  <Field label="Height">
                    <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.height} onChange={(e) => setForm({ ...form, height: e.target.value })} />
                  </Field>
                  <Field label="Area">
                    <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
                  </Field>
                  <Field label="Weight">
                    <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} />
                  </Field>
                  <Field label="Status">
                    <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
                  </Field>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <Field label="Specifications">
                      <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.specifications} onChange={(e) => setForm({ ...form, specifications: e.target.value })} />
                    </Field>
                  </div>
                </div>
                <div className="mt-3 flex gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.is_oee} onChange={(e) => setForm({ ...form, is_oee: e.target.checked })} />
                    Is OEE
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.is_cp} onChange={(e) => setForm({ ...form, is_cp: e.target.checked })} />
                    Include for Capacity Planning
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.manual_available} onChange={(e) => setForm({ ...form, manual_available: e.target.checked })} />
                    Manual Available
                  </label>
                </div>

                {form.manual_available ? (
                  <div className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3">
                    <div
                      onDragOver={(e) => { e.preventDefault(); setManualDragActive(true) }}
                      onDragLeave={() => setManualDragActive(false)}
                      onDrop={handleManualDrop}
                      onClick={() => manualFileInputRef.current?.click()}
                      className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-4 text-center ${
                        manualDragActive ? 'border-blue-400 bg-blue-50' : 'border-slate-200'
                      }`}
                    >
                      <UploadCloud size={20} className="text-slate-400" />
                      <p className="text-sm text-slate-600">
                        {manualFile ? manualFile.name : 'Drag & drop the equipment manual here, or click to browse'}
                      </p>
                      <p className="text-xs text-slate-400">PDF, DOC, DOCX only</p>
                      <input
                        ref={manualFileInputRef}
                        type="file"
                        accept=".pdf,.doc,.docx"
                        className="hidden"
                        onChange={(e) => selectManualFile(e.target.files?.[0])}
                      />
                    </div>
                    {manualFile ? (
                      <select
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                        value={manualCategoryId}
                        onChange={(e) => setManualCategoryId(e.target.value)}
                      >
                        <option value="">Select Document Category</option>
                        {documentCategories.map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}
                      </select>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">Sub-Units {form.equipment_type_id ? '' : '(select Equipment Type first)'}</h3>
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-3">
                    {filteredSubUnits.length ? filteredSubUnits.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={form.sub_unit_ids.includes(s.id)} onChange={() => toggleSubUnit(s.id)} />
                        {s.sub_unit_name}
                      </label>
                    )) : <p className="text-sm text-slate-400">No sub-units available.</p>}
                  </div>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">Criticality Matrix</h3>
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-3">
                    {criticalities.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={form.criticality_ids.includes(c.id)} onChange={() => toggleCriticality(c.id)} />
                        {c.criticality_name}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <Field label="Criticality Matrix Description">
                <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.criticality_matrix_desc} onChange={(e) => setForm({ ...form, criticality_matrix_desc: e.target.value })} />
              </Field>
            </div>

            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Equipment'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DocumentManager
        open={Boolean(docManagerEntity)}
        onOpenChange={(open) => { if (!open) setDocManagerEntity(null) }}
        functionKey="equipment"
        entityId={docManagerEntity?.id ?? null}
        entityLabel={docManagerEntity?.equipment_name || ''}
      />

      <SparesConfigManager
        open={Boolean(sparesConfigEntity)}
        onOpenChange={(open) => { if (!open) setSparesConfigEntity(null) }}
        equipmentId={sparesConfigEntity?.id ?? null}
        equipmentLabel={sparesConfigEntity?.equipment_name || ''}
      />
    </div>
  )
}
