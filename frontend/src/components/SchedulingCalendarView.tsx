import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api'
import { LayoutList, CalendarDays } from 'lucide-react'
import MonthCalendar, { type CalendarEvent } from './MonthCalendar'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'

type ScheduleEntry = {
  id: number
  reference_no?: string
  assign_date?: string
  assign_to_employee_name?: string
  status?: string
  maintenance_type_name?: string
  frequency_name?: string
  equipment_name?: string
  cell_name?: string
}

const FREQUENCY_COLORS: Record<string, string> = {
  Daily: 'bg-emerald-500',
  Weekly: 'bg-amber-500',
  Monthly: 'bg-blue-500',
  Yearly: 'bg-purple-500',
}

type Props = {
  title: string
  description: string
  scopeToEmployeeId?: number | null
}

const pad = (n: number) => String(n).padStart(2, '0')

export default function SchedulingCalendarView({ title, description, scopeToEmployeeId }: Props) {
  const [entries, setEntries] = useState<ScheduleEntry[]>([])
  const [loading, setLoading] = useState(false)
  // Distinct from `loading`: months with zero scheduled entries are common, so gating the
  // full-page loading state on `entries.length === 0` would flip back to it on every empty-month
  // fetch and unmount MonthCalendar mid-navigation, resetting its cursor back to today each time.
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [message, setMessage] = useState('')
  const [view, setView] = useState<'list' | 'calendar'>('calendar')
  // Calendar view is scoped to the visible month (with a week of padding on each side so
  // spillover days from the neighboring month still show) - fetching the whole table isn't
  // practical (8,000+ rows), and a flat "most recent 500" fetch would miss whatever month the
  // user actually navigates to. List view has no month scope, so it always fetches everything.
  const [visibleRange, setVisibleRange] = useState<{ from: string; to: string } | null>(null)

  const loadEntries = async (range: { from: string; to: string } | null) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (scopeToEmployeeId) params.set('assign_to_employee_id', String(scopeToEmployeeId))
      if (range) {
        params.set('date_from', range.from)
        params.set('date_to', range.to)
      }
      const qs = params.toString()
      const res = await apiFetch(`/api/masters/equipment-scheduling${qs ? `?${qs}` : ''}`)
      setEntries(await res.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
      setHasLoadedOnce(true)
    }
  }

  useEffect(() => {
    loadEntries(view === 'calendar' ? visibleRange : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeToEmployeeId, view, visibleRange])

  const handleMonthChange = (year: number, month: number) => {
    const from = new Date(year, month, 1)
    from.setDate(from.getDate() - 7)
    const to = new Date(year, month + 1, 0)
    to.setDate(to.getDate() + 7)
    setVisibleRange({ from: `${from.getFullYear()}-${pad(from.getMonth() + 1)}-${pad(from.getDate())}`, to: `${to.getFullYear()}-${pad(to.getMonth() + 1)}-${pad(to.getDate())}` })
  }

  const events: CalendarEvent[] = useMemo(() => entries
    .filter((e) => e.assign_date)
    .map((e) => ({
      id: e.id,
      date: e.assign_date as string,
      title: `${e.reference_no || ''} ${e.equipment_name || ''}`.trim(),
      colorClass: FREQUENCY_COLORS[e.frequency_name || ''] || 'bg-slate-500',
    })), [entries])

  const handleEventDrop = async (id: number, newDate: string) => {
    setMessage('')
    try {
      const res = await apiFetch(`/api/masters/equipment-scheduling/${id}/reschedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assign_date: newDate }),
      })
      if (!res.ok) {
        setMessage('Unable to reschedule entry')
        return
      }
      setMessage('Entry rescheduled')
      loadEntries(view === 'calendar' ? visibleRange : null)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(entries, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="text-sm text-slate-500">{description}</p>
        </div>
        <div className="flex gap-2 rounded-lg border border-slate-200 p-1">
          <button
            onClick={() => setView('list')}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${view === 'list' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
          >
            <LayoutList size={14} />
            List
          </button>
          <button
            onClick={() => setView('calendar')}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium ${view === 'calendar' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
          >
            <CalendarDays size={14} />
            Calendar
          </button>
        </div>
      </div>

      {message ? <p className="text-sm text-slate-600">{message}</p> : null}

      {loading && !hasLoadedOnce ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : view === 'calendar' ? (
        <div className={loading ? 'opacity-60 transition-opacity' : ''}>
          <p className="mb-2 text-xs text-slate-400">Drag an entry onto another day to reschedule it.</p>
          <MonthCalendar events={events} onEventDrop={handleEventDrop} onMonthChange={handleMonthChange} />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Reference No</th>
                  <th className="px-3 py-2">Equipment</th>
                  <th className="px-3 py-2">Cell</th>
                  <th className="px-3 py-2">Maint. Type</th>
                  <th className="px-3 py-2">Frequency</th>
                  <th className="px-3 py-2">Assign Date</th>
                  <th className="px-3 py-2">Assigned To</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.reference_no || '-'}</td>
                    <td className="px-3 py-2">{item.equipment_name || '-'}</td>
                    <td className="px-3 py-2">{item.cell_name || '-'}</td>
                    <td className="px-3 py-2">{item.maintenance_type_name || '-'}</td>
                    <td className="px-3 py-2">{item.frequency_name || '-'}</td>
                    <td className="px-3 py-2">{item.assign_date ? item.assign_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{item.assign_to_employee_name || '-'}</td>
                    <td className="px-3 py-2">{item.status || '-'}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={8} className="px-3 py-4 text-slate-500">No scheduled entries found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        </div>
      )}
    </div>
  )
}
