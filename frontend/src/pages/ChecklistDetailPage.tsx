import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import StatusSwitch from '../components/StatusSwitch'

type ChecklistHeader = { id: number; name?: string }
type CheckingMethod = { id: number; name?: string }
type ActivityClass = { id: number; name?: string }
type Frequency = { id: number; name?: string }
type Grade = { id: number; grade_name?: string }
type ChecklistItem = {
  id: number
  checklist_header_id?: number
  part_to_inspect?: string; standard_condition?: string
  checking_method_id?: number; checking_method_name?: string
  activity_class_id?: number; activity_class_name?: string
  action_if_abnormal?: string; corrective_tool?: string
  time_mins?: number; when_in_shift?: string
  resp_grade_id?: number; resp_grade_name?: string
  ref?: string
  frequency_id?: number; frequency_name?: string
  class_id?: string; lube_type?: string; lube_qty?: number; area?: string
  status?: string
}

const emptyForm = {
  part_to_inspect: '', standard_condition: '', checking_method_id: '', activity_class_id: '',
  action_if_abnormal: '', corrective_tool: '', time_mins: '', when_in_shift: '',
  resp_grade_id: '', ref: '', frequency_id: '',
  class_id: '', lube_type: '', lube_qty: '', area: '', status: 'Active',
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

export default function ChecklistDetailPage() {
  const [searchParams] = useSearchParams()
  const checklistHeaderId = searchParams.get('checklist_header_id') || ''

  const [items, setItems] = useState<ChecklistItem[]>([])
  const [header, setHeader] = useState<ChecklistHeader | null>(null)
  const [checkingMethods, setCheckingMethods] = useState<CheckingMethod[]>([])
  const [activityClasses, setActivityClasses] = useState<ActivityClass[]>([])
  const [frequencies, setFrequencies] = useState<Frequency[]>([])
  const [grades, setGrades] = useState<Grade[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredItems = items.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.part_to_inspect, item.checking_method_name, item.activity_class_name, item.frequency_name, item.resp_grade_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredItems, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [itemsRes, headerRes, methodsRes, classesRes, freqRes, gradesRes] = await Promise.all([
        apiFetch(`/api/masters/checklist-details?checklist_header_id=${checklistHeaderId}`),
        apiFetch(`/api/masters/checklist-headers/${checklistHeaderId}`),
        apiFetch('/api/masters/checking-methods'),
        apiFetch('/api/masters/activity-classes'),
        apiFetch('/api/masters/frequencies'),
        apiFetch('/api/masters/grades'),
      ])
      setItems(await itemsRes.json())
      setHeader(headerRes.ok ? await headerRes.json() : null)
      setCheckingMethods(await methodsRes.json())
      setActivityClasses(await classesRes.json())
      setFrequencies(await freqRes.json())
      setGrades(await gradesRes.json())
    } catch (error) {
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (checklistHeaderId) loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checklistHeaderId])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleEdit = (item: ChecklistItem) => {
    setEditingId(item.id)
    setForm({
      part_to_inspect: item.part_to_inspect || '',
      standard_condition: item.standard_condition || '',
      checking_method_id: item.checking_method_id ? String(item.checking_method_id) : '',
      activity_class_id: item.activity_class_id ? String(item.activity_class_id) : '',
      action_if_abnormal: item.action_if_abnormal || '',
      corrective_tool: item.corrective_tool || '',
      time_mins: item.time_mins !== undefined ? String(item.time_mins) : '',
      when_in_shift: item.when_in_shift || '',
      resp_grade_id: item.resp_grade_id ? String(item.resp_grade_id) : '',
      ref: item.ref || '',
      frequency_id: item.frequency_id ? String(item.frequency_id) : '',
      class_id: item.class_id || '',
      lube_type: item.lube_type || '',
      lube_qty: item.lube_qty !== undefined && item.lube_qty !== null ? String(item.lube_qty) : '',
      area: item.area || '',
      status: item.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      checklist_header_id: Number(checklistHeaderId),
      checking_method_id: form.checking_method_id ? Number(form.checking_method_id) : null,
      activity_class_id: form.activity_class_id ? Number(form.activity_class_id) : null,
      time_mins: form.time_mins ? Number(form.time_mins) : 0,
      resp_grade_id: form.resp_grade_id ? Number(form.resp_grade_id) : null,
      frequency_id: form.frequency_id ? Number(form.frequency_id) : null,
      lube_qty: form.lube_qty ? Number(form.lube_qty) : null,
    }

    const url = editingId ? `/api/masters/checklist-details/${editingId}` : '/api/masters/checklist-details'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save checklist item')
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
      const response = await apiFetch(`/api/masters/checklist-details/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete checklist item')
        return
      }
      setMessage('Checklist item deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link to="/masters/checklists" className="mb-1 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
            <ArrowLeft size={14} />
            Back to Checklists
          </Link>
          <h1 className="text-2xl font-semibold">
            {header ? `Checklist Items — ${header.name}` : 'Checklist Items'}
          </h1>
          <p className="text-sm text-slate-500">Define the inspection items for this checklist.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Item
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search checklist item"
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
                  <th className="px-3 py-2">Part to Inspect</th>
                  <th className="px-3 py-2">Checking Method</th>
                  <th className="px-3 py-2">Activity Class</th>
                  <th className="px-3 py-2">Frequency</th>
                  <th className="px-3 py-2">RESP</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.part_to_inspect || '-'}</td>
                    <td className="px-3 py-2">{item.checking_method_name || '-'}</td>
                    <td className="px-3 py-2">{item.activity_class_name || '-'}</td>
                    <td className="px-3 py-2">{item.frequency_name || '-'}</td>
                    <td className="px-3 py-2">{item.resp_grade_name || '-'}</td>
                    <td className="px-3 py-2">{item.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(item)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(item.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-3 py-4 text-slate-500">No checklist items found.</td></tr>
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
              <DialogTitle>{editingId ? 'Edit Checklist Item' : 'New Checklist Item'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Part to Inspect">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.part_to_inspect} onChange={(e) => setForm({ ...form, part_to_inspect: e.target.value })} />
              </Field>
              <Field label="Standard Condition">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.standard_condition} onChange={(e) => setForm({ ...form, standard_condition: e.target.value })} />
              </Field>
              <Field label="Checking Method">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.checking_method_id} onChange={(e) => setForm({ ...form, checking_method_id: e.target.value })}>
                  <option value="">Select Checking Method</option>
                  {checkingMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </Field>
              <Field label="Activity Class">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.activity_class_id} onChange={(e) => setForm({ ...form, activity_class_id: e.target.value })}>
                  <option value="">Select Activity Class</option>
                  {activityClasses.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <Field label="Frequency">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.frequency_id} onChange={(e) => setForm({ ...form, frequency_id: e.target.value })}>
                  <option value="">Select Frequency</option>
                  {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </Field>
              <Field label="Action if Abnormal">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.action_if_abnormal} onChange={(e) => setForm({ ...form, action_if_abnormal: e.target.value })} />
              </Field>
              <Field label="Corrective Tool">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.corrective_tool} onChange={(e) => setForm({ ...form, corrective_tool: e.target.value })} />
              </Field>
              <Field label="Time (mins)">
                <input type="number" required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.time_mins} onChange={(e) => setForm({ ...form, time_mins: e.target.value })} />
              </Field>
              <Field label="When in Shift">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.when_in_shift} onChange={(e) => setForm({ ...form, when_in_shift: e.target.value })}>
                  <option value="">Select</option>
                  <option value="Online">Online</option>
                  <option value="Offline">Offline</option>
                </select>
              </Field>
              <Field label="RESP (Responsible Grade)">
                <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.resp_grade_id} onChange={(e) => setForm({ ...form, resp_grade_id: e.target.value })}>
                  <option value="">Select Grade</option>
                  {grades.map((g) => <option key={g.id} value={g.id}>{g.grade_name}</option>)}
                </select>
              </Field>
              <Field label="Ref">
                <input required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} />
              </Field>
              <Field label="Status">
                <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
              </Field>
              <Field label="Class Id (optional)">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value })} />
              </Field>
              <Field label="Lube Type (optional)">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.lube_type} onChange={(e) => setForm({ ...form, lube_type: e.target.value })} />
              </Field>
              <Field label="Lube Qty (optional)">
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.lube_qty} onChange={(e) => setForm({ ...form, lube_qty: e.target.value })} />
              </Field>
              <Field label="Area (optional)">
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
              </Field>
            </div>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Item'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
