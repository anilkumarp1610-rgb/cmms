import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'

type PMHeader = { id: number; reference_no?: string }
type Employee = { id: number; employee_name?: string }

type PMDetail = {
  id: number
  header_id?: number
  reference_no?: string
  start_date?: string
  end_date?: string
  assign_to_employee_id?: number; assign_to_employee_name?: string
  description?: string
  status?: number
  maintenance_type_name?: string
  frequency_name?: string
  equipment_name?: string
  pre_alert_date?: string
  resolved_date?: string
  closed_date?: string
  checklist_reqd?: boolean
  checklist_updated?: boolean
}

const emptyForm = {
  start_date: '', end_date: '', assign_to_employee_id: '', description: '', status: '1',
  pre_alert_date: '', resolved_date: '', closed_date: '', checklist_reqd: false, checklist_updated: false,
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function PMScheduleDetailsPage() {
  const [searchParams] = useSearchParams()
  const headerId = searchParams.get('header_id') || ''

  const [items, setItems] = useState<PMDetail[]>([])
  const [header, setHeader] = useState<PMHeader | null>(null)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)

  const loadData = async () => {
    setLoading(true)
    try {
      const [itemsRes, headerRes, empRes] = await Promise.all([
        apiFetch(`/api/masters/pm-schedule-details?header_id=${headerId}`),
        apiFetch(`/api/masters/pm-schedule-headers/${headerId}`),
        apiFetch('/api/masters/employees'),
      ])
      setItems(await itemsRes.json())
      setHeader(headerRes.ok ? await headerRes.json() : null)
      setEmployees(await empRes.json())
    } catch (error) {
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (headerId) loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headerId])

  const handleEdit = (item: PMDetail) => {
    setEditingId(item.id)
    setForm({
      start_date: item.start_date ? item.start_date.slice(0, 10) : '',
      end_date: item.end_date ? item.end_date.slice(0, 10) : '',
      assign_to_employee_id: item.assign_to_employee_id ? String(item.assign_to_employee_id) : '',
      description: item.description || '',
      status: item.status ? String(item.status) : '1',
      pre_alert_date: item.pre_alert_date ? item.pre_alert_date.slice(0, 10) : '',
      resolved_date: item.resolved_date ? item.resolved_date.slice(0, 10) : '',
      closed_date: item.closed_date ? item.closed_date.slice(0, 10) : '',
      checklist_reqd: Boolean(item.checklist_reqd),
      checklist_updated: Boolean(item.checklist_updated),
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingId) return
    setMessage('')

    const payload = {
      ...form,
      assign_to_employee_id: form.assign_to_employee_id ? Number(form.assign_to_employee_id) : null,
      status: Number(form.status),
    }

    try {
      const response = await apiFetch(`/api/masters/pm-schedule-details/${editingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save occurrence')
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
      const response = await apiFetch(`/api/masters/pm-schedule-details/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete occurrence')
        return
      }
      setMessage('Occurrence deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(items, 25)

  return (
    <div className="space-y-6">
      <div>
        <Link to="/masters/pm-scheduling" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft size={14} />
          Back to PM Scheduling
        </Link>
        <h1 className="text-2xl font-semibold">
          {header ? `Occurrences — ${header.reference_no}` : 'Occurrences'}
        </h1>
        <p className="text-sm text-slate-500">Manage the individual occurrences generated for this schedule.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Reference No</th>
                  <th className="px-3 py-2">Start / End</th>
                  <th className="px-3 py-2">Assigned To</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Pre-Alert</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.reference_no || '-'}</td>
                    <td className="px-3 py-2">{item.start_date?.slice(0, 10)} – {item.end_date?.slice(0, 10)}</td>
                    <td className="px-3 py-2">{item.assign_to_employee_name || '-'}</td>
                    <td className="px-3 py-2">{item.status ?? '-'}</td>
                    <td className="px-3 py-2">{item.pre_alert_date ? item.pre_alert_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No occurrences found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>Edit Occurrence</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Start Date">
                <input type="date" required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              </Field>
              <Field label="End Date">
                <input type="date" required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
              </Field>
              <Field label="Assigned To">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.assign_to_employee_id} onChange={(e) => setForm({ ...form, assign_to_employee_id: e.target.value })}>
                  <option value="">Select Employee</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                </select>
              </Field>
              <Field label="Status">
                {/* The source table stores this as a plain numeric code (1/2/3) with no lookup
                    table anywhere in the schema to resolve labels from — shown as-is rather than
                    guessing what 2 and 3 mean. */}
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
              </Field>
              <Field label="Pre-Alert Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.pre_alert_date} onChange={(e) => setForm({ ...form, pre_alert_date: e.target.value })} />
              </Field>
              <Field label="Resolved Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.resolved_date} onChange={(e) => setForm({ ...form, resolved_date: e.target.value })} />
              </Field>
              <Field label="Closed Date">
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.closed_date} onChange={(e) => setForm({ ...form, closed_date: e.target.value })} />
              </Field>
              <div className="flex items-end gap-4 pb-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.checklist_reqd} onChange={(e) => setForm({ ...form, checklist_reqd: e.target.checked })} />
                  Checklist Required
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.checklist_updated} onChange={(e) => setForm({ ...form, checklist_updated: e.target.checked })} />
                  Checklist Updated
                </label>
              </div>
              <div className="sm:col-span-2">
                <Field label="Description">
                  <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </Field>
              </div>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save Changes</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
