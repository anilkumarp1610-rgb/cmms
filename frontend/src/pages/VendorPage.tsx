import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link } from 'react-router-dom'
import { Boxes, Filter, Pencil, Plus, Search, Settings } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'
import VendorItemMappingDialog from '../components/VendorItemMappingDialog'
import { useSortableData } from '../hooks/useSortableData'
import SortableHeader from '../components/SortableHeader'

type VendorType = { id: number; vendor_type_name?: string }
type VendorCategory = { id: number; vendor_category_name?: string }
type VendorRating = { id: number; vendor_rating_name?: string }
type Country = { id: number; name?: string }
type State = { id: number; name?: string }
type City = { id: number; name?: string }

type Vendor = {
  id: number
  vendor_name?: string
  vendor_code?: string
  address?: string
  email?: string
  contact?: string
  fax?: string
  category_id?: number; category_name?: string
  type_id?: number; type_name?: string
  rating_id?: number; rating_name?: string
  country_id?: number; country_name?: string
  state_id?: number; state_name?: string
  city_id?: number; city_name?: string
  status?: string
  item_mapping_count?: number
}

const emptyForm = {
  vendor_name: '', vendor_code: '', address: '', email: '', contact: '', fax: '',
  category_id: '', type_id: '', rating_id: '', country_id: '', state_id: '', city_id: '',
  status: 'Active',
}

