import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type RootCause = { id: number; root_cause_name?: string; root_cause_code?: string; status?: string }

const emptyForm = { root_cause_name: '', root_cause_code: '', status: 'Active' }

export default function RootCausePage() {
  const [causes, setCauses] = useState<RootCause[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredCauses = causes.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.root_cause_code, item.root_cause_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredCauses, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/root-causes')
      setCauses(await res.json())
    } catch (error) {
      setCauses([])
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

    const url = editingId ? `/api/masters/root-causes/${editingId}` : '/api/masters/root-causes'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!response.ok) {
        setMessage('Unable to save root cause')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (cause: RootCause) => {
    setEditingId(cause.id)
    setForm({
      root_cause_name: cause.root_cause_name || '',
      root_cause_code: cause.root_cause_code || '',
      status: cause.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/root-causes/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete root cause')
        return
      }
      setMessage('Root cause deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Root Cause</h1>
          <p className="text-sm text-slate-500">Manage root cause categories.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Root Cause
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search root cause"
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
                {pageItems.length ? pageItems.map((cause) => (
                  <tr key={cause.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{cause.root_cause_code || '-'}</td>
                    <td className="px-3 py-2">{cause.root_cause_name || '-'}</td>
                    <td className="px-3 py-2">{cause.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(cause)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(cause.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} className="px-3 py-4 text-slate-500">No root causes found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Root Cause' : 'New Root Cause'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Root Cause Code" value={form.root_cause_code} onChange={(e) => setForm({ ...form, root_cause_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Root Cause Name" value={form.root_cause_name} onChange={(e) => setForm({ ...form, root_cause_name: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Root Cause'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
