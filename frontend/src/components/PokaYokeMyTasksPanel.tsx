import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Search } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog'
import { Pagination } from './ui/pagination'
import { usePagination } from '../hooks/usePagination'
import { useSortableData } from '../hooks/useSortableData'
import SortableHeader from './SortableHeader'

type Assignment = {
  id: number
  reference_no?: string
  operation_description?: string
  assign_date?: string
  assign_to_employee_name?: string
  status?: number
  status_label?: string
  observation_desc?: string
}

type ChecklistItem = {
  checklist_id: number
  checklist_point?: string
  checklist_description?: string
  standard_condition?: string
  answer?: string
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  )
}

const toDateInput = (d: Date) => d.toISOString().slice(0, 10)

// Occurrences are generated per-day (3,925+ live rows and growing), so this list defaults to the
// current month rather than showing everything - the backend caps at TOP 500 and would otherwise
// silently truncate.
const defaultDateFrom = () => {
  const now = new Date()
  return toDateInput(new Date(now.getFullYear(), now.getMonth(), 1))
}
const defaultDateTo = () => {
  const now = new Date()
  return toDateInput(new Date(now.getFullYear(), now.getMonth() + 1, 0))
}

// The "My PokaYoke Tasks" tab body embedded in PokaYokeDetailsPage.tsx (the standalone /my-pokayoke
// route/MyPokaYokePage.tsx was removed 2026-08-24, client request - this panel was already
// extracted out of it, so nothing else needed to change). Attend/Checklist/Close lifecycle logic
// mirrors My_PokaYoke.php + Assignment_Schedule_Update.php exactly.
export default function PokaYokeMyTasksPanel() {
  const currentEmployee = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('cmms-auth') || '{}') : {}
  const currentEmployeeId: number | undefined = currentEmployee.id

  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [showAll, setShowAll] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [dateFrom, setDateFrom] = useState(defaultDateFrom)
  const [dateTo, setDateTo] = useState(defaultDateTo)

  const [attendEntry, setAttendEntry] = useState<Assignment | null>(null)
  const [observationDesc, setObservationDesc] = useState('')
  const [saving, setSaving] = useState(false)

  const [checklistEntry, setChecklistEntry] = useState<Assignment | null>(null)
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([])
  const [checklistLoading, setChecklistLoading] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (showAll) {
        params.set('show_all', '1')
      } else if (currentEmployeeId) {
        params.set('assign_to_employee_id', String(currentEmployeeId))
      }
      if (dateFrom) params.set('date_from', dateFrom)
      if (dateTo) params.set('date_to', dateTo)
      const res = await apiFetch(`/api/masters/pokayoke-assignments?${params.toString()}`)
      setAssignments(await res.json())
    } catch (error) {
      setAssignments([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAll, dateFrom, dateTo])

  const filteredAssignments = assignments.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.reference_no, item.operation_description, item.assign_to_employee_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { sorted, sortKey, sortDirection, toggleSort } = useSortableData(filteredAssignments)
  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(sorted, 25)

  const openAttend = (entry: Assignment) => {
    setAttendEntry(entry)
    setObservationDesc(entry.observation_desc || '')
    setMessage('')
  }

  const handleAttend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!attendEntry) return
    setSaving(true)
    setMessage('')
    try {
      const response = await apiFetch(`/api/masters/pokayoke-assignments/${attendEntry.id}/attend`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ observation_desc: observationDesc }),
      })
      if (!response.ok) {
        setMessage('Unable to update assignment')
        return
      }
      setAttendEntry(null)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  const handleClose = async (entry: Assignment) => {
    try {
      const response = await apiFetch(`/api/masters/pokayoke-assignments/${entry.id}/close`, { method: 'PATCH' })
      if (!response.ok) {
        setMessage('Unable to close assignment')
        return
      }
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const openChecklist = async (entry: Assignment) => {
    setChecklistEntry(entry)
    setChecklistLoading(true)
    try {
      const res = await apiFetch(`/api/masters/pokayoke-assignments/${entry.id}/checklist`)
      setChecklistItems(await res.json())
    } catch (error) {
      setChecklistItems([])
    } finally {
      setChecklistLoading(false)
    }
  }

  const setAnswer = (checklistId: number, answer: string) => {
    setChecklistItems((prev) => prev.map((c) => (c.checklist_id === checklistId ? { ...c, answer } : c)))
  }

  const handleSubmitChecklist = async () => {
    if (!checklistEntry) return
    setSaving(true)
    setMessage('')
    try {
      const response = await apiFetch(`/api/masters/pokayoke-assignments/${checklistEntry.id}/checklist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: checklistItems.map((c) => ({ checklist_id: c.checklist_id, answer: c.answer || '' })) }),
      })
      if (!response.ok) {
        setMessage('Unable to save checklist')
        return
      }
      setChecklistEntry(null)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
            <Search size={16} className="text-slate-400" />
            <input
              className="w-full outline-none"
              placeholder="Search by reference no or operation description"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm text-slate-600">
            From
            <input type="date" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label className="flex shrink-0 items-center gap-2 text-sm text-slate-600">
            To
            <input type="date" className="rounded-lg border border-slate-200 px-3 py-2 text-sm" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </label>
          <label className="flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
            Show All (excludes Planned)
          </label>
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <SortableHeader label="Reference No" active={sortKey === 'reference_no'} direction={sortDirection} onClick={() => toggleSort('reference_no')} />
                  <th className="px-3 py-2">Operation</th>
                  <SortableHeader label="Assign Date" active={sortKey === 'assign_date'} direction={sortDirection} onClick={() => toggleSort('assign_date')} />
                  <SortableHeader label="Assigned To" active={sortKey === 'assign_to_employee_name'} direction={sortDirection} onClick={() => toggleSort('assign_to_employee_name')} />
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{item.reference_no || '-'}</td>
                    <td className="px-3 py-2">{item.operation_description || '-'}</td>
                    <td className="px-3 py-2">{item.assign_date ? item.assign_date.slice(0, 10) : '-'}</td>
                    <td className="px-3 py-2">{item.assign_to_employee_name || '-'}</td>
                    <td className="px-3 py-2">{item.status_label || '-'}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-2">
                        {item.status === 1 ? (
                          <button onClick={() => openAttend(item)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">Attend</button>
                        ) : null}
                        {item.status === 2 ? (
                          <button onClick={() => openChecklist(item)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">Checklist</button>
                        ) : null}
                        {item.status === 3 ? (
                          <button onClick={() => handleClose(item)} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white">Close</button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No PokaYoke assignments found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={Boolean(attendEntry)} onOpenChange={(open) => !open && setAttendEntry(null)}>
        <DialogContent>
          <form onSubmit={handleAttend}>
            <DialogHeader>
              <DialogTitle>Attend — {attendEntry?.reference_no}</DialogTitle>
            </DialogHeader>
            <Field label="Observation">
              <textarea className="w-full rounded-lg border border-slate-200 px-3 py-2" value={observationDesc} onChange={(e) => setObservationDesc(e.target.value)} />
            </Field>
            {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
            <DialogFooter>
              <button type="button" onClick={() => setAttendEntry(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                {saving ? 'Saving...' : 'Mark Attended'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(checklistEntry)} onOpenChange={(open) => !open && setChecklistEntry(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Checklist — {checklistEntry?.reference_no}</DialogTitle>
          </DialogHeader>
          {checklistLoading ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : checklistItems.length ? (
            <div className="space-y-3">
              {checklistItems.map((c) => (
                <div key={c.checklist_id} className="rounded-lg border border-slate-200 p-3">
                  <p className="text-sm font-medium text-slate-900">{c.checklist_point}</p>
                  <p className="text-xs text-slate-500">{c.checklist_description}</p>
                  <p className="text-xs text-slate-400">Standard: {c.standard_condition}</p>
                  <input
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    placeholder="Answer / observation"
                    value={c.answer || ''}
                    onChange={(e) => setAnswer(c.checklist_id, e.target.value)}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No checklist items configured for this PokaYoke.</p>
          )}
          {message ? <p className="mt-3 text-sm text-red-500">{message}</p> : null}
          <DialogFooter>
            <button type="button" onClick={() => setChecklistEntry(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
            <button
              type="button"
              disabled={saving || !checklistItems.length}
              onClick={handleSubmitChecklist}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Submit Checklist'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
