import { useState } from 'react'
import { apiFetch } from '../lib/api'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog'

type Frequency = { id: number; name?: string }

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
  amcId: number | null
  amcName: string
  currentFrequencyId: number | null
  frequencies: Frequency[]
  onRenewed: () => void
}

// Renew: recomputes Valid_To_Date/Next_Renewal_Date/Pre_Alert_Date server-side from the chosen
// frequency's Calculation_Mode/Value and logs a renewal-history row (see amcRegister.js).
export default function AmcRenewDialog({ open, onOpenChange, amcId, amcName, currentFrequencyId, frequencies, onRenewed }: Props) {
  const [renewalDate, setRenewalDate] = useState('')
  const [frequencyId, setFrequencyId] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setRenewalDate('')
      setFrequencyId(currentFrequencyId ? String(currentFrequencyId) : '')
      setMessage('')
    }
    onOpenChange(next)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!amcId || !renewalDate) {
      setMessage('Renewal date is required')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const response = await apiFetch(`/api/masters/amc-register/${amcId}/renew`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ renewal_date: renewalDate, frequency_id: frequencyId ? Number(frequencyId) : null }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to renew AMC')
        return
      }
      onRenewed()
      onOpenChange(false)
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Renew AMC — {amcName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Renewal Date">
              <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={renewalDate} onChange={(e) => setRenewalDate(e.target.value)} />
            </Field>
            <Field label="Frequency">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={frequencyId} onChange={(e) => setFrequencyId(e.target.value)}>
                <option value="">Keep current frequency</option>
                {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <p className="text-xs text-slate-400">Valid To, Next Renewal and Pre-Alert dates are recalculated automatically from the frequency.</p>
          </div>
          {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
          <DialogFooter>
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {saving ? 'Renewing...' : 'Renew'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
