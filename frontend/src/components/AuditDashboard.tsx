import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'

type MonthlyRow = { month: number; status_name?: string; count: number }
type TotalRow = { status_name?: string; count: number }
type Stats = { year: number; total: number; monthly: MonthlyRow[]; totals: TotalRow[] }

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Categorical slots 1/2/3 from the dataviz skill's validated palette (blue/orange/aqua) - 3 real
// statuses (Planned/Revised/Completed, verified against both live data and the status master;
// the reference app's 4th "Closed" bucket never appears in the data).
const STATUS_COLORS: Record<string, { light: string; dark: string }> = {
  Planned: { light: '#2a78d6', dark: '#3987e5' },
  Revised: { light: '#eb6834', dark: '#d95926' },
  Completed: { light: '#1baf7a', dark: '#199e70' },
}
const STATUS_ORDER = ['Planned', 'Revised', 'Completed']

const empty: Stats = { year: new Date().getFullYear(), total: 0, monthly: [], totals: [] }

export default function AuditDashboard() {
  const [year, setYear] = useState(new Date().getFullYear())
  const [stats, setStats] = useState<Stats>(empty)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    apiFetch(`/api/masters/audit-register/dashboard-stats?year=${year}`)
      .then((res) => res.json())
      .then((data) => { if (!cancelled) setStats(data) })
      .catch(() => { if (!cancelled) setStats(empty) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [year])

  const totalsByStatus: Record<string, number> = {}
  stats.totals.forEach((t) => { totalsByStatus[t.status_name || 'Unknown'] = t.count })

  const byMonth: Record<number, Record<string, number>> = {}
  stats.monthly.forEach((m) => {
    byMonth[m.month] = byMonth[m.month] || {}
    byMonth[m.month][m.status_name || 'Unknown'] = m.count
  })
  const maxCount = Math.max(1, ...stats.monthly.map((m) => m.count))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <p className="text-sm text-slate-500">Total Audits ({year})</p>
          <p className="text-[48px] font-semibold leading-none text-slate-900">{loading ? '—' : stats.total.toLocaleString()}</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          Year
          <input
            type="number"
            className="w-24 rounded-lg border border-slate-200 px-3 py-2"
            value={year}
            onChange={(e) => setYear(Number(e.target.value) || year)}
          />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {STATUS_ORDER.map((status) => (
          <div key={status} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[status].light }} />
              <p className="text-sm text-slate-500">{status}</p>
            </div>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{loading ? '—' : (totalsByStatus[status] || 0)}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">Audits by Month</h3>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            {STATUS_ORDER.map((status) => (
              <span key={status} className="flex items-center gap-1.5">
                <span className="h-2 w-3 rounded-sm" style={{ backgroundColor: STATUS_COLORS[status].light }} />
                {status}
              </span>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : !stats.monthly.length ? (
          <p className="text-sm text-slate-500">No audit register entries for {year}.</p>
        ) : (
          <div className="flex items-end gap-3 overflow-x-auto pb-2" style={{ height: 180 }}>
            {MONTH_LABELS.map((label, idx) => {
              const monthNum = idx + 1
              const counts = byMonth[monthNum] || {}
              return (
                <div key={label} className="flex min-w-[52px] flex-1 flex-col items-center justify-end gap-1">
                  <div className="flex h-[140px] items-end gap-1">
                    {STATUS_ORDER.map((status) => {
                      const count = counts[status] || 0
                      const heightPct = (count / maxCount) * 100
                      return (
                        <div
                          key={status}
                          role="img"
                          aria-label={`${label} ${status}: ${count}`}
                          className="w-3 rounded-t bg-slate-100 dark:bg-slate-800"
                          style={{ height: '100%', display: 'flex', alignItems: 'flex-end' }}
                        >
                          <div
                            className="w-full rounded-t transition-[height]"
                            style={{ height: `${Math.max(count ? heightPct : 0, 0)}%`, backgroundColor: STATUS_COLORS[status].light }}
                            title={`${status}: ${count}`}
                          />
                        </div>
                      )
                    })}
                  </div>
                  <span className="text-xs text-slate-500">{label}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
