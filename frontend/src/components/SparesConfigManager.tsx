import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import SearchableSelect from './SearchableSelect'
import StatusSwitch from './StatusSwitch'

type SparesConfig = {
  id: number
  equipment_id?: number
  item_id?: number
  item_name?: string
  item_code?: string
  installed_qty?: number
  status?: string
}

const emptyForm = { item_id: '', installed_qty: '', status: 'Active' }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  equipmentId: number | null
  equipmentLabel: string
}

export default function SparesConfigManager({ open, onOpenChange, equipmentId, equipmentLabel }: Props) {
  const [configs, setConfigs] = useState<SparesConfig[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [itemLabel, setItemLabel] = useState('')

  const loadData = async () => {
    if (!equipmentId) return
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/spares-config?equipment_id=${equipmentId}`)
      setConfigs(await res.json())
    } catch (error) {
      setConfigs([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadData()
      setFormOpen(false)
      setEditingId(null)
      setForm(emptyForm)
      setItemLabel('')
      setMessage('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, equipmentId])

  const searchItems = async (search: string) => {
    if (!equipmentId) return []
    // equipment_id scopes the backend query to active items not already mapped to this
    // equipment, so a duplicate mapping can't even be selected in the first place.
    const res = await apiFetch(`/api/masters/materials?search=${encodeURIComponent(search)}&limit=20&equipment_id=${equipmentId}`)
    const data = await res.json()
    return data.map((item: { id: number; item_name?: string; item_code?: string }) => ({
      id: item.id,
      label: item.item_name || '',
      sublabel: item.item_code,
    }))
  }

  const openAdd = () => {
    setEditingId(null)
    setForm(emptyForm)
    setItemLabel('')
    setMessage('')
    setFormOpen(true)
  }

  const openEdit = (config: SparesConfig) => {
    setEditingId(config.id)
    setForm({
      item_id: config.item_id ? String(config.item_id) : '',
      installed_qty: config.installed_qty !== undefined ? String(config.installed_qty) : '',
      status: config.status || 'Active',
    })
    setItemLabel(config.item_name ? `${config.item_name} (${config.item_code || ''})` : '')
    setMessage('')
    setFormOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!equipmentId) return
    if (!form.item_id) {
      setMessage('Select a spare item')
      return
    }
    setMessage('')

    const payload = {
      equipment_id: equipmentId,
      item_id: Number(form.item_id),
      installed_qty: form.installed_qty ? Number(form.installed_qty) : 0,
      status: form.status,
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
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save spare mapping')
        return
      }
      setFormOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/spares-config/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to remove spare mapping')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Spares — {equipmentLabel}</DialogTitle>
        </DialogHeader>

        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-500">Spares configured/mapped to this equipment.</p>
          {!formOpen ? (
            <button onClick={openAdd} className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">
              <Plus size={14} />
              Add Spare
            </button>
          ) : null}
        </div>

        {formOpen ? (
          <form onSubmit={handleSubmit} className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Item</span>
              <SearchableSelect
                value={form.item_id}
                onChange={(id) => setForm({ ...form, item_id: id })}
                fetchOptions={searchItems}
                placeholder="Search item by name or code..."
                initialLabel={itemLabel}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Installed Qty</span>
                <input
                  type="number"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={form.installed_qty}
                  onChange={(e) => setForm({ ...form, installed_qty: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Status</span>
                <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
              </label>
            </div>
            {message ? <p className="text-sm text-red-500">{message}</p> : null}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">
                {editingId ? 'Save Changes' : 'Add Spare'}
              </button>
            </div>
          </form>
        ) : message ? (
          <p className="mt-2 text-sm text-red-500">{message}</p>
        ) : null}

        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Mapped Spares</h3>
          {loading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : configs.length ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">Installed Qty</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {configs.map((config) => (
                    <tr key={config.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="px-3 py-2">{config.item_name || '-'}</td>
                      <td className="px-3 py-2 text-slate-500">{config.item_code || '-'}</td>
                      <td className="px-3 py-2">{config.installed_qty ?? 0}</td>
                      <td className="px-3 py-2">{config.status || 'Active'}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <button onClick={() => openEdit(config)} className="rounded bg-slate-100 p-2" title="Edit"><Pencil size={14} /></button>
                          <button onClick={() => handleDelete(config.id)} className="rounded bg-red-50 p-2 text-red-600" title="Remove"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No spares mapped to this equipment yet.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
