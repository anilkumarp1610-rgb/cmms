import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'

type SubDepartment = { id: number; sub_department_name?: string; sub_department_code?: string }
type Cell = { id: number; cell_code?: string; cell_name?: string; sub_department_id?: number; status?: string }

const emptyForm = { cell_code: '', cell_name: '', sub_department_id: '', status: 'Active' }

export default function CellPage() {
  const [cells, setCells] = useState<Cell[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredCells = cells.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.cell_code, item.cell_name, subDepartments.find((sd) => sd.id === item.sub_department_id)?.sub_department_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredCells, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [cellsRes, subDeptRes] = await Promise.all([
        apiFetch('/api/masters/cells'),
        apiFetch('/api/masters/subdepartments'),
      ])
      const [cellsData, subDeptData] = await Promise.all([cellsRes.json(), subDeptRes.json()])
      setCells(cellsData)
      setSubDepartments(subDeptData)
    } catch (error) {
      setCells([])
      setSubDepartments([])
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
      sub_department_id: form.sub_department_id ? Number(form.sub_department_id) : null,
    }

    const url = editingId ? `/api/masters/cells/${editingId}` : '/api/masters/cells'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save cell')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (cell: Cell) => {
    setEditingId(cell.id)
    setForm({
      cell_code: cell.cell_code || '',
      cell_name: cell.cell_name || '',
      sub_department_id: cell.sub_department_id ? String(cell.sub_department_id) : '',
      status: cell.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/cells/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete cell')
        return
      }
      setMessage('Cell deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Equipment', to: '/masters/equipment' }, { label: 'Setup', to: '/masters/equipment/setup' }, { label: 'Cell Master' }]} />
          <h1 className="text-2xl font-semibold">Cell Master</h1>
          <p className="text-sm text-slate-500">Manage production cells by sub-department.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Cell
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search cell"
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
                  <th className="px-3 py-2">Sub-Department</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((cell) => (
                  <tr key={cell.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{cell.cell_code || '-'}</td>
                    <td className="px-3 py-2">{cell.cell_name || '-'}</td>
                    <td className="px-3 py-2">{subDepartments.find((sd) => sd.id === cell.sub_department_id)?.sub_department_name || '-'}</td>
                    <td className="px-3 py-2">{cell.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(cell)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(cell.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No cells found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Cell' : 'New Cell'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Cell Code" value={form.cell_code} onChange={(e) => setForm({ ...form, cell_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Cell Name" value={form.cell_name} onChange={(e) => setForm({ ...form, cell_name: e.target.value })} />
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.sub_department_id} onChange={(e) => setForm({ ...form, sub_department_id: e.target.value })}>
                <option value="">Select Sub-Department</option>
                {subDepartments.map((sd) => <option key={sd.id} value={sd.id}>{sd.sub_department_name || sd.sub_department_code}</option>)}
              </select>
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Cell'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
