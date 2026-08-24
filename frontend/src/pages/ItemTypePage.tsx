import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Pagination } from '../components/ui/pagination'
import { usePagination } from '../hooks/usePagination'
import Breadcrumbs from '../components/Breadcrumbs'
import StatusSwitch from '../components/StatusSwitch'

type ItemClass = { id: number; item_class_name?: string }
type ItemGroup = { id: number; item_group_name?: string; item_class_id?: number }
type ItemType = { id: number; item_type_name?: string; item_type_code?: string; item_class_id?: number; item_class_name?: string; item_group_id?: number; item_group_name?: string; status?: string }

const emptyForm = { item_type_name: '', item_type_code: '', item_class_id: '', item_group_id: '', status: 'Active' }

export default function ItemTypePage() {
  const [types, setTypes] = useState<ItemType[]>([])
  const [classes, setClasses] = useState<ItemClass[]>([])
  const [groups, setGroups] = useState<ItemGroup[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchTerm, setSearchTerm] = useState('')

  const filteredTypes = types.filter((item) => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const haystack = [item.item_type_code, item.item_type_name, item.item_class_name, item.item_group_name].filter(Boolean).join(' ').toLowerCase()
      if (!haystack.includes(term)) return false
    }
    return true
  })

  const { page, setPage, totalPages, pageItems, total, pageSize, setPageSize } = usePagination(filteredTypes, 25)

  const loadData = async () => {
    setLoading(true)
    try {
      const [typesRes, classesRes, groupsRes] = await Promise.all([
        apiFetch('/api/masters/item-types'),
        apiFetch('/api/masters/item-classes'),
        apiFetch('/api/masters/item-groups'),
      ])
      setTypes(await typesRes.json())
      setClasses(await classesRes.json())
      setGroups(await groupsRes.json())
    } catch (error) {
      setTypes([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setMessage('')
    setDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')

    const payload = {
      ...form,
      item_class_id: form.item_class_id ? Number(form.item_class_id) : null,
      item_group_id: form.item_group_id ? Number(form.item_group_id) : null,
    }
    const url = editingId ? `/api/masters/item-types/${editingId}` : '/api/masters/item-types'
    const method = editingId ? 'PUT' : 'POST'

    try {
      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setMessage('Unable to save type')
        return
      }
      setDialogOpen(false)
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const handleEdit = (type: ItemType) => {
    setEditingId(type.id)
    setForm({
      item_type_name: type.item_type_name || '',
      item_type_code: type.item_type_code || '',
      item_class_id: type.item_class_id ? String(type.item_class_id) : '',
      item_group_id: type.item_group_id ? String(type.item_group_id) : '',
      status: type.status || 'Active',
    })
    setMessage('')
    setDialogOpen(true)
  }

  const handleDelete = async (id: number) => {
    try {
      const response = await apiFetch(`/api/masters/item-types/${id}`, { method: 'DELETE' })
      if (!response.ok) {
        setMessage('Unable to delete type')
        return
      }
      setMessage('Type deleted')
      loadData()
    } catch (error) {
      setMessage('Unable to reach backend')
    }
  }

  const filteredGroups = form.item_class_id
    ? groups.filter((g) => String(g.item_class_id) === form.item_class_id)
    : groups

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Breadcrumbs items={[{ label: 'Materials', to: '/masters/materials' }, { label: 'Setup', to: '/masters/materials/setup' }, { label: 'Material Type' }]} />
          <h1 className="text-2xl font-semibold">Material Type</h1>
          <p className="text-sm text-slate-500">Manage material types by class and group.</p>
        </div>
        <button onClick={openCreate} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">
          <Plus size={16} />
          New Type
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
          <Search size={16} className="text-slate-400" />
          <input
            className="w-full outline-none"
            placeholder="Search type"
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
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2">Group</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length ? pageItems.map((type) => (
                  <tr key={type.id} className="border-b border-slate-100">
                    <td className="px-3 py-2">{type.item_type_code || '-'}</td>
                    <td className="px-3 py-2">{type.item_type_name || '-'}</td>
                    <td className="px-3 py-2">{type.item_class_name || '-'}</td>
                    <td className="px-3 py-2">{type.item_group_name || '-'}</td>
                    <td className="px-3 py-2">{type.status || 'Active'}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button onClick={() => handleEdit(type)} className="rounded bg-slate-100 p-2"><Pencil size={14} /></button>
                        <button onClick={() => handleDelete(type.id)} className="rounded bg-red-50 p-2 text-red-600"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} className="px-3 py-4 text-slate-500">No types found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
        {message ? <p className="mt-3 text-sm text-slate-600">{message}</p> : null}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSubmit}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Edit Type' : 'New Type'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_class_id} onChange={(e) => setForm({ ...form, item_class_id: e.target.value, item_group_id: '' })}>
                <option value="">Select Class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.item_class_name}</option>)}
              </select>
              <select className="w-full rounded-lg border border-slate-200 px-3 py-2" value={form.item_group_id} onChange={(e) => setForm({ ...form, item_group_id: e.target.value })}>
                <option value="">Select Group</option>
                {filteredGroups.map((g) => <option key={g.id} value={g.id}>{g.item_group_name}</option>)}
              </select>
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Type Code" value={form.item_type_code} onChange={(e) => setForm({ ...form, item_type_code: e.target.value })} />
              <input className="w-full rounded-lg border border-slate-200 px-3 py-2" placeholder="Type Name" value={form.item_type_name} onChange={(e) => setForm({ ...form, item_type_name: e.target.value })} />
              <StatusSwitch value={form.status} onChange={(value) => setForm({ ...form, status: value })} />
            </div>
            <DialogFooter>
              <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">{editingId ? 'Save Changes' : 'Create Type'}</button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
