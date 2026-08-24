import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Download, FileText, Plus, RotateCcw, Trash2, UploadCloud } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'

type Lookup = { id: number; rc_method_name?: string }

type RcaEntry = {
  id: number
  analysis_ref_no?: string
  method_name?: string
  analysis_date?: string
  description?: string
  status_id?: number
  status_name?: string
  resolved_by_name?: string
  closed_by_name?: string
}

type RcaDocument = {
  id: number
  ref_name?: string
  file_name?: string
  uploaded_at?: string
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  breakdownId: number | null
  breakdownLabel: string
}

const emptyForm = { method_id: '', analysis_date: '', description: '' }

export default function RcaAnalysisManager({ open, onOpenChange, breakdownId, breakdownLabel }: Props) {
  const [entries, setEntries] = useState<RcaEntry[]>([])
  const [methods, setMethods] = useState<Lookup[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)

  const [docsEntryId, setDocsEntryId] = useState<number | null>(null)
  const [documents, setDocuments] = useState<RcaDocument[]>([])
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadEntries = async () => {
    if (!breakdownId) return
    setLoading(true)
    try {
      const res = await apiFetch(`/api/masters/rca-analysis/breakdown/${breakdownId}`)
      setEntries(await res.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadEntries()
      apiFetch('/api/masters/rc-methods').then((res) => res.json()).then(setMethods).catch(() => setMethods([]))
      setFormOpen(false)
      setForm(emptyForm)
      setDocsEntryId(null)
      setMessage('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, breakdownId])

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!breakdownId || !form.method_id || !form.analysis_date) {
      setMessage('Method and Analysis Date are required')
      return
    }
    setMessage('')
    try {
      const response = await apiFetch(`/api/masters/rca-analysis/breakdown/${breakdownId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, method_id: Number(form.method_id) }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to create RCA entry')
        return
      }
      setFormOpen(false)
      setForm(emptyForm)
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const updateStatus = async (entry: RcaEntry, statusId: number) => {
    try {
      await apiFetch(`/api/masters/rca-analysis/${entry.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method_id: methods.find((m) => m.rc_method_name === entry.method_name)?.id,
          analysis_date: entry.analysis_date ? entry.analysis_date.slice(0, 10) : '',
          description: entry.description,
          status_id: statusId,
        }),
      })
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleReopen = async (id: number) => {
    try {
      await apiFetch(`/api/masters/rca-analysis/${id}/reopen`, { method: 'PUT' })
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDeleteEntry = async (id: number) => {
    try {
      await apiFetch(`/api/masters/rca-analysis/${id}`, { method: 'DELETE' })
      if (docsEntryId === id) setDocsEntryId(null)
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const openDocs = async (entryId: number) => {
    setDocsEntryId(entryId === docsEntryId ? null : entryId)
    setPendingFile(null)
    if (entryId === docsEntryId) return
    try {
      const res = await apiFetch(`/api/masters/rca-analysis/${entryId}/documents`)
      setDocuments(await res.json())
    } catch (error) {
      setDocuments([])
    }
  }

  const selectFile = (file: File | undefined | null) => {
    if (!file) return
    setMessage('')
    setPendingFile(file)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(false)
    selectFile(e.dataTransfer.files?.[0])
  }

  const handleUpload = async () => {
    if (!docsEntryId || !pendingFile) return
    setUploading(true)
    setMessage('')

    const formData = new FormData()
    formData.append('file', pendingFile)

    try {
      const response = await apiFetch(`/api/masters/rca-analysis/${docsEntryId}/documents`, { method: 'POST', body: formData })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to upload document')
        return
      }
      setPendingFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      const res = await apiFetch(`/api/masters/rca-analysis/${docsEntryId}/documents`)
      setDocuments(await res.json())
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setUploading(false)
    }
  }

  const handleDownload = async (doc: RcaDocument) => {
    try {
      const response = await apiFetch(`/api/masters/rca-analysis/documents/file/${doc.id}`)
      if (!response.ok) {
        setMessage('Unable to download document')
        return
      }
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = doc.ref_name || doc.file_name || 'document'
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      setMessage('Unable to download document')
    }
  }

  const handleDeleteDocument = async (id: number) => {
    if (!docsEntryId) return
    try {
      await apiFetch(`/api/masters/rca-analysis/documents/${id}`, { method: 'DELETE' })
      const res = await apiFetch(`/api/masters/rca-analysis/${docsEntryId}/documents`)
      setDocuments(await res.json())
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Root Cause Analysis — {breakdownLabel}</DialogTitle>
        </DialogHeader>

        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">RCA Entries</h3>
          {!formOpen ? (
            <button onClick={() => setFormOpen(true)} className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">
              <Plus size={14} />
              New RCA
            </button>
          ) : null}
        </div>

        {formOpen ? (
          <form onSubmit={handleAdd} className="mb-3 space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="grid grid-cols-2 gap-2">
              <select required className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={form.method_id} onChange={(e) => setForm({ ...form, method_id: e.target.value })}>
                <option value="">Select Method</option>
                {methods.map((m) => <option key={m.id} value={m.id}>{m.rc_method_name}</option>)}
              </select>
              <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={form.analysis_date} onChange={(e) => setForm({ ...form, analysis_date: e.target.value })} />
            </div>
            <textarea placeholder="Analysis description" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white">Save</button>
            </div>
          </form>
        ) : null}

        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : !entries.length ? (
          <p className="text-sm text-slate-500">No RCA entries raised yet.</p>
        ) : (
          <div className="space-y-2">
            {entries.map((entry) => (
              <div key={entry.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{entry.analysis_ref_no}</p>
                    <p className="text-xs text-slate-500">{entry.method_name} · {entry.analysis_date ? entry.analysis_date.slice(0, 10) : ''} · {entry.status_name}</p>
                  </div>
                  <div className="flex gap-2">
                    {entry.status_id === 1 ? (
                      <button onClick={() => updateStatus(entry, 2)} className="rounded bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">Resolve</button>
                    ) : null}
                    {entry.status_id === 2 ? (
                      <button onClick={() => updateStatus(entry, 3)} className="rounded bg-green-50 px-2 py-1 text-xs font-medium text-green-700">Close</button>
                    ) : null}
                    {entry.status_id !== 1 ? (
                      <button onClick={() => handleReopen(entry.id)} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"><RotateCcw size={12} />Reopen</button>
                    ) : null}
                    <button onClick={() => openDocs(entry.id)} className="rounded bg-slate-100 p-2" title="Documents"><FileText size={14} /></button>
                    <button onClick={() => handleDeleteEntry(entry.id)} className="rounded bg-red-50 p-2 text-red-600" title="Delete"><Trash2 size={14} /></button>
                  </div>
                </div>
                {entry.description ? <p className="mt-2 text-sm text-slate-600">{entry.description}</p> : null}

                {docsEntryId === entry.id ? (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <div
                      onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
                      onDragLeave={() => setDragActive(false)}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-4 text-center ${
                        dragActive ? 'border-blue-400 bg-blue-50' : 'border-slate-200'
                      }`}
                    >
                      <UploadCloud size={20} className="text-slate-400" />
                      <p className="text-xs text-slate-600">{pendingFile ? pendingFile.name : 'Drag & drop a file, or click to browse'}</p>
                      <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => selectFile(e.target.files?.[0])} />
                    </div>
                    {pendingFile ? (
                      <div className="mt-2 flex justify-end gap-2">
                        <button type="button" onClick={() => setPendingFile(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs">Cancel</button>
                        <button type="button" disabled={uploading} onClick={handleUpload} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
                          {uploading ? 'Uploading...' : 'Upload'}
                        </button>
                      </div>
                    ) : null}
                    <div className="mt-2 space-y-1">
                      {documents.length ? documents.map((doc) => (
                        <div key={doc.id} className="flex items-center justify-between rounded-lg border border-slate-100 p-2">
                          <span className="text-xs text-slate-700">{doc.ref_name || doc.file_name}</span>
                          <div className="flex gap-1">
                            <button onClick={() => handleDownload(doc)} className="rounded bg-slate-100 p-1.5" title="Download"><Download size={12} /></button>
                            <button onClick={() => handleDeleteDocument(doc.id)} className="rounded bg-red-50 p-1.5 text-red-600" title="Delete"><Trash2 size={12} /></button>
                          </div>
                        </div>
                      )) : <p className="text-xs text-slate-400">No documents uploaded yet.</p>}
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
      </DialogContent>
    </Dialog>
  )
}
