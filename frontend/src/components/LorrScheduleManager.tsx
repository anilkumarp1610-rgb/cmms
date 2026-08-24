import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { CheckCircle2, ClipboardList, Download, FileText, Trash2, UploadCloud } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog'

type ScheduleRow = {
  id: number
  reference_no?: number
  planned_scheduled_date?: string
  actual_complied_date?: string
  schedule_compliance?: boolean
  created_date?: string
  complied_by?: number
  complied_by_name?: string
}

type LorrDocument = {
  id: number
  document_name?: string
  file_path?: string
  uploaded_date?: string
}

type NcrPoint = {
  id: number
  lorr_schedule_id: number
  ncr_number?: number
  ncr_reference_no?: string
  ncr_points?: string
  ncr_priority?: string
  ncr_type?: string
  ncr_comment?: string
}

type NcrTask = {
  id: number
  ncr_id: number
  task_reference_no?: string
  task_name?: string
  task_description?: string
  task_assign_to?: number
  task_assign_to_name?: string
  task_assignment_date?: string
  task_expected_completion_date?: string
  task_actual_complete?: string
  task_status?: number
  task_resolved_comment?: string
  task_closed_comment?: string
}

type Employee = { id: number; employee_name?: string }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  lorrId: number | null
  referenceNumber: number | null
  lorrLabel: string
  nextComplianceDate?: string | null
  employees: Employee[]
  onSaved: () => void
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

const taskStatusLabel = (status?: number) => (status === 2 ? 'Closed' : 'Open')

const emptyForm = { planned_scheduled_date: '', actual_complied_date: '' }
const todayInput = () => new Date().toISOString().slice(0, 10)
const emptyNcrForm = { ncr_type: '', ncr_priority: '', ncr_points: '', ncr_comment: '' }
const emptyTaskForm = { task_name: '', task_description: '', task_assign_to: '', task_assignment_date: '', task_expected_completion_date: '' }

