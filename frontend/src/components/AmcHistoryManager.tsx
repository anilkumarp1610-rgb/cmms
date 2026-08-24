import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Download, FileText, History, UploadCloud, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'

type AmcDocument = {
  id: number
  document_name?: string
  file_path?: string
  created_by_name?: string
  created_at?: string
}

type RenewalRecord = {
  id: number
  amc_year?: number
  amc_renewal_date?: string
  amc_renewal_activity_date?: string
  amc_renewal_activity_code?: string
  frequency_name?: string
  prepared_by_name?: string
  approved_by_name?: string
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  amcId: number | null
  amcLabel: string
}

export default function AmcHistoryManager({ open, onOpenChange, amcId, amcLabel }: Props) {
  const [documents, setDocuments] = useState<AmcDocument[]>([])
  const [renewals, setRenewals] = useState<RenewalRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [documentName, setDocumentName] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadData = async () => {
    if (!amcId) return
    setLoading(true)
    try {
      const [docsRes, renewRes] = await Promise.all([
        apiFetch(`/api/masters/amc-documents/${amcId}`),
        apiFetch(`/api/masters/amc-register/${amcId}/renewals`),
      ])
      setDocuments(await docsRes.json())
      setRenewals(await renewRes.json())
    } catch (error) {
      setDocuments([])
      setRenewals([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadData()
      setPendingFile(null)
      setDocumentName('')
      setMessage('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, amcId])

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
    if (!amcId || !pendingFile) return
    setUploading(true)
    setMessage('')

    const formData = new FormData()
    formData.append('file', pendingFile)
    formData.append('document_name', documentName || pendingFile.name)

    try {
      const response = await apiFetch(`/api/masters/amc-documents/${amcId}`, { method: 'POST', body: formData })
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

  const handleDownload = async (doc: AmcDocument) => {
    try {
      const response = await apiFetch(`/api/masters/amc-documents/file/${doc.id}`)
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
      const response = await apiFetch(`/api/masters/amc-documents/${id}`, { method: 'DELETE' })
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
          <DialogTitle>Documents & Renewal History — {amcLabel}</DialogTitle>
        </DialogHeader>

        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="space-y-6">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-700">Contract Documents</h3>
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

            <div>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"><History size={15} /> Renewal History</h3>
              {renewals.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-slate-500">
                        <th className="px-3 py-2">Year</th>
                        <th className="px-3 py-2">Renewal Date</th>
                        <th className="px-3 py-2">Frequency</th>
                        <th className="px-3 py-2">Prepared By</th>
                        <th className="px-3 py-2">Approved By</th>
                      </tr>
                    </thead>
                    <tbody>
                      {renewals.map((r) => (
                        <tr key={r.id} className="border-b border-slate-100">
                          <td className="px-3 py-2">{r.amc_year || '-'}</td>
                          <td className="px-3 py-2">{r.amc_renewal_date ? r.amc_renewal_date.slice(0, 10) : '-'}</td>
                          <td className="px-3 py-2">{r.frequency_name || '-'}</td>
                          <td className="px-3 py-2">{r.prepared_by_name || '-'}</td>
                          <td className="px-3 py-2">{r.approved_by_name || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No renewals recorded yet.</p>
              )}
            </div>

            {message ? <p className="text-sm text-red-500">{message}</p> : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
