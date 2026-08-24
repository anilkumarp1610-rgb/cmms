import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'

type Uom = { id: number; uom_name?: string; uom_code?: string }
type Parameter = { id: number; param_name?: string; param_code?: string; uom_id?: number; uom_name?: string; status?: string }

const emptyForm = { param_name: '', param_code: '', uom_id: '', status: 'Active' }

export default function EquipmentParameterPage() {
  const [parameters, setParameters] = useState<Parameter[]>([])
  const [uoms, setUoms] = useState<Uom[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredParameters = parameters.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.param_code, item.param_name, item.uom_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredParameters, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [paramsRes, uomRes] = await Promise.all([
        apiFetch('/api/masters/equipment-parameters'),
        apiFetch('/api/masters/uom'),
      ])
      const [paramsData, uomData] = await Promise.all([paramsRes.json(), uomRes.json()])
      setParameters(paramsData)
      setUoms(uomData)
    } catch (error) {
      setParameters([])
      setUoms([])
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
      uom_id: form.uom_id ? Number(form.uom_id) : null,
    }

    const url = editingId ? `/api/masters/equipment-parameters/${editingId}` : '/api/masters/equipment-parameters'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save equipment parameter')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (parameter: Parameter) => {
    setEditingId(parameter.id)
    setForm({
      param_name: parameter.param_name || '',
      param_code: parameter.param_code || '',
      uom_id: parameter.uom_id ? String(parameter.uom_id) : '',
      status: parameter.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/equipment-parameters/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete equipment parameter')
        return
      }
      setMessage('Equipment parameter deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Equipment', to: '/masters/equipment' }, { label: 'Setup', to: '/masters/equipment/setup' }, { label: 'Equip. Parameters' }]} />
          <h1 className="text-2xl font-semibold">Equip. Parameters</h1>
          <p className="text-sm text-slate-500">Manage monitored equipment parameters.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Parameter
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search parameter"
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
                  <th className="px-3 py-2">UOM</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((parameter) => (
                  <tr key={parameter.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{parameter.param_code || '-'}</td>
                    <td className="px-3 py-2">{parameter.param_name || '-'}</td>
                    <td className="px-3 py-2">{parameter.uom_name || '-'}</td>
                    <td className="px-3 py-2">{parameter.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(parameter)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(parameter.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No parameters found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Parameter' : 'New Parameter'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Parameter Code" value={form.param_code} onChange={(e) => setForm({ ...form, param_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Parameter Name" value={form.param_name} onChange={(e) => setForm({ ...form, param_name: e.target.value })} />
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.uom_id} onChange={(e) => setForm({ ...form, uom_id: e.target.value })}>
                <option value="">Select UOM</option>
                {uoms.map((uom) => <option key={uom.id} value={uom.id}>{uom.uom_name}</option>)}
              </select>
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Parameter'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
