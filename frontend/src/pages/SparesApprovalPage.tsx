import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Check, Search, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'

type SparesRequest = {
  id: number
  request_ref?: string
  request_date?: string
  item_id?: number; item_name?: string; item_code?: string
  requested_qty?: number
  requested_by_name?: string
  approved_by?: number; approved_by_name?: string
  approved_qty?: number
  issued_qty?: number
  is_rejected?: boolean
  rejected_reason?: string
}

export default function SparesApprovalPage() {
  const [requests, setRequests] = useState<SparesRequest[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [approveTarget, setApproveTarget] = useState<SparesRequest | null>(null)
  const [approveQty, setApproveQty] = useState('')
  const [rejectTarget, setRejectTarget] = useState<SparesRequest | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const { page, setPage, totalPages, pageItems, total, pageSize } = usePagination(requests, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await apiFetch('/api/masters/spares-approval')
      setRequests(await res.json())
    } catch (error) {
      setRequests([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openApprove = (request: SparesRequest) => {
    setApproveTarget(request)
    setApproveQty(request.requested_qty !== undefined ? String(request.requested_qty) : '')
  }

  const submitApprove = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!approveTarget) return
    try {
      const response = await apiFetch(`/api/masters/spares-approval/${approveTarget.id}/approve`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved_qty: approveQty ? Number(approveQty) : 0 }),
      })
      if (!response.ok) {
        setMessage('Unable to approve request')
        return
      }
      setApproveTarget(null)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const submitReject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rejectTarget) return
    try {
      const response = await apiFetch(`/api/masters/spares-approval/${rejectTarget.id}/reject`, {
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
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const statusLabel = (request: SparesRequest) => {
    if (request.is_rejected) return 'Rejected'
    if (request.approved_by) return 'Approved'
    return 'Pending'
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Spares Approval</h1>
        <p className="text-sm text-slate-500">Review and approve or reject spares requests.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input className="w-full outline-none" placeholder="Search request" />
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="px-3 py-2">Ref</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Requested Qty</th>
                  <th className="px-3 py-2">Requested By</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((request) => (
                  <tr key={request.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{request.request_ref || '-'}</td>
                    <td className="px-3 py-2">{request.item_name || '-'} {request.item_code ? <span className="text-xs text-slate-400">({request.item_code})</span> : null}</td>
                    <td className="px-3 py-2">{request.requested_qty ?? '-'}</td>
                    <td className="px-3 py-2">{request.requested_by_name || '-'}</td>
                    <td className="px-3 py-2">{statusLabel(request)}</td>
                    <td className="px-3 py-2">
                      {statusLabel(request) === 'Pending' ? (
                        <div className="flex gap-2">
                          <button onClick={() => openApprove(request)} className="rounded bg-green-50 p-2 text-green-600" title="Approve"><Check size={14} /></button>
                          <button onClick={() => setRejectTarget(request)} className="rounded bg-red-50 p-2 text-red-600" title="Reject"><X size={14} /></button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">{request.is_rejected ? request.rejected_reason : `Approved by ${request.approved_by_name || '-'}`}</span>
                      )}
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No spares requests found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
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
