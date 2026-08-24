import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'

type Station = { id: number; station_name?: string; assembly_line_id?: number; max_allowed?: number; min_skill?: number; status?: string }

const emptyForm = { station_name: '', assembly_line_id: '', max_allowed: '', min_skill: '', status: 'Active' }

export default function StationPage() {
  const [stations, setStations] = useState<Station[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredStations = stations.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.station_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredStations, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const stationsRes = await apiFetch('/api/masters/stations')
      setStations(await stationsRes.json())
    } catch (error) {
      setStations([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      assembly_line_id: form.assembly_line_id ? Number(form.assembly_line_id) : 0,
      max_allowed: form.max_allowed ? Number(form.max_allowed) : 0,
      min_skill: form.min_skill ? Number(form.min_skill) : 0,
    }

    const url = editingId ? `/api/masters/stations/${editingId}` : '/api/masters/stations'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save station')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (station: Station) => {
    setEditingId(station.id)
    setForm({
      station_name: station.station_name || '',
      assembly_line_id: station.assembly_line_id !== undefined ? String(station.assembly_line_id) : '',
      max_allowed: station.max_allowed !== undefined ? String(station.max_allowed) : '',
      min_skill: station.min_skill !== undefined ? String(station.min_skill) : '',
      status: station.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/stations/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete station')
        return
      }
      setMessage('Station deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Employees', to: '/masters/employees' }, { label: 'Setup', to: '/masters/employees/setup' }, { label: 'Station Master' }]} />
          <h1 className="text-2xl font-semibold">Station Master</h1>
          <p className="text-sm text-slate-500">Manage work stations used for employee assignment.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Station
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search station"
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
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Max Allowed</th>
                  <th className="px-3 py-2">Min Skill</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((station) => (
                  <tr key={station.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{station.station_name || '-'}</td>
                    <td className="px-3 py-2">{station.max_allowed ?? '-'}</td>
                    <td className="px-3 py-2">{station.min_skill ?? '-'}</td>
                    <td className="px-3 py-2">{station.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(station)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(station.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No stations found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Station' : 'New Station'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Station Name" value={form.station_name} onChange={(e) => setForm({ ...form, station_name: e.target.value })} />
              <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Assembly Line Id" value={form.assembly_line_id} onChange={(e) => setForm({ ...form, assembly_line_id: e.target.value })} />
              <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Max Allowed" value={form.max_allowed} onChange={(e) => setForm({ ...form, max_allowed: e.target.value })} />
              <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Min Skill" value={form.min_skill} onChange={(e) => setForm({ ...form, min_skill: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Station'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
