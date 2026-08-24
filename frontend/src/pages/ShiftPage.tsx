import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type Plant = { id: number; plant_name?: string; plant_code?: string }
type Shift = { id: number; shift_name?: string; shift_code?: string; shift_start?: string; shift_end?: string; plant_id?: number; plant_name?: string; status?: string }

const emptyForm = { shift_name: '', shift_code: '', shift_start: '', shift_end: '', plant_id: '', status: 'Active' }

export default function ShiftPage() {
  const [searchParams] = useSearchParams()
  const scopedPlantId = searchParams.get('plant_id')

  const [shifts, setShifts] = useState<Shift[]>([])
  const [plants, setPlants] = useState<Plant[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const loadData = async () => {
    setLoading(true)
    try {
      const [shiftsRes, plantsRes] = await Promise.all([
        apiFetch('/api/masters/shifts'),
        apiFetch('/api/masters/plants'),
      ])
      const [shiftsData, plantsData] = await Promise.all([shiftsRes.json(), plantsRes.json()])
      setShifts(shiftsData)
      setPlants(plantsData)
    } catch (error) {
      setShifts([])
      setPlants([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const scopedPlant = plants.find((plant) => String(plant.id) === scopedPlantId)
  const visibleShifts = shifts.filter((shift) => {
    if (scopedPlantId && String(shift.plant_id) !== scopedPlantId) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [shift.shift_code, shift.shift_name, shift.plant_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(visibleShifts, 25)

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, plant_id: scopedPlantId || '' })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      plant_id: form.plant_id ? Number(form.plant_id) : null,
    }

    const url = editingId ? `/api/masters/shifts/${editingId}` : '/api/masters/shifts'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save shift')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (shift: Shift) => {
    setEditingId(shift.id)
    setForm({
      shift_name: shift.shift_name || '',
      shift_code: shift.shift_code || '',
      shift_start: shift.shift_start || '',
      shift_end: shift.shift_end || '',
      plant_id: shift.plant_id ? String(shift.plant_id) : '',
      status: shift.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/shifts/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete shift')
        return
      }
      setMessage('Shift deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {scopedPlantId ? (
            <Link to="/masters/plants" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <ArrowLeft size={14} />
              Back to Plants
            </Link>
          ) : null}
          <h1 className="text-2xl font-semibold">
            {scopedPlant ? `Shifts — ${scopedPlant.plant_name}` : 'Shift Master'}
          </h1>
          <p className="text-sm text-slate-500">Manage work shift timings by plant.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Shift
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search shift"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Start</th>
                  <th className="px-3 py-2">End</th>
                  <th className="px-3 py-2">Plant</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((shift) => (
                  <tr key={shift.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{shift.shift_code || '-'}</td>
                    <td className="px-3 py-2">{shift.shift_name || '-'}</td>
                    <td className="px-3 py-2">{shift.shift_start || '-'}</td>
                    <td className="px-3 py-2">{shift.shift_end || '-'}</td>
                    <td className="px-3 py-2">{shift.plant_name || '-'}</td>
                    <td className="px-3 py-2">{shift.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(shift)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(shift.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No shifts found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Shift' : 'New Shift'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Shift Code" value={form.shift_code} onChange={(e) => setForm({ ...form, shift_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Shift Name" value={form.shift_name} onChange={(e) => setForm({ ...form, shift_name: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Start Time</span>
                  <input type="time" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.shift_start} onChange={(e) => setForm({ ...form, shift_start: e.target.value })} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">End Time</span>
                  <input type="time" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.shift_end} onChange={(e) => setForm({ ...form, shift_end: e.target.value })} />
                </label>
              </div>
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.plant_id} onChange={(e) => setForm({ ...form, plant_id: e.target.value })}>
                <option value="">Select Plant</option>
                {plants.map((plant) => <option key={plant.id} value={plant.id}>{plant.plant_name || plant.plant_code}</option>)}
              </select>
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Shift'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
