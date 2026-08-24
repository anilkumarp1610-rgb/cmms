import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type DocumentFunction = { id: number; name?: string }
type DocumentCategory = { id: number; category_name?: string; function_id?: number; function_name?: string; folder_path?: string; status?: string }

const emptyForm = { category_name: '', function_id: '', folder_path: '', status: 'Active' }

export default function DocumentCategoryPage() {
  const [categories, setCategories] = useState<DocumentCategory[]>([])
  const [functions, setFunctions] = useState<DocumentFunction[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredCategories = categories.filter((category) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [category.category_name, category.function_name, category.folder_path].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredCategories, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [categoriesRes, functionsRes] = await Promise.all([
        apiFetch('/api/masters/document-categories'),
        apiFetch('/api/masters/document-categories/functions'),
      ])
      const [categoriesData, functionsData] = await Promise.all([categoriesRes.json(), functionsRes.json()])
      setCategories(categoriesData)
      setFunctions(functionsData)
    } catch (error) {
      setCategories([])
      setFunctions([])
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
      function_id: form.function_id ? Number(form.function_id) : null,
    }

    const url = editingId ? `/api/masters/document-categories/${editingId}` : '/api/masters/document-categories'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save DMS config')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (category: DocumentCategory) => {
    setEditingId(category.id)
    setForm({
      category_name: category.category_name || '',
      function_id: category.function_id ? String(category.function_id) : '',
      folder_path: category.folder_path || '',
      status: category.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/document-categories/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete DMS config')
        return
      }
      setMessage('DMS config deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">DMS Config</h1>
          <p className="text-sm text-slate-500">Manage document categories used across Equipment, Employee, and Item document uploads.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New DMS Config
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search DMS config"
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
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Module</th>
                  <th className="px-3 py-2">Folder Path</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((category) => (
                  <tr key={category.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{category.category_name || '-'}</td>
                    <td className="px-3 py-2">{category.function_name || '-'}</td>
                    <td className="px-3 py-2">{category.folder_path || '-'}</td>
                    <td className="px-3 py-2">{category.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(category)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(category.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No DMS config entries found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit DMS Config' : 'New DMS Config'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.function_id} onChange={(e) => setForm({ ...form, function_id: e.target.value })}>
                <option value="">Select Module</option>
                {functions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Name" value={form.category_name} onChange={(e) => setForm({ ...form, category_name: e.target.value })} />
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Folder Path" value={form.folder_path} onChange={(e) => setForm({ ...form, folder_path: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create DMS Config'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
