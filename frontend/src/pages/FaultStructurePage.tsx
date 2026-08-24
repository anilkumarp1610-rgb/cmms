import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type FailureArea = { id: number; failure_area_name?: string; failure_area_code?: string; status?: string }

const emptyForm = { failure_area_name: '', failure_area_code: '', status: 'Active' }

export default function FaultStructurePage() {
  const [areas, setAreas] = useState<FailureArea[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredAreas = areas.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.failure_area_code, item.failure_area_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredAreas, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/failure-areas')
      setAreas(await res.json())
    } catch (error) {
      setAreas([])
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

    const url = editingId ? `/api/masters/failure-areas/${editingId}` : '/api/masters/failure-areas'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!response.ok) {
        setMessage('Unable to save fault structure entry')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (area: FailureArea) => {
    setEditingId(area.id)
    setForm({
      failure_area_name: area.failure_area_name || '',
      failure_area_code: area.failure_area_code || '',
      status: area.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/failure-areas/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete fault structure entry')
        return
      }
      setMessage('Entry deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Fault Structure</h1>
          <p className="text-sm text-slate-500">Manage failure areas used to classify breakdowns.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Failure Area
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search failure area"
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
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((area) => (
                  <tr key={area.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{area.failure_area_code || '-'}</td>
                    <td className="px-3 py-2">{area.failure_area_name || '-'}</td>
                    <td className="px-3 py-2">{area.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(area)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(area.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} className="px-3 py-4 text-slate-500">No failure areas found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Failure Area' : 'New Failure Area'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Failure Area Code" value={form.failure_area_code} onChange={(e) => setForm({ ...form, failure_area_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Failure Area Name" value={form.failure_area_name} onChange={(e) => setForm({ ...form, failure_area_name: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Failure Area'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
