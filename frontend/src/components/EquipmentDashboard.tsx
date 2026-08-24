import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import BarChartCard, { type BarDatum } from './BarChartCard'

type DashboardStats = {
  total: number
  by_cell: BarDatum[]
  by_location: BarDatum[]
  by_type: BarDatum[]
  by_group: BarDatum[]
}

const empty: DashboardStats = { total: 0, by_cell: [], by_location: [], by_type: [], by_group: [] }

export default function EquipmentDashboard() {
  const [stats, setStats] = useState<DashboardStats>(empty)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    apiFetch('/api/masters/equipment/dashboard-stats')
      .then((res) => res.json())
      .then((data) => { if (!cancelled) setStats(data) })
      .catch(() => { if (!cancelled) setStats(empty) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm text-slate-500">Total Equipment</p>
        <p className="text-[48px] font-semibold leading-none text-slate-900">
          {loading ? '—' : stats.total.toLocaleString()}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <BarChartCard title="Cell Wise Count" data={stats.by_cell} loading={loading} />
        <BarChartCard title="Location Wise Count" data={stats.by_location} loading={loading} />
        <BarChartCard title="Type Wise Count" data={stats.by_type} loading={loading} />
        <BarChartCard title="Group Wise Count" data={stats.by_group} loading={loading} />
      </div>
    </div>
  )
}
