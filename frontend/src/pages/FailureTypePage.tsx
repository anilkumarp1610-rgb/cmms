import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type FailureArea = { id: number; failure_area_name?: string }
type FailureType = { id: number; failure_type_name?: string; failure_type_code?: string; failure_area_id?: number; failure_area_name?: string; status?: string }

const emptyForm = { failure_type_name: '', failure_type_code: '', failure_area_id: '', status: 'Active' }

export default function FailureTypePage() {
  const [types, setTypes] = useState<FailureType[]>([])
  const [areas, setAreas] = useState<FailureArea[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredTypes = types.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.failure_type_code, item.failure_type_name, item.failure_area_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredTypes, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [typesRes, areasRes] = await Promise.all([
        apiFetch('/api/masters/failure-types'),
        apiFetch('/api/masters/failure-areas'),
      ])
      setTypes(await typesRes.json())
      setAreas(await areasRes.json())
    } catch (error) {
      setTypes([])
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

    const payload = { ...form, failure_area_id: form.failure_area_id ? Number(form.failure_area_id) : null }
    const url = editingId ? `/api/masters/failure-types/${editingId}` : '/api/masters/failure-types'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save failure type')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (type: FailureType) => {
    setEditingId(type.id)
    setForm({
      failure_type_name: type.failure_type_name || '',
      failure_type_code: type.failure_type_code || '',
      failure_area_id: type.failure_area_id ? String(type.failure_area_id) : '',
      status: type.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/failure-types/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete failure type')
        return
      }
      setMessage('Failure type deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Failure Type</h1>
          <p className="text-sm text-slate-500">Manage failure types by failure area.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Failure Type
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search failure type"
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
                  <th className="px-3 py-2">Failure Area</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((type) => (
                  <tr key={type.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{type.failure_type_code || '-'}</td>
                    <td className="px-3 py-2">{type.failure_type_name || '-'}</td>
                    <td className="px-3 py-2">{type.failure_area_name || '-'}</td>
                    <td className="px-3 py-2">{type.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(type)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(type.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No failure types found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Failure Type' : 'New Failure Type'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.failure_area_id} onChange={(e) => setForm({ ...form, failure_area_id: e.target.value })}>
                <option value="">Select Failure Area</option>
                {areas.map((a) => <option key={a.id} value={a.id}>{a.failure_area_name}</option>)}
              </select>
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Failure Type Code" value={form.failure_type_code} onChange={(e) => setForm({ ...form, failure_type_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Failure Type Name" value={form.failure_type_name} onChange={(e) => setForm({ ...form, failure_type_name: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Failure Type'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