export default function LorrScheduleManager({ open, onOpenChange, lorrId, referenceNumber, lorrLabel, nextComplianceDate, employees, onSaved }: Props) {
  const [schedules, setSchedules] = useState<ScheduleRow[]>([])
  const [documentsBySchedule, setDocumentsBySchedule] = useState<Record<number, LorrDocument[]>>({})
  const [ncrBySchedule, setNcrBySchedule] = useState<Record<number, NcrPoint[]>>({})
  const [tasksByNcr, setTasksByNcr] = useState<Record<number, NcrTask[]>>({})
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)

  const [uploadScheduleId, setUploadScheduleId] = useState<number | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [documentName, setDocumentName] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [ncrFormScheduleId, setNcrFormScheduleId] = useState<number | null>(null)
  const [ncrForm, setNcrForm] = useState(emptyNcrForm)
  const [taskFormNcrId, setTaskFormNcrId] = useState<number | null>(null)
  const [taskForm, setTaskForm] = useState(emptyTaskForm)
  const [resolvingTask, setResolvingTask] = useState<NcrTask | null>(null)
  const [resolveForm, setResolveForm] = useState({ task_actual_complete: '', task_resolved_comment: '', task_closed_comment: '' })

  const loadData = async () => {
    if (!referenceNumber) return
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/lorr-schedule?reference_no=${referenceNumber}`)
      const rows: ScheduleRow[] = await res.json()
      setSchedules(rows)

      const docResults = await Promise.all(
        rows.map((r) => apiFetch(`/api/masters/lorr-schedule/${r.id}/documents`).then((res2) => res2.json()))
      )
      const docMap: Record<number, LorrDocument[]> = {}
      rows.forEach((r, i) => { docMap[r.id] = docResults[i] || [] })
      setDocumentsBySchedule(docMap)

      const ncrResults = await Promise.all(
        rows.map((r) => apiFetch(`/api/masters/lorr-ncr-points?lorr_schedule_id=${r.id}`).then((res2) => res2.json()))
      )
      const ncrMap: Record<number, NcrPoint[]> = {}
      rows.forEach((r, i) => { ncrMap[r.id] = ncrResults[i] || [] })
      setNcrBySchedule(ncrMap)

      const allNcr = ncrResults.flat() as NcrPoint[]
      const taskResults = await Promise.all(
        allNcr.map((n) => apiFetch(`/api/masters/lorr-ncr-tasks?ncr_id=${n.id}`).then((res2) => res2.json()))
      )
      const taskMap: Record<number, NcrTask[]> = {}
      allNcr.forEach((n, i) => { taskMap[n.id] = taskResults[i] || [] })
      setTasksByNcr(taskMap)
    } catch (error) {
      setSchedules([])
      setDocumentsBySchedule({})
      setNcrBySchedule({})
      setTasksByNcr({})
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadData()
      setForm({ ...emptyForm, planned_scheduled_date: nextComplianceDate ? nextComplianceDate.slice(0, 10) : '' })
      setUploadScheduleId(null)
      setPendingFile(null)
      setDocumentName('')
      setNcrFormScheduleId(null)
      setNcrForm(emptyNcrForm)
      setTaskFormNcrId(null)
      setTaskForm(emptyTaskForm)
      setResolvingTask(null)
      setMessage('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, lorrId, referenceNumber])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!lorrId || !form.actual_complied_date) {
      setMessage('Actual Complied Date is required')
      return
    }
    if (form.actual_complied_date > todayInput()) {
      setMessage('Actual Complied Date cannot be later than today')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const response = await apiFetch('/api/masters/lorr-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lorr_id: lorrId, ...form }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to save schedule entry')
        return
      }
      setForm({ ...emptyForm })
      loadData()
      onSaved()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  const selectFile = (file: File | undefined | null) => {
    if (!file) return
    setMessage('')
    setPendingFile(file)
    if (!documentName) setDocumentName(file.name.replace(/\.[^.]+$/, ''))
  }

  const handleUpload = async () => {
    if (!uploadScheduleId || !pendingFile) return
    setUploading(true)
    setMessage('')

    const formData = new FormData()
    formData.append('file', pendingFile)
    formData.append('document_name', documentName || pendingFile.name)

    try {
      const response = await apiFetch(`/api/masters/lorr-schedule/${uploadScheduleId}/documents`, { method: 'POST', body: formData })
      if (!response.ok) {
        setMessage('Unable to upload document')
        return
      }
      setPendingFile(null)
      setDocumentName('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setUploading(false)
    }
  }

  const handleDownload = async (doc: LorrDocument) => {
    try {
      const response = await apiFetch(`/api/masters/lorr-schedule/documents/file/${doc.id}`)
      if (!response.ok) {
        setMessage('Unable to download document')
        return
      }
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = doc.document_name || 'document'
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      setMessage('Unable to download document')
    }
  }

  const handleDeleteDocument = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/lorr-schedule/documents/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete document')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleAddNcr = async (e: React.FormEvent, scheduleId: number) => {
    e.preventDefault()
    if (!ncrForm.ncr_type) {
      setMessage('NCR Type is required')
      return
    }
    setMessage('')
    try {
      const response = await apiFetch('/api/masters/lorr-ncr-points', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...ncrForm, lorr_schedule_id: scheduleId }),
      })
      if (!response.ok) {
        setMessage('Unable to save NCR point')
        return
      }
      setNcrFormScheduleId(null)
      setNcrForm(emptyNcrForm)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDeleteNcr = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/lorr-ncr-points/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete NCR point')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleAddTask = async (e: React.FormEvent, ncrId: number) => {
    e.preventDefault()
    if (!taskForm.task_name || !taskForm.task_assign_to) {
      setMessage('Task name and assignee are required')
      return
    }
    setMessage('')
    try {
      const response = await apiFetch('/api/masters/lorr-ncr-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...taskForm, ncr_id: ncrId, task_assign_to: Number(taskForm.task_assign_to) }),
      })
      if (!response.ok) {
        setMessage('Unable to save task')
        return
      }
      setTaskFormNcrId(null)
      setTaskForm(emptyTaskForm)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDeleteTask = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/lorr-ncr-tasks/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete task')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const openResolve = (task: NcrTask) => {
    setResolvingTask(task)
    setResolveForm({
      task_actual_complete: task.task_actual_complete ? task.task_actual_complete.slice(0, 10) : '',
      task_resolved_comment: task.task_resolved_comment || '',
      task_closed_comment: task.task_closed_comment || '',
    })
  }

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resolvingTask) return
    setMessage('')
    try {
      const response = await apiFetch(`/api/masters/lorr-ncr-tasks/${resolvingTask.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_name: resolvingTask.task_name,
          task_description: resolvingTask.task_description,
          task_assign_to: resolvingTask.task_assign_to,
          task_assignment_date: resolvingTask.task_assignment_date ? resolvingTask.task_assignment_date.slice(0, 10) : '',
          task_expected_completion_date: resolvingTask.task_expected_completion_date ? resolvingTask.task_expected_completion_date.slice(0, 10) : '',
          ...resolveForm,
        }),
      })
      if (!response.ok) {
        setMessage('Unable to update task')
        return
      }
      setResolvingTask(null)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Schedule & Record Compliance — {lorrLabel}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mb-6 space-y-3 rounded-lg border border-slate-200 p-3">
          <p className="text-sm text-slate-500">Record a new compliance cycle. This sets the register entry's status to Complied and auto-calculates its next Next Compliance Date from the configured Frequency.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Scheduled Date">
              {form.planned_scheduled_date ? (
                <input readOnly disabled type="date" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500" value={form.planned_scheduled_date} />
              ) : (
                <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={form.planned_scheduled_date} onChange={(e) => setForm({ ...form, planned_scheduled_date: e.target.value })} />
              )}
            </Field>
            <Field label="Actual Complied Date">
              <input required type="date" max={todayInput()} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={form.actual_complied_date} onChange={(e) => setForm({ ...form, actual_complied_date: e.target.value })} />
            </Field>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
              {saving ? 'Saving...' : 'Record Compliance'}
            </button>
          </div>
        </form>

        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : schedules.length ? (
          <div className="space-y-3">
            {schedules.map((s) => (
              <div key={s.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Planned {s.planned_scheduled_date?.slice(0, 10)} · Complied {s.actual_complied_date?.slice(0, 10)}
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-medium ${s.schedule_compliance ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {s.schedule_compliance ? 'On Time' : 'Late'}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">Complied by {s.complied_by_name || '-'}</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setNcrFormScheduleId(ncrFormScheduleId === s.id ? null : s.id)} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1.5 text-xs font-medium text-slate-700" title="Add NCR Point">
                      <ClipboardList size={13} /> NCR
                    </button>
                    <button onClick={() => setUploadScheduleId(uploadScheduleId === s.id ? null : s.id)} className="rounded bg-slate-100 px-2 py-1.5 text-xs font-medium text-slate-700">
                      Attach Document
                    </button>
                  </div>
                </div>

                {uploadScheduleId === s.id ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-200 p-4 text-center"
                  >
                    <UploadCloud size={20} className="text-slate-400" />
                    <p className="text-xs text-slate-600">{pendingFile ? pendingFile.name : 'Click to choose a file'}</p>
                    <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => selectFile(e.target.files?.[0])} />
                    {pendingFile ? (
                      <div className="mt-1 flex w-full items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <input className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs" placeholder="Document Name" value={documentName} onChange={(e) => setDocumentName(e.target.value)} />
                        <button type="button" disabled={uploading} onClick={handleUpload} className="shrink-0 rounded-lg bg-blue-600 px-2 py-1 text-xs font-medium text-white disabled:opacity-50">
                          {uploading ? 'Uploading...' : 'Upload'}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {documentsBySchedule[s.id]?.length ? (
                  <div className="mt-2 space-y-1">
                    {documentsBySchedule[s.id].map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1.5">
                        <span className="flex items-center gap-2 text-xs text-slate-700"><FileText size={13} /> {doc.document_name}</span>
                        <div className="flex gap-1">
                          <button onClick={() => handleDownload(doc)} className="rounded p-1 text-slate-500 hover:bg-slate-100" title="Download"><Download size={13} /></button>
                          <button onClick={() => handleDeleteDocument(doc.id)} className="rounded p-1 text-red-500 hover:bg-red-50" title="Delete"><Trash2 size={13} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {ncrFormScheduleId === s.id ? (
                  <form onSubmit={(e) => handleAddNcr(e, s.id)} className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <input required placeholder="NCR Type (e.g. MAJ, MIN)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={ncrForm.ncr_type} onChange={(e) => setNcrForm({ ...ncrForm, ncr_type: e.target.value })} />
                      <input placeholder="Priority" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={ncrForm.ncr_priority} onChange={(e) => setNcrForm({ ...ncrForm, ncr_priority: e.target.value })} />
                    </div>
                    <textarea placeholder="NCR Points / description" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={ncrForm.ncr_points} onChange={(e) => setNcrForm({ ...ncrForm, ncr_points: e.target.value })} />
                    <textarea placeholder="Comments" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={ncrForm.ncr_comment} onChange={(e) => setNcrForm({ ...ncrForm, ncr_comment: e.target.value })} />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setNcrFormScheduleId(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
                      <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">Save</button>
                    </div>
                  </form>
                ) : null}

                {ncrBySchedule[s.id]?.length ? (
                  <div className="mt-3 space-y-2">
                    {ncrBySchedule[s.id].map((n) => (
                      <div key={n.id} className="rounded-lg border border-slate-100 bg-white p-2 pl-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs font-medium text-slate-900">{n.ncr_reference_no} {n.ncr_priority ? <span className="text-slate-400">({n.ncr_priority})</span> : null}</p>
                            <p className="text-xs text-slate-500">{n.ncr_points || 'No description'}</p>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => setTaskFormNcrId(taskFormNcrId === n.id ? null : n.id)} className="rounded bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700">Task</button>
                            <button onClick={() => handleDeleteNcr(n.id)} className="rounded p-1 text-red-500 hover:bg-red-50" title="Delete"><Trash2 size={13} /></button>
                          </div>
                        </div>

                        {taskFormNcrId === n.id ? (
                          <form onSubmit={(e) => handleAddTask(e, n.id)} className="mt-2 space-y-2 rounded-lg bg-slate-50 p-2">
                            <div className="grid grid-cols-2 gap-2">
                              <input required placeholder="Task Name" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" value={taskForm.task_name} onChange={(e) => setTaskForm({ ...taskForm, task_name: e.target.value })} />
                              <select required className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" value={taskForm.task_assign_to} onChange={(e) => setTaskForm({ ...taskForm, task_assign_to: e.target.value })}>
                                <option value="">Assign To</option>
                                {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                              </select>
                            </div>
                            <textarea placeholder="Task Description" className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" value={taskForm.task_description} onChange={(e) => setTaskForm({ ...taskForm, task_description: e.target.value })} />
                            <div className="grid grid-cols-2 gap-2">
                              <label className="block text-[11px] text-slate-500">
                                Assignment Date
                                <input type="date" className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" value={taskForm.task_assignment_date} onChange={(e) => setTaskForm({ ...taskForm, task_assignment_date: e.target.value })} />
                              </label>
                              <label className="block text-[11px] text-slate-500">
                                Expected Completion
                                <input type="date" className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" value={taskForm.task_expected_completion_date} onChange={(e) => setTaskForm({ ...taskForm, task_expected_completion_date: e.target.value })} />
                              </label>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button type="button" onClick={() => setTaskFormNcrId(null)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs">Cancel</button>
                              <button type="submit" className="rounded-lg bg-blue-600 px-2 py-1 text-xs font-medium text-white">Save Task</button>
                            </div>
                          </form>
                        ) : null}

                        {tasksByNcr[n.id]?.length ? (
                          <div className="mt-2 space-y-1">
                            {tasksByNcr[n.id].map((t) => (
                              <div key={t.id} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1.5">
                                <div>
                                  <p className="text-[11px] font-medium text-slate-900">
                                    {t.task_reference_no} — {t.task_name}
                                    <span className={`ml-2 rounded-full px-1.5 py-0.5 text-[9px] font-medium ${t.task_status === 2 ? 'bg-slate-200 text-slate-700' : 'bg-amber-100 text-amber-700'}`}>
                                      {taskStatusLabel(t.task_status)}
                                    </span>
                                  </p>
                                  <p className="text-[10px] text-slate-500">Assigned to {t.task_assign_to_name || '-'} {t.task_expected_completion_date ? `· Due ${t.task_expected_completion_date.slice(0, 10)}` : ''}</p>
                                </div>
                                <div className="flex gap-1">
                                  <button onClick={() => openResolve(t)} className="rounded p-1 text-slate-500 hover:bg-slate-100" title="Update / Close"><CheckCircle2 size={13} /></button>
                                  <button onClick={() => handleDeleteTask(t.id)} className="rounded p-1 text-red-500 hover:bg-red-50" title="Delete"><Trash2 size={13} /></button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No compliance cycles recorded yet.</p>
        )}

        {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
        <DialogFooter>
          <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Close</button>
        </DialogFooter>
      </DialogContent>

      <Dialog open={Boolean(resolvingTask)} onOpenChange={(o) => { if (!o) setResolvingTask(null) }}>
        <DialogContent>
          <form onSubmit={handleResolveSubmit}>
            <DialogHeader>
              <DialogTitle>Update Task — {resolvingTask?.task_reference_no}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Actual Completion Date</span>
                <input type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={resolveForm.task_actual_complete} onChange={(e) => setResolveForm({ ...resolveForm, task_actual_complete: e.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Resolution Comment</span>
                <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={resolveForm.task_resolved_comment} onChange={(e) => setResolveForm({ ...resolveForm, task_resolved_comment: e.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Closure Comment</span>
                <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={resolveForm.task_closed_comment} onChange={(e) => setResolveForm({ ...resolveForm, task_closed_comment: e.target.value })} />
              </label>
              <p className="text-xs text-slate-500">Setting an Actual Completion Date marks this task Closed.</p>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setResolvingTask(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Save</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Dialog>
  )
}
