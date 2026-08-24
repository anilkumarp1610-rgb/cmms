import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog'

type SpareItem = { item_id: number; item_name?: string; item_code?: string }
type SpareRequest = {
  id: number
  request_ref?: string
  request_date?: string
  item_name?: string
  item_code?: string
  requested_qty?: number
  requested_by_name?: string
  approved_by_name?: string
  approved_qty?: number
  is_rejected?: boolean
  rejected_reason?: string
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  breakdownId: number | null
  equipmentId: number | null
  equipmentLabel: string
}

// "Request Spares" - raises a spares request tied to this Breakdown Entry
// (T_CMMS_Spares_Request_Details.Request_Source_Ref = Break_Down_Id), matching the reference
// app's Spares_Request::New_Req($BreakDown_Id). Item choices are scoped to this equipment's
// own spares configuration (C_Equipment_Item_Config_Details), same list Equipment Setup shows.
export default function SparesRequestDialog({ open, onOpenChange, breakdownId, equipmentId, equipmentLabel }: Props) {
  const [items, setItems] = useState<SpareItem[]>([])
  const [requests, setRequests] = useState<SpareRequest[]>([])
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [loadingList, setLoadingList] = useState(false)

  const [form, setForm] = useState({ item_id: '', requested_qty: '1' })

  const loadRequests = async () => {
    if (!breakdownId) return
    setLoadingList(true)
    try {
      const res = await apiFetch(`/api/masters/spares-approval/breakdown/${breakdownId}`)
      setRequests(await res.json())
    } catch (error) {
      setRequests([])
    } finally {
      setLoadingList(false)
    }
  }

  useEffect(() => {
    if (open) {
      setForm({ item_id: '', requested_qty: '1' })
      setMessage('')
      if (equipmentId) {
        apiFetch(`/api/masters/spares-config?equipment_id=${equipmentId}`)
          .then((res) => res.json())
          .then(setItems)
          .catch(() => setItems([]))
      } else {
        setItems([])
      }
      loadRequests()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, breakdownId, equipmentId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!breakdownId) return
    if (!form.item_id) {
      setMessage('Item is required')
      return
    }
    setSaving(true)
    setMessage('')

    try {
      const response = await apiFetch(`/api/masters/spares-approval/breakdown/${breakdownId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: Number(form.item_id),
          requested_qty: Number(form.requested_qty) || 0,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to create spares request')
        return
      }
      setForm({ item_id: '', requested_qty: '1' })
      await loadRequests()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  const statusLabel = (r: SpareRequest) => {
    if (r.is_rejected) return 'Rejected'
    if (r.approved_by_name) return 'Approved'
    return 'Pending'
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request Spares — {equipmentLabel}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-[1fr_120px] gap-2">
            <Field label="Item">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_id} onChange={(e) => setForm({ ...form, item_id: e.target.value })}>
                <option value="">Select Item</option>
                {items.map((i) => <option key={i.item_id} value={i.item_id}>{i.item_name} ({i.item_code})</option>)}
              </select>
            </Field>
            <Field label="Qty">
              <input type="number" min="1" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.requested_qty} onChange={(e) => setForm({ ...form, requested_qty: e.target.value })} />
            </Field>
          </div>
          {!items.length ? (
            <p className="mt-2 text-xs text-slate-400">No spares configured for this equipment yet — add them via Equipment Setup first.</p>
          ) : null}
          {message ? <p className="mt-2 text-sm text-red-500">{message}</p> : null}
          <div className="mt-3">
            <button type="submit" disabled={saving || !items.length} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {saving ? 'Submitting...' : 'Add Request'}
            </button>
          </div>
        </form>

        <div className="mt-4 border-t border-slate-200 pt-3">
          <p className="mb-2 text-sm font-medium text-slate-700">Requests raised for this breakdown</p>
          {loadingList ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : !requests.length ? (
            <p className="text-sm text-slate-500">No spares requested yet.</p>
          ) : (
            <div className="max-h-56 overflow-y-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="px-2 py-1">Ref</th>
                    <th className="px-2 py-1">Item</th>
                    <th className="px-2 py-1">Qty</th>
                    <th className="px-2 py-1">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100">
                      <td className="px-2 py-1">{r.request_ref || '-'}</td>
                      <td className="px-2 py-1">{r.item_name || '-'}</td>
                      <td className="px-2 py-1">{r.requested_qty ?? '-'}</td>
                      <td className="px-2 py-1">{statusLabel(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <DialogFooter>
          <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Close</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
