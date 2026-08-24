import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { CheckCircle2, ClipboardList, Download, FileText, Plus, Trash2, UploadCloud } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'

type NcrPoint = {
  id: number
  ncr_number?: number
  ncr_reference_no?: string
  ncr_points?: string
  ncr_priority?: string
  ncr_type?: string
  ncr_comment?: string
}

type FindingTask = {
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

const taskStatusLabel = (status?: number) => (status === 3 ? 'Closed' : status === 2 ? 'Resolved' : 'Open')

type AuditDocument = {
  id: number
  document_name?: string
  file_path?: string
  created_by_name?: string
  created_at?: string
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  auditId: number | null
  auditNumber: number | null
  auditLabel: string
}

const emptyNcrForm = { ncr_type: '', ncr_priority: '', ncr_points: '', ncr_comment: '' }
const emptyTaskForm = { task_name: '', task_description: '', task_assign_to: '', task_assignment_date: '', task_expected_completion_date: '' }

export default function AuditExecutionManager({ open, onOpenChange, auditId, auditNumber, auditLabel }: Props) {
  const [ncrPoints, setNcrPoints] = useState<NcrPoint[]>([])
  const [documents, setDocuments] = useState<AuditDocument[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [tasksByNcr, setTasksByNcr] = useState<Record<number, FindingTask[]>>({})
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [ncrFormOpen, setNcrFormOpen] = useState(false)
  const [ncrForm, setNcrForm] = useState(emptyNcrForm)

  const [taskFormNcrId, setTaskFormNcrId] = useState<number | null>(null)
  const [taskForm, setTaskForm] = useState(emptyTaskForm)
  const [resolvingTask, setResolvingTask] = useState<FindingTask | null>(null)
  const [resolveForm, setResolveForm] = useState({ task_actual_complete: '', task_resolved_comment: '', task_closed_comment: '' })

  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [documentName, setDocumentName] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadData = async () => {
    if (!auditId || !auditNumber) return
    setLoading(true)
    try {
      const [ncrRes, docsRes, empRes] = await Promise.all([
        apiFetch(`/api/masters/ncr-points?audit_number=${auditNumber}`),
        apiFetch(`/api/masters/audit-documents/${auditId}`),
        apiFetch('/api/masters/employees'),
      ])
      const points: NcrPoint[] = await ncrRes.json()
      setNcrPoints(points)
      setDocuments(await docsRes.json())
      setEmployees(await empRes.json())

      const taskResults = await Promise.all(
        points.map((p) => apiFetch(`/api/masters/ncr-finding-tasks?ncr_id=${p.id}`).then((r) => r.json()))
      )
      const map: Record<number, FindingTask[]> = {}
      points.forEach((p, i) => { map[p.id] = taskResults[i] || [] })
      setTasksByNcr(map)
    } catch (error) {
      setNcrPoints([])
      setDocuments([])
      setTasksByNcr({})
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadData()
      setNcrFormOpen(false)
      setNcrForm(emptyNcrForm)
      setTaskFormNcrId(null)
      setTaskForm(emptyTaskForm)
      setResolvingTask(null)
      setPendingFile(null)
      setDocumentName('')
      setMessage('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, auditId, auditNumber])

  const handleAddTask = async (e: React.FormEvent, ncrId: number) => {
    e.preventDefault()
    if (!taskForm.task_name || !taskForm.task_assign_to) {
      setMessage('Task name and assignee are required')
      return
    }
    setMessage('')
    try {
      const response = await apiFetch('/api/masters/ncr-finding-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...taskForm, ncr_id: ncrId, task_assign_to: Number(taskForm.task_assign_to) }),
      })
      if (!response.ok) {
        setMessage('Unable to save finding task')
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
      const response = await apiFetch(`/api/masters/ncr-finding-tasks/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete finding task')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const openResolve = (task: FindingTask) => {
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
      const response = await apiFetch(`/api/masters/ncr-finding-tasks/${resolvingTask.id}`, {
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
        setMessage('Unable to update finding task')
        return
      }
      setResolvingTask(null)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleAddNcr = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!auditNumber || !ncrForm.ncr_type) {
      setMessage('NCR Type is required')
      return
    }
    setMessage('')
    try {
      const response = await apiFetch('/api/masters/ncr-points', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...ncrForm, audit_number: auditNumber }),
      })
      if (!response.ok) {
        setMessage('Unable to save NCR point')
        return
      }
      setNcrFormOpen(false)
      setNcrForm(emptyNcrForm)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDeleteNcr = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/ncr-points/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete NCR point')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const selectFile = (file: File | undefined | null) => {
    if (!file) return
    setMessage('')
    setPendingFile(file)
    if (!documentName) setDocumentName(file.name.replace(/\.[^.]+$/, ''))
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(false)
    selectFile(e.dataTransfer.files?.[0])
  }

  const handleUpload = async () => {
    if (!auditId || !pendingFile) return
    setUploading(true)
    setMessage('')

    const formData = new FormData()
    formData.append('file', pendingFile)
    formData.append('document_name', documentName || pendingFile.name)

    try {
      const response = await apiFetch(`/api/masters/audit-documents/${auditId}`, { method: 'POST', body: formData })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to upload document')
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

  const handleDownload = async (doc: AuditDocument) => {
    try {
      const response = await apiFetch(`/api/masters/audit-documents/file/${doc.id}`)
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
      const response = await apiFetch(`/api/masters/audit-documents/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete document')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>NCR & Documents — {auditLabel}</DialogTitle>
        </DialogHeader>

        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="space-y-6">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">NCR Points</h3>
                {!ncrFormOpen ? (
                  <button onClick={() => setNcrFormOpen(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">
                    <Plus size={14} />
                    Add NCR Point
                  </button>
                ) : null}
              </div>

              {ncrFormOpen ? (
                <form onSubmit={handleAddNcr} className="mb-3 space-y-2 rounded-lg border border-slate-200 p-3">
                  <div className="grid grid-cols-2 gap-2">
                    <input required placeholder="NCR Type (e.g. MAJ, MIN)" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={ncrForm.ncr_type} onChange={(e) => setNcrForm({ ...ncrForm, ncr_type: e.target.value })} />
                    <input placeholder="Priority" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={ncrForm.ncr_priority} onChange={(e) => setNcrForm({ ...ncrForm, ncr_priority: e.target.value })} />
                  </div>
                  <textarea placeholder="NCR Points / description" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={ncrForm.ncr_points} onChange={(e) => setNcrForm({ ...ncrForm, ncr_points: e.target.value })} />
                  <textarea placeholder="Comments" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={ncrForm.ncr_comment} onChange={(e) => setNcrForm({ ...ncrForm, ncr_comment: e.target.value })} />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setNcrFormOpen(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
                    <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">Save</button>
                  </div>
                </form>
              ) : null}

              {ncrPoints.length ? (
                <div className="space-y-3">
                  {ncrPoints.map((n) => (
                    <div key={n.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium text-slate-900">{n.ncr_reference_no} {n.ncr_priority ? <span className="text-xs text-slate-400">({n.ncr_priority})</span> : null}</p>
                          <p className="text-xs text-slate-500">{n.ncr_points || 'No description'}</p>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => setTaskFormNcrId(taskFormNcrId === n.id ? null : n.id)} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1.5 text-xs font-medium text-slate-700" title="Add Corrective Task">
                            <ClipboardList size={13} /> Task
                          </button>
                          <button onClick={() => handleDeleteNcr(n.id)} className="rounded bg-red-50 p-2 text-red-600" title="Delete"><Trash2 size={14} /></button>
                        </div>
                      </div>

                      {taskFormNcrId === n.id ? (
                        <form onSubmit={(e) => handleAddTask(e, n.id)} className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
                          <div className="grid grid-cols-2 gap-2">
                            <input required placeholder="Task Name" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={taskForm.task_name} onChange={(e) => setTaskForm({ ...taskForm, task_name: e.target.value })} />
                            <select required className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={taskForm.task_assign_to} onChange={(e) => setTaskForm({ ...taskForm, task_assign_to: e.target.value })}>
                              <option value="">Assign To</option>
                              {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
                            </select>
                          </div>
                          <textarea placeholder="Task Description" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={taskForm.task_description} onChange={(e) => setTaskForm({ ...taskForm, task_description: e.target.value })} />
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block text-xs text-slate-500">
                              Assignment Date
                              <input type="date" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={taskForm.task_assignment_date} onChange={(e) => setTaskForm({ ...taskForm, task_assignment_date: e.target.value })} />
                            </label>
                            <label className="block text-xs text-slate-500">
                              Expected Completion
                              <input type="date" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={taskForm.task_expected_completion_date} onChange={(e) => setTaskForm({ ...taskForm, task_expected_completion_date: e.target.value })} />
                            </label>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setTaskFormNcrId(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
                            <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">Save Task</button>
                          </div>
                        </form>
                      ) : null}

                      {tasksByNcr[n.id]?.length ? (
                        <div className="mt-3 space-y-2">
                          {tasksByNcr[n.id].map((t) => (
                            <div key={t.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-white p-2 pl-3">
                              <div>
                                <p className="text-xs font-medium text-slate-900">
                                  {t.task_reference_no} — {t.task_name}
                                  <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                    t.task_status === 3 ? 'bg-slate-200 text-slate-700' : t.task_status === 2 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                                  }`}>{taskStatusLabel(t.task_status)}</span>
                                </p>
                                <p className="text-xs text-slate-500">Assigned to {t.task_assign_to_name || '-'} {t.task_expected_completion_date ? `· Due ${t.task_expected_completion_date.slice(0, 10)}` : ''}</p>
                              </div>
                              <div className="flex gap-2">
                                <button onClick={() => openResolve(t)} className="rounded bg-slate-100 p-2" title="Update / Resolve"><CheckCircle2 size={14} /></button>
                                <button onClick={() => handleDeleteTask(t.id)} className="rounded bg-red-50 p-2 text-red-600" title="Delete"><Trash2 size={14} /></button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No NCR points raised yet.</p>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-700">Documents</h3>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center ${
                  dragActive ? 'border-blue-400 bg-blue-50' : 'border-slate-200'
                }`}
              >
                <UploadCloud size={24} className="text-slate-400" />
                <p className="text-sm text-slate-600">{pendingFile ? pendingFile.name : 'Drag & drop a file here, or click to browse'}</p>
                <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => selectFile(e.target.files?.[0])} />
              </div>

              {pendingFile ? (
                <div className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3">
                  <input className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Document Name" value={documentName} onChange={(e) => setDocumentName(e.target.value)} />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setPendingFile(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
                    <button type="button" disabled={uploading} onClick={handleUpload} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
                      {uploading ? 'Uploading...' : 'Upload'}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="mt-3">
                {documents.length ? (
                  <div className="space-y-2">
                    {documents.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                        <div className="flex items-center gap-3">
                          <FileText size={18} className="text-slate-400" />
                          <div>
                            <p className="text-sm font-medium text-slate-900">{doc.document_name}</p>
                            <p className="text-xs text-slate-500">{doc.created_by_name || 'Unknown'}</p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => handleDownload(doc)} className="rounded bg-slate-100 p-2" title="Download"><Download size={14} /></button>
                          <button onClick={() => handleDeleteDocument(doc.id)} className="rounded bg-red-50 p-2 text-red-600" title="Delete"><Trash2 size={14} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No documents uploaded yet.</p>
                )}
              </div>
            </div>

            {message ? <p className="text-sm text-red-500">{message}</p> : null}
          </div>
        )}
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
                <span className="mb-1 block font-medium text-slate-700">Closure Comment (marks task Closed)</span>
                <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={resolveForm.task_closed_comment} onChange={(e) => setResolveForm({ ...resolveForm, task_closed_comment: e.target.value })} />
              </label>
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
