import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog'
import StatusSwitch from './StatusSwitch'
import SearchableSelect from './SearchableSelect'

type Mapping = {
  id: number
  vendor_id?: number
  vendor_name?: string
  item_id?: number
  item_name?: string
  item_code?: string
  price?: number
  lead_time_days?: number
  valid_until?: string
  status?: string
}

type Vendor = { id: number; vendor_name?: string }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  itemId?: number | null
  vendorId?: number | null
  title: string
}

const emptyForm = { vendor_id: '', item_id: '', item_label: '', price: '', lead_time_days: '', valid_until: '' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

// C_MM_Vendor_Item_Mapping_Details, reached from both Item Master and Vendor Master (client
// request, 2026-08-23) - which vendors supply this item / which items this vendor supplies, at
// what price and lead time, plus add/update/activate-deactivate.
export default function VendorItemMappingDialog({ open, onOpenChange, itemId, vendorId, title }: Props) {
  const [mappings, setMappings] = useState<Mapping[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [vendors, setVendors] = useState<Vendor[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)

  const loadMappings = async () => {
    setLoading(true)
    const params = itemId ? `item_id=${itemId}` : `vendor_id=${vendorId}`
    try {
      const res = await apiFetch(`/api/masters/vendor-item-mapping?${params}`)
      setMappings(await res.json())
    } catch (error) {
      setMappings([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    loadMappings()
    setFormOpen(false)
    setMessage('')
    if (itemId && !vendors.length) {
      apiFetch('/api/masters/vendors').then((res) => res.json()).then(setVendors).catch(() => setVendors([]))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, itemId, vendorId])

  const searchItems = async (search: string) => {
    const res = await apiFetch(`/api/masters/materials?search=${encodeURIComponent(search)}&limit=20`)
    const data = await res.json()
    return data.map((it: { id: number; item_name?: string; item_code?: string }) => ({
      id: it.id,
      label: it.item_name || '',
      sublabel: it.item_code,
    }))
  }

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, vendor_id: vendorId ? String(vendorId) : '', item_id: itemId ? String(itemId) : '' })
    setMessage('')
    setFormOpen(true)
  }

  const openEdit = (m: Mapping) => {
    setEditingId(m.id)
    setForm({
      vendor_id: m.vendor_id ? String(m.vendor_id) : '',
      item_id: m.item_id ? String(m.item_id) : '',
      item_label: m.item_name ? `${m.item_name} (${m.item_code || ''})` : '',
      price: m.price !== undefined ? String(m.price) : '',
      lead_time_days: m.lead_time_days !== undefined ? String(m.lead_time_days) : '',
      valid_until: m.valid_until ? m.valid_until.slice(0, 10) : '',
    })
    setMessage('')
    setFormOpen(true)
  }

  const handleToggleStatus = async (m: Mapping, status: string) => {
    try {
      await apiFetch(`/api/masters/vendor-item-mapping/${m.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendor_id: m.vendor_id, item_id: m.item_id, price: m.price, lead_time_days: m.lead_time_days, valid_until: m.valid_until, status }),
      })
      loadMappings()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')
    if (!form.vendor_id || !form.item_id) {
      setMessage('Vendor and Item are required')
      return
    }
    setSaving(true)
    const payload = {
      vendor_id: Number(form.vendor_id),
      item_id: Number(form.item_id),
      price: form.price ? Number(form.price) : 0,
      lead_time_days: form.lead_time_days ? Number(form.lead_time_days) : 0,
      valid_until: form.valid_until || null,
      status: 'Active',
    }
    try {
      const url = editingId ? `/api/masters/vendor-item-mapping/${editingId}` : '/api/masters/vendor-item-mapping'
      const method = editingId ? 'PUT' : 'POST'
      const response = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save mapping')
        return
      }
      setFormOpen(false)
      loadMappings()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        {!formOpen ? (
          <>
            <div className="mb-3 flex justify-end">
              <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">
                <Plus size={14} />
                Add Mapping
              </button>
            </div>
            {loading ? (
              <p className="text-sm text-slate-500">Loading...</p>
            ) : !mappings.length ? (
              <p className="text-sm text-slate-500">No vendor-item mappings found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      {itemId ? <th className="px-3 py-2">Vendor</th> : <th className="px-3 py-2">Item</th>}
                      <th className="px-3 py-2">Price</th>
                      <th className="px-3 py-2">Lead Time (days)</th>
                      <th className="px-3 py-2">Valid Until</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {mappings.map((m) => (
                      <tr key={m.id} className="border-b border-slate-100">
                        <td className="px-3 py-2">
                          {itemId ? m.vendor_name : <>{m.item_name} <span className="text-xs text-slate-400">({m.item_code})</span></>}
                        </td>
                        <td className="px-3 py-2">{m.price ?? '-'}</td>
                        <td className="px-3 py-2">{m.lead_time_days ?? '-'}</td>
                        <td className="px-3 py-2">{m.valid_until ? m.valid_until.slice(0, 10) : '-'}</td>
                        <td className="px-3 py-2">
                          <StatusSwitch value={m.status || 'Active'} onChange={(value) => handleToggleStatus(m, value)} />
                        </td>
                        <td className="px-3 py-2">
                          <button onClick={() => openEdit(m)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="space-y-3">
              {itemId ? (
                <Field label="Vendor">
                  <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.vendor_id} onChange={(e) => setForm({ ...form, vendor_id: e.target.value })}>
                    <option value="">Select Vendor</option>
                    {vendors.map((v) => <option key={v.id} value={v.id}>{v.vendor_name}</option>)}
                  </select>
                </Field>
              ) : (
                <Field label="Item">
                  <SearchableSelect
                    value={form.item_id}
                    onChange={(id) => setForm({ ...form, item_id: id })}
                    fetchOptions={searchItems}
                    placeholder="Search item..."
                    initialLabel={form.item_label}
                  />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Price">
                  <input type="number" step="0.01" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
                </Field>
                <Field label="Lead Time (days)">
                  <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.lead_time_days} onChange={(e) => setForm({ ...form, lead_time_days: e.target.value })} />
                </Field>
              </div>
              <Field label="Valid Until">
                <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} />
              </Field>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Mapping'}
              </button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
