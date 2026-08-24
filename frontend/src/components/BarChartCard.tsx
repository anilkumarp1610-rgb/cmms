import { useMemo, useState } from 'react'
import { Table2, BarChart3 } from 'lucide-react'

export type BarDatum = { label: string; count: number }

type Props = {
  title: string
  data: BarDatum[]
  loading?: boolean
  maxBars?: number
}

// Single-series "compare magnitude by category" bars: one hue (the dataviz
// skill's validated categorical slot 1), no legend needed since the axis label
// already carries identity. Folds the long tail into "Other" past maxBars,
// same "token ceiling" rule as any categorical chart, and keeps a table view
// with the un-folded breakdown for the accessibility pass.
export default function BarChartCard({ title, data, loading, maxBars = 7 }: Props) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [hovered, setHovered] = useState<number | null>(null)

  const sorted = useMemo(() => [...data].sort((a, b) => b.count - a.count), [data])

  const chartRows = useMemo(() => {
    if (sorted.length <= maxBars) return sorted
    const head = sorted.slice(0, maxBars - 1)
    const otherCount = sorted.slice(maxBars - 1).reduce((sum, d) => sum + d.count, 0)
    return [...head, { label: 'Other', count: otherCount }]
  }, [sorted, maxBars])

  const maxCount = Math.max(1, ...chartRows.map((d) => d.count))
  const total = sorted.reduce((sum, d) => sum + d.count, 0)

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
        <button
          type="button"
          onClick={() => setView(view === 'chart' ? 'table' : 'chart')}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
          title={view === 'chart' ? 'View as table' : 'View as chart'}
        >
          {view === 'chart' ? <Table2 size={14} /> : <BarChart3 size={14} />}
          {view === 'chart' ? 'Table' : 'Chart'}
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : !sorted.length ? (
        <p className="text-sm text-slate-500">No data yet.</p>
      ) : view === 'table' ? (
        <div className="max-h-64 overflow-y-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                <th className="px-2 py-1.5">{title.replace(/ Wise Count$/i, '')}</th>
                <th className="px-2 py-1.5 text-right">Count</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => (
                <tr key={row.label} className="border-b border-slate-100 last:border-b-0">
                  <td className="px-2 py-1.5">{row.label}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-2">
          {chartRows.map((row, index) => {
            const pct = (row.count / maxCount) * 100
            const isHovered = hovered === index
            return (
              <div
                key={row.label}
                className="group relative flex items-center gap-2"
                onMouseEnter={() => setHovered(index)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(index)}
                onBlur={() => setHovered(null)}
                tabIndex={0}
                role="img"
                aria-label={`${row.label}: ${row.count} of ${total}`}
              >
                <span className="w-24 shrink-0 truncate text-xs text-slate-600" title={row.label}>
                  {row.label}
                </span>
                <span className="relative h-5 flex-1 rounded bg-slate-100">
                  <span
                    className={`absolute inset-y-0 left-0 rounded bg-[#2a78d6] transition-[width] dark:bg-[#3987e5] ${
                      isHovered ? 'brightness-110' : ''
                    }`}
                    style={{ width: `${Math.max(pct, 2)}%` }}
                  />
                </span>
                <span className="w-8 shrink-0 text-right text-xs font-medium tabular-nums text-slate-700">
                  {row.count}
                </span>

                {isHovered ? (
                  <div className="absolute -top-8 left-24 z-10 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs shadow-md">
                    <span className="font-semibold text-slate-900">{row.count}</span>
                    <span className="ml-1 text-slate-500">{row.label}</span>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
