import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'
import { useSortableData } from '../hooks/useSortableData'
import SortableHeader from '../components/SortableHeader'

type Currency = { id: number; country?: string; code?: string }
type CurrencyRate = { id: number; currency_id?: number; country?: string; code?: string; currency_rate?: number; status?: string }

const emptyForm = { currency_id: '', currency_rate: '', status: 'Active' }

export default function CurrencyRatePage() {
  const [rates, setRates] = useState<CurrencyRate[]>([])
  const [availableCurrencies, setAvailableCurrencies] = useState<Currency[]>([])
  const [allCurrencies, setAllCurrencies] = useState<Currency[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [currencyOptions, setCurrencyOptions] = useState<Currency[]>([])
  const [searchTerm, setSearchTerm] = useState('')

  const filteredRates = rates.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.country, item.code].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { sorted, sortKey, sortDirection, toggleSort } = useSortableData(filteredRates)
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sorted, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [ratesRes, availableRes, allRes] = await Promise.all([
        apiFetch('/api/masters/currency-rates'),
        apiFetch('/api/masters/currency-rates/available-currencies'),
        apiFetch('/api/masters/currency-rates/all-currencies'),
      ])
      const [ratesData, availableData, allData] = await Promise.all([ratesRes.json(), availableRes.json(), allRes.json()])
      setRates(ratesData)
      setAvailableCurrencies(availableData)
      setAllCurrencies(allData)
    } catch (error) {
      setRates([])
      setAvailableCurrencies([])
      setAllCurrencies([])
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
    setCurrencyOptions(availableCurrencies)
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      currency_id: form.currency_id ? Number(form.currency_id) : null,
      currency_rate: form.currency_rate ? Number(form.currency_rate) : null,
      status: form.status,
    }

    const url = editingId ? `/api/masters/currency-rates/${editingId}` : '/api/masters/currency-rates'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save currency rate')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (item: CurrencyRate) => {
    setEditingId(item.id)
    setForm({
      currency_id: item.currency_id ? String(item.currency_id) : '',
      currency_rate: item.currency_rate !== undefined && item.currency_rate !== null ? String(item.currency_rate) : '',
      status: item.status || 'Active',
    })
    setCurrencyOptions(allCurrencies)
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/currency-rates/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete currency rate')
        return
      }
      setMessage('Currency rate deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'PR-PO Module', to: '/masters/prpo' }, { label: 'Currency Exg. Rate' }]} />
          <h1 className="text-2xl font-semibold">Currency Exg. Rate</h1>
          <p className="text-sm text-slate-500">Manage exchange rates used to value purchases in foreign currency.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Currency Rate
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search currency"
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
                  <SortableHeader label="Country" active={sortKey === 'country'} direction={sortDirection} onClick={() => toggleSort('country')} />
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Rate</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.country || '-'}</td>
                    <td className="px-3 py-2">{item.code || '-'}</td>
                    <td className="px-3 py-2">{item.currency_rate ?? '-'}</td>
                    <td className="px-3 py-2">{item.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="px-3 py-4 text-slate-500">No currency rates found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Currency Rate' : 'New Currency Rate'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.currency_id} onChange={(e) => setForm({ ...form, currency_id: e.target.value })}>
                <option value="">Select Currency</option>
                {currencyOptions.map((c) => <option key={c.id} value={c.id}>{c.country} ({c.code})</option>)}
              </select>
              <input required type="number" step="any" className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Currency Rate" value={form.currency_rate} onChange={(e) => setForm({ ...form, currency_rate: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Currency Rate'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
