import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type Product = { id: number; name?: string }
type Mould = { id: number; name?: string; code?: string; products_id?: number; products_name?: string; status?: string }

const emptyForm = { name: '', code: '', products_id: '', status: 'Active' }

export default function MouldPage() {
  const [searchParams] = useSearchParams()
  const scopedProductsId = searchParams.get('products_id') || ''

  const [moulds, setMoulds] = useState<Mould[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredMoulds = moulds.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.code, item.name, item.products_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredMoulds, 25)

  const scopedProduct = products.find((p) => String(p.id) === scopedProductsId)

  const loadData = async () => {
    setLoading(true)
    try {
      const qs = scopedProductsId ? `?products_id=${scopedProductsId}` : ''
      const [mouldsRes, productsRes] = await Promise.all([
        apiFetch(`/api/masters/moulds${qs}`),
        apiFetch('/api/masters/products'),
      ])
      const [mouldsData, productsData] = await Promise.all([mouldsRes.json(), productsRes.json()])
      setMoulds(mouldsData)
      setProducts(productsData)
    } catch (error) {
      setMoulds([])
      setProducts([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedProductsId])

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, products_id: scopedProductsId })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = { ...form, products_id: form.products_id ? Number(form.products_id) : null }

    const url = editingId ? `/api/masters/moulds/${editingId}` : '/api/masters/moulds'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save mould')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (item: Mould) => {
    setEditingId(item.id)
    setForm({
      name: item.name || '',
      code: item.code || '',
      products_id: item.products_id ? String(item.products_id) : '',
      status: item.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/moulds/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete mould')
        return
      }
      setMessage('Mould deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {scopedProductsId ? (
            <Link to="/masters/products" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <ArrowLeft size={14} />
              Back to Products
            </Link>
          ) : null}
          <h1 className="text-2xl font-semibold">
            {scopedProduct ? `Moulds — ${scopedProduct.name}` : 'Moulds Group'}
          </h1>
          <p className="text-sm text-slate-500">Manage moulds by product.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Mould
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search mould"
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
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.code || '-'}</td>
                    <td className="px-3 py-2">{item.name || '-'}</td>
                    <td className="px-3 py-2">{item.products_name || '-'}</td>
                    <td className="px-3 py-2">{item.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">{scopedProduct ? 'No moulds found for this product.' : 'No moulds found.'}</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Mould' : 'New Mould'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Mould Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Mould Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.products_id} onChange={(e) => setForm({ ...form, products_id: e.target.value })}>
                <option value="">Select Product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Mould'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
