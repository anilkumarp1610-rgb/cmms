import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import SearchableSelect from '../components/SearchableSelect'

type Department = { id: number; department_name?: string }
type SubDepartment = { id: number; sub_department_name?: string; department_id?: number }
type Equipment = { id: number; equipment_name?: string }

type Line = { item_id: string; item_label: string; qty_requested: string; qty_issued: string; equipment_id: string; remark: string }

type OutwardHeader = {
  id: number
  ref_no?: string
  outward_date?: string
  department_id?: number; department_name?: string
  sub_department_id?: number; sub_department_name?: string
  requested_by?: number; requested_by_name?: string
  line_count?: number
}

const emptyHeader = { ref_no: '', outward_date: '', department_id: '', sub_department_id: '' }
const emptyLine: Line = { item_id: '', item_label: '', qty_requested: '', qty_issued: '', equipment_id: '', remark: '' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function MaterialOutwardPage() {
  const [entries, setEntries] = useState<OutwardHeader[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [header, setHeader] = useState(emptyHeader)
  const [lines, setLines] = useState<Line[]>([{ ...emptyLine }])
  const { page, setPage, totalPages, pageItems, total, pageSize } = usePagination(entries, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [entriesRes, deptRes, subDeptRes, equipRes] = await Promise.all([
        apiFetch('/api/masters/material-outward'),
        apiFetch('/api/masters/departments'),
        apiFetch('/api/masters/subdepartments'),
        apiFetch('/api/masters/equipment'),
      ])
      setEntries(await entriesRes.json())
      setDepartments(await deptRes.json())
      setSubDepartments(await subDeptRes.json())
      setEquipment(await equipRes.json())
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

  const openEdit = async (entry: OutwardHeader) => {
    try {
      const res = await apiFetch(`/api/masters/material-outward/${entry.id}`)
      const full = await res.json()
      setEditingId(full.id)
      setHeader({
        ref_no: full.ref_no || '',
        outward_date: full.outward_date ? full.outward_date.slice(0, 10) : '',
        department_id: full.department_id ? String(full.department_id) : '',
        sub_department_id: full.sub_department_id ? String(full.sub_department_id) : '',
      })
      type ApiLine = { item_id?: number; item_name?: string; item_code?: string; qty_requested?: number; qty_issued?: number; equipment_id?: number; remark?: string }
      setLines(
        (full.lines || []).map((l: ApiLine) => ({
          item_id: l.item_id ? String(l.item_id) : '',
          item_label: l.item_name ? `${l.item_name} (${l.item_code || ''})` : '',
          qty_requested: l.qty_requested !== undefined ? String(l.qty_requested) : '',
          qty_issued: l.qty_issued !== undefined ? String(l.qty_issued) : '',
          equipment_id: l.equipment_id ? String(l.equipment_id) : '',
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
      department_id: header.department_id ? Number(header.department_id) : null,
      sub_department_id: header.sub_department_id ? Number(header.sub_department_id) : null,
      lines: lines.filter((l) => l.item_id).map((l) => ({
        item_id: Number(l.item_id),
        qty_requested: l.qty_requested ? Number(l.qty_requested) : 0,
        qty_issued: l.qty_issued ? Number(l.qty_issued) : 0,
        equipment_id: l.equipment_id || null,
        remark: l.remark,
      })),
    }

    const url = editingId ? `/api/masters/material-outward/${editingId}` : '/api/masters/material-outward'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save material outward entry')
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
      const response = await apiFetch(`/api/masters/material-outward/${id}`, { method: 'DELETE' })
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
          <h1 className="text-2xl font-semibold">Material Outward</h1>
          <p className="text-sm text-slate-500">Record material issued out against a department and equipment.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Outward Entry
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input className="w-full outline-none" placeholder="Search outward entry" />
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
                  <th className="px-3 py-2">Department</th>
                  <th className="px-3 py-2">Requested By</th>
                  <th className="px-3 py-2">Lines</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{entry.ref_no || '-'}</td>
                    <td className="px-3 py-2">{entry.outward_date ? entry.outward_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{entry.department_name || '-'}</td>
                    <td className="px-3 py-2">{entry.requested_by_name || '-'}</td>
                    <td className="px-3 py-2">{entry.line_count ?? 0}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => openEdit(entry)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(entry.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No outward entries found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Outward Entry' : 'New Outward Entry'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Ref No">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.ref_no} onChange={(e) => setHeader({ ...header, ref_no: e.target.value })} />
              </Field>
              <Field label="Outward Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.outward_date} onChange={(e) => setHeader({ ...header, outward_date: e.target.value })} />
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
                    <input type="number" placeholder="Qty Requested" className="rounded-lg border border-slate-200 px-3 py-2" value={line.qty_requested} onChange={(e) => updateLine(index, { qty_requested: e.target.value })} />
                    <input type="number" placeholder="Qty Issued" className="rounded-lg border border-slate-200 px-3 py-2" value={line.qty_issued} onChange={(e) => updateLine(index, { qty_issued: e.target.value })} />
                    <select className="rounded-lg border border-slate-200 px-3 py-2" value={line.equipment_id} onChange={(e) => updateLine(index, { equipment_id: e.target.value })}>
                      <option value="">Equipment</option>
                      {equipment.map((eq) => <option key={eq.id} value={eq.id}>{eq.equipment_name}</option>)}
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
