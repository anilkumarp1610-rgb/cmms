import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Save } from 'lucide-react'
import Breadcrumbs from '../components/Breadcrumbs'

type SubDepartment = { id: number; sub_department_name?: string }
type Cell = { id: number; cell_name?: string; sub_department_id?: number }
type TargetEntry = { cell_id: number; cell_name?: string; mttr: string; mtbf: string; bd_per: string }

const today = new Date().toISOString().slice(0, 10)

export default function KpiTargetPage() {
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [cells, setCells] = useState<Cell[]>([])
  const [subDepartmentId, setSubDepartmentId] = useState('')
  const [fromDate, setFromDate] = useState(today)
  const [toDate, setToDate] = useState(today)
  const [entries, setEntries] = useState<TargetEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    Promise.all([apiFetch('/api/masters/subdepartments'), apiFetch('/api/masters/cells')])
      .then(async ([sdRes, cellRes]) => {
        setSubDepartments(await sdRes.json())
        setCells(await cellRes.json())
      })
      .catch(() => { setSubDepartments([]); setCells([]) })
  }, [])

  const scopedCells = useMemo(
    () => (subDepartmentId ? cells.filter((c) => String(c.sub_department_id) === subDepartmentId) : []),
    [cells, subDepartmentId]
  )

  const loadTargets = async () => {
    if (!subDepartmentId || !scopedCells.length) {
      setEntries([])
      return
    }
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/kpi-targets?sub_department_id=${subDepartmentId}&date=${fromDate}`)
      const existing: { cell_id: number; mttr?: number; mtbf?: number; bd_per?: number }[] = await res.json()
      const byCell: Record<number, typeof existing[number]> = {}
      existing.forEach((e) => { byCell[e.cell_id] = e })
      setEntries(scopedCells.map((c) => ({
        cell_id: c.id,
        cell_name: c.cell_name,
        mttr: byCell[c.id]?.mttr !== undefined ? String(byCell[c.id].mttr) : '',
        mtbf: byCell[c.id]?.mtbf !== undefined ? String(byCell[c.id].mtbf) : '',
        bd_per: byCell[c.id]?.bd_per !== undefined ? String(byCell[c.id].bd_per) : '',
      })))
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTargets()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subDepartmentId, scopedCells.length])

  const updateEntry = (cellId: number, field: 'mttr' | 'mtbf' | 'bd_per', value: string) => {
    setEntries((prev) => prev.map((e) => (e.cell_id === cellId ? { ...e, [field]: value } : e)))
  }

  const handleSave = async () => {
    if (!subDepartmentId) {
      setMessage('Select a Sub Department first')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const response = await apiFetch('/api/masters/kpi-targets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sub_department_id: Number(subDepartmentId),
          from_date: fromDate,
          to_date: toDate,
          entries,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save KPI targets')
        return
      }
      setMessage('KPI targets saved')
      loadTargets()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'KPI Dashboard', to: '/kpi-dashboard' }, { label: 'Setup', to: '/kpi-dashboard/setup' }, { label: 'KPI Target Entry' }]} />
        <h1 className="text-2xl font-semibold">KPI Target Entry</h1>
        <p className="text-sm text-slate-500">Set MTTR / MTBF / Breakdown % targets per cell over a date range.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 grid grid-cols-4 gap-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Sub Department</span>
            <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={subDepartmentId} onChange={(e) => setSubDepartmentId(e.target.value)}>
              <option value="">Select Sub Department</option>
              {subDepartments.map((s) => <option key={s.id} value={s.id}>{s.sub_department_name}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">From Date</span>
            <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">To Date</span>
            <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <div className="flex items-end">
            <button onClick={handleSave} disabled={saving || loading || !entries.length} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              <Save size={16} />
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
        <p className="mb-3 text-xs text-slate-400">Values entered below are applied to every day in the selected date range, per cell.</p>

        {message ? <p className="mb-3 text-sm text-blue-600">{message}</p> : null}

        {!subDepartmentId ? (
          <p className="text-sm text-slate-500">Select a Sub Department to begin.</p>
        ) : loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Cell</th>
                  <th className="px-3 py-2">MTTR</th>
                  <th className="px-3 py-2">MTBF</th>
                  <th className="px-3 py-2">Breakdown %</th>
                </tr>
              </thead>
              <tbody>
                {entries.length ? entries.map((entry) => (
                  <tr key={entry.cell_id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{entry.cell_name}</td>
                    <td className="px-3 py-2">
                      <input type="number" step="0.01" className="w-24 rounded-lg border border-slate-200 px-2 py-1.5" value={entry.mttr} onChange={(e) => updateEntry(entry.cell_id, 'mttr', e.target.value)} />
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" step="0.01" className="w-24 rounded-lg border border-slate-200 px-2 py-1.5" value={entry.mtbf} onChange={(e) => updateEntry(entry.cell_id, 'mtbf', e.target.value)} />
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" step="0.01" className="w-24 rounded-lg border border-slate-200 px-2 py-1.5" value={entry.bd_per} onChange={(e) => updateEntry(entry.cell_id, 'bd_per', e.target.value)} />
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} className="px-3 py-4 text-slate-500">No cells found for this sub department.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
