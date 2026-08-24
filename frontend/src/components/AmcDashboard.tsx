import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'

type StatusRow = { status: string; count: number }
type DeptRow = { department_name: string; count: number }
type Stats = { total: number; byStatus: StatusRow[]; byDepartment: DeptRow[] }

const empty: Stats = { total: 0, byStatus: [], byDepartment: [] }

// Single-hue "count by category" bar per the dataviz skill (not a multi-series comparison, so no
// categorical palette needed here).
const BAR_COLOR = { light: '#2a78d6', dark: '#3987e5' }

export default function AmcDashboard() {
  const [stats, setStats] = useState<Stats>(empty)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    apiFetch('/api/masters/amc-register/dashboard-stats')
      .then((res) => res.json())
      .then((data) => { if (!cancelled) setStats(data) })
      .catch(() => { if (!cancelled) setStats(empty) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const maxDept = Math.max(1, ...stats.byDepartment.map((d) => d.count))

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm text-slate-500">Total AMC Contracts</p>
        <p className="text-[48px] font-semibold leading-none text-slate-900">{loading ? '—' : stats.total.toLocaleString()}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.byStatus.map((s) => (
          <div key={s.status} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-500">{s.status}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{s.count}</p>
          </div>
        ))}
        {!loading && !stats.byStatus.length ? (
          <p className="text-sm text-slate-500 sm:col-span-3">No AMC contracts recorded yet.</p>
        ) : null}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Contracts by Department</h3>
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : !stats.byDepartment.length ? (
          <p className="text-sm text-slate-500">No data.</p>
        ) : (
          <div className="space-y-2">
            {stats.byDepartment.map((d) => (
              <div key={d.department_name} className="flex items-center gap-3">
                <span className="w-40 shrink-0 truncate text-sm text-slate-600">{d.department_name}</span>
                <div className="h-4 flex-1 rounded bg-slate-100">
                  <div
                    className="h-4 rounded"
                    style={{ width: `${(d.count / maxDept) * 100}%`, backgroundColor: BAR_COLOR.light }}
                  />
                </div>
                <span className="w-8 shrink-0 text-right text-sm text-slate-500">{d.count}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
