import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { useNavigate } from 'react-router-dom'
import { Pencil, Plus, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'
import { useSortableData } from '../hooks/useSortableData'
import SortableHeader from '../components/SortableHeader'

type Customer = { id: number; name?: string; code?: string; status?: string; program_count?: number }

const emptyForm = { name: '', code: '', status: 'Active' }

export default function CustomerPage() {
  const navigate = useNavigate()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredCustomers = customers.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.code, item.name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { sorted: sortedCustomers, sortKey, sortDirection, toggleSort } = useSortableData(filteredCustomers)
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sortedCustomers, 25)

  const handleToggleStatus = async (id: number, nextStatus: string) => {
    const prevStatus = customers.find((c) => c.id === id)?.status || 'Active'
    setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, status: nextStatus } : c)))
    try {
      const response = await apiFetch(`/api/masters/customers/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (!response.ok) {
        setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, status: prevStatus } : c)))
        setMessage('Unable to update status')
      }
    } catch (error) {
      setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, status: prevStatus } : c)))
      setMessage('Unable to reach backend')
    }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/customers')
      setCustomers(await res.json())
    } catch (error) {
      setCustomers([])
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

    const url = editingId ? `/api/masters/customers/${editingId}` : '/api/masters/customers'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!response.ok) {
        setMessage('Unable to save customer')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (item: Customer) => {
    setEditingId(item.id)
    setForm({ name: item.name || '', code: item.code || '', status: item.status || 'Active' })
    setMessage('')
    setDialogOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Customers</h1>
          <p className="text-sm text-slate-500">Manage customers and drill into their programs, products, and moulds.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Customer
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search customer"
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
                  <SortableHeader label="Code" active={sortKey === 'code'} direction={sortDirection} onClick={() => toggleSort('code')} />
                  <SortableHeader label="Name" active={sortKey === 'name'} direction={sortDirection} onClick={() => toggleSort('name')} />
                  <th className="px-3 py-2">Programs</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.code || '-'}</td>
                    <td className="px-3 py-2">{item.name || '-'}</td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => navigate(`/masters/programs?customer_id=${item.id}`)}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                      >
                        {item.program_count ?? 0}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <StatusSwitch value={item.status || 'Active'} onChange={(value) => handleToggleStatus(item.id, value)} />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No customers found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Customer' : 'New Customer'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Customer Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Customer Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Customer'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
