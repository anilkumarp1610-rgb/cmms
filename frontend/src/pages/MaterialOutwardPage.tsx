import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { AlertTriangle, Package, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'

type Department = { id: number; department_name?: string }
type SubDepartment = { id: number; sub_department_name?: string; department_id?: number }
type Approver = { id: number; employee_name?: string }

type PendingRequest = {
  request_id: number
  request_ref?: string
  item_id: number
  item_name?: string
  item_code?: string
  uom_name?: string
  requested_qty?: number
  approved_qty?: number
  issued_qty?: number
  pending_qty?: number
  current_stock?: number
}

type IssuedLine = {
  id: number
  request_id?: number
  request_ref?: string
  item_id?: number
  item_name?: string
  item_code?: string
  qty_requested?: number
  qty_issued?: number
  pending_qty?: number
  remark?: string
}

type OutwardHeader = {
  id: number
  ref_no?: string
  outward_date?: string
  department_id?: number; department_name?: string
  sub_department_id?: number; sub_department_name?: string
  requested_by?: number; requested_by_name?: string
  line_count?: number
}

const emptyHeader = { outward_date: new Date().toISOString().slice(0, 10), department_id: '', sub_department_id: '' }

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

// Rebuilt (2026-08-23) as spares-request-driven issuance, matching MaterialOutward.php /
// NewMaterialOutward.php: material is only ever issued against an already-APPROVED spares
// request, never picked freely - a request is fulfilled here until fully issued. Stock
// availability and pending-approved-qty are both validated server-side before each issue.
export default function MaterialOutwardPage() {
  const [entries, setEntries] = useState<OutwardHeader[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [subDepartments, setSubDepartments] = useState<SubDepartment[]>([])
  const [approvers, setApprovers] = useState<Approver[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [outwardId, setOutwardId] = useState<number | null>(null)
  const [header, setHeader] = useState(emptyHeader)
  const [creating, setCreating] = useState(false)

  const [approverId, setApproverId] = useState('')
  const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([])
  const [issueQty, setIssueQty] = useState<Record<number, string>>({})
  const [issuing, setIssuing] = useState<number | null>(null)
  const [issuedLines, setIssuedLines] = useState<IssuedLine[]>([])

  const filteredEntries = entries.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.ref_no, item.department_name, item.requested_by_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredEntries, 25)

  const loadEntries = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/material-outward')
      setEntries(await res.json())
    } catch (error) {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEntries()
    Promise.all([
      apiFetch('/api/masters/departments'),
      apiFetch('/api/masters/subdepartments'),
      apiFetch('/api/masters/material-outward/approvers'),
    ]).then(async ([deptRes, subDeptRes, apprRes]) => {
      setDepartments(await deptRes.json())
      setSubDepartments(await subDeptRes.json())
      setApprovers(await apprRes.json())
    }).catch(() => {})
  }, [])

  const openCreate = () => {
    setOutwardId(null)
    setHeader(emptyHeader)
    setApproverId('')
    setPendingRequests([])
    setIssuedLines([])
    setMessage('')
    setDialogOpen(true)
  }

  const filteredSubDepartments = header.department_id
    ? subDepartments.filter((sd) => String(sd.department_id) === header.department_id)
    : subDepartments

  const handleCreateHeader = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')
    if (!header.department_id || !header.outward_date) {
      setMessage('Department and Date are required')
      return
    }
    setCreating(true)
    try {
      const response = await apiFetch('/api/masters/material-outward', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...header, department_id: Number(header.department_id), sub_department_id: header.sub_department_id ? Number(header.sub_department_id) : null }),
      })
      if (!response.ok) {
        setMessage('Unable to create outward entry')
        return
      }
      const created = await response.json()
      setOutwardId(created.id)
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setCreating(false)
    }
  }

  const loadIssuedLines = async (id: number) => {
    try {
      const res = await apiFetch(`/api/masters/material-outward/${id}`)
      const full = await res.json()
      setIssuedLines(full.lines || [])
    } catch (error) {
      setIssuedLines([])
    }
  }

  const loadPendingForApprover = async (empId: string) => {
    setApproverId(empId)
    if (!empId) {
      setPendingRequests([])
      return
    }
    try {
      const res = await apiFetch(`/api/masters/material-outward/pending-requests?approved_by=${empId}`)
      setPendingRequests(await res.json())
    } catch (error) {
      setPendingRequests([])
    }
  }

  const handleIssue = async (request: PendingRequest) => {
    if (!outwardId) return
    const qty = Number(issueQty[request.request_id])
    if (!qty || qty <= 0) {
      setMessage('Enter a quantity to issue')
      return
    }
    setIssuing(request.request_id)
    setMessage('')
    try {
      const response = await apiFetch(`/api/masters/material-outward/${outwardId}/issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request_id: request.request_id, qty_issued: qty }),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        setMessage(data.message || 'Unable to issue material')
        return
      }
      setIssueQty((prev) => ({ ...prev, [request.request_id]: '' }))
      await loadPendingForApprover(approverId)
      await loadIssuedLines(outwardId)
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setIssuing(null)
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
      loadEntries()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Materials', to: '/masters/materials' }, { label: 'Setup', to: '/masters/materials/setup' }, { label: 'Material Outward' }]} />
          <h1 className="text-2xl font-semibold">Material Outward</h1>
          <p className="text-sm text-slate-500">Issue material against already-approved spares requests.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Package size={16} />
          New Outward Entry
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search outward entry"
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
                  <th className="px-3 py-2">Department</th>
                  <th className="px-3 py-2">Requested By</th>
                  <th className="px-3 py-2">Lines Issued</th>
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
                      <button onClick={() => handleDelete(entry.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No outward entries found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message && !dialogOpen ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Outward Entry</DialogTitle>
          </DialogHeader>

          {!outwardId ? (
            <form onSubmit={handleCreateHeader}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Outward Date">
                  <input required type="date" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.outward_date} onChange={(e) => setHeader({ ...header, outward_date: e.target.value })} />
                </Field>
                <Field label="Department">
                  <select required className="w-full rounded-lg border border-slate-200 px-3 py-2" value={header.department_id} onChange={(e) => setHeader({ ...header, department_id: e.target.value, sub_department_id: '' })}>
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
              {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
              <DialogFooter>
                <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
                <button type="submit" disabled={creating} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                  {creating ? 'Creating...' : 'Create & Continue'}
                </button>
              </DialogFooter>
            </form>
          ) : (
            <div className="space-y-5">
              <Field label="Approved By (pick the approver to see their pending requests)">
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={approverId} onChange={(e) => loadPendingForApprover(e.target.value)}>
                  <option value="">Select Employee</option>
                  {approvers.map((a) => <option key={a.id} value={a.id}>{a.employee_name}</option>)}
                </select>
              </Field>

              {approverId ? (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">Pending Approved Requests</h3>
                  {pendingRequests.length ? (
                    <div className="space-y-2">
                      {pendingRequests.map((r) => {
                        const qty = issueQty[r.request_id] || ''
                        const overStock = Number(qty) > (r.current_stock ?? 0)
                        const overPending = Number(qty) > (r.pending_qty ?? 0)
                        return (
                          <div key={r.request_id} className="rounded-lg border border-slate-200 p-3">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-sm font-medium text-slate-900">{r.item_name} <span className="text-xs text-slate-400">({r.item_code})</span></p>
                                <p className="text-xs text-slate-500">{r.request_ref} · Approved {r.approved_qty} · Issued {r.issued_qty} · Pending {r.pending_qty} · Stock {r.current_stock}</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  placeholder="Qty"
                                  className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                                  value={qty}
                                  onChange={(e) => setIssueQty((prev) => ({ ...prev, [r.request_id]: e.target.value }))}
                                />
                                <button
                                  type="button"
                                  disabled={issuing === r.request_id}
                                  onClick={() => handleIssue(r)}
                                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                                >
                                  {issuing === r.request_id ? 'Issuing...' : 'Issue'}
                                </button>
                              </div>
                            </div>
                            {(overStock || overPending) && qty ? (
                              <p className="mt-2 flex items-center gap-1 text-xs text-amber-600">
                                <AlertTriangle size={12} />
                                {overStock ? `Exceeds current stock (${r.current_stock})` : `Exceeds pending approved qty (${r.pending_qty})`}
                              </p>
                            ) : null}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">No pending approved requests for this employee.</p>
                  )}
                </div>
              ) : null}

              {issuedLines.length ? (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-700">Issued So Far</h3>
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-slate-500">
                        <th className="px-2 py-1">Request</th>
                        <th className="px-2 py-1">Item</th>
                        <th className="px-2 py-1">Qty Issued</th>
                      </tr>
                    </thead>
                    <tbody>
                      {issuedLines.map((l) => (
                        <tr key={l.id} className="border-b border-slate-100">
                          <td className="px-2 py-1">{l.request_ref}</td>
                          <td className="px-2 py-1">{l.item_name}</td>
                          <td className="px-2 py-1">{l.qty_issued}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {message ? <p className="text-sm text-red-500">{message}</p> : null}
              <DialogFooter>
                <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Done</button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
