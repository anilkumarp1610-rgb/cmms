import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Save } from 'lucide-react'
import Breadcrumbs from '../components/Breadcrumbs'

type Cell = { id: number; cell_name?: string }
type RunHourEntry = { id?: number; cell_id: number; cell_name?: string; shift1_run_hours: string; shift2_run_hours: string; shift3_run_hours: string }

const today = new Date().toISOString().slice(0, 10)

export default function RunHoursPage() {
  const [runDate, setRunDate] = useState(today)
  const [cells, setCells] = useState<Cell[]>([])
  const [entries, setEntries] = useState<RunHourEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    apiFetch('/api/masters/cells').then((res) => res.json()).then(setCells).catch(() => setCells([]))
  }, [])

  const loadForDate = async (date: string) => {
    if (!cells.length) return
    setLoading(true)
    setMessage('')
    try {
      const res = await apiFetch(`/api/masters/run-hours?date=${date}`)
      const existing: RunHourEntry[] = await res.json()
      const byCell: Record<number, RunHourEntry> = {}
      existing.forEach((e) => { byCell[e.cell_id] = e })
      setEntries(cells.map((c) => byCell[c.id] || {
        cell_id: c.id, cell_name: c.cell_name, shift1_run_hours: '', shift2_run_hours: '', shift3_run_hours: '',
      }))
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadForDate(runDate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runDate, cells])

  const updateEntry = (cellId: number, field: 'shift1_run_hours' | 'shift2_run_hours' | 'shift3_run_hours', value: string) => {
    setEntries((prev) => prev.map((e) => (e.cell_id === cellId ? { ...e, [field]: value } : e)))
  }

  const handleSave = async () => {
    setSaving(true)
    setMessage('')
    try {
      const response = await apiFetch('/api/masters/run-hours', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ run_date: runDate, entries }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save run hours')
        return
      }
      setMessage('Run hours saved')
      loadForDate(runDate)
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'KPI Dashboard', to: '/kpi-dashboard' }, { label: 'Setup', to: '/kpi-dashboard/setup' }, { label: 'Run Hours' }]} />
        <h1 className="text-2xl font-semibold">Run Hours</h1>
        <p className="text-sm text-slate-500">Log daily running hours per cell, split by shift.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Date</span>
            <input type="date" className="rounded-lg border border-slate-200 px-3 py-2" value={runDate} onChange={(e) => setRunDate(e.target.value)} />
          </label>
          <button onClick={handleSave} disabled={saving || loading} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            <Save size={16} />
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>

        {message ? <p className="mb-3 text-sm text-blue-600">{message}</p> : null}

        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Cell</th>
                  <th className="px-3 py-2">Shift 1</th>
                  <th className="px-3 py-2">Shift 2</th>
                  <th className="px-3 py-2">Shift 3</th>
                </tr>
              </thead>
              <tbody>
                {entries.length ? entries.map((entry) => (
                  <tr key={entry.cell_id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{entry.cell_name || cells.find((c) => c.id === entry.cell_id)?.cell_name}</td>
                    <td className="px-3 py-2">
                      <input type="number" step="0.5" className="w-24 rounded-lg border border-slate-200 px-2 py-1.5" value={entry.shift1_run_hours} onChange={(e) => updateEntry(entry.cell_id, 'shift1_run_hours', e.target.value)} />
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" step="0.5" className="w-24 rounded-lg border border-slate-200 px-2 py-1.5" value={entry.shift2_run_hours} onChange={(e) => updateEntry(entry.cell_id, 'shift2_run_hours', e.target.value)} />
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" step="0.5" className="w-24 rounded-lg border border-slate-200 px-2 py-1.5" value={entry.shift3_run_hours} onChange={(e) => updateEntry(entry.cell_id, 'shift3_run_hours', e.target.value)} />
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} className="px-3 py-4 text-slate-500">No cells found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
