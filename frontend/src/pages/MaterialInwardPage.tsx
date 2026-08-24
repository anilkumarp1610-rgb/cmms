import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import SearchableSelect from '../components/SearchableSelect'

type Vendor = { id: number; vendor_name?: string }
type Department = { id: number; department_name?: string }
type SubDepartment = { id: number; sub_department_name?: string; department_id?: number }
type StorageLocation = { id: number; storage_location_name?: string }

type Line = { item_id: string; item_label: string; qty_received: string; qty_rejected: string; location_id: string; remark: string }

type InwardHeader = {
  id: number
  ref_no?: string
  inward_date?: string
  vendor_id?: number; vendor_name?: string
  department_id?: number; department_name?: string
  sub_department_id?: number; sub_department_name?: string
  po_number?: string
  po_date?: string
  invoice_number?: string
  invoice_date?: string
  line_count?: number
}

const emptyHeader = {
  ref_no: '', inward_date: '', vendor_id: '', department_id: '', sub_department_id: '',
  po_number: '', po_date: '', invoice_number: '', invoice_date: '',
}
const emptyLine: Line = { item_id: '', item_label: '', qty_received: '', qty_rejected: '', location_id: '', remark: '' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function MaterialInwardPage() {
  const [entries, setEntries] = useState<InwardHeader[]>([])
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [locations, setLocations] = useState<StorageLocation[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [header, setHeader] = useState(emptyHeader)
  const [lines, setLines] = useState<Line[]>([{ ...emptyLine }])
  const [searchTerm, setSearchTerm] = useState('')

  const filteredEntries = entries.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.ref_no, item.vendor_name, item.department_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredEntries, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [entriesRes, vendorsRes, deptRes, subDeptRes, locRes] = await Promise.all([
        apiFetch('/api/masters/material-inward'),
        apiFetch('/api/masters/vendors'),
        apiFetch('/api/masters/departments'),
        apiFetch('/api/masters/subdepartments'),
        apiFetch('/api/masters/storage-locations'),
      ])
      setEntries(await entriesRes.json())
      setVendors(await vendorsRes.json())
      setDepartments(await deptRes.json())
      setSubDepartments(await subDeptRes.json())
      setLocations(await locRes.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const searchItems = async (search: string) => {
    const res = await apiFetch(`/api/masters/materials?search=${encodeURIComponent(search)}&limit=20`)
    const data = await res.json()
    return data.map((item: { id: number; item_name?: string; item_code?: string }) => ({
      id: item.id,
      label: item.item_name || '',
      sublabel: item.item_code,
    }))
  }

  const openCreate = () => {
    setEditingId(null)
    setHeader(emptyHeader)
    setLines([{ ...emptyLine }])
    setMessage('')
    setDialogOpen(true)
  }

  const openEdit = async (entry: InwardHeader) => {
    try {
      const res = await apiFetch(`/api/masters/material-inward/${entry.id}`)
      const full = await res.json()
      setEditingId(full.id)
      setHeader({
        ref_no: full.ref_no || '',
        inward_date: full.inward_date ? full.inward_date.slice(0, 10) : '',
        vendor_id: full.vendor_id ? String(full.vendor_id) : '',
        department_id: full.department_id ? String(full.department_id) : '',
        sub_department_id: full.sub_department_id ? String(full.sub_department_id) : '',
        po_number: full.po_number || '',
        po_date: full.po_date ? full.po_date.slice(0, 10) : '',
        invoice_number: full.invoice_number || '',
        invoice_date: full.invoice_date ? full.invoice_date.slice(0, 10) : '',
      })
      type ApiLine = { item_id?: number; item_name?: string; item_code?: string; qty_received?: number; qty_rejected?: number; location_id?: number; remark?: string }
      setLines(
        (full.lines || []).map((l: ApiLine) => ({
          item_id: l.item_id ? String(l.item_id) : '',
          item_label: l.item_name ? `${l.item_name} (${l.item_code || ''})` : '',
          qty_received: l.qty_received !== undefined ? String(l.qty_received) : '',
          qty_rejected: l.qty_rejected !== undefined ? String(l.qty_rejected) : '',
          location_id: l.location_id ? String(l.location_id) : '',
          remark: l.remark || '',
        })) || [{ ...emptyLine }]
      )
      setMessage('')
      setDialogOpen(true)
    } catch (error) {
      setMessage('Unable to load entry')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...header,
      vendor_id: header.vendor_id ? Number(header.vendor_id) : null,
      department_id: header.department_id ? Number(header.department_id) : null,
      sub_department_id: header.sub_department_id ? Number(header.sub_department_id) : null,
      lines: lines.filter((l) => l.item_id).map((l) => ({
        item_id: Number(l.item_id),
        qty_received: l.qty_received ? Number(l.qty_received) : 0,
        qty_rejected: l.qty_rejected ? Number(l.qty_rejected) : 0,
        location_id: l.location_id ? Number(l.location_id) : null,
        remark: l.remark,
      })),
    }

    const url = editingId ? `/api/masters/material-inward/${editingId}` : '/api/masters/material-inward'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save material inward entry')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/material-inward/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete entry')
        return
      }
      setMessage('Entry deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const filteredSubDepartments = header.department_id
    ? subDepartments.filter((sd) => String(sd.department_id) === header.department_id)
    : subDepartments

  const updateLine = (index: number, patch: Partial<Line>) => {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)))
  }

  const addLine = () => setLines((prev) => [...prev, { ...emptyLine }])
  const removeLine = (index: number) => setLines((prev) => prev.filter((_, i) => i !== index))

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Materials', to: '/masters/materials' }, { label: 'Setup', to: '/masters/materials/setup' }, { label: 'Material Inward' }]} />
          <h1 className="text-2xl font-semibold">Material Inward</h1>
          <p className="text-sm text-slate-500">Record incoming material against a vendor and PO/invoice.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Inward Entry
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search inward entry"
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
                  <th className="px-3 py-2">Ref No</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Vendor</th>
                  <th className="px-3 py-2">Department</th>
                  <th className="px-3 py-2">Lines</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{entry.ref_no || '-'}</td>
                    <td className="px-3 py-2">{entry.inward_date ? entry.inward_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{entry.vendor_name || '-'}</td>
                    <td className="px-3 py-2">{entry.department_name || '-'}</td>
                    <td className="px-3 py-2">{entry.line_count ?? 0}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => openEdit(entry)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(entry.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No inward entries found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Inward Entry' : 'New Inward Entry'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Ref No">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.ref_no} onChange={(e) => setHeader({ ...header, ref_no: e.target.value })} />
              </Field>
              <Field label="Inward Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.inward_date} onChange={(e) => setHeader({ ...header, inward_date: e.target.value })} />
              </Field>
              <Field label="Vendor">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.vendor_id} onChange={(e) => setHeader({ ...header, vendor_id: e.target.value })}>
                  <option value="">Select Vendor</option>
                  {vendors.map((v) => <option key={v.id} value={v.id}>{v.vendor_name}</option>)}
                </select>
              </Field>
              <Field label="Department">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.department_id} onChange={(e) => setHeader({ ...header, department_id: e.target.value, sub_department_id: '' })}>
                  <option value="">Select Department</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.department_name}</option>)}
                </select>
              </Field>
              <Field label="Sub-Department">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.sub_department_id} onChange={(e) => setHeader({ ...header, sub_department_id: e.target.value })}>
                  <option value="">Select Sub-Department</option>
                  {filteredSubDepartments.map((sd) => <option key={sd.id} value={sd.id}>{sd.sub_department_name}</option>)}
                </select>
              </Field>
              <Field label="PO Number">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.po_number} onChange={(e) => setHeader({ ...header, po_number: e.target.value })} />
              </Field>
              <Field label="PO Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.po_date} onChange={(e) => setHeader({ ...header, po_date: e.target.value })} />
              </Field>
              <Field label="Invoice Number">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.invoice_number} onChange={(e) => setHeader({ ...header, invoice_number: e.target.value })} />
              </Field>
              <Field label="Invoice Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.invoice_date} onChange={(e) => setHeader({ ...header, invoice_date: e.target.value })} />
              </Field>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">Line Items</h3>
                <button type="button" onClick={addLine} className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
                  <Plus size={14} />
                  Add Line
                </button>
              </div>
              <div className="space-y-3">
                {lines.map((line, index) => (
                  <div key={index} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-5">
                    <div className="sm:col-span-2">
                      <SearchableSelect
                        value={line.item_id}
                        onChange={(id) => updateLine(index, { item_id: id })}
                        fetchOptions={searchItems}
                        placeholder="Search item..."
                        initialLabel={line.item_label}
                      />
                    </div>
                    <input type="number" placeholder="Qty Received" className="rounded-lg border border-slate-200 px-3 py-2" value={line.qty_received} onChange={(e) => updateLine(index, { qty_received: e.target.value })} />
                    <input type="number" placeholder="Qty Rejected" className="rounded-lg border border-slate-200 px-3 py-2" value={line.qty_rejected} onChange={(e) => updateLine(index, { qty_rejected: e.target.value })} />
                    <select className="rounded-lg border border-slate-200 px-3 py-2" value={line.location_id} onChange={(e) => updateLine(index, { location_id: e.target.value })}>
                      <option value="">Location</option>
                      {locations.map((l) => <option key={l.id} value={l.id}>{l.storage_location_name}</option>)}
                    </select>
                    <div className="flex items-center gap-2 sm:col-span-5">
                      <input placeholder="Remark" className="flex-1 rounded-lg border border-slate-200 px-3 py-2" value={line.remark} onChange={(e) => updateLine(index, { remark: e.target.value })} />
                      {lines.length > 1 ? (
                        <button type="button" onClick={() => removeLine(index)} className="rounded bg-red-50 p-2 text-red-600"><X size={14} /></button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Entry'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
