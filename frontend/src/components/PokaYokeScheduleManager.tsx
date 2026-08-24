import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog'
import StatusSwitch from './StatusSwitch'

type ChecklistPoint = {
  id: number
  reference_no?: string
  checklist_point?: string
  checklist_description?: string
  standard_condition?: string
  status?: string
}

type Frequency = { id: number; name?: string }
type Employee = { id: number; employee_name?: string }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  pokaYokeId: number | null
  pokaYokeLabel: string
  frequencies: Frequency[]
  employees: Employee[]
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

const emptyChecklistForm = { checklist_point: '', checklist_description: '', standard_condition: '', status: 'Active' }
const emptyScheduleForm = { frequency_id: '', start_date: '', end_date: '', assign_to_employee_id: '', checklist_reqd: true }
const emptyAssignmentForm = { assign_date: '', assign_to_employee_id: '', frequency_id: '', checklist_reqd: true }

export default function PokaYokeScheduleManager({ open, onOpenChange, pokaYokeId, pokaYokeLabel, frequencies, employees }: Props) {
  const [checklist, setChecklist] = useState<ChecklistPoint[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [checklistFormOpen, setChecklistFormOpen] = useState(false)
  const [editingChecklistId, setEditingChecklistId] = useState<number | null>(null)
  const [checklistForm, setChecklistForm] = useState(emptyChecklistForm)

  const [scheduleForm, setScheduleForm] = useState(emptyScheduleForm)
  const [generating, setGenerating] = useState(false)
  const [generateResult, setGenerateResult] = useState('')

  const [assignmentForm, setAssignmentForm] = useState(emptyAssignmentForm)
  const [creatingAssignment, setCreatingAssignment] = useState(false)
  const [assignmentResult, setAssignmentResult] = useState('')

  const loadChecklist = async () => {
    if (!pokaYokeId) return
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/pokayoke-details/${pokaYokeId}/checklist-config`)
      setChecklist(await res.json())
    } catch (error) {
      setChecklist([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadChecklist()
      setChecklistFormOpen(false)
      setEditingChecklistId(null)
      setChecklistForm(emptyChecklistForm)
      setScheduleForm(emptyScheduleForm)
      setGenerateResult('')
      setAssignmentForm(emptyAssignmentForm)
      setAssignmentResult('')
      setMessage('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pokaYokeId])

  const openAddChecklist = () => {
    setEditingChecklistId(null)
    setChecklistForm(emptyChecklistForm)
    setChecklistFormOpen(true)
  }

  const openEditChecklist = (item: ChecklistPoint) => {
    setEditingChecklistId(item.id)
    setChecklistForm({
      checklist_point: item.checklist_point || '',
      checklist_description: item.checklist_description || '',
      standard_condition: item.standard_condition || '',
      status: item.status || 'Active',
    })
    setChecklistFormOpen(true)
  }

  const handleChecklistSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pokaYokeId || !checklistForm.checklist_point) {
      setMessage('Checklist point is required')
      return
    }
    setMessage('')
    try {
      const url = editingChecklistId
        ? `/api/masters/pokayoke-details/checklist-config/${editingChecklistId}`
        : `/api/masters/pokayoke-details/${pokaYokeId}/checklist-config`
      const response = await apiFetch(url, {
        method: editingChecklistId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(checklistForm),
      })
      if (!response.ok) {
        setMessage('Unable to save checklist point')
        return
      }
      setChecklistFormOpen(false)
      setEditingChecklistId(null)
      setChecklistForm(emptyChecklistForm)
      loadChecklist()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleGenerateSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pokaYokeId || !scheduleForm.frequency_id || !scheduleForm.start_date || !scheduleForm.end_date || !scheduleForm.assign_to_employee_id) {
      setMessage('Frequency, dates and assignee are required')
      return
    }
    setGenerating(true)
    setMessage('')
    setGenerateResult('')
    try {
      const response = await apiFetch(`/api/masters/pokayoke-details/${pokaYokeId}/generate-schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...scheduleForm,
          frequency_id: Number(scheduleForm.frequency_id),
          assign_to_employee_id: Number(scheduleForm.assign_to_employee_id),
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setMessage(data.message || 'Unable to generate schedule')
        return
      }
      setGenerateResult(`Created ${data.created} occurrence(s).`)
      setScheduleForm(emptyScheduleForm)
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setGenerating(false)
    }
  }

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pokaYokeId || !assignmentForm.assign_date || !assignmentForm.assign_to_employee_id) {
      setMessage('Date and assignee are required')
      return
    }
    setCreatingAssignment(true)
    setMessage('')
    setAssignmentResult('')
    try {
      const response = await apiFetch(`/api/masters/pokayoke-details/${pokaYokeId}/create-assignment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...assignmentForm,
          frequency_id: assignmentForm.frequency_id ? Number(assignmentForm.frequency_id) : null,
          assign_to_employee_id: Number(assignmentForm.assign_to_employee_id),
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setMessage(data.message || 'Unable to create assignment')
        return
      }
      setAssignmentResult(`Created assignment ${data.assign_ref_no}.`)
      setAssignmentForm(emptyAssignmentForm)
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setCreatingAssignment(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Checklist & Schedule — {pokaYokeLabel}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">Checklist Points</h3>
              {!checklistFormOpen ? (
                <button onClick={openAddChecklist} className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">
                  <Plus size={14} />
                  Add Checklist Point
                </button>
              ) : null}
            </div>

            {checklistFormOpen ? (
              <form onSubmit={handleChecklistSubmit} className="mb-3 space-y-2 rounded-lg border border-slate-200 p-3">
                <input required placeholder="Checklist Point" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={checklistForm.checklist_point} onChange={(e) => setChecklistForm({ ...checklistForm, checklist_point: e.target.value })} />
                <textarea placeholder="Description" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={checklistForm.checklist_description} onChange={(e) => setChecklistForm({ ...checklistForm, checklist_description: e.target.value })} />
                <input placeholder="Standard Condition" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={checklistForm.standard_condition} onChange={(e) => setChecklistForm({ ...checklistForm, standard_condition: e.target.value })} />
                {editingChecklistId ? <StatusSwitch value={checklistForm.status} onChange={(value) => setChecklistForm({ ...checklistForm, status: value })} /> : null}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => { setChecklistFormOpen(false); setEditingChecklistId(null) }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
                  <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">Save</button>
                </div>
              </form>
            ) : null}

            {loading ? (
              <p className="text-sm text-slate-500">Loading...</p>
            ) : checklist.length ? (
              <div className="space-y-2">
                {checklist.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{c.checklist_point} {c.status === 'Inactive' ? <span className="ml-1 text-xs text-slate-400">(Inactive)</span> : null}</p>
                      <p className="text-xs text-slate-500">{c.checklist_description || 'No description'} {c.standard_condition ? `· Standard: ${c.standard_condition}` : ''}</p>
                    </div>
                    <button onClick={() => openEditChecklist(c)} className="rounded bg-slate-100 p-2" title="Edit"><Pencil size={14} /></button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No checklist points configured yet.</p>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">New Assignment (One-off)</h3>
            <form onSubmit={handleCreateAssignment} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Date">
                  <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={assignmentForm.assign_date} onChange={(e) => setAssignmentForm({ ...assignmentForm, assign_date: e.target.value })} />
                </Field>
                <Field label="Assign To">
                  <select required className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={assignmentForm.assign_to_employee_id} onChange={(e) => setAssignmentForm({ ...assignmentForm, assign_to_employee_id: e.target.value })}>
                    <option value="">Select Employee</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                  </select>
                </Field>
                <Field label="Frequency (optional)">
                  <select className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={assignmentForm.frequency_id} onChange={(e) => setAssignmentForm({ ...assignmentForm, frequency_id: e.target.value })}>
                    <option value="">Use PokaYoke's default</option>
                    {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={assignmentForm.checklist_reqd} onChange={(e) => setAssignmentForm({ ...assignmentForm, checklist_reqd: e.target.checked })} />
                Checklist required
              </label>
              {assignmentResult ? <p className="text-sm text-emerald-600">{assignmentResult}</p> : null}
              <div className="flex justify-end">
                <button type="submit" disabled={creatingAssignment} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
                  {creatingAssignment ? 'Creating...' : 'Create Assignment'}
                </button>
              </div>
            </form>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-700">Generate Schedule (Assign)</h3>
            <form onSubmit={handleGenerateSchedule} className="space-y-2 rounded-lg border border-slate-200 p-3">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Frequency">
                  <select required className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={scheduleForm.frequency_id} onChange={(e) => setScheduleForm({ ...scheduleForm, frequency_id: e.target.value })}>
                    <option value="">Select Frequency</option>
                    {frequencies.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </Field>
                <Field label="Assign To">
                  <select required className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={scheduleForm.assign_to_employee_id} onChange={(e) => setScheduleForm({ ...scheduleForm, assign_to_employee_id: e.target.value })}>
                    <option value="">Select Employee</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                  </select>
                </Field>
                <Field label="Start Date">
                  <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={scheduleForm.start_date} onChange={(e) => setScheduleForm({ ...scheduleForm, start_date: e.target.value })} />
                </Field>
                <Field label="End Date">
                  <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={scheduleForm.end_date} onChange={(e) => setScheduleForm({ ...scheduleForm, end_date: e.target.value })} />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={scheduleForm.checklist_reqd} onChange={(e) => setScheduleForm({ ...scheduleForm, checklist_reqd: e.target.checked })} />
                Checklist required on each occurrence
              </label>
              {generateResult ? <p className="text-sm text-emerald-600">{generateResult}</p> : null}
              <div className="flex justify-end">
                <button type="submit" disabled={generating} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
                  {generating ? 'Generating...' : 'Generate Occurrences'}
                </button>
              </div>
            </form>
          </div>

          {message ? <p className="text-sm text-red-500">{message}</p> : null}
        </div>

        <DialogFooter>
          <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Close</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
