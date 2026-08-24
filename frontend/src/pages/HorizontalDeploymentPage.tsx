import { Fragment, useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../lib/api'
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'

type Cell = { id: number; cell_name?: string }
type Equipment = { id: number; equipment_name?: string; cell_id?: number }
type Frequency = { id: number; name?: string }
type Week = { id: number; name?: string }
type MaintenanceType = { id: number; name?: string; code?: string }

type BatchEquipment = { id: number; reference_no?: string; equipment_id?: number; equipment_name?: string; status?: string; assign_date?: string }

type Batch = {
  id: number
  hd_date?: string
  hd_count?: number
  hd_status?: number
  cell_id?: number
  cell_name?: string
  frequency_id?: number
  frequency_name?: string
  base_ref_no?: string
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

const currentYear = new Date().getFullYear()

// Horizontal_Deployment.php - fans one corrective action out across multiple Equipment within a
// Cell in a single submission (one HD header + N Equipment_Scheduling assignment rows tagged to
// it). Distinct from BD_Monitor's "Schedule Follow-up" on Breakdown Entry, which is always tied
// to one specific breakdown - this form has no breakdown context at all.
export default function HorizontalDeploymentPage() {
  const [batches, setBatches] = useState<Batch[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [batchEquipment, setBatchEquipment] = useState<BatchEquipment[]>([])

  const [cells, setCells] = useState<Cell[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [frequencies, setFrequencies] = useState<Frequency[]>([])
  const [weeks, setWeeks] = useState<Week[]>([])
  const [maintenanceType, setMaintenanceType] = useState<MaintenanceType | null>(null)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [cellId, setCellId] = useState('')
  const [equipmentIds, setEquipmentIds] = useState<number[]>([])
  const [year, setYear] = useState(String(currentYear))
  const [weekId, setWeekId] = useState('')
  const [frequencyId, setFrequencyId] = useState('')
  const [plannedDate, setPlannedDate] = useState('')
  const [saving, setSaving] = useState(false)

  const loadBatches = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/horizontal-deployment')
      setBatches(await res.json())
    } catch (error) {
      setBatches([])
    } finally {
      setLoading(false)
    }
  }

  const loadWeeksForYear = async (y: string) => {
    if (!y) {
      setWeeks([])
      return
    }
    try {
      const res = await apiFetch(`/api/masters/calendar-weeks?year=${y}`)
      setWeeks(await res.json())
    } catch (error) {
      setWeeks([])
    }
  }

  useEffect(() => {
    loadBatches()
    Promise.all([
      apiFetch('/api/masters/cells'),
      apiFetch('/api/masters/equipment'),
      apiFetch('/api/masters/frequencies'),
      apiFetch('/api/masters/horizontal-deployment/maintenance-type'),
    ]).then(async ([cellRes, eqRes, freqRes, typeRes]) => {
      setCells(await cellRes.json())
      setEquipment(await eqRes.json())
      setFrequencies(await freqRes.json())
      setMaintenanceType(await typeRes.json())
    }).catch(() => {})
  }, [])

  const cellEquipment = useMemo(
    () => (cellId ? equipment.filter((e) => String(e.cell_id) === cellId) : []),
    [equipment, cellId]
  )

  const openCreate = () => {
    setCellId('')
    setEquipmentIds([])
    setYear(String(currentYear))
    setWeekId('')
    setFrequencyId('')
    setPlannedDate('')
    setMessage('')
    loadWeeksForYear(String(currentYear))
    setDialogOpen(true)
  }

  const toggleEquipment = (id: number) => {
    setEquipmentIds((prev) => (prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id]))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')
    if (!cellId || !equipmentIds.length || !weekId || !frequencyId || !plannedDate) {
      setMessage('Cell, at least one Equipment, Week, Frequency and Planned Date are required')
      return
    }
    setSaving(true)
    try {
      const response = await apiFetch('/api/masters/horizontal-deployment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cell_id: Number(cellId),
          equipment_ids: equipmentIds,
          year: Number(year),
          week_id: Number(weekId),
          frequency_id: Number(frequencyId),
          planned_date: plannedDate,
        }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to create horizontal deployment batch')
        return
      }
      setDialogOpen(false)
      loadBatches()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  const toggleExpand = async (batch: Batch) => {
    if (expandedId === batch.id) {
      setExpandedId(null)
      return
    }
    setExpandedId(batch.id)
    try {
      const res = await apiFetch(`/api/masters/horizontal-deployment/${batch.id}/equipment`)
      setBatchEquipment(await res.json())
    } catch (error) {
      setBatchEquipment([])
    }
  }

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(batches, 25)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Maintenance', to: '/breakdowns' }, { label: 'Horizontal Deployment' }]} />
          <h1 className="text-2xl font-semibold">Horizontal Deployment</h1>
          <p className="text-sm text-slate-500">Deploy the same corrective action across multiple equipment in a cell at once.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Deployment
        </button>
      </div>

      {message ? <p className="text-sm text-blue-600">{message}</p> : null}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2"></th>
                  <th className="px-3 py-2">Batch Date</th>
                  <th className="px-3 py-2">Cell</th>
                  <th className="px-3 py-2">Frequency</th>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Equipment Count</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((batch) => (
                  <Fragment key={batch.id}>
                    <tr className="cursor-pointer border-b border-slate-100 hover:bg-slate-50" onClick={() => toggleExpand(batch)}>
                      <td className="px-3 py-2">{expandedId === batch.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                      <td className="px-3 py-2">{batch.hd_date ? batch.hd_date.slice(0, 10) : '-'}</td>
                      <td className="px-3 py-2">{batch.cell_name || '-'}</td>
                      <td className="px-3 py-2">{batch.frequency_name || '-'}</td>
                      <td className="px-3 py-2">{batch.base_ref_no || '-'}</td>
                      <td className="px-3 py-2">{batch.hd_count ?? '-'}</td>
                    </tr>
                    {expandedId === batch.id ? (
                      <tr>
                        <td colSpan={6} className="bg-slate-50 px-3 py-3">
                          {batchEquipment.length ? (
                            <table className="min-w-full text-xs">
                              <thead>
                                <tr className="text-left text-slate-500">
                                  <th className="px-2 py-1">Reference</th>
                                  <th className="px-2 py-1">Equipment</th>
                                  <th className="px-2 py-1">Status</th>
                                  <th className="px-2 py-1">Assign Date</th>
                                </tr>
                              </thead>
                              <tbody>
                                {batchEquipment.map((be) => (
                                  <tr key={be.id} className="border-t border-slate-200">
                                    <td className="px-2 py-1">{be.reference_no}</td>
                                    <td className="px-2 py-1">{be.equipment_name}</td>
                                    <td className="px-2 py-1">{be.status}</td>
                                    <td className="px-2 py-1">{be.assign_date ? be.assign_date.slice(0, 10) : '-'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          ) : (
                            <p className="text-xs text-slate-400">No equipment found for this batch.</p>
                          )}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No horizontal deployment batches found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>New Horizontal Deployment {maintenanceType ? `(${maintenanceType.name})` : ''}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Cell">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={cellId} onChange={(e) => { setCellId(e.target.value); setEquipmentIds([]) }}>
                  <option value="">Select Cell</option>
                  {cells.map((c) => <option key={c.id} value={c.id}>{c.cell_name}</option>)}
                </select>
              </Field>
              <Field label="Frequency">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={frequencyId} onChange={(e) => setFrequencyId(e.target.value)}>
                  <option value="">Select Frequency</option>
                  {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Year">
                <input
                  type="number"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={year}
                  onChange={(e) => { setYear(e.target.value); setWeekId(''); loadWeeksForYear(e.target.value) }}
                />
              </Field>
              <Field label="Week">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={weekId} onChange={(e) => setWeekId(e.target.value)}>
                  <option value="">Select Week</option>
                  {weeks.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </Field>
              <div className="col-span-2">
                <Field label="Planned Date">
                  <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={plannedDate} onChange={(e) => setPlannedDate(e.target.value)} />
                </Field>
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-sm font-medium text-slate-700">Equipment (select all that apply)</p>
              {!cellId ? (
                <p className="text-xs text-slate-400">Select a Cell first.</p>
              ) : !cellEquipment.length ? (
                <p className="text-xs text-slate-400">No equipment found in this cell.</p>
              ) : (
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
                  {cellEquipment.map((eq) => (
                    <label key={eq.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-slate-50">
                      <input type="checkbox" checked={equipmentIds.includes(eq.id)} onChange={() => toggleEquipment(eq.id)} />
                      {eq.equipment_name}
                    </label>
                  ))}
                </div>
              )}
              {equipmentIds.length ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {equipmentIds.map((id) => {
                    const eq = cellEquipment.find((e) => e.id === id)
                    return (
                      <span key={id} className="flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-xs text-blue-700">
                        {eq?.equipment_name}
                        <button type="button" onClick={() => toggleEquipment(id)}><X size={10} /></button>
                      </span>
                    )
                  })}
                </div>
              ) : null}
            </div>

            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                {saving ? 'Saving...' : 'Deploy'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
