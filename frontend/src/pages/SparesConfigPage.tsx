import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import SearchableSelect from '../components/SearchableSelect'
import StatusSwitch from '../components/StatusSwitch'

type Equipment = { id: number; equipment_name?: string }
type SparesConfig = {
  id: number
  equipment_id?: number; equipment_name?: string
  equipment_type_name?: string
  item_id?: number; item_name?: string; item_code?: string
  installed_qty?: number
  status?: string
}

const emptyForm = { equipment_id: '', item_id: '', installed_qty: '', status: 'Active' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function SparesConfigPage() {
  const [configs, setConfigs] = useState<SparesConfig[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [itemLabel, setItemLabel] = useState('')
  const [searchTerm, setSearchTerm] = useState('')

  const filteredConfigs = configs.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.equipment_name, item.equipment_type_name, item.item_name, item.item_code].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredConfigs, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [configsRes, equipRes] = await Promise.all([
        apiFetch('/api/masters/spares-config'),
        apiFetch('/api/masters/equipment'),
      ])
      setConfigs(await configsRes.json())
      setEquipment(await equipRes.json())
    } catch (error) {
      setConfigs([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const searchItems = async (search: string) => {
    const res = await apiFetch(`/api/masters/materials?search=${encodeURIComponent(search)}&limit=20`)
    const data = await res.json()
    return data.map((item: { id: number; item_name?: string; item_code?: string }) => ({
      id: item.id,
      label: item.item_name || '',
      sublabel: item.item_code,
    }))
  }

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setItemLabel('')
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      equipment_id: form.equipment_id ? Number(form.equipment_id) : null,
      item_id: form.item_id ? Number(form.item_id) : null,
      installed_qty: form.installed_qty ? Number(form.installed_qty) : 0,
    }

    const url = editingId ? `/api/masters/spares-config/${editingId}` : '/api/masters/spares-config'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save spares configuration')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (config: SparesConfig) => {
    setEditingId(config.id)
    setForm({
      equipment_id: config.equipment_id ? String(config.equipment_id) : '',
      item_id: config.item_id ? String(config.item_id) : '',
      installed_qty: config.installed_qty !== undefined ? String(config.installed_qty) : '',
      status: config.status || 'Active',
    })
    setItemLabel(config.item_name ? `${config.item_name} (${config.item_code || ''})` : '')
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/spares-config/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete spares configuration')
        return
      }
      setMessage('Configuration deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Equipment', to: '/masters/equipment' }, { label: 'Setup', to: '/masters/equipment/setup' }, { label: 'Spares Config.' }]} />
          <h1 className="text-2xl font-semibold">Spares Config.</h1>
          <p className="text-sm text-slate-500">Map spare parts to the equipment they're installed on.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Mapping
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search mapping"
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
                  <th className="px-3 py-2">Equipment</th>
                  <th className="px-3 py-2">Equipment Type</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Installed Qty</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((config) => (
                  <tr key={config.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{config.equipment_name || '-'}</td>
                    <td className="px-3 py-2">{config.equipment_type_name || '-'}</td>
                    <td className="px-3 py-2">{config.item_name || '-'} {config.item_code ? <span className="text-xs text-slate-400">({config.item_code})</span> : null}</td>
                    <td className="px-3 py-2">{config.installed_qty ?? '-'}</td>
                    <td className="px-3 py-2">{config.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(config)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(config.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No spares configurations found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Mapping' : 'New Mapping'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Field label="Equipment">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value })}>
                  <option value="">Select Equipment</option>
                  {equipment.map((e) => <option key={e.id} value={e.id}>{e.equipment_name}</option>)}
                </select>
              </Field>
              <Field label="Item">
                <SearchableSelect
                  value={form.item_id}
                  onChange={(id) => setForm({ ...form, item_id: id })}
                  fetchOptions={searchItems}
                  placeholder="Search item by name or code..."
                  initialLabel={itemLabel}
                />
              </Field>
              <Field label="Installed Qty">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.installed_qty} onChange={(e) => setForm({ ...form, installed_qty: e.target.value })} />
              </Field>
              <Field label="Status">
                <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
              </Field>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Mapping'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
