import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog'

type MaintenanceType = { id: number; maintenance_type_name?: string }
type Frequency = { id: number; name?: string }
type Week = { id: number; name?: string; sunday_date?: string }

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
  cellId: number | null
  equipmentLabel: string
}

const currentYear = new Date().getFullYear()

// "Schedule Follow-up" - the reference app's Breakdown Monitor (misfiled under Audit/ as
// Horizontal_Deployment.php): roll a breakdown's corrective action out as one or more scheduled
// Equipment Scheduling entries (T_CMMS_Assignment_Details_v2), tied back via Break_Down_Id.
export default function BreakdownMonitorDialog({ open, onOpenChange, breakdownId, equipmentId, cellId, equipmentLabel }: Props) {
  const [maintenanceTypes, setMaintenanceTypes] = useState<MaintenanceType[]>([])
  const [frequencies, setFrequencies] = useState<Frequency[]>([])
  const [weeks, setWeeks] = useState<Week[]>([])
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    maintenance_type_id: '', frequency_id: '', year: String(currentYear), week_id: '',
    assign_date: '', recurrence: '1',
  })

  const loadWeeksForYear = async (year: string) => {
    if (!year) {
      setWeeks([])
      return
    }
    try {
      const res = await apiFetch(`/api/masters/calendar-weeks?year=${year}`)
      setWeeks(await res.json())
    } catch (error) {
      setWeeks([])
    }
  }

  useEffect(() => {
    if (open) {
      setForm({ maintenance_type_id: '', frequency_id: '', year: String(currentYear), week_id: '', assign_date: '', recurrence: '1' })
      setMessage('')
      Promise.all([apiFetch('/api/masters/maintenance-types'), apiFetch('/api/masters/frequencies')])
        .then(async ([mtRes, freqRes]) => {
          setMaintenanceTypes(await mtRes.json())
          setFrequencies(await freqRes.json())
        })
        .catch(() => {
          setMaintenanceTypes([])
          setFrequencies([])
        })
      loadWeeksForYear(String(currentYear))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!breakdownId || !equipmentId) return
    if (!form.assign_date) {
      setMessage('Planned Date is required')
      return
    }
    setSaving(true)
    setMessage('')

    try {
      const response = await apiFetch('/api/masters/equipment-scheduling/breakdown-monitor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          break_down_id: breakdownId,
          cell_id: cellId,
          equipment_id: equipmentId,
          maintenance_type_id: form.maintenance_type_id ? Number(form.maintenance_type_id) : null,
          frequency_id: form.frequency_id ? Number(form.frequency_id) : null,
          year: Number(form.year),
          week_id: form.week_id ? Number(form.week_id) : null,
          assign_date: form.assign_date,
          recurrence: Number(form.recurrence) || 1,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to schedule follow-up')
        return
      }
      onOpenChange(false)
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Schedule Follow-up — {equipmentLabel}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Maintenance Type">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.maintenance_type_id} onChange={(e) => setForm({ ...form, maintenance_type_id: e.target.value })}>
                <option value="">Select Maintenance Type</option>
                {maintenanceTypes.map((m) => <option key={m.id} value={m.id}>{m.maintenance_type_name}</option>)}
              </select>
            </Field>
            <Field label="Frequency">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.frequency_id} onChange={(e) => setForm({ ...form, frequency_id: e.target.value })}>
                <option value="">Select Frequency</option>
                {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Year">
                <input
                  type="number"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={form.year}
                  onChange={(e) => { setForm({ ...form, year: e.target.value, week_id: '' }); loadWeeksForYear(e.target.value) }}
                />
              </Field>
              <Field label="Week">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.week_id} onChange={(e) => setForm({ ...form, week_id: e.target.value })}>
                  <option value="">Select Week</option>
                  {weeks.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Planned Date">
              <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.assign_date} onChange={(e) => setForm({ ...form, assign_date: e.target.value })} />
            </Field>
            <Field label="Number of Occurrences">
              <input type="number" min="1" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.recurrence} onChange={(e) => setForm({ ...form, recurrence: e.target.value })} />
            </Field>
            <p className="text-xs text-slate-400">
              With Frequency set, additional occurrences beyond the first are spaced out by that frequency (e.g. Weekly → +1 week each) rather than all landing on the same date.
            </p>
          </div>
          {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
          <DialogFooter>
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {saving ? 'Scheduling...' : 'Schedule'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
