import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Download, FileText, Trash2, UploadCloud } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'

export type DocumentFunctionKey = 'equipment' | 'employee' | 'item'

const FUNCTION_ID: Record<DocumentFunctionKey, number> = {
  employee: 1,
  equipment: 2,
  item: 3,
}

type Category = { id: number; category_name?: string; category_code?: string }
type Doc = {
  id: number
  category_id?: number
  category_name?: string
  document_name?: string
  reference_number?: string
  description?: string
  file_path?: string
  status?: string
  created_at?: string
}

const ACCEPTED_EXTENSIONS = ['.pdf', '.doc', '.docx']

export function isAcceptedDocumentFile(file: File) {
  const name = file.name.toLowerCase()
  return ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  functionKey: DocumentFunctionKey
  entityId: number | null
  entityLabel: string
}

export default function DocumentManager({ open, onOpenChange, functionKey, entityId, entityLabel }: Props) {
  const [documents, setDocuments] = useState<Doc[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [documentName, setDocumentName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [description, setDescription] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadData = async () => {
    if (!entityId) return
    setLoading(true)
    try {
      const [docsRes, catsRes] = await Promise.all([
        apiFetch(`/api/masters/documents/${functionKey}/${entityId}`),
        apiFetch(`/api/masters/document-categories?function_id=${FUNCTION_ID[functionKey]}&active_only=1`),
      ])
      setDocuments(await docsRes.json())
      setCategories(await catsRes.json())
    } catch (error) {
      setDocuments([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      loadData()
      setPendingFile(null)
      setDocumentName('')
      setCategoryId('')
      setDescription('')
      setMessage('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entityId])

  const selectFile = (file: File | undefined | null) => {
    if (!file) return
    if (!isAcceptedDocumentFile(file)) {
      setMessage('Only PDF and Word (.doc/.docx) files are allowed')
      return
    }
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
    if (!entityId || !pendingFile) return
    if (!categoryId) {
      setMessage('Select a document category before uploading')
      return
    }
    setUploading(true)
    setMessage('')

    const formData = new FormData()
    formData.append('file', pendingFile)
    formData.append('document_name', documentName || pendingFile.name)
    formData.append('category_id', categoryId)
    formData.append('description', description)

    try {
      const response = await apiFetch(`/api/masters/documents/${functionKey}/${entityId}`, {
        method: 'POST',
        body: formData,
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to upload document')
        return
      }
      setPendingFile(null)
      setDocumentName('')
      setCategoryId('')
      setDescription('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/documents/${functionKey}/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete document')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleDownload = async (doc: Doc) => {
    try {
      const response = await apiFetch(`/api/masters/documents/${functionKey}/file/${doc.id}`)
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Documents — {entityLabel}</DialogTitle>
        </DialogHeader>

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
          <p className="text-sm text-slate-600">
            {pendingFile ? pendingFile.name : 'Drag & drop a PDF or Word file here, or click to browse'}
          </p>
          <p className="text-xs text-slate-400">PDF, DOC, DOCX only</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx"
            className="hidden"
            onChange={(e) => selectFile(e.target.files?.[0])}
          />
        </div>

        {pendingFile ? (
          <div className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3">
            <input
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              placeholder="Document Name"
              value={documentName}
              onChange={(e) => setDocumentName(e.target.value)}
            />
            <select
              required
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Select Category (required)</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}
            </select>
            <textarea
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              placeholder="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPendingFile(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">Cancel</button>
              <button type="button" disabled={uploading || !categoryId} onClick={handleUpload} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">
                {uploading ? 'Uploading...' : 'Upload'}
              </button>
            </div>
          </div>
        ) : null}

        {message ? <p className="mt-2 text-sm text-red-500">{message}</p> : null}

        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-700">Uploaded Documents</h3>
          {loading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : documents.length ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="px-3 py-2">Document</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Reference No</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((doc) => (
                    <tr key={doc.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <FileText size={14} className="text-slate-400" />
                          {doc.document_name}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-500">{doc.category_name || 'Uncategorized'}</td>
                      <td className="px-3 py-2 text-slate-500">{doc.reference_number}</td>
                      <td className="px-3 py-2">{doc.status || 'Active'}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <button onClick={() => handleDownload(doc)} className="rounded bg-slate-100 p-2" title="Download"><Download size={14} /></button>
                          <button onClick={() => handleDelete(doc.id)} className="rounded bg-red-50 p-2 text-red-600" title="Delete"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No documents uploaded yet.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
