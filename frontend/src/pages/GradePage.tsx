import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'

type Plant = { id: number; plant_name?: string; plant_code?: string }
type Grade = { id: number; grade_code?: string; grade_name?: string; plant_id?: number; ot_type?: number; status?: string }

const emptyForm = { grade_code: '', grade_name: '', plant_id: '', ot_type: '0', status: 'Active' }

export default function GradePage() {
  const [grades, setGrades] = useState<Grade[]>([])
  const [plants, setPlants] = useState<Plant[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredGrades = grades.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.grade_code, item.grade_name, plants.find((plant) => plant.id === item.plant_id)?.plant_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredGrades, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [gradesRes, plantsRes] = await Promise.all([
        apiFetch('/api/masters/grades'),
        apiFetch('/api/masters/plants'),
      ])
      const [gradesData, plantsData] = await Promise.all([gradesRes.json(), plantsRes.json()])
      setGrades(gradesData)
      setPlants(plantsData)
    } catch (error) {
      setGrades([])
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
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      plant_id: form.plant_id ? Number(form.plant_id) : null,
      ot_type: form.ot_type ? Number(form.ot_type) : 0,
    }

    const url = editingId ? `/api/masters/grades/${editingId}` : '/api/masters/grades'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save grade')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (grade: Grade) => {
    setEditingId(grade.id)
    setForm({
      grade_code: grade.grade_code || '',
      grade_name: grade.grade_name || '',
      plant_id: grade.plant_id ? String(grade.plant_id) : '',
      ot_type: grade.ot_type !== undefined ? String(grade.ot_type) : '0',
      status: grade.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/grades/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete grade')
        return
      }
      setMessage('Grade deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Employees', to: '/masters/employees' }, { label: 'Setup', to: '/masters/employees/setup' }, { label: 'Grade Master' }]} />
          <h1 className="text-2xl font-semibold">Grade Master</h1>
          <p className="text-sm text-slate-500">Manage employee grades by plant.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Grade
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search grade"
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
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((grade) => (
                  <tr key={grade.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{grade.grade_code || '-'}</td>
                    <td className="px-3 py-2">{grade.grade_name || '-'}</td>
                    <td className="px-3 py-2">{plants.find((plant) => plant.id === grade.plant_id)?.plant_name || '-'}</td>
                    <td className="px-3 py-2">{grade.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(grade)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(grade.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No grades found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Grade' : 'New Grade'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Grade Code" value={form.grade_code} onChange={(e) => setForm({ ...form, grade_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Grade Name" value={form.grade_name} onChange={(e) => setForm({ ...form, grade_name: e.target.value })} />
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.plant_id} onChange={(e) => setForm({ ...form, plant_id: e.target.value })}>
                <option value="">Select Plant</option>
                {plants.map((plant) => <option key={plant.id} value={plant.id}>{plant.plant_name || plant.plant_code}</option>)}
              </select>
              <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="OT Type" value={form.ot_type} onChange={(e) => setForm({ ...form, ot_type: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Grade'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
