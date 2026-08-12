import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, BriefcaseBusiness, Pencil, Plus, Search, Settings, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'

type Company = { id: number; company_name?: string }
type Plant = { id: number; plant_name?: string; plant_code?: string; company_id?: number; status?: string }

const emptyForm = { plant_code: '', plant_name: '', company_id: '', status: 'Active' }

export default function PlantPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const scopedCompanyId = searchParams.get('company_id')

  const [plants, setPlants] = useState<Plant[]>([])
  const [companies, setCompanies] = useState<Company[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)

  const loadData = async () => {
    setLoading(true)
    try {
      const [plantsRes, companiesRes] = await Promise.all([
        apiFetch('/api/masters/plants'),
        apiFetch('/api/masters/companies'),
      ])
      const [plantsData, companiesData] = await Promise.all([plantsRes.json(), companiesRes.json()])
      setPlants(plantsData)
      setCompanies(companiesData)
    } catch (error) {
      setPlants([])
      setCompanies([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const scopedCompany = companies.find((company) => String(company.id) === scopedCompanyId)
  const visiblePlants = scopedCompanyId ? plants.filter((plant) => String(plant.company_id) === scopedCompanyId) : plants
  const { page, setPage, totalPages, pageItems, total, pageSize } = usePagination(visiblePlants, 25)

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...emptyForm, company_id: scopedCompanyId || '' })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      company_id: form.company_id ? Number(form.company_id) : null,
    }

    const url = editingId ? `/api/masters/plants/${editingId}` : '/api/masters/plants'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save plant')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (plant: Plant) => {
    setEditingId(plant.id)
    setForm({
      plant_code: plant.plant_code || '',
      plant_name: plant.plant_name || '',
      company_id: plant.company_id ? String(plant.company_id) : '',
      status: plant.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/plants/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete plant')
        return
      }
      setMessage('Plant deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {scopedCompanyId ? (
            <Link to="/masters/companies" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
              <ArrowLeft size={14} />
              Back to Companies
            </Link>
          ) : null}
          <h1 className="text-2xl font-semibold">
            {scopedCompany ? `Plants — ${scopedCompany.company_name}` : 'Plant Master'}
          </h1>
          <p className="text-sm text-slate-500">Manage plant locations and associated departments.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Plant
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input className="w-full outline-none" placeholder="Search plant" />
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
                  <th className="px-3 py-2">Company</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((plant) => (
                  <tr key={plant.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{plant.plant_code || '-'}</td>
                    <td className="px-3 py-2">{plant.plant_name || '-'}</td>
                    <td className="px-3 py-2">{companies.find((company) => company.id === plant.company_id)?.company_name || '-'}</td>
                    <td className="px-3 py-2">{plant.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(plant)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button
                          onClick={() => navigate(`/masters/departments?plant_id=${plant.id}`)}
                          className="rounded bg-slate-100 p-2"
                          title="Configure departments"
                        >
                          <BriefcaseBusiness size={14} />
                        </button>
                        <button
                          onClick={() => navigate(`/masters/shifts?plant_id=${plant.id}`)}
                          className="rounded bg-slate-100 p-2"
                          title="Configure shifts"
                        >
                          <Settings size={14} />
                        </button>
                        <button onClick={() => handleDelete(plant.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">{scopedCompany ? 'No plants found for this company.' : 'No plants found.'}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Plant' : 'New Plant'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Plant Code" value={form.plant_code} onChange={(e) => setForm({ ...form, plant_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Plant Name" value={form.plant_name} onChange={(e) => setForm({ ...form, plant_name: e.target.value })} />
              <select
                className="w-full rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-100 disabled:text-slate-500"
                value={form.company_id}
                onChange={(e) => setForm({ ...form, company_id: e.target.value })}
                disabled={Boolean(scopedCompanyId)}
              >
                <option value="">Select Company</option>
                {companies.map((company) => <option key={company.id} value={company.id}>{company.company_name}</option>)}
              </select>
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Plant'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
