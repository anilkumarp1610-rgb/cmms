import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Check, Lock, Search, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'

// Two source-scoped views the client pointed at directly: V_CMMS_Spares_Request_Details (Planned
// Maintenance - Type_Id 2, sourced from an Equipment Scheduling assignment) and
// V_CMMS_Spares_Request_Details_BD (Breakdown - Type_Id 1, sourced from a Breakdown Entry). Same
// underlying T_CMMS_Spares_Request_Details rows and Request_Id/Spares_Request_Id, just a
// different join chain per source - so Approve/Reject stay the same two existing endpoints
// regardless of which switch position is active.
type Source = 'breakdown' | 'pm'

type SparesRequest = {
  Spares_Request_Id: number
  Request_Ref?: string
  Request_Date?: string
  Spares_Item?: string
  Model?: string
  Make?: string
  QAD_Code?: string
  Equipment?: string
  EquipmentType_Name?: string
  Break_Down_MemoNo?: number
  SCM?: string
  Maint_Activity_Ref?: string
  Requested_By?: string
  Requested_Qty?: number
  Approved_By?: string
  Approved_Qty?: number
  Issued_By?: string
  Issued_Qty?: number
  Pending_Qty?: number
  IsLocked?: boolean
  Locked_By?: string
  is_rejected?: boolean
  rejected_reason?: string
}

const SOURCE_LABEL: Record<Source, string> = { breakdown: 'Breakdown', pm: 'Planned Maintenance' }
const SOURCE_ENDPOINT: Record<Source, string> = {
  breakdown: '/api/masters/spares-approval/view/breakdown',
  pm: '/api/masters/spares-approval/view/planned-maintenance',
}

export default function SparesApprovalPage() {
  const [source, setSource] = useState<Source>('breakdown')
  const [requests, setRequests] = useState<SparesRequest[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [approveTarget, setApproveTarget] = useState<SparesRequest | null>(null)
  const [approveQty, setApproveQty] = useState('')
  const [rejectTarget, setRejectTarget] = useState<SparesRequest | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [searchTerm, setSearchTerm] = useState('')

  const filteredRequests = requests.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.Request_Ref, item.Spares_Item, item.QAD_Code, item.Requested_By, item.Equipment]
        .filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredRequests, 25)

  const loadData = async (nextSource: Source) => {
    setLoading(true)
    try {
      const res = await apiFetch(SOURCE_ENDPOINT[nextSource])
      setRequests(await res.json())
    } catch (error) {
      setRequests([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setPage(1)
    loadData(source)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  const openApprove = (request: SparesRequest) => {
    setApproveTarget(request)
    setApproveQty(request.Requested_Qty !== undefined ? String(request.Requested_Qty) : '')
  }

  const submitApprove = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!approveTarget) return
    try {
      const response = await apiFetch(`/api/masters/spares-approval/${approveTarget.Spares_Request_Id}/approve`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved_qty: approveQty ? Number(approveQty) : 0 }),
      })
      if (!response.ok) {
        setMessage('Unable to approve request')
        return
      }
      setApproveTarget(null)
      loadData(source)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const submitReject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectTarget) return
    try {
      const response = await apiFetch(`/api/masters/spares-approval/${rejectTarget.Spares_Request_Id}/reject`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason }),
      })
      if (!response.ok) {
        setMessage('Unable to reject request')
        return
      }
      setRejectTarget(null)
      setRejectReason('')
      loadData(source)
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const statusLabel = (request: SparesRequest) => {
    if (request.is_rejected) return 'Rejected'
    if (request.Approved_By) return 'Approved'
    return 'Pending'
  }

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'Materials', to: '/masters/materials' }, { label: 'Setup', to: '/masters/materials/setup' }, { label: 'Spares Approval' }]} />
        <h1 className="text-2xl font-semibold">Spares Approval</h1>
        <p className="text-sm text-slate-500">Review and approve or reject spares requests raised from Breakdowns or Planned Maintenance.</p>
      </div>

      <div className="flex w-fit gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
        {(['breakdown', 'pm'] as Source[]).map((s) => (
          <button
            key={s}
            onClick={() => setSource(s)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              source === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {SOURCE_LABEL[s]}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search request, item or equipment"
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
                  <th className="px-3 py-2">Ref</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Equipment</th>
                  <th className="px-3 py-2">{source === 'breakdown' ? 'Breakdown Memo' : 'Maint. Activity'}</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Req. Qty</th>
                  <th className="px-3 py-2">Requested By</th>
                  <th className="px-3 py-2">Approved Qty</th>
                  <th className="px-3 py-2">Issued Qty</th>
                  <th className="px-3 py-2">Pending</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((request) => (
                  <tr key={request.Spares_Request_Id} className="border-b border-slate-100">
                    <td className="px-3 py-2">
                      {request.Request_Ref || '-'}
                      {request.IsLocked ? <Lock size={12} className="ml-1 inline text-slate-400" /> : null}
                    </td>
                    <td className="px-3 py-2">{request.Request_Date ? request.Request_Date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{request.Equipment || '-'} {request.EquipmentType_Name ? <span className="text-xs text-slate-400">({request.EquipmentType_Name})</span> : null}</td>
                    <td className="px-3 py-2">{source === 'breakdown' ? (request.Break_Down_MemoNo ?? '-') : (request.Maint_Activity_Ref || request.SCM || '-')}</td>
                    <td className="px-3 py-2">{request.Spares_Item || '-'} {request.QAD_Code ? <span className="text-xs text-slate-400">({request.QAD_Code})</span> : null}</td>
                    <td className="px-3 py-2">{request.Requested_Qty ?? '-'}</td>
                    <td className="px-3 py-2">{request.Requested_By || '-'}</td>
                    <td className="px-3 py-2">{request.Approved_Qty ?? '-'}</td>
                    <td className="px-3 py-2">{request.Issued_Qty ?? '-'}</td>
                    <td className="px-3 py-2">{request.Pending_Qty ?? '-'}</td>
                    <td className="px-3 py-2">{statusLabel(request)}</td>
                    <td className="px-3 py-2">
                      {statusLabel(request) === 'Pending' ? (
                        <div className="flex gap-2">
                          <button onClick={() => openApprove(request)} className="rounded bg-green-50 p-2 text-green-600" title="Approve"><Check size={14} /></button>
                          <button onClick={() => setRejectTarget(request)} className="rounded bg-red-50 p-2 text-red-600" title="Reject"><X size={14} /></button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">{request.is_rejected ? request.rejected_reason : `Approved by ${request.Approved_By || '-'}`}</span>
                      )}
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={12} className="px-3 py-4 text-slate-500">No {SOURCE_LABEL[source].toLowerCase()} spares requests found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={Boolean(approveTarget)} onOpenChange={(open) => { if (!open) setApproveTarget(null) }}>
        <DialogContent>
          <form onSubmit={submitApprove}>
            <DialogHeader>
              <DialogTitle>Approve Request</DialogTitle>
            </DialogHeader>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Approved Qty</span>
              <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" value={approveQty} onChange={(e) => setApproveQty(e.target.value)} />
            </label>
            <DialogFooter>
              <button type="button" onClick={() => setApproveTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white">Approve</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => { if (!open) setRejectTarget(null) }}>
        <DialogContent>
          <form onSubmit={submitReject}>
            <DialogHeader>
              <DialogTitle>Reject Request</DialogTitle>
            </DialogHeader>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Reason</span>
              <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
            </label>
            <DialogFooter>
              <button type="button" onClick={() => setRejectTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white">Reject</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