const emptyFilters = { category_id: '', type_id: '', rating_id: '', status: '' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function VendorPage() {
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [types, setTypes] = useState<VendorType[]>([])
  const [categories, setCategories] = useState<VendorCategory[]>([])
  const [ratings, setRatings] = useState<VendorRating[]>([])
  const [countries, setCountries] = useState<Country[]>([])
  const [states, setStates] = useState<State[]>([])
  const [cities, setCities] = useState<City[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)

  const [filterDialogOpen, setFilterDialogOpen] = useState(false)
  const [filters, setFilters] = useState(emptyFilters)
  const [draftFilters, setDraftFilters] = useState(emptyFilters)
  const [searchTerm, setSearchTerm] = useState('')
  const [itemMappingEntity, setItemMappingEntity] = useState<Vendor | null>(null)

  const loadData = async () => {
    setLoading(true)
    try {
      const [vendorsRes, typesRes, categoriesRes, ratingsRes, countriesRes, statesRes] = await Promise.all([
        apiFetch('/api/masters/vendors'),
        apiFetch('/api/masters/vendor-types'),
        apiFetch('/api/masters/vendor-categories'),
        apiFetch('/api/masters/vendor-ratings'),
        apiFetch('/api/masters/geo/countries'),
        apiFetch('/api/masters/geo/states'),
      ])
      setVendors(await vendorsRes.json())
      setTypes(await typesRes.json())
      setCategories(await categoriesRes.json())
      setRatings(await ratingsRes.json())
      setCountries(await countriesRes.json())
      setStates(await statesRes.json())
    } catch (error) {
      setVendors([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (!form.state_id) {
      setCities([])
      return
    }
    apiFetch(`/api/masters/geo/cities?state_id=${form.state_id}`)
      .then((res) => res.json())
      .then(setCities)
      .catch(() => setCities([]))
  }, [form.state_id])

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
      category_id: form.category_id ? Number(form.category_id) : null,
      type_id: form.type_id ? Number(form.type_id) : null,
      rating_id: form.rating_id ? Number(form.rating_id) : null,
      country_id: form.country_id ? Number(form.country_id) : null,
      state_id: form.state_id ? Number(form.state_id) : null,
      city_id: form.city_id ? Number(form.city_id) : null,
    }

    const url = editingId ? `/api/masters/vendors/${editingId}` : '/api/masters/vendors'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save vendor')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (vendor: Vendor) => {
    setEditingId(vendor.id)
    setForm({
      vendor_name: vendor.vendor_name || '',
      vendor_code: vendor.vendor_code || '',
      address: vendor.address || '',
      email: vendor.email || '',
      contact: vendor.contact || '',
      fax: vendor.fax || '',
      category_id: vendor.category_id ? String(vendor.category_id) : '',
      type_id: vendor.type_id ? String(vendor.type_id) : '',
      rating_id: vendor.rating_id ? String(vendor.rating_id) : '',
      country_id: vendor.country_id ? String(vendor.country_id) : '',
      state_id: vendor.state_id ? String(vendor.state_id) : '',
      city_id: vendor.city_id ? String(vendor.city_id) : '',
      status: vendor.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const filteredVendors = vendors.filter((vendor) => {
    if (filters.category_id && String(vendor.category_id) !== filters.category_id) return false
    if (filters.type_id && String(vendor.type_id) !== filters.type_id) return false
    if (filters.rating_id && String(vendor.rating_id) !== filters.rating_id) return false
    if (filters.status && (vendor.status || 'Active') !== filters.status) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [vendor.vendor_code, vendor.vendor_name, vendor.type_name, vendor.category_name, vendor.rating_name, vendor.city_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const activeFilterCount = Object.values(filters).filter(Boolean).length

  const openFilters = () => {
    setDraftFilters(filters)
    setFilterDialogOpen(true)
  }

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault()
    setFilters(draftFilters)
    setFilterDialogOpen(false)
  }

  const clearFilters = () => {
    setDraftFilters(emptyFilters)
    setFilters(emptyFilters)
    setFilterDialogOpen(false)
  }

  const { sorted: sortedVendors, sortKey, sortDirection, toggleSort } = useSortableData(filteredVendors)
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sortedVendors, 25)

  const handleToggleStatus = async (id: number, nextStatus: string) => {
    const prevStatus = vendors.find((v) => v.id === id)?.status || 'Active'
    setVendors((prev) => prev.map((v) => (v.id === id ? { ...v, status: nextStatus } : v)))
    try {
      const response = await apiFetch(`/api/masters/vendors/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      if (!response.ok) {
        setVendors((prev) => prev.map((v) => (v.id === id ? { ...v, status: prevStatus } : v)))
        setMessage('Unable to update status')
      }
    } catch (error) {
      setVendors((prev) => prev.map((v) => (v.id === id ? { ...v, status: prevStatus } : v)))
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Vendor Master</h1>
          <p className="text-sm text-slate-500">Manage vendors and their classification.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={openFilters} className="relative flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Filter size={16} />
            Filter
            {activeFilterCount ? (
              <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-xs text-white">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
          <Link to="/masters/vendors/setup" className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <Settings size={16} />
            Setup
          </Link>
          <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            <Plus size={16} />
            New Vendor
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search vendor"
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
                  <SortableHeader label="Code" active={sortKey === 'vendor_code'} direction={sortDirection} onClick={() => toggleSort('vendor_code')} />
                  <SortableHeader label="Name" active={sortKey === 'vendor_name'} direction={sortDirection} onClick={() => toggleSort('vendor_name')} />
                  <SortableHeader label="Type" active={sortKey === 'type_name'} direction={sortDirection} onClick={() => toggleSort('type_name')} />
                  <SortableHeader label="Category" active={sortKey === 'category_name'} direction={sortDirection} onClick={() => toggleSort('category_name')} />
                  <SortableHeader label="Rating" active={sortKey === 'rating_name'} direction={sortDirection} onClick={() => toggleSort('rating_name')} />
                  <SortableHeader label="City" active={sortKey === 'city_name'} direction={sortDirection} onClick={() => toggleSort('city_name')} />
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((vendor) => (
                  <tr key={vendor.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{vendor.vendor_code || '-'}</td>
                    <td className="px-3 py-2">{vendor.vendor_name || '-'}</td>
                    <td className="px-3 py-2">{vendor.type_name || '-'}</td>
                    <td className="px-3 py-2">{vendor.category_name || '-'}</td>
                    <td className="px-3 py-2">{vendor.rating_name || '-'}</td>
                    <td className="px-3 py-2">{vendor.city_name || '-'}</td>
                    <td className="px-3 py-2">
                      <StatusSwitch value={vendor.status || 'Active'} onChange={(value) => handleToggleStatus(vendor.id, value)} />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(vendor)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => setItemMappingEntity(vendor)} className="relative rounded bg-slate-100 p-2" title="Item mapping">
                          <Boxes size={14} />
                          {vendor.item_mapping_count ? (
                            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-medium text-white">
                              {vendor.item_mapping_count}
                            </span>
                          ) : null}
                        </button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={8} className="px-3 py-4 text-slate-500">No vendors found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={filterDialogOpen} onOpenChange={setFilterDialogOpen}>
        <DialogContent>
          <form onSubmit={applyFilters}>
            <DialogHeader>
              <DialogTitle>Filter Vendors</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Field label="Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.type_id} onChange={(e) => setDraftFilters({ ...draftFilters, type_id: e.target.value })}>
                  <option value="">All Types</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.vendor_type_name}</option>)}
                </select>
              </Field>
              <Field label="Category">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.category_id} onChange={(e) => setDraftFilters({ ...draftFilters, category_id: e.target.value })}>
                  <option value="">All Categories</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.vendor_category_name}</option>)}
                </select>
              </Field>
              <Field label="Rating">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.rating_id} onChange={(e) => setDraftFilters({ ...draftFilters, rating_id: e.target.value })}>
                  <option value="">All Ratings</option>
                  {ratings.map((r) => <option key={r.id} value={r.id}>{r.vendor_rating_name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={draftFilters.status} onChange={(e) => setDraftFilters({ ...draftFilters, status: e.target.value })}>
                  <option value="">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </Field>
            </div>
            <DialogFooter>
              <button type="button" onClick={clearFilters} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Clear</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Apply</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Vendor' : 'New Vendor'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Vendor Code">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.vendor_code} onChange={(e) => setForm({ ...form, vendor_code: e.target.value })} />
              </Field>
              <Field label="Vendor Name">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} />
              </Field>
              <Field label="Email">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </Field>
              <Field label="Contact">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
              </Field>
              <Field label="Fax">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.fax} onChange={(e) => setForm({ ...form, fax: e.target.value })} />
              </Field>
              <Field label="Type">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.type_id} onChange={(e) => setForm({ ...form, type_id: e.target.value })}>
                  <option value="">Select Type</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.vendor_type_name}</option>)}
                </select>
              </Field>
              <Field label="Category">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="">Select Category</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.vendor_category_name}</option>)}
                </select>
              </Field>
              <Field label="Rating">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.rating_id} onChange={(e) => setForm({ ...form, rating_id: e.target.value })}>
                  <option value="">Select Rating</option>
                  {ratings.map((r) => <option key={r.id} value={r.id}>{r.vendor_rating_name}</option>)}
                </select>
              </Field>
              <Field label="Country">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.country_id} onChange={(e) => setForm({ ...form, country_id: e.target.value, state_id: '', city_id: '' })}>
                  <option value="">Select Country</option>
                  {countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="State">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.state_id} onChange={(e) => setForm({ ...form, state_id: e.target.value, city_id: '' })}>
                  <option value="">Select State</option>
                  {states.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="City">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.city_id} onChange={(e) => setForm({ ...form, city_id: e.target.value })}>
                  <option value="">Select City</option>
                  {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
              </Field>
              <div className="sm:col-span-2 lg:col-span-3">
                <Field label="Address">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </Field>
              </div>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Vendor'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <VendorItemMappingDialog
        open={Boolean(itemMappingEntity)}
        onOpenChange={(open) => { if (!open) setItemMappingEntity(null) }}
        vendorId={itemMappingEntity?.id ?? null}
        title={`Items supplied by ${itemMappingEntity?.vendor_name || ''}`}
      />
    </div>
  )
}
