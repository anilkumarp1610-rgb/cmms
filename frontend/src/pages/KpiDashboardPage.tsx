import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { ChevronRight, Settings } from 'lucide-react'
import Breadcrumbs from '../components/Breadcrumbs'

type Level = 'department' | 'subdepartment' | 'cell' | 'equipment'

type Row = {
  name: string
  down_time: number
  occurrence: number
  total_run_hrs: number
  mttr: number
  mtbf: number
  bd_percent: number
}

type TrendPoint = {
  year: number
  month_name?: string
  month_num: number
  down_time: number
  occurrence: number
  total_run_hrs: number
  mttr: number
  mtbf: number
  bd_percent: number
}

const LEVEL_LABEL: Record<Level, string> = {
  department: 'Department',
  subdepartment: 'Sub Department',
  cell: 'Cell',
  equipment: 'Equipment',
}
const NEXT_LEVEL: Record<Level, Level | null> = {
  department: 'subdepartment',
  subdepartment: 'cell',
  cell: 'equipment',
  equipment: null,
}

const METRIC_COLOR = '#2a78d6'

function fmt(n: number, decimals = 1) {
  return Number.isFinite(n) ? n.toFixed(decimals) : '-'
}

function TrendChart({ title, unit, points, valueKey }: { title: string; unit: string; points: TrendPoint[]; valueKey: 'mttr' | 'mtbf' | 'bd_percent' }) {
  const max = Math.max(1, ...points.map((p) => Number(p[valueKey]) || 0))
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="mb-3 text-sm font-semibold text-slate-700">{title} <span className="text-xs font-normal text-slate-400">({unit})</span></h3>
      {points.length ? (
        <div className="flex items-end gap-1.5 overflow-x-auto" style={{ height: 140 }}>
          {points.map((p, idx) => {
            const value = Number(p[valueKey]) || 0
            const heightPct = (value / max) * 100
            return (
              <div key={idx} className="flex min-w-[36px] flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] text-slate-400">{fmt(value)}</span>
                <div className="flex h-[90px] w-full items-end">
                  <div className="w-full rounded-t" style={{ height: `${Math.max(heightPct, 2)}%`, backgroundColor: METRIC_COLOR }} title={`${p.month_name || p.month_num}/${p.year}: ${fmt(value)}`} />
                </div>
                <span className="text-[10px] text-slate-500">{(p.month_name || String(p.month_num)).slice(0, 3)}</span>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="text-sm text-slate-500">No data for this scope.</p>
      )}
    </div>
  )
}

export default function KpiDashboardPage() {
  const [years, setYears] = useState<number[]>([])
  const [year, setYear] = useState<string>('')
  const [department, setDepartment] = useState('')
  const [subdepartment, setSubdepartment] = useState('')
  const [cell, setCell] = useState('')

  const [rows, setRows] = useState<Row[]>([])
  const [trend, setTrend] = useState<TrendPoint[]>([])
  const [loading, setLoading] = useState(false)

  const level: Level = !department ? 'department' : !subdepartment ? 'subdepartment' : !cell ? 'cell' : 'equipment'

  useEffect(() => {
    apiFetch('/api/masters/kpi-dashboard/years')
      .then((res) => res.json())
      .then((data: number[]) => {
        setYears(data)
        const realYears = data.filter((y) => y <= new Date().getFullYear())
        if (realYears.length) setYear(String(Math.max(...realYears)))
      })
      .catch(() => setYears([]))
  }, [])

  const scopeParams = useMemo(() => {
    const params = new URLSearchParams()
    if (department) params.set('department', department)
    if (subdepartment) params.set('subdepartment', subdepartment)
    if (cell) params.set('cell', cell)
    if (year) params.set('year', year)
    return params
  }, [department, subdepartment, cell, year])

  const loadRows = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams(scopeParams)
      params.set('level', level)
      const res = await apiFetch(`/api/masters/kpi-dashboard?${params.toString()}`)
      setRows(await res.json())
    } catch (error) {
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  const loadTrend = async () => {
    try {
      const params = new URLSearchParams(scopeParams)
      params.set('level', level)
      const res = await apiFetch(`/api/masters/kpi-dashboard/trend?${params.toString()}`)
      setTrend(await res.json())
    } catch (error) {
      setTrend([])
    }
  }

  useEffect(() => {
    loadRows()
    loadTrend()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [department, subdepartment, cell, year])

  const totals = useMemo(() => {
    const downTime = rows.reduce((sum, r) => sum + (Number(r.down_time) || 0), 0)
    const occurrence = rows.reduce((sum, r) => sum + (Number(r.occurrence) || 0), 0)
    const runHrs = rows.reduce((sum, r) => sum + (Number(r.total_run_hrs) || 0), 0)
    const mttr = occurrence > 0 ? downTime / occurrence : downTime
    const mtbf = occurrence > 0 ? ((runHrs * 60 - downTime) / occurrence) / 60 : runHrs
    const bdPercent = downTime > 0 && runHrs > 0 ? (downTime / (runHrs * 60)) * 100 : 0
    return { downTime, occurrence, runHrs, mttr, mtbf, bdPercent }
  }, [rows])

  const drillInto = (name: string) => {
    if (level === 'department') setDepartment(name)
    else if (level === 'subdepartment') setSubdepartment(name)
    else if (level === 'cell') setCell(name)
  }

  const resetTo = (target: Level | 'root') => {
    if (target === 'root') { setDepartment(''); setSubdepartment(''); setCell('') }
    else if (target === 'department') { setSubdepartment(''); setCell('') }
    else if (target === 'subdepartment') { setCell('') }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'KPI Dashboard' }]} />
          <h1 className="text-2xl font-semibold">Breakdown KPI Dashboard</h1>
          <p className="text-sm text-slate-500">MTTR / MTBF / Breakdown % computed from Run Hours and Breakdown occurrences, drill down by hierarchy.</p>
        </div>
        <div className="flex items-end gap-2">
          <Link to="/kpi-dashboard/setup" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Settings size={16} />
            Setup
          </Link>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Year</span>
            <select className="rounded-lg border border-slate-200 px-3 py-2" value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">All Years</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
        </div>
      </div>

      <nav className="flex items-center gap-1.5 text-sm text-slate-500">
        <button onClick={() => resetTo('root')} className={`hover:underline ${level === 'department' ? 'font-medium text-slate-900' : ''}`}>All Departments</button>
        {department ? (
          <>
            <ChevronRight size={14} />
            <button onClick={() => resetTo('department')} className={`hover:underline ${level === 'subdepartment' ? 'font-medium text-slate-900' : ''}`}>{department}</button>
          </>
        ) : null}
        {subdepartment ? (
          <>
            <ChevronRight size={14} />
            <button onClick={() => resetTo('subdepartment')} className={`hover:underline ${level === 'cell' ? 'font-medium text-slate-900' : ''}`}>{subdepartment}</button>
          </>
        ) : null}
        {cell ? (
          <>
            <ChevronRight size={14} />
            <span className="font-medium text-slate-900">{cell}</span>
          </>
        ) : null}
      </nav>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">MTTR (Mean Time To Repair)</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{fmt(totals.mttr)} <span className="text-sm font-normal text-slate-400">min</span></p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">MTBF (Mean Time Between Failures)</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{fmt(totals.mtbf)} <span className="text-sm font-normal text-slate-400">hrs</span></p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Breakdown %</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{fmt(totals.bdPercent, 2)} <span className="text-sm font-normal text-slate-400">%</span></p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">{LEVEL_LABEL[level]} Breakdown</h3>
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : !rows.length ? (
          <p className="text-sm text-slate-500">No data found for this scope.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">{LEVEL_LABEL[level]}</th>
                  <th className="px-3 py-2">Run Hrs</th>
                  <th className="px-3 py-2">Down Time (min)</th>
                  <th className="px-3 py-2">Occurrences</th>
                  <th className="px-3 py-2">MTTR</th>
                  <th className="px-3 py-2">MTBF</th>
                  <th className="px-3 py-2">BD %</th>
                  {NEXT_LEVEL[level] ? <th className="px-3 py-2"></th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.name}
                    className={`border-b border-slate-100 ${NEXT_LEVEL[level] ? 'cursor-pointer hover:bg-slate-50' : ''}`}
                    onClick={() => NEXT_LEVEL[level] && drillInto(r.name)}
                  >
                    <td className="px-3 py-2 font-medium text-slate-800">{r.name}</td>
                    <td className="px-3 py-2">{fmt(r.total_run_hrs)}</td>
                    <td className="px-3 py-2">{r.down_time}</td>
                    <td className="px-3 py-2">{r.occurrence}</td>
                    <td className="px-3 py-2">{fmt(r.mttr)}</td>
                    <td className="px-3 py-2">{fmt(r.mtbf)}</td>
                    <td className="px-3 py-2">{fmt(r.bd_percent, 2)}</td>
                    {NEXT_LEVEL[level] ? <td className="px-3 py-2 text-slate-400"><ChevronRight size={14} /></td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <TrendChart title="MTTR Trend" unit="min" points={trend} valueKey="mttr" />
        <TrendChart title="MTBF Trend" unit="hrs" points={trend} valueKey="mtbf" />
        <TrendChart title="Breakdown % Trend" unit="%" points={trend} valueKey="bd_percent" />
      </div>
    </div>
  )
}
