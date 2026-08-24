import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { useNavigate } from 'react-router-dom'
import { Pencil, Search, Settings } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'

type Company = {
  id: number
  company_name?: string
  address?: string
  pincode?: string
  email?: string
  telephone?: string
  site?: string
  city_id?: number
  city_name?: string
  state_id?: number
  state_name?: string
  status?: string
}

type State = { id: number; name: string; code: string }
type City = { id: number; name: string }

export default function CompanyPage() {
  const navigate = useNavigate()
  const [companies, setCompanies] = useState<Company[]>([])
  const [states, setStates] = useState<State[]>([])
  const [cities, setCities] = useState<City[]>([])
  const [loading, setLoading] = useState(false)
  const [editingCompany, setEditingCompany] = useState<Company | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState({ address: '', pincode: '', email: '', telephone: '', site: '', state_id: '', city_id: '' })
  const [message, setMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')

  const filteredCompanies = companies.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.company_name, item.city_name, item.state_name, item.pincode].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredCompanies, 25)

  const loadCompanies = async () => {
    setLoading(true)
    try {
      const response = await apiFetch('/api/masters/companies')
      const data = await response.json()
      setCompanies(data)
    } catch (error) {
      setCompanies([])
    } finally {
      setLoading(false)
    }
  }

  const loadStates = async () => {
    try {
      const response = await apiFetch('/api/masters/geo/states')
      const data = await response.json()
      setStates(data)
    } catch (error) {
      setStates([])
    }
  }

  const loadCities = async (stateId: string) => {
    if (!stateId) {
      setCities([])
      return
    }
    try {
      const response = await apiFetch(`/api/masters/geo/cities?state_id=${stateId}`)
      const data = await response.json()
      setCities(data)
    } catch (error) {
      setCities([])
    }
  }

  useEffect(() => {
    loadCompanies()
    loadStates()
  }, [])

  const handleEdit = async (company: Company) => {
    setEditingCompany(company)
    setMessage('')
    setForm({
      address: company.address || '',
      pincode: company.pincode || '',
      email: company.email || '',
      telephone: company.telephone || '',
      site: company.site || '',
      state_id: company.state_id ? String(company.state_id) : '',
      city_id: company.city_id ? String(company.city_id) : '',
    })
    if (company.state_id) {
      await loadCities(String(company.state_id))
    } else {
      setCities([])
    }
    setDialogOpen(true)
  }

  const handleStateChange = async (stateId: string) => {
    setForm({ ...form, state_id: stateId, city_id: '' })
    await loadCities(stateId)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingCompany) return
    setMessage('')

    const payload = {
      address: form.address,
      pincode: form.pincode,
      email: form.email,
      telephone: form.telephone,
      site: form.site,
      city_id: form.city_id ? Number(form.city_id) : null,
    }

    try {
      const response = await apiFetch(`/api/masters/companies/${editingCompany.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        setMessage('Unable to save company')
        return
      }

      setDialogOpen(false)
      loadCompanies()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Company Master</h1>
          <p className="text-sm text-slate-500">Manage your companies and associated hierarchy.</p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search company"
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
                  <th className="px-3 py-2">City</th>
                  <th className="px-3 py-2">State</th>
                  <th className="px-3 py-2">Pincode</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((company) => (
                  <tr key={company.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{company.company_name || '-'}</td>
                    <td className="px-3 py-2">{company.city_name || '-'}</td>
                    <td className="px-3 py-2">{company.state_name || '-'}</td>
                    <td className="px-3 py-2">{company.pincode || '-'}</td>
                    <td className="px-3 py-2">{company.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(company)} className="rounded bg-slate-100 p-2">
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => navigate(`/masters/plants?company_id=${company.id}`)}
                          className="rounded bg-slate-100 p-2"
                          title="Configure plants"
                        >
                          <Settings size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-slate-500">No companies found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          {editingCompany ? (
            <form onSubmit={handleSubmit}>
              <DialogHeader>
                <DialogTitle>{editingCompany.company_name}</DialogTitle>
                <span className="text-xs text-slate-500">Status: {editingCompany.status || 'Active'}</span>
              </DialogHeader>
              <div className="space-y-3">
                <textarea
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  placeholder="Address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={form.state_id}
                  onChange={(e) => handleStateChange(e.target.value)}
                >
                  <option value="">Select State</option>
                  {states.map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}
                </select>
                <select
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  value={form.city_id}
                  onChange={(e) => setForm({ ...form, city_id: e.target.value })}
                  disabled={!form.state_id}
                >
                  <option value="">Select City</option>
                  {cities.map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
                </select>
                <input
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  placeholder="Pincode"
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                />
                <input
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  placeholder="Email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                <input
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  placeholder="Telephone"
                  value={form.telephone}
                  onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                />
                <input
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                  placeholder="Site"
                  value={form.site}
                  onChange={(e) => setForm({ ...form, site: e.target.value })}
                />
              </div>
              {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
              <DialogFooter>
                <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
                  Save Changes
                </button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
