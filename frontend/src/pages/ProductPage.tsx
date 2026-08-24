import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Search, Settings, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type Program = { id: number; name?: string }
type ProductType = { id: number; name?: string }
type Product = {
  id: number; name?: string; code?: string
  program_id?: number; program_name?: string
  product_type_id?: number; product_type_name?: string
  status?: string; mould_count?: number
}

const emptyForm = { name: '', code: '', program_id: '', product_type_id: '', status: 'Active' }

export default function ProductPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const scopedProgramId = searchParams.get('program_id') || ''

  const [products, setProducts] = useState<Product[]>([])
  const [programs, setPrograms] = useState<Program[]>([])
  const [productTypes, setProductTypes] = useState<ProductType[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredProducts = products.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.code, item.name, item.program_name, item.product_type_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredProducts, 25)

  const scopedProgram = programs.find((p) => String(p.id) === scopedProgramId)

  const loadData = async () => {
    setLoading(true)
    try {
      const qs = scopedProgramId ? `?program_id=${scopedProgramId}` : ''
      const [productsRes, programsRes, typesRes] = await Promise.all([
        apiFetch(`/api/masters/products${qs}`),
        apiFetch('/api/masters/programs'),
        apiFetch('/api/masters/product-types'),
      ])
      const [productsData, programsData, typesData] = await Promise.all([productsRes.json(), programsRes.json(), typesRes.json()])
      setProducts(productsData)
      setPrograms(programsData)
      setProductTypes(typesData)
    } catch (error) {
      setProducts([])
      setPrograms([])
      setProductTypes([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedProgramId])

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, program_id: scopedProgramId })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      program_id: form.program_id ? Number(form.program_id) : null,
      product_type_id: form.product_type_id ? Number(form.product_type_id) : null,
    }

    const url = editingId ? `/api/masters/products/${editingId}` : '/api/masters/products'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save product')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (item: Product) => {
    setEditingId(item.id)
    setForm({
      name: item.name || '',
      code: item.code || '',
      program_id: item.program_id ? String(item.program_id) : '',
      product_type_id: item.product_type_id ? String(item.product_type_id) : '',
      status: item.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/products/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete product')
        return
      }
      setMessage('Product deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {scopedProgramId ? (
            <Link to="/masters/programs" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <ArrowLeft size={14} />
              Back to Programs
            </Link>
          ) : null}
          <h1 className="text-2xl font-semibold">
            {scopedProgram ? `Products — ${scopedProgram.name}` : 'Products'}
          </h1>
          <p className="text-sm text-slate-500">Manage products by program.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/masters/product-types" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Settings size={16} />
            Product Types
          </Link>
          <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            <Plus size={16} />
            New Product
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search product"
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
                  <th className="px-3 py-2">Program</th>
                  <th className="px-3 py-2">Product Type</th>
                  <th className="px-3 py-2">Moulds</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.code || '-'}</td>
                    <td className="px-3 py-2">{item.name || '-'}</td>
                    <td className="px-3 py-2">{item.program_name || '-'}</td>
                    <td className="px-3 py-2">{item.product_type_name || '-'}</td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => navigate(`/masters/moulds?products_id=${item.id}`)}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                      >
                        {item.mould_count ?? 0}
                      </button>
                    </td>
                    <td className="px-3 py-2">{item.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">{scopedProgram ? 'No products found for this program.' : 'No products found.'}</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Product' : 'New Product'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Product Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Product Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.program_id} onChange={(e) => setForm({ ...form, program_id: e.target.value })}>
                <option value="">Select Program</option>
                {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.product_type_id} onChange={(e) => setForm({ ...form, product_type_id: e.target.value })}>
                <option value="">Select Product Type</option>
                {productTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Product'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
