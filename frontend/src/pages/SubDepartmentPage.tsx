import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type Department = { id: number; department_name?: string; department_code?: string }
type SubDepartment = { id: number; sub_department_name?: string; sub_department_code?: string; department_id?: number; status?: string }

const emptyForm = { sub_department_code: '', sub_department_name: '', department_id: '', status: 'Active' }

export default function SubDepartmentPage() {
  const [searchParams] = useSearchParams()
  const scopedDepartmentId = searchParams.get('department_id')

  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const loadData = async () => {
    setLoading(true)
    try {
      const [subRes, deptRes] = await Promise.all([
        apiFetch('/api/masters/subdepartments'),
        apiFetch('/api/masters/departments'),
      ])
      const [subData, deptData] = await Promise.all([subRes.json(), deptRes.json()])
      setSubDepartments(subData)
      setDepartments(deptData)
    } catch (error) {
      setSubDepartments([])
      setDepartments([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const scopedDepartment = departments.find((department) => String(department.id) === scopedDepartmentId)
  const visibleSubDepartments = subDepartments.filter((subDepartment) => {
    if (scopedDepartmentId && String(subDepartment.department_id) !== scopedDepartmentId) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [
        subDepartment.sub_department_code,
        subDepartment.sub_department_name,
        departments.find((department) => department.id === subDepartment.department_id)?.department_name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(visibleSubDepartments, 25)

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, department_id: scopedDepartmentId || '' })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      department_id: form.department_id ? Number(form.department_id) : null,
    }

    const url = editingId ? `/api/masters/subdepartments/${editingId}` : '/api/masters/subdepartments'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save sub-department')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (subDepartment: SubDepartment) => {
    setEditingId(subDepartment.id)
    setForm({
      sub_department_code: subDepartment.sub_department_code || '',
      sub_department_name: subDepartment.sub_department_name || '',
      department_id: subDepartment.department_id ? String(subDepartment.department_id) : '',
      status: subDepartment.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/subdepartments/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete sub-department')
        return
      }
      setMessage('Sub-department deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {scopedDepartmentId ? (
            <Link to="/masters/departments" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <ArrowLeft size={14} />
              Back to Departments
            </Link>
          ) : null}
          <h1 className="text-2xl font-semibold">
            {scopedDepartment ? `Sub-Departments — ${scopedDepartment.department_name}` : 'Sub-Department Master'}
          </h1>
          <p className="text-sm text-slate-500">Manage sub-departments under each department.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Sub-Department
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search sub-department"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        {loading ? <p className="text-sm text-slate-500">Loading...</p> : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Department</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((subDepartment) => (
                  <tr key={subDepartment.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{subDepartment.sub_department_code || '-'}</td>
                    <td className="px-3 py-2">{subDepartment.sub_department_name || '-'}</td>
                    <td className="px-3 py-2">{departments.find((department) => department.id === subDepartment.department_id)?.department_name || '-'}</td>
                    <td className="px-3 py-2">{subDepartment.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(subDepartment)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(subDepartment.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : <tr><td colSpan={5} className="px-3 py-4 text-slate-500">{scopedDepartment ? 'No sub-departments found for this department.' : 'No sub-departments found.'}</td></tr>}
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
              <DialogTitle>{editingId ? 'Edit Sub-Department' : 'New Sub-Department'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Sub-Department Code" value={form.sub_department_code} onChange={(e) => setForm({ ...form, sub_department_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Sub-Department Name" value={form.sub_department_name} onChange={(e) => setForm({ ...form, sub_department_name: e.target.value })} />
              <select
                className="w-full rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-100 disabled:text-slate-500"
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                disabled={Boolean(scopedDepartmentId)}
              >
                <option value="">Select Department</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.department_name || department.department_code}</option>)}
              </select>
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Sub-Department'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
