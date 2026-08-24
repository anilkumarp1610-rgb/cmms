import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'
import { useSortableData } from '../hooks/useSortableData'
import SortableHeader from '../components/SortableHeader'

type Reason = { id: number; reason_name?: string; reason_code?: string; status?: string }

const emptyForm = { reason_code: '', reason_name: '', status: 'Active' }

export default function ReasonPage() {
  const [items, setItems] = useState<Reason[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredItems = items.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.reason_code, item.reason_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { sorted, sortKey, sortDirection, toggleSort } = useSortableData(filteredItems)
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sorted, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/reasons')
      setItems(await res.json())
    } catch (error) {
      setItems([])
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

    const url = editingId ? `/api/masters/reasons/${editingId}` : '/api/masters/reasons'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!response.ok) {
        setMessage('Unable to save reason')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (item: Reason) => {
    setEditingId(item.id)
    setForm({
      reason_code: item.reason_code || '',
      reason_name: item.reason_name || '',
      status: item.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/reasons/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete reason')
        return
      }
      setMessage('Reason deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'PR-PO Module', to: '/masters/prpo' }, { label: 'Reason Master' }]} />
          <h1 className="text-2xl font-semibold">Reason Master</h1>
          <p className="text-sm text-slate-500">Manage standard reasons for raising a PR/PO.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Reason
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search reason"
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
                  <SortableHeader label="Code" active={sortKey === 'reason_code'} direction={sortDirection} onClick={() => toggleSort('reason_code')} />
                  <SortableHeader label="Name" active={sortKey === 'reason_name'} direction={sortDirection} onClick={() => toggleSort('reason_name')} />
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.reason_code || '-'}</td>
                    <td className="px-3 py-2">{item.reason_name || '-'}</td>
                    <td className="px-3 py-2">{item.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} className="px-3 py-4 text-slate-500">No reasons found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Reason' : 'New Reason'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Reason Code" value={form.reason_code} onChange={(e) => setForm({ ...form, reason_code: e.target.value })} />
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Reason Name" value={form.reason_name} onChange={(e) => setForm({ ...form, reason_name: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Reason'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
