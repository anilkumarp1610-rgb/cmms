import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Search, Settings, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type Plant = { id: number; plant_name?: string; plant_code?: string }
type Department = { id: number; department_name?: string; department_code?: string; plant_id?: number; status?: string; sub_department_count?: number }

const emptyForm = { department_code: '', department_name: '', plant_id: '', status: 'Active' }

export default function DepartmentPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const scopedPlantId = searchParams.get('plant_id')

  const [departments, setDepartments] = useState<Department[]>([])
  const [plants, setPlants] = useState<Plant[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const scopedPlant = plants.find((plant) => String(plant.id) === scopedPlantId)
  const visibleDepartments = departments.filter((d) => {
    if (scopedPlantId && String(d.plant_id) !== scopedPlantId) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [d.department_code, d.department_name, plants.find((plant) => plant.id === d.plant_id)?.plant_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(visibleDepartments, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [departmentsRes, plantsRes] = await Promise.all([
        apiFetch('/api/masters/departments'),
        apiFetch('/api/masters/plants'),
      ])
      const [departmentsData, plantsData] = await Promise.all([departmentsRes.json(), plantsRes.json()])
      setDepartments(departmentsData)
      setPlants(plantsData)
    } catch (error) {
      setDepartments([])
      setPlants([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, plant_id: scopedPlantId || '' })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      plant_id: form.plant_id ? Number(form.plant_id) : null,
    }

    const url = editingId ? `/api/masters/departments/${editingId}` : '/api/masters/departments'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save department')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (department: Department) => {
    setEditingId(department.id)
    setForm({
      department_code: department.department_code || '',
      department_name: department.department_name || '',
      plant_id: department.plant_id ? String(department.plant_id) : '',
      status: department.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/departments/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete department')
        return
      }
      setMessage('Department deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {scopedPlantId ? (
            <Link to="/masters/plants" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <ArrowLeft size={14} />
              Back to Plants
            </Link>
          ) : null}
          <h1 className="text-2xl font-semibold">
            {scopedPlant ? `Departments — ${scopedPlant.plant_name}` : 'Department Master'}
          </h1>
          <p className="text-sm text-slate-500">Create and maintain departments by plant.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Department
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search department"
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
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Plant</th>
                  <th className="px-3 py-2">Sub-Departments</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((department) => (
                  <tr key={department.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{department.department_code || '-'}</td>
                    <td className="px-3 py-2">{department.department_name || '-'}</td>
                    <td className="px-3 py-2">{plants.find((plant) => plant.id === department.plant_id)?.plant_name || '-'}</td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => navigate(`/masters/subdepartments?department_id=${department.id}`)}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                      >
                        {department.sub_department_count ?? 0}
                      </button>
                    </td>
                    <td className="px-3 py-2">{department.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(department)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(department.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                        <button
                          onClick={() => navigate(`/masters/subdepartments?department_id=${department.id}`)}
                          className="rounded bg-slate-100 p-2"
                          title="Configure sub-departments"
                        >
                          <Settings size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">{scopedPlant ? 'No departments found for this plant.' : 'No departments found.'}</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Department' : 'New Department'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Department Code" value={form.department_code} onChange={(e) => setForm({ ...form, department_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Department Name" value={form.department_name} onChange={(e) => setForm({ ...form, department_name: e.target.value })} />
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.plant_id} onChange={(e) => setForm({ ...form, plant_id: e.target.value })}>
                <option value="">Select Plant</option>
                {plants.map((plant) => <option key={plant.id} value={plant.id}>{plant.plant_name || plant.plant_code}</option>)}
              </select>
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Department'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
